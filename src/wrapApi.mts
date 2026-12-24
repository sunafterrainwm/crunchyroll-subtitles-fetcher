import { STATUS_CODES } from 'node:http';

import type { Request, RequestHandler } from 'express-serve-static-core';
import pTimeout from 'p-timeout';

import type { ILoggingFlow } from './logging/loggingFlow.mjs';
import { TelegramLoggingFlow } from './logging/loggingFlow.mjs';
import type { HeadersInit } from './network.mjs';
import { Headers } from './network.mjs';

type ApiReturnJson = ({ ok: true, data: unknown } | { ok: false, error: string }) & { status: number };

export const enum HTTPStatus {
	// 2xx
	OK = 200,
	// 4xx
	BadRequest = 400,
	Unauthorized = 401,
	Forbidden = 403,
	NotFound = 404,
	MethodNotAllowed = 405,
	UnprocessableContent = 422,
	TooManyRequests = 429,
	// 5xx
	InternalServerError = 500,
	NotImplemented = 501,
	BadGateway = 502,
	ServiceUnavailable = 503,
	GatewayTimeout = 504,
}

export interface HTTPReturn {
	readonly status: HTTPStatus;
	asJson(): ApiReturnJson;
	extraHeaders?: HeadersInit;
}

export class HTTPSuccess implements HTTPReturn {
	public readonly status = HTTPStatus.OK;

	public constructor(
		public data?: unknown,
		public extraHeaders?: HeadersInit
	) {
		// If data is a plain object and has no keys, set data to undefined
		if (data && typeof data === 'object' && Object.keys(data).length === 0) {
			this.data = undefined;
		}
	}

	public asJson() {
		return {
			ok: true as const,
			status: this.status,
			data: this.data,
		};
	}
}

export type HTTPErrorPayload = [status: HTTPStatus, errorCode?: string, errorMessage?: string];

export class HTTPError extends Error implements HTTPReturn {
	public status: HTTPStatus;
	public errorCode: string;
	public errorMessage: string;
	public detail?: unknown;

	public constructor(
		{
			status,
			code,
			message,
			detail,
			options,
		}: {
			status: HTTPStatus,
			code?: string,
			message?: string,
			detail?: unknown,
			options?: ErrorOptions,
		},
		public extraHeaders?: HeadersInit
	) {
		const httpMessage = STATUS_CODES[status];
		if (code) {
			code = code.toUpperCase();
		} else {
			code = httpMessage ?
				`HTTP_${httpMessage.replaceAll(/[^a-z ]/ig, '').split(' ').join('_').toUpperCase()}` :
				'HTTP_UNKNOWN';
		}
		if (!message) {
			message = httpMessage ?? 'UNKNOWN';
		}

		super(`${code}: ${message}`, options);
		this.status = status;
		this.errorCode = code;
		this.errorMessage = message;
		this.detail = detail;
	}

	public asJson() {
		return {
			ok: false as const,
			status: this.status,
			code: this.errorCode,
			error: this.errorMessage,
			detail: this.detail,
		};
	}

	// 以下為簡化用法

	public static makeServerError(error: string = 'Unknown Error.', options?: ErrorOptions) {
		return new HTTPError({
			status: HTTPStatus.InternalServerError,
			message: error,
			options,
		});
	}
}

export function assertMethodMatch(methods: string[], request: Request) {
	if (!methods.includes(request.method)) {
		throw new HTTPError({
			status: HTTPStatus.MethodNotAllowed,
		});
	}
}

type SimpleRequestHandler<P> = (loggingFlow: ILoggingFlow, request: Request<P>) => Promise<HTTPSuccess>;
export function wrapApi<P>(handler: SimpleRequestHandler<P>) {
	const wrapper: RequestHandler<P> = async (request, response) => {
		let apiReturn: HTTPReturn;
		const loggingFlow = new TelegramLoggingFlow();
		loggingFlow.start();
		loggingFlow.on('error', console.error);
		try {
			apiReturn = await pTimeout(
				handler(loggingFlow, request),
				{
					milliseconds: 15 * 60 * 1000, // 15 minutes
					message: new HTTPError({ status: HTTPStatus.GatewayTimeout }), // HTTPError 繼承了 Error，並且也沒有區分超時的必要
				}
			);
		} catch (error) {
			if (error instanceof HTTPError) {
				apiReturn = error;
			} else {
				console.error(error);
				apiReturn = HTTPError.makeServerError(String(error), { cause: error });
			}
		} finally {
			await loggingFlow.flush();
			loggingFlow.destroy();
		}

		if (apiReturn.extraHeaders) {
			response.setHeaders(new Headers(apiReturn.extraHeaders));
		}
		response
			.status(apiReturn.status)
			.json(apiReturn.asJson())
			.end();
	};
	return wrapper;
}
