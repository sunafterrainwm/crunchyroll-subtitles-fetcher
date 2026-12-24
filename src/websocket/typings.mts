import type { UUID } from 'node:crypto';

import type { ILoggingFlow } from '../logging/loggingFlow.mjs';

export enum ErrorCode {
	ERR_UNKNOWN = 0,
	ERR_GENERIC_ERROR = 1,
	ERR_BAD_PAYLOAD = 2,
	ERR_TIMEOUT = 3,
	ERR_SLICE_BROKEN = 4,
	ERR_BAD_REQUEST = 5,
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace IPayload {
	export interface BasePayload {
		type: string;
	}

	export interface PingPayload extends BasePayload {
		type: 'ping';
		ts: number;
	}

	export interface PongPayload extends BasePayload {
		type: 'pong';
		ts: number;
	}

	interface ChunkPayload extends BasePayload {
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

	export interface ErrorPayload extends BasePayload {
		type: 'error';
		code: ErrorCode,
		error: string;
	}

	export interface ResponseErrorPayload extends ErrorPayload {
		type: 'error';
		requestId: UUID;
	}
}
export type IPayload =
	| IPayload.PingPayload
	| IPayload.PongPayload
	| IPayload.RequestChunkPayload
	| IPayload.ResponseChunkPayload
	| IPayload.ErrorPayload
	| IPayload.ResponseErrorPayload;

export interface IRecvBuffer {
	requestId: UUID;
	chunks: Record<number, string>;
	total: number;
	wsRef: WeakRef<WebSocket>;
}

export interface IRequestLike {
	action: string;
}
// extends by other module
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IRequestDataDict {}
export type IRequestData = IRequestDataDict[keyof IRequestDataDict];

export interface ISuccessResponse {
	success: true;
}
export interface IErrorResponse {
	success: false;
	error: string;
}
export type IResponse<S extends ISuccessResponse = ISuccessResponse> = S | IErrorResponse;

export interface IRequestProcessor {
	readonly ACTION: string;
	process(requestData: IRequestLike, loggingFlow: ILoggingFlow): IResponse | Promise<IResponse>;
}
