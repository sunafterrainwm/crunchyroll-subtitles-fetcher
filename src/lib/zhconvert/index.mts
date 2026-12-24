import type { ConvertParameters, ConvertParametersPassThrough, ConvertResponse } from './convert.mjs';
import { ConvertParametersToApiParameters } from './convert.mjs';
import type { Response } from '../../network.mjs';
import { fetch } from '../../network.mjs';

interface ApiResponse<D> {
	code: number;
	data: D;
	msg: string;
	revisions: {
		build: string;
		msg: string;
		time: number;
	};
	execTime: number;
}

export { ConvertParameters, ConvertResponse } from './convert.mjs';

declare global {
	interface Error {
		// disable @typescript-eslint/no-base-to-string on Error object.
		toString(): string;
	}
}

export class ZhConvertError extends Error {}

export class ZhConvertJsonError<D> extends ZhConvertError {
	public override name = 'ZhConvertJsonError';
	public constructor(public readonly route: string, public readonly response: ApiResponse<D>) {
		super(`Failed to request ${route}: [${response.code}] ${response.msg}`);
	}
}

export class ZhConvertServerError extends ZhConvertError {
	public override name = 'ZhConvertServerError';

	public constructor(public readonly statusCode: number, responseText: string) {
		super(`Server return ${statusCode}${responseText ? `: ${responseText}` : ''}.`);
	}

	public static async fromResponse(response: Response) {
		let responseText = '';
		if (response.body) {
			const contentType = response.headers.get('Content-Type');
			if (contentType && !contentType.includes('html')) {
				try {
					responseText = await response.text();
				} catch {
					// ignore
				}
				if (responseText.length > 512) {
					responseText = `${responseText.slice(0, 509)}...`;
				}
			}
		}
		return new this(response.status, responseText);
	}
}

export interface ServiceInfoResponse {
	converters: Record<string, {
		name: string;
		desc: string;
		cat: string;
	}>;
	modules: Record<string, {
		name: string;
		desc: string;
		cat: string;
		isManual: boolean;
	}>;
	converterCategories: Record<string, string>;
	textFormats: Record<string, string>;
	diffTemplates: Record<string, string>;
	allowEmptyApiKey: boolean;
	maxPostBodyBytes: number;
}

const baseUrl = 'https://api.zhconvert.org';

export class ZhConvertClient {
	public constructor(protected apiKey?: string) {}

	async #raiseIfServerError(response: Response) {
		const contentType = response.headers.get('Content-Type');
		if (
			response.status >= 501 ||
			(response.status === 500 && !contentType?.includes('json'))
		) {
			throw await ZhConvertServerError.fromResponse(response);
		}
	}

	async #request<D>(
		route: string,
		payload?: Record<string, string | number | boolean | undefined>
	): Promise<D> {
		const response = await fetch(`${baseUrl}${route}`, {
			method: 'POST',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify({
				...payload,
				apiKey: this.apiKey,
				outputFormat: 'json',
				prettify: false,
			}),
		});
		await this.#raiseIfServerError(response);
		const responseJson = await response.json() as ApiResponse<D>;
		if (responseJson.code !== 0) {
			throw new ZhConvertJsonError(route, responseJson);
		}
		return responseJson.data;
	}

	public async serviceInfo(): Promise<ServiceInfoResponse> {
		return await this.#request<ServiceInfoResponse>('/service-info');
	}

	public async convert(
		parameters: ConvertParameters,
		passThrough?: false
	): Promise<ConvertResponse>;
	public async convert(
		parameters: ConvertParametersPassThrough,
		passThrough: true
	): Promise<ConvertResponse>;
	public async convert(
		parameters: ConvertParameters | ConvertParametersPassThrough,
		passThrough: boolean = false
	): Promise<ConvertResponse> {
		return await this.#request<ConvertResponse>(
			'/convert',
			passThrough ?
				parameters as ConvertParametersPassThrough :
				ConvertParametersToApiParameters(parameters as ConvertParameters)
		);
	}
}
