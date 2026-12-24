import { scheduler } from 'node:timers/promises';

import type { RequestHandler } from 'express';

import { apiClient } from '../apiClient.mjs';
import { downloadSubtitles, getMatchLanguages, isEpisodeAbleToFetch, loadEpisodeInfoFromFile, saveEpisodeInfoToFile } from '../download/episodeSubtitles.mjs';
import type { Episode, QueryEpisodes, QuerySeasons } from '../lib/crunchyroll-api/index.mjs';
import { NotFoundError } from '../lib/crunchyroll-api/index.mjs';
import type { ILoggingFlow } from '../logging/loggingFlow.mjs';
import { uploadSubtitlesAss, uploadSubtitlesSrt } from '../upload/uploadSubtitles.mjs';
import { assertValidCrunchyrollObjectId } from '../utils.mjs';
import { assertMethodMatch, wrapApi, HTTPError, HTTPSuccess, HTTPStatus } from '../wrapApi.mjs';

const enum FetchResult {
	Error = -1,
	None = 0,
	HasSubtitles = 1,
	HasNewSubtitles = 2,
}

/**
 * Fetch new episode subtitles per episode.
 *
 * @param {ILoggingFlow} loggingFlow
 * @param {Episode} episode
 * @param {AbortSignal} [signal]
 * @return {Promise<number>}
 */
async function fetchNewEpisodeSubtitles(
	loggingFlow: ILoggingFlow,
	episode: Episode,
	signal?: AbortSignal
): Promise<FetchResult> {
	const languages = getMatchLanguages(episode);
	let result: FetchResult = FetchResult.None;
	if (languages.length > 0 && isEpisodeAbleToFetch(episode, loggingFlow)) {
		result = FetchResult.HasSubtitles;
		try {
			const languagesToDownload = await downloadSubtitles(episode, languages);
			if (languagesToDownload.length > 0) {
				loggingFlow.appendLog('info', `Fetching subtitles of episode "${episode.id}"...`);
				await saveEpisodeInfoToFile(episode);
				await uploadSubtitlesAss(loggingFlow, episode, languagesToDownload, signal);
				result = FetchResult.HasNewSubtitles;
			}

			await uploadSubtitlesSrt(loggingFlow, episode, false, signal);
		} catch (error) {
			loggingFlow.appendLog('error', `Failed to completion fetch subtitles of episode "${episode.id}".`, [error]);
			result = FetchResult.Error;
		}
		await scheduler.wait(2000);
	}
	return result;
}

type SeriesParameters = { seriesId: string; };
/**
 * Handle the request for series.
 * Route: POST /fetch/series/:seriesId
 */
export const seriesHandler: RequestHandler<SeriesParameters> = wrapApi<SeriesParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['POST'], request);

		const { seriesId } = request.params;
		// const nonTimelySubtitles = 'non-timely-subtitles' in request.query;
		assertValidCrunchyrollObjectId(seriesId);

		loggingFlow.appendLog('info', 'Start to download series', [`seriesId=${seriesId}`]);

		let seasons: QuerySeasons;
		try {
			seasons = await apiClient.getSeasonsBySeriesId(seriesId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				loggingFlow.appendLog('warn', 'Series not found.', [`seriesId=${seriesId}`]);
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SERIES_NOT_FOUND',
					message: `Series "${seriesId}" not found.`,
				});
			} else {
				loggingFlow.appendLog('error', 'Fail to fetch series.', [`seriesId=${seriesId}`, `error=${String(error)}`]);
				throw error;
			}
		}

		if (!seasons.total) {
			loggingFlow.appendLog('warn', 'None of episode available.', [`seriesId=${seriesId}`]);
			throw new HTTPError({
				status: HTTPStatus.UnprocessableContent,
				code: 'ERR_SERIES_NOT_AVAILABLE',
				message: `None of season available in series "${seriesId}".`,
			});
		}

		const results: FetchResult[] = [];
		for (const season of seasons) {
			for (const episode of await season.getEpisodes()) {
				results.push(await fetchNewEpisodeSubtitles(loggingFlow, episode));
			}
		}

		if (results.includes(FetchResult.Error)) {
			throw new HTTPError({
				status: HTTPStatus.InternalServerError,
				code: 'ERR_SOMETHING_MIGHT_ERROR',
				message: 'Please DO NOT retry unless you know what you are doing.',
			});
		} else if (
			!results.some(v => v >= FetchResult.HasNewSubtitles) &&
			(results.at(-1) || 0) < FetchResult.HasSubtitles
		) {
			loggingFlow.appendLog('warn', 'None of episode have new Chinese subtitle.', [`seriesId=${seriesId}`]);
			throw new HTTPError({
				status: HTTPStatus.BadRequest,
				code: 'ERR_NO_NEW_EPISODE',
				message: 'None of episode have new Chinese subtitle.',
			});
		}

		loggingFlow.appendLog('info', 'Finished.', [`seriesId=${seriesId}`]);
		return new HTTPSuccess();
	}
);

type SeasonParameters = { seasonId: string; };
/**
 * Handle the request for season.
 * Route: POST /fetch/season/:seasonId
 */
export const seasonHandler: RequestHandler<SeasonParameters> = wrapApi<SeasonParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['POST'], request);

		const { seasonId } = request.params;
		assertValidCrunchyrollObjectId(seasonId);

		loggingFlow.appendLog('info', 'Start to download season', [`seasonId=${seasonId}`]);

		let episodes: QueryEpisodes;
		try {
			episodes = await apiClient.getEpisodesBySeasonId(seasonId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				loggingFlow.appendLog('warn', 'Season not found.', [`seasonId=${seasonId}`]);
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SEASON_NOT_FOUND',
					message: `Season "${seasonId}" not found.`,
				});
			} else {
				loggingFlow.appendLog('error', 'Fail to fetch season.', [`seasonId=${seasonId}`, `error=${String(error)}`]);
				throw error;
			}
		}

		if (!episodes.total) {
			loggingFlow.appendLog('warn', 'None of episode available.', [`seasonId=${seasonId}`]);
			throw new HTTPError({
				status: HTTPStatus.UnprocessableContent,
				code: 'ERR_SEASON_NOT_AVAILABLE',
				message: `None of episode available in season "${seasonId}".`,
			});
		}

		const results: FetchResult[] = [];
		for (const episode of episodes.items) {
			results.push(await fetchNewEpisodeSubtitles(loggingFlow, episode));
		}

		if (results.includes(FetchResult.Error)) {
			throw new HTTPError({
				status: HTTPStatus.InternalServerError,
				code: 'ERR_SOMETHING_MIGHT_ERROR',
				message: 'Please DO NOT retry unless you know what you are doing.',
			});
		} else if (
			!results.some(v => v >= FetchResult.HasNewSubtitles) &&
			(results.at(-1) || 0) < FetchResult.HasSubtitles
		) {
			loggingFlow.appendLog('warn', 'None of episode have new Chinese subtitle.', [`seasonId=${seasonId}`]);
			throw new HTTPError({
				status: HTTPStatus.BadRequest,
				code: 'ERR_NO_NEW_EPISODE',
				message: 'None of episode have new Chinese subtitle.',
			});
		}

		loggingFlow.appendLog('info', 'Finished.', [`seasonId=${seasonId}`]);
		return new HTTPSuccess();
	}
);

type EpisodeParameters = { episodeId: string; };
/**
 * Handle the request for episode.
 * Route: POST /fetch/episode/:episodeId
 */
export const episodeHandler: RequestHandler<EpisodeParameters> = wrapApi<EpisodeParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['POST'], request);

		const { episodeId } = request.params;
		assertValidCrunchyrollObjectId(episodeId);

		loggingFlow.appendLog('info', 'Start to download episode', [`episodeId=${episodeId}`]);

		let episode: Episode | undefined;

		try {
			episode = await apiClient.getEpisode(episodeId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				loggingFlow.appendLog('warn', 'Episode not found.', [`episodeId=${episodeId}`]);
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_EPISODE_NOT_FOUND',
					message: `Episode "${episodeId}" not found.`,
				});
			} else {
				loggingFlow.appendLog('error', 'Fail to fetch episode.', [`episodeId=${episodeId}`, `error=${String(error)}`]);
				throw error;
			}
		}

		if (!episode) {
			loggingFlow.appendLog('warn', 'Episode unavailable.', [`episodeId=${episodeId}`]);
			throw new HTTPError({
				status: HTTPStatus.UnprocessableContent,
				code: 'ERR_EPISODE_NOT_AVAILABLE',
				message: `Episode "${episodeId}" unavailable.`,
			});
		}

		const resp = await fetchNewEpisodeSubtitles(loggingFlow, episode);
		if (resp === FetchResult.Error) {
			throw new HTTPError({
				status: HTTPStatus.InternalServerError,
				code: 'ERR_SOMETHING_MIGHT_ERROR',
				message: 'Please DO NOT retry unless you know what you are doing.',
			});
		} else if (!resp) {
			loggingFlow.appendLog('warn', 'Episode doesn\'t have Chinese subtitles.', [`episodeId=${episodeId}`]);
			throw new HTTPError({
				status: HTTPStatus.BadRequest,
				code: 'ERR_NO_ZH_EPISODE',
				message: 'Episode doesn\'t have Chinese subtitles.',
			});
		}

		loggingFlow.appendLog('info', 'Finished.', [`episodeId=${episodeId}`]);
		return new HTTPSuccess();
	}
);

type ForceReuploadEpisodeParameters = { episodeId: string; };
/**
 * Force reupload
 * Route: POST /reupload/episode/:episodeId
 */
// eslint-disable-next-line @stylistic/max-len
export const forceReuploadEpisodeHandler: RequestHandler<ForceReuploadEpisodeParameters> = wrapApi<ForceReuploadEpisodeParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['POST'], request);

		const { episodeId } = request.params;
		assertValidCrunchyrollObjectId(episodeId);

		const episode = await loadEpisodeInfoFromFile(episodeId);
		if (!episode) {
			throw new HTTPError({
				status: HTTPStatus.NotFound,
				code: 'ERR_EPISODE_NOT_DOWNLOADED_YET',
				message: `Episode "${episodeId}" has not been downloaded yet, so a forced reupload cannot be triggered.`,
			});
		}

		loggingFlow.appendLog('info', 'Force reupload episode.', [`episodeId=${episodeId}`]);

		await uploadSubtitlesSrt(loggingFlow, episode, true);

		loggingFlow.appendLog('info', 'Finished.', [`episodeId=${episodeId}`]);
		return new HTTPSuccess();
	}
);
