import assert from 'node:assert';

import { Type, type Static } from '@sinclair/typebox';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import type { RequestHandler } from 'express-serve-static-core';

import type { ObjectId } from '../lib/crunchyroll-api/index.mjs';
import { isValidCrunchyrollObjectId } from '../lib/crunchyroll-api/index.mjs';
import type { SeasonInfo } from '../transform/seasonInfo.mjs';
import { deleteSeasonInfo, getSeasonInfo, kValidSeasonInfo, TFixRule, writeSeasonInfo } from '../transform/seasonInfo.mjs';
import { assertValidCrunchyrollObjectId, expandValueErrorIterator } from '../utils.mjs';
import { wrapApi, HTTPError, HTTPSuccess, assertMethodMatch, HTTPStatus } from '../wrapApi.mjs';

const PatchSeasonInfo = Type.Object({
	name: Type.Optional(Type.String()),
	filename: Type.Optional(Type.Union([Type.String(), Type.Null()])),
	tags: Type.Optional(Type.Union([Type.Array(Type.String()), Type.Null()])),
	category: Type.Optional(Type.String()),
	isChineseLicensee: Type.Optional(Type.Union([Type.Boolean(), Type.Null()])),
	hansFix: Type.Optional(Type.Union([Type.Array(TFixRule), Type.Null()])),
	hantFix: Type.Optional(Type.Union([Type.Array(TFixRule), Type.Null()])),
	forceCovertHans: Type.Optional(Type.Union([Type.Boolean(), Type.Null()])),
	forceCovertHant: Type.Optional(Type.Union([Type.Boolean(), Type.Null()])),
}, {
	additionalProperties: false,
});
type PatchSeasonInfo = Static<typeof PatchSeasonInfo>;
const PatchSeasonInfoCompiler = TypeCompiler.Compile(PatchSeasonInfo);

type OmitUndefined<T> = {
	[P in keyof T]: T[P] extends undefined ? never : T[P];
};
function omitUndefined<T extends Record<string, unknown>>(object: T): OmitUndefined<T> {
	const result: Partial<T> = {};
	for (const key in object) {
		if (object[key] !== undefined) {
			result[key] = object[key];
		}
	}
	return result as OmitUndefined<T>;
}

async function patchSeasonInfo(
	seasonId: ObjectId,
	info: Partial<SeasonInfo>
): Promise<{ patchedInfo: SeasonInfo; }> {
	assert(isValidCrunchyrollObjectId(seasonId));

	if (!PatchSeasonInfoCompiler.Check(info)) {
		const errors = PatchSeasonInfoCompiler.Errors(info);
		throw new HTTPError({
			status: HTTPStatus.UnprocessableContent,
			code: 'ERR_SCHEMA_MISMATCH',
			message: 'Invalid seasonInfo patch schema.',
			detail: expandValueErrorIterator(errors),
			options: {
				cause: new AggregateError(errors, 'Invalid seasonInfo patch schema.'),
			},
		});
	}

	const previousInfo = await getSeasonInfo(seasonId);
	if (!previousInfo) {
		throw new HTTPError({
			status: HTTPStatus.NotFound,
			code: 'ERR_TARGET_NOT_EXISTS',
			message: `seasonInfo for the season "${seasonId}" to be patched does not exist.`,
		});
	}

	const result = {
		...previousInfo,
		...omitUndefined(info),
		[kValidSeasonInfo]: true,
	} satisfies SeasonInfo & { [kValidSeasonInfo]?: boolean; };

	// 清除掉 result 裡的 null
	for (const [key, value] of Object.entries(result)) {
		if (value === null) {
			// @ts-expect-error TS7053
			delete result[key];
		}
	}

	try {
		await writeSeasonInfo(seasonId, result, true);
	} catch (error) {
		if (error instanceof HTTPError) {
			throw error;
		}
		throw HTTPError.makeServerError(
			`Fail to patch seasonInfo for season "${seasonId}": ${String(error)}`,
			{ cause: error }
		);
	}

	return { patchedInfo: result };
}

type SeasonInfoParameters = { seasonId: string; };
/**
 * Handle the request for seasonInformation.
 *
 * Route: GET, PUT, PATCH, DELETE /seasonInfo/:seasonId.json
 */
export const seasonInfoHandler: RequestHandler<SeasonInfoParameters> = wrapApi<SeasonInfoParameters>(
	async (_loggingFlow, request) => {
		assertMethodMatch(['GET', 'PUT', 'PATCH', 'DELETE'], request);

		const { seasonId } = request.params;
		assertValidCrunchyrollObjectId(seasonId);

		switch (request.method.toUpperCase()) {
			case 'GET': {
				// 註：回傳值是合併後的 SeasonInfo

				const info = await getSeasonInfo(seasonId);
				if (!info) {
					throw new HTTPError({
						status: HTTPStatus.NotFound,
						code: 'ERR_INFO_NOT_FOUND',
						message: 'seasonInfo not found.',
					});
				}
				return new HTTPSuccess(info);
			}
			case 'PUT': {
				// 註：回傳值是 { isOverride?: true; }

				// 在 writeSeasonInfo 會斷言，所以這裡是 any 沒有任何問題
				// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
				const seasonInfo = request.body;
				const forceOverride = request.query.forceOverride === 'true';
				try {
					// 在 writeSeasonInfo 會斷言，所以這裡是 any 沒有任何問題
					// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
					return new HTTPSuccess(await writeSeasonInfo(seasonId, seasonInfo, forceOverride));
				} catch (error) {
					if (error instanceof HTTPError) {
						throw error; // rethrow
					} else {
						console.error('Error when saving seasonInfo:', error);
						throw HTTPError.makeServerError(String(error), { cause: error });
					}
				}
			}
			case 'PATCH': {
				// 註：回傳值是合併後的 SeasonInfo

				// 在 patchSeasonInfo 會斷言，所以這裡是 any 沒有任何問題
				// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
				const seasonInfo = request.body;
				try {
					// 在 patchSeasonInfo 會斷言，所以這裡是 any 沒有任何問題
					// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
					return new HTTPSuccess(await patchSeasonInfo(seasonId, seasonInfo));
				} catch (error) {
					if (error instanceof HTTPError) {
						throw error; // rethrow
					} else {
						console.error('Error when patching seasonInfo:', error);
						throw HTTPError.makeServerError(String(error), { cause: error });
					}
				}
			}
			case 'DELETE':
				// 註：沒有回傳值
				try {
					await deleteSeasonInfo(seasonId);
					return new HTTPSuccess();
				} catch (error) {
					if (error instanceof HTTPError) {
						throw error; // rethrow
					} else {
						console.error('Error when deleting seasonInfo:', error);
						throw HTTPError.makeServerError(String(error), { cause: error });
					}
				}
			default:
				break;
		}

		throw HTTPError.makeServerError();
	}
);
