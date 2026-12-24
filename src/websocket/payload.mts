import type { UUID } from 'node:crypto';

import type { WebSocket } from 'ws';

import type { ErrorCode } from './typings.mjs';
import { sha1 } from '../utils.mjs';
import { MAX_CHUNK_SIZE } from './constants.mjs';

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace Payload {
	export interface IPayload {
		type: string;
	}

	export interface PingPayload extends IPayload {
		type: 'ping';
		ts: number;
	}

	export interface PongPayload extends IPayload {
		type: 'pong';
		ts: number;
	}

	interface ChunkPayload extends IPayload {
		requestId: UUID;
		index: number;
		total: number;
		chunk: string;
		sha1: string;
	}

	export interface RequestChunkPayload extends ChunkPayload {
		type: 'request';
	}

	export interface ResponseChunkPayload extends ChunkPayload {
		type: 'response';
	}

	export interface ErrorPayload extends IPayload {
		type: 'error';
		code: ErrorCode,
		error: string;
	}

	export interface ResponseErrorPayload extends ErrorPayload {
		type: 'error';
		requestId: UUID;
	}
}
export type Payload =
	| Payload.PingPayload
	| Payload.PongPayload
	| Payload.RequestChunkPayload
	| Payload.ResponseChunkPayload
	| Payload.ErrorPayload
	| Payload.ResponseErrorPayload;

export function sendPayload(ws: WebSocket, payload: Payload) {
	ws.send(Buffer.from(
		JSON.stringify(payload),
		'utf8'
	));
}

export function splitResponsePayload(requestId: UUID, responseJson: unknown): Payload.ResponseChunkPayload[] {
	const split: Payload.ResponseChunkPayload[] = [];

	const responseBase64 = Buffer.from(JSON.stringify(responseJson), 'utf8').toString('base64');
	const totalChunks = Math.ceil(responseBase64.length / MAX_CHUNK_SIZE);
	for (let index = 0; index < totalChunks; index++) {
		const chunk = responseBase64.slice(
			index * MAX_CHUNK_SIZE,
			(index + 1) * MAX_CHUNK_SIZE
		);
		split.push({
			type: 'response',
			requestId: requestId,
			index,
			total: totalChunks,
			chunk,
			sha1: sha1(chunk),
		});
	}

	return split;
}
