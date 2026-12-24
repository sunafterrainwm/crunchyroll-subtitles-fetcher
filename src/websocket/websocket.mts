import type expressWs from 'express-ws';

import type { Payload } from './payload.mjs';
import { sendPayload } from './payload.mjs';
import { parseRequestChunk } from './request.mjs';
import { ErrorCode } from './typings.mjs';
import { truncate } from '../utils.mjs';

export const websocket = function (ws) {
	ws.on('message', (data) => {
		if (Array.isArray(data)) {
			data = Buffer.concat(data);
		} else if (typeof data === 'string') {
			data = Buffer.from(data);
		} else if (!Buffer.isBuffer(data)) {
			sendPayload(ws, {
				type: 'error',
				code: ErrorCode.ERR_BAD_PAYLOAD,
				error: 'Unsupported data type',
			});
			return;
		}

		let payload: Payload;
		try {
			const str = data.toString('utf8');
			if (!str.trim().startsWith('{')) {
				throw new Error('Invalid JSON string');
			}
			// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
			payload = JSON.parse(str);
		} catch (error) {
			sendPayload(ws, {
				type: 'error',
				code: ErrorCode.ERR_BAD_PAYLOAD,
				error: truncate(String(error), 100),
			});
			return;
		}

		if (payload.type === 'request') {
			parseRequestChunk(ws, payload).catch((error) => {
				console.error('[tryParseRequestChunk]', error);
			});
		} else if (payload.type === 'ping') {
			sendPayload(ws, {
				type: 'pong',
				ts: Date.now(),
			});
		} else {
			sendPayload(ws, {
				type: 'error',
				code: ErrorCode.ERR_BAD_PAYLOAD,
				error: 'unknown envelope type',
			});
		}
	});
} satisfies expressWs.WebsocketRequestHandler;
