import { setTimeout as pSetTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

import {
	setGlobalDispatcher,
	Agent,
	fetch as internalFetch,
	Request as InternalRequest,
	Response,
	Headers,
	ProxyAgent,
	type RequestInfo,
	type RequestInit,
	type BodyMixin,
	type RequestCache
} from 'undici';

import { ProxyUrl } from './environment.mjs';

setGlobalDispatcher(
	ProxyUrl ?
		new ProxyAgent({
			uri: ProxyUrl,
			allowH2: true,
		}) :
		new Agent({
			allowH2: true,
		})
);

// patch RequestInit to match global fetch's options
declare module 'undici' {
	interface RequestInit {
		cache?: RequestCache;
	}
}

export class Request extends InternalRequest {
	public constructor(input: RequestInfo, init?: RequestInit) {
		init = init || {};
		if (!(input instanceof InternalRequest)) {
			init.referrer = init.referrer || '';
			init.signal = init.signal || AbortSignal.timeout(15_000);
			if (!(init.signal instanceof AbortSignal)) {
				// RequestInit: Expected signal ("AbortSignal {}") to be an instance of AbortSignal.
				init.signal = AbortSignal.any([init.signal]);
			}
			if (init.body && !init.duplex) {
				// patch
				init.duplex = 'half';
			}
		}
		super(input, init);
	}
}

export async function fetch(input: RequestInfo, init?: RequestInit): Promise<Response> {
	const request = input instanceof InternalRequest && !init ? input : new Request(input, init);
	try {
		return await internalFetch(request);
	} catch (error) {
		if (error && typeof error === 'object' && error instanceof Error) {
			let u = request.url.split('?')[0]; // 精簡網址
			u = u.replaceAll(/((?:bot|user)\d+:)[\w-]+/g, '$1[redacted]'); // 移除疑似 Telegram 機器人的 Token
			if (error.message.includes('fetch failed') || error.message.includes('Failed to fetch')) {
				// eslint-disable-next-line @typescript-eslint/restrict-template-expressions
				throw new TypeError(`Fail to request "${u}": ${error.cause}`, { cause: error });
			} else if (error instanceof DOMException) {
				throw new DOMException(`Fail to request "${u}": ${error.message}`, error.name);
			}
		}
		throw error;
	}
}

export type FetchFunction = typeof fetch;
export {
	type RequestInit, type RequestInfo,
	type BodyInit,
	Headers, type HeadersInit,
	Response, type ResponseInit,
} from 'undici';

// override global values
for (const [name, value] of Object.entries({
	fetch,
	Request,
	Response,
	Headers,
})) {
	Object.defineProperty(globalThis, name, { value });
}

/**
 * Garbage collect the body of a Request/Response.
 *
 * @param {BodyMixin} bodyAble
 */
export function safeCancelBody(bodyAble: BodyMixin): void {
	if (!bodyAble || !bodyAble.body || bodyAble.bodyUsed) {
		return;
	}
	try {
		bodyAble.body?.cancel().catch(() => {});
	} catch {
		// ignore
	}
}

class TooManyRetryError extends Error {
	public override name = 'TooManyRetryError';
}

async function retryRequestInternal(
	request: InternalRequest,
	retry = 3
): Promise<Response> {
	if (!retry) {
		throw new TooManyRetryError(
			`Fail to request ${request.url}, retried 3 times.`
		);
	}

	async function doRetry(): Promise<Response> {
		await pSetTimeout((4 - retry) * 500);
		return retryRequestInternal(request, --retry);
	}

	try {
		const response = await fetch(request.body ? request.clone() : request);
		if (response.status >= 500) {
			safeCancelBody(response);
			return doRetry();
		}
		return response;
	} catch (error) {
		try {
			return await doRetry();
		} catch (rError) {
			if (rError instanceof TooManyRetryError) {
				throw error;
			}
			throw rError;
		}
	}
}

export async function retryRequest(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const request =
		input instanceof InternalRequest && !init ? input : new Request(input, init);

	try {
		return await retryRequestInternal(request);
	} finally {
		safeCancelBody(request);
	}
}

export async function mayGzipRequestBody(request: InternalRequest): Promise<InternalRequest> {
	if (!request.headers.has('Content-Encoding')) {
		const originalBody = await request.clone().arrayBuffer();

		const originalBufferSize = Buffer.from(originalBody).length;
		const compressedBuffer = await promisify(zlib.gzip)(originalBody);

		const additionalHeaderSize = Buffer.byteLength('Content-Encoding: gzip\r\n', 'utf8');

		if (compressedBuffer.length + additionalHeaderSize < originalBufferSize) {
			safeCancelBody(request);
			request = new InternalRequest(request, {
				method: 'POST',
				body: compressedBuffer,
			});
			request.headers.set('Content-Encoding', 'gzip');
		}
	}

	return request;
}
