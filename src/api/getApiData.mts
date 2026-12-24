import type { RequestHandler } from 'express-serve-static-core';

import { apiClient } from '../apiClient.mjs';
import { NotFoundError } from '../lib/crunchyroll-api/error.mjs';
import type { Episode, QueryEpisodes, QuerySeasons, Season, Series } from '../lib/crunchyroll-api/index.mjs';
import { assertValidCrunchyrollObjectId } from '../utils.mjs';
import { wrapApi, assertMethodMatch, HTTPError, HTTPStatus, HTTPSuccess } from '../wrapApi.mjs';

type SeriesParameters = { seriesId: string; };
/**
 * Handle the request for series.
 * Route: GET /get/series/:seriesId
 */
export const seriesHandler: RequestHandler<SeriesParameters> = wrapApi<SeriesParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['GET'], request);

		const { seriesId } = request.params;
		assertValidCrunchyrollObjectId(seriesId);

		let series: Series;
		try {
			series = await apiClient.getSeries(seriesId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SERIES_NOT_FOUND',
					message: `Series "${seriesId}" not found.`,
				});
			}
			throw error;
		}

		return new HTTPSuccess(series.toJSON());
	}
);

/**
 * Handle the request for series.
 * Route: GET /get/series/:seriesId/seasons
 */
export const seriesSeasonsHandler: RequestHandler<SeriesParameters> = wrapApi<SeriesParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['GET'], request);

		const { seriesId } = request.params;
		assertValidCrunchyrollObjectId(seriesId);

		let seasons: QuerySeasons;
		try {
			seasons = await apiClient.getSeasonsBySeriesId(seriesId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SERIES_NOT_FOUND',
					message: `Series "${seriesId}" not found.`,
				});
			}
			throw error;
		}

		return new HTTPSuccess(seasons.toJSON());
	}
);

type SeasonParameters = { seasonId: string; };
/**
 * Handle the request for season.
 * Route: GET /get/season/:seasonId
 */
export const seasonHandler: RequestHandler<SeasonParameters> = wrapApi<SeasonParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['GET'], request);

		const { seasonId } = request.params;
		assertValidCrunchyrollObjectId(seasonId);

		let season: Season;
		try {
			season = await apiClient.getSeason(seasonId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SEASON_NOT_FOUND',
					message: `Season "${seasonId}" not found.`,
				});
			}
			throw error;
		}

		return new HTTPSuccess(season.toJSON());
	}
);

/**
 * Handle the request for season.
 * Route: GET /get/season/:seasonId
 */
export const seasonEpisodesHandler: RequestHandler<SeasonParameters> = wrapApi<SeasonParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['GET'], request);

		const { seasonId } = request.params;
		assertValidCrunchyrollObjectId(seasonId);

		let episodes: QueryEpisodes;
		try {
			episodes = await apiClient.getEpisodesBySeasonId(seasonId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_SEASON_NOT_FOUND',
					message: `Season "${seasonId}" not found.`,
				});
			}
			throw error;
		}

		return new HTTPSuccess(episodes.toJSON());
	}
);

type EpisodeParameters = { episodeId: string; };
/**
 * Handle the request for episode.
 * Route: GET /get/episode/:episodeId
 */
export const episodeHandler: RequestHandler<EpisodeParameters> = wrapApi<EpisodeParameters>(
	async (loggingFlow, request) => {
		assertMethodMatch(['GET'], request);

		const { episodeId } = request.params;
		assertValidCrunchyrollObjectId(episodeId);

		let episode: Episode;
		try {
			episode = await apiClient.getEpisode(episodeId);
		} catch (error) {
			if (error instanceof NotFoundError) {
				throw new HTTPError({
					status: HTTPStatus.NotFound,
					code: 'ERR_EPISODE_NOT_FOUND',
					message: `Episode "${episodeId}" not found.`,
				});
			}
			throw error;
		}

		return new HTTPSuccess(episode.toJSON());
	}
);
