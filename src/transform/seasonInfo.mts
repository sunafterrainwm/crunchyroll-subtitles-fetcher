import assert from 'node:assert';

import { Type, type Static } from '@sinclair/typebox';
import { TypeCompiler } from '@sinclair/typebox/compiler';
import { LRUCache } from 'lru-cache';

import { PathFactory } from '../files.mjs';
import { JSONFile } from '../json.mjs';
import type { ObjectId } from '../lib/crunchyroll-api/index.mjs';
import { isValidCrunchyrollObjectId } from '../lib/crunchyroll-api/index.mjs';
import { expandValueErrorIterator } from '../utils.mjs';
import { HTTPError, HTTPStatus } from '../wrapApi.mjs';

export const TFixRule = Type.TemplateLiteral([
	Type.String(),
	Type.Literal('='),
	Type.String(),
]);

export const SeasonInfo = Type.Object({
	name: Type.String(),
	filename: Type.Optional(Type.String()),
	tags: Type.Optional(Type.Array(Type.String())),
	category: Type.Union([Type.Literal('jp'), Type.Literal('cn'), Type.Literal('old')]),
	isChineseLicensee: Type.Optional(Type.Boolean()),
	hansFix: Type.Optional(Type.Array(TFixRule)),
	hantFix: Type.Optional(Type.Array(TFixRule)),
	forceCovertHans: Type.Optional(Type.Boolean()),
	forceCovertHant: Type.Optional(Type.Boolean()),
}, {
	additionalProperties: false,
});
export type SeasonInfo = Static<typeof SeasonInfo>;
export const SeasonInfoCompiler = TypeCompiler.Compile(SeasonInfo);

const seasonInfoCache = new LRUCache<ObjectId, SeasonInfo | false>({
	max: 200,
	ttl: 2 * 86_400 * 1000,
});

export const kValidSeasonInfo = Symbol('seasonInfo.ValidSeasonInfo');

export async function getSeasonInfo(seasonId: ObjectId): Promise<false | SeasonInfo> {
	if (!isValidCrunchyrollObjectId(seasonId)) {
		throw new Error('Internal Error.');
	}

	const json = JSONFile.fromFile<SeasonInfo>(PathFactory.seasonInfo(seasonId), { allowNormalFile: true });
	return await json.readJsonAsync() ?? false;
}

export function forceRecheckSeasonInfoExists(seasonId: ObjectId) {
	if (!isValidCrunchyrollObjectId(seasonId)) {
		throw new Error('Internal Error.');
	}

	JSONFile.fromFile<SeasonInfo>(PathFactory.seasonInfo(seasonId)).refreshIfMissing();
}

export async function writeSeasonInfo(
	seasonId: ObjectId,
	info: SeasonInfo,
	forceOverride = false
): Promise<{ info: SeasonInfo, previousInfo?: SeasonInfo, isOverride?: true; }> {
	assert(isValidCrunchyrollObjectId(seasonId));

	if (kValidSeasonInfo in info ? false : !SeasonInfoCompiler.Check(info)) {
		const errors = SeasonInfoCompiler.Errors(info);
		throw new HTTPError({
			status: HTTPStatus.UnprocessableContent,
			code: 'ERR_SCHEMA_MISMATCH',
			message: 'Invalid seasonInfo schema.',
			detail: expandValueErrorIterator(errors),
			options: {
				cause: new AggregateError(errors, 'Invalid seasonInfo schema.'),
			},
		});
	}

	let isOverride: undefined | true;
	const previousInfo = await getSeasonInfo(seasonId);
	if (previousInfo) {
		if (!forceOverride) {
			throw new HTTPError({
				status: HTTPStatus.BadGateway,
				code: 'ERR_ALREADY_EXISTS',
				message: `seasonInfo for season "${seasonId}" already exists.`,
			});
		}
		isOverride = true;
	}

	try {
		await JSONFile.fromFile<SeasonInfo>(PathFactory.seasonInfo(seasonId), { writeMode: true }).writeJsonAsync(info);
		seasonInfoCache.set(seasonId, info);
		return { info, previousInfo: previousInfo || undefined, isOverride };
	} catch (error) {
		throw HTTPError.makeServerError(
			`Fail to write seasonInfo for season "${seasonId}": ${String(error)}`,
			{ cause: error }
		);
	}
}

export async function deleteSeasonInfo(seasonId: ObjectId): Promise<void> {
	assert(isValidCrunchyrollObjectId(seasonId));

	const previousInfo = await getSeasonInfo(seasonId);
	if (!previousInfo) {
		throw new HTTPError({
			status: HTTPStatus.NotFound,
			code: 'ERR_TARGET_NOT_EXISTS',
			message: `seasonInfo for the season "${seasonId}" to be patched does not exist.`,
		});
	}

	try {
		await JSONFile.fromFile<SeasonInfo>(PathFactory.seasonInfo(seasonId)).rmAsync(true);
		seasonInfoCache.delete(seasonId);
	} catch (error) {
		throw HTTPError.makeServerError(
			`Fail to delete seasonInfo for season "${seasonId}": ${String(error)}`,
			{ cause: error }
		);
	}
}
