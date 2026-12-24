import type { ApiHost } from './constants.mjs';

// eslint-disable-next-line @typescript-eslint/no-namespace
export namespace ApiReturn {
	export type NoContent = { format: null };
	export type Json<T> = { format: 'json', typing: T };
}

export enum HttpMethod {
	GET = 'GET',
	POST = 'POST',
	PUT = 'PUT',
	PATCH = 'PATCH',
	DELETE = 'DELETE',
}

export interface ApiPath {
	[ApiHost.Web]: ApiPathWebApi,
	[ApiHost.Beta]: ApiPathWebApi,
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ApiPathWebApi {}

type GetApi<M extends HttpMethod, H extends ApiHost, R extends string> =
	H extends keyof ApiPath
		? R extends keyof ApiPath[H]
			? M extends keyof ApiPath[H][R]
				? ApiPath[H][R][M]
				: never
			: never
		: never;

export type GetApiJsonParameters<M extends HttpMethod, H extends ApiHost, R extends string> =
	GetApi<M, H, R> extends () => unknown
		? undefined
		: GetApi<M, H, R> extends (data: infer T) => unknown
			? T
			: never;

export type GetApiResponse<M extends HttpMethod, H extends ApiHost, R extends string> =
	GetApi<M, H, R> extends (data?: unknown) => infer T
		? T
		: never;

export type GetApiJsonResponse<M extends HttpMethod, H extends ApiHost, R extends string> =
	GetApiResponse<M, H, R> extends ApiReturn.Json<infer T>
		? T
		: never;
