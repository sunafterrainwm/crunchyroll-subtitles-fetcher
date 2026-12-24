import crypto from 'node:crypto';
import { setTimeout as pSetTimeout } from 'node:timers/promises';

import type { ValueErrorIterator } from '@sinclair/typebox/errors';
import type { Request, Response, NextFunction } from 'express-serve-static-core';
import cloneDeep from 'lodash-es/cloneDeep.js';
import is from 'type-is';

import { Locale } from './lib/crunchyroll-api/locales.mjs';
import type { ObjectId } from './lib/crunchyroll-api/objectId.mjs';
import { isValidCrunchyrollObjectId } from './lib/crunchyroll-api/objectId.mjs';
import type { EntityItem } from './upload/messages.mjs';
import { HTTPError, HTTPStatus } from './wrapApi.mjs';

export type ChineseVariant = 'hant' | 'hans';

export const chineseSubCrunchyrollLangMap = {
	hans: Locale.zhCN,
	hant: Locale.zhHK,
} as const satisfies Record<ChineseVariant, string>;

export const chineseSubVariantMap = {
	hans: 'hans',
	hant: 'hant',
} as const satisfies Record<ChineseVariant, string>;

export function assertValidCrunchyrollObjectId(id: string): asserts id is ObjectId {
	if (!isValidCrunchyrollObjectId(id)) {
		throw new HTTPError({
			status: HTTPStatus.BadRequest,
			code: 'ERR_INVALID_ID',
			message: 'Invalid Crunchyroll object id.',
		});
	}
}

export function getDurationString(duration = '') {
	if (/^\d+$/.test(duration)) {
		let h = 0,
			m = 0,
			s = Number.parseInt(duration, 10),
			temporary;
		if (s >= 60) {
			temporary = s;
			s = temporary % 60;
			m = (temporary - s) / 60;
		}
		if (m >= 60) {
			temporary = s;
			m = temporary % 60;
			h = (temporary - m) / 60;
		}
		if (h) {
			return `${String(h).padStart(2, '0')}:${String(m).padStart(
				2,
				'0'
			)}:${String(s).padStart(2, '0')}`;
		} else if (m) {
			return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
		} else if (s) {
			return `${String(s).padStart(2, '0')}秒`;
		}
	}
	return duration;
}

export type WaitUntil = (promise: Promise<unknown>) => void;
export interface WaitUntilPair {
	waitUntil: WaitUntil;
	waitAllPromise(): Promise<void>;
}

export function buildWaitUntilPair(): WaitUntilPair {
	const promises: Promise<unknown>[] = [];

	return {
		waitUntil(promise: Promise<unknown>) {
			promises.push(promise);
		},
		async waitAllPromise() {
			if (promises.length > 0) {
				await Promise.allSettled(promises);
			}
		},
	};
}

const NotImmediateSymbol = Symbol();
export async function testImmediatePromise<T>(promise: Promise<T>): Promise<{
	promise: Promise<T>;
	isImmediatePromise: boolean;
}> {
	const immediateTest = await Promise.race([
		promise,
		pSetTimeout(0, NotImmediateSymbol),
	]);

	return {
		promise,
		isImmediatePromise: !(immediateTest === NotImmediateSymbol),
	};
}

/**
 * 不可信字串正規化（轉成NFC與小寫）
 *
 * 僅能用於比較或測試！
 *
 * @param {string} s
 * @return {string}
 */
function normalizeUntrustString(s: string): string {
	return s.normalize().toLowerCase();
}

type NormalizeCompareAllowInput = string | false | null | undefined;
/**
 * 比較一可能為布林否的字串在{@link normalizeUntrustString 不可信字串正規化}後是否等同另一個字串
 *
 * @param {NormalizeCompareAllowInput} a
 * @param {string} b
 * @return {string}
 */
export function normalizeCompare<B extends string>(a: NormalizeCompareAllowInput, b: B): a is B;
export function normalizeCompare(a: NormalizeCompareAllowInput, b: string): boolean {
	return (
		a === b ||
		(typeof a === 'string' &&
			typeof b === 'string' &&
			normalizeUntrustString(a) === normalizeUntrustString(b))
	);
}

export function entitiesJoin(
	entities: (EntityItem | EntityItem[])[],
	separator: EntityItem
): EntityItem[] {
	const result: EntityItem[] = [];
	for (const [index, entity] of entities.entries()) {
		if (index > 0) {
			result.push(cloneDeep(separator));
		}
		if (Array.isArray(entity)) {
			result.push(...entity);
		} else {
			result.push(entity);
		}
	}
	return result;
}

export class NullWeakRef<T extends object> implements WeakRef<T> {
	public deref(): T | undefined {
		return undefined;
	}

	public [Symbol.toStringTag] = 'WeakRef' as const;
}

export const defaultTimeout = 20_000;

const timeoutAttached = Symbol('TimeoutAttached');

export function signalAttachTimeout(signal?: AbortSignal, timeout: number = defaultTimeout): AbortSignal {
	if (signal && timeoutAttached in signal) {
		return signal;
	}
	let timeoutSignal = AbortSignal.timeout(timeout);
	timeoutSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;
	Object.defineProperty(timeoutSignal, timeoutAttached, {
		value: true,
		enumerable: false,
	});
	return timeoutSignal;
}

export function isSignalAttachedTimeout(signal?: AbortSignal): boolean {
	if (!signal || !(signal instanceof AbortSignal)) {
		return false;
	}

	return timeoutAttached in signal;
}

export function expandValueErrorIterator(errors: ValueErrorIterator): unknown[] {
	const result: unknown[] = [];
	for (const error of errors) {
		result.push({
			type: error.type,
			path: error.path,
			message: error.message,
			errors: error.errors.map(subError => expandValueErrorIterator(subError)),
		});
	}
	return result;
}

export function cast<B, T extends B>(value: B): asserts value is T {
	// noop
}

export function sha1(data: crypto.BinaryLike): string {
	return crypto.createHash('sha1').update(data).digest('hex');
}

export function truncate(str: string, limit = 100) {
	return str.length > limit ? `${str.slice(0, limit - 3)}...` : str;
}

export function isMethod(methods: string[]) {
	return function (request: Request, response: Response, next: NextFunction) {
		if (!methods.includes(request.method)) {
			response.status(405).end();
			return;
		}
		next();
	}
}

export function isJson(request: Request, response: Response, next: NextFunction) {
	if (!is(request, 'json')) {
		response.status(400).end();
		return;
	}
	next();
}

export function isFormData(request: Request, response: Response, next: NextFunction) {
	if (!is(request, ['urlencoded', 'multipart'])) {
		response.status(400).end();
		return;
	}
	next();
}
