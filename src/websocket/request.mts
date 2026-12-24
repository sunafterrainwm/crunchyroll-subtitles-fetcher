import type { UUID } from 'node:crypto';

import { LRUCache } from 'lru-cache';
import type { WebSocket } from 'ws';

import { CHUNK_CLEANUP_MS, CHUNK_STORE_MAX } from './constants.mjs';
import type { Payload } from './payload.mjs';
import { sendPayload, splitResponsePayload } from './payload.mjs';
import { ErrorCode, type IRequestData, type IRequestProcessor, type IResponse } from './typings.mjs';
import { TelegramLoggingFlow } from '../logging/loggingFlow.mjs';
import { sha1, truncate } from '../utils.mjs';

const pListExistsSubtitles = await import('./processor/listExistsSubtitles.mjs') satisfies IRequestProcessor;
const pTransferPlayStream = await import('./processor/transferPlayStream.mjs') satisfies IRequestProcessor;

interface RecvBuffer {
	requestId: UUID;
	chunks: Record<number, string>;
	total: number;
	wsRef: WeakRef<WebSocket>;
}

const recvBuffers = new LRUCache<string, RecvBuffer>({
	max: CHUNK_STORE_MAX,
	ttl: CHUNK_CLEANUP_MS,
	ttlAutopurge: true,
	disposeAfter(recvBuffer) {
		const ws = recvBuffer.wsRef.deref();
		if (ws && (ws.readyState === ws.OPEN || ws.readyState === ws.CONNECTING)) {
			// timeout
			sendPayload(ws, {
				type: 'error',
				requestId: recvBuffer.requestId,
				code: ErrorCode.ERR_TIMEOUT,
				error: 'Failed to receive all fragments within the allotted time',
			});
		}
	},
});

export async function parseRequestChunk(ws: WebSocket, payload: Payload.RequestChunkPayload) {
	const requestId = payload.requestId;
	let recvBuffer = recvBuffers.get(requestId);
	if (recvBuffer) {
		if (recvBuffer.wsRef.deref() !== ws) {
			recvBuffer.wsRef = new WeakRef(ws);
		}
		recvBuffer.chunks[payload.index] = payload.chunk;
	} else {
		if (sha1(payload.chunk) !== payload.sha1) {
			sendPayload(ws, {
				type: 'error',
				requestId: requestId,
				code: ErrorCode.ERR_SLICE_BROKEN,
				error: 'Chunk hash mismatch.',
			});
			return;
		}
		recvBuffer = {
			requestId,
			chunks: { [payload.index]: payload.chunk },
			total: payload.total,
			wsRef: new WeakRef(ws),
		};
		recvBuffers.set(requestId, recvBuffer);
	}
	if (Object.values(recvBuffer).length === recvBuffer.total) {
		recvBuffers.delete(requestId);
		let base64Data = '';
		for (let index = 0; index < recvBuffer.total; index++) {
			const element = recvBuffer.chunks[index];
			if (!element) {
				sendPayload(ws, {
					type: 'error',
					requestId: requestId,
					code: ErrorCode.ERR_SLICE_BROKEN,
					error: `Missing chunk at index ${index}.`,
				});
				return;
			}
			base64Data += element;
		}
		const json = Buffer.from(base64Data, 'base64').toString('utf8');
		let jsonData: IRequestData;
		try {
			jsonData = JSON.parse(json) as IRequestData;
		} catch {
			sendPayload(ws, {
				type: 'error',
				requestId: requestId,
				code: ErrorCode.ERR_BAD_PAYLOAD,
				error: 'Fail to parse chunk.',
			});
			return;
		}
		try {
			const responseJson = await processRequest(jsonData);
			if (responseJson === false) {
				sendPayload(ws, {
					type: 'error',
					requestId: requestId,
					code: ErrorCode.ERR_BAD_REQUEST,
					error: 'Bad Request.',
				});
				return;
			}
			for (const payload of splitResponsePayload(requestId, responseJson)) {
				sendPayload(ws, payload);
			}
		} catch (error) {
			sendPayload(ws, {
				type: 'error',
				requestId: requestId,
				code: ErrorCode.ERR_GENERIC_ERROR,
				error: truncate(String(error), 100),
			});
		}
	}
}

async function processRequest(requestData: IRequestData): Promise<IResponse | false> {
	const loggingFlow = new TelegramLoggingFlow();

	try {
		switch (requestData.action) {
			case pListExistsSubtitles.ACTION:
				return pListExistsSubtitles.process(requestData, loggingFlow);

			case pTransferPlayStream.ACTION:
				return pTransferPlayStream.process(requestData, loggingFlow);

			default:
				return false;
		}
	} finally {
		await loggingFlow.flush().catch(() => {}); // drop error
	}
}
