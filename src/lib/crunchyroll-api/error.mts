import escapeRegExp from 'lodash-es/escapeRegExp.js';
import sumBy from 'lodash-es/sumBy.js';

import type { CrunchyrollErrorJSON } from './session.mjs';

export class NotImplementedError extends Error {
	public override name = 'NotImplementedError';

	public constructor() {
		super('Method not implemented.');
	}
}

abstract class CrunchyrollError extends Error {
	public override name = 'CrunchyrollError';
}

export class CustomError extends CrunchyrollError {}

export class InitialError extends CrunchyrollError {}

export abstract class HTTPError extends CrunchyrollError {
	public constructor(message: string, public readonly requestUrl: string, public readonly status: number) {
		super(`Fail to request "${requestUrl}": ${message}`);
	}
}

export class JSONError extends HTTPError {
	public constructor(public readonly errorJson: CrunchyrollErrorJSON, requestUrl: string, status: number) {
		let message: string;
		if (errorJson.error) {
			message = errorJson.code ? `${errorJson.code}: ${errorJson.error}` : errorJson.error;
		} else if (errorJson.reason) {
			message = `[${errorJson.code}] ${errorJson.reason}`;
		} else {
			message = String(errorJson.code);
		}
		super(message, requestUrl, status);
	}
}

function buildTestFunction(patterns: string[]) {
	const matchPatterns = patterns.map((pattern) => {
		if (!pattern.includes('*') && !pattern.includes('?')) {
			return pattern;
		}

		if (sumBy(pattern, (v) => v === '*' ? 1 : 0) > 1) {
			// 不允許多於一個萬用字元 * 的表達式
			throw new SyntaxError(`Bad pattern: ${pattern}`);
		}

		const split = pattern.split('.');
		const result: string[] = [];
		for (const [, item] of split.entries()) {
			if (item.includes('*') || item.includes('?')) {
				if (item === '*') {
					result.push('.*');
				} else if (item === '?') {
					result.push('[^.]+');
				} else {
					// 無效表達式
					throw new SyntaxError(`Bad pattern: ${pattern}`);
				}
			} else {
				result.push(escapeRegExp(item));
			}
		}
		if (result.length !== split.length) {
			throw new Error('Internal Error.');
		}
		// eslint-disable-next-line security/detect-non-literal-regexp
		return new RegExp('^' + result.join(String.raw`\.`) + '$');
	});
	return (input: string | number) => {
		input = String(input);
		return matchPatterns.some(pattern => typeof pattern === 'string' ? input === pattern : pattern.test(input));
	};
}

export class InvalidAuthTokenError extends JSONError {
	public static test = buildTestFunction([
		// 'accounts.get_account_info.invalid_auth_token',
		// 'content.error.invalid_auth_token',
		'*.invalid_auth_token',

		// Play Server 40016: Outdated Token https://github.com/anidl/multi-downloader-nx/issues/1032
		'40016',
	]);
}

export class AuthError extends JSONError {
	public static test = buildTestFunction([
		// 'auth.obtain_access_token.oauth2_error',
		// 'auth.obtain_access_token.client_inactive', // publicToken 失效
		'auth.obtain_access_token.*',
	]);
}

export class ResourceNotFoundError extends JSONError {
	public static test = buildTestFunction([
		// 'content.get_series_v2.resource_not_found',
		// 'content.get_season_v2.resource_not_found',
		// 'content.get_episode_v2.resource_not_found',
		'content.?.resource_not_found',
	]);
}

export class TooManyActiveStreamsError extends JSONError {
	public static ERROR_MSG = 'TOO_MANY_ACTIVE_STREAMS';
}

export class NotFoundError extends HTTPError {
	public constructor(requestUrl: string) {
		super('Not Found', requestUrl, 404);
	}
}

export class PlainTextError extends HTTPError {
	public constructor(public readonly responseText: string, requestUrl: string, status: number) {
		let errorResponseText = responseText;
		if (errorResponseText.length > 100) {
			errorResponseText = errorResponseText.slice(0, 97) + '...';
		}
		super(`Unknown Error: ${errorResponseText}`, requestUrl, status);
	}
}
