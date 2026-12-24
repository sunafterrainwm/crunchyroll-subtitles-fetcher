import { LRUCache } from 'lru-cache';

import { NameMapUpstream } from '../environment.mjs';
import { retryRequest } from '../network.mjs';

function mayAddSpace(input: string) {
	// eslint-disable-next-line no-control-regex
	return !input || /[^\u0000-\u007F\p{L}\p{N}]/u.test(input.slice(-1)) ? '' : ' ';
}

interface NameMatchMissingResult {
	ok: false;
	name: null;
}
interface NameMatchSuccessResult {
	ok: true;
	name: string;
}

function seasonNumberToChinese(seasonNumber: string) {
	switch (seasonNumber) {
		case '1':
			return '一';
		case '2':
			return '二';
		case '3':
			return '三';
		case '4':
			return '四';
		case '5':
			return '五';
		case '6':
			return '六';
		case '7':
			return '七';
		case '8':
			return '八';
		case '9':
			return '九';
		default:
			return seasonNumber;
	}
}

export function escapeNameMapKey(input: string): string {
	return input.replaceAll(/[^\p{L}\p{N}_]/gu, '').toUpperCase();
}

export function killSeasonEpisodeRange(seasonName: string) {
	// e.g. One Piece: Egghead Island (1089-Current)
	const rangeMatch = seasonName.match(
		// eslint-disable-next-line security/detect-unsafe-regex
		/^(?<seasonName>.+)\s*\((?<range>(?:\d+-)?(?:\d{2,}|Current))\)$/
	);
	if (rangeMatch) {
		return rangeMatch[1].trim();
	}

	return seasonName;
}

const nameMatchCache = new LRUCache<string, string | false>({
	max: 50,
	ttl: 600 * 1000, // 10 min
});

async function matchTranslateName(englishName: string) {
	if (nameMatchCache.has(englishName)) {
		return nameMatchCache.get(englishName)!;
	}

	const remoteData = await retryRequest(
		new URL(
			NameMapUpstream +
			'?' +
			// eslint-disable-next-line @typescript-eslint/restrict-plus-operands
			new URLSearchParams({
				title: englishName,
			})
		)
	);

	const result = (await remoteData.json()) as
		| NameMatchSuccessResult
		| NameMatchMissingResult;

	if (result.ok) {
		nameMatchCache.set(englishName, result.name);
		return result.name;
	}

	nameMatchCache.set(englishName, false);
	return false;
}

export {
	matchTranslateName as matchSeriesTitle,
};

export async function matchSeasonTitle(
	seasonTitle: string,
	seriesTitle: string
): Promise<string | false> {
	if (seasonTitle === seriesTitle) {
		return matchTranslateName(seriesTitle);
	}

	seasonTitle = killSeasonEpisodeRange(seasonTitle);
	const rawMatch = await matchTranslateName(seasonTitle);
	if (rawMatch) {
		return rawMatch;
	}
	if (!seasonTitle.startsWith(`${seriesTitle} `)) {
		return false;
	}

	const seriesTranslateTitle = await matchTranslateName(seriesTitle);
	if (!seriesTranslateTitle) {
		return false;
	}

	function buildSeason(seasonNumber: string) {
		return [
			seriesTranslateTitle,
			' 第',
			seasonNumberToChinese(seasonNumber),
			'季',
		].join('');
	}

	let maybeSeason = seasonTitle.slice(seriesTitle.length).trim();
	// ex. Theatre of Darkness: Yamishibai 13
	if (/^\d+$|^[IVXLCDM]+$/i.test(maybeSeason)) {
		return [
			seriesTranslateTitle,
			mayAddSpace(seriesTranslateTitle),
			maybeSeason,
		].join('');
	}

	if (
		maybeSeason.at(0) === '(' &&
		maybeSeason.at(-1) === ')'
	) {
		// 去除兩側的括號
		maybeSeason = maybeSeason.slice(1, -1).trim();
	}

	// e.g. Re:ZERO -Starting Life in Another World- Season 3
	// e.g. One-Punch Man (Season 2)
	let m = /^(?:Season|S)\s*(\d+)$/i.exec(maybeSeason);
	if (m) {
		return buildSeason(m[1]);
	}
	// e.g. THE iDOLM@Ster SHINY COLORS 2nd Season
	// e.g. Arifureta: From Commonplace to World's Strongest (3rd Season)
	m = /^(\d+)(?:st|nd|rd|th) Season$/i.exec(maybeSeason);
	if (m) {
		return buildSeason(m[1]);
	}
	return false;
}
