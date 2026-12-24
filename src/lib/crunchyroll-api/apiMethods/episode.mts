import { NotFoundError } from '../error.mjs';
import { objectIdJoin, type ObjectId } from '../objectId.mjs';
import type { IWithLocaleApiOptions, QueryEpisodes, QuerySeasons } from './base.mjs';
import { BaseApiMethods } from './base.mjs';
import { Episode } from '../structs/episode.mjs';
import { QueryResult } from '../structs/query.mjs';
import { Season } from '../structs/season.mjs';
import { Series } from '../structs/series.mjs';
import type { ISeries } from '../structs/series.mjs';

export interface ISeasonsBySeriesOptions extends IWithLocaleApiOptions {
	preferredAudioLanguage?: string;
}

export abstract class EpisodeMethods extends BaseApiMethods {
	public async getSeriesList(
		seriesIds: ObjectId[],
		{ locale, signal }: IWithLocaleApiOptions = {}
	): Promise<QueryResult<ISeries, Series>> {
		this._assertIsClient();

		const result = QueryResult.fromSpecifiedType(
			await this.session.requestCmsApi(
				`/series/${objectIdJoin(seriesIds)}`,
				{
					params: {
						locale: locale || this._locale,
					},
					signal,
				}
			),
			Series,
			this
		);
		for (const item of result) {
			(this as this)._cache?.set(item.id, item.makeCache());
		}

		return result;
	}

	public async getSeries(
		seriesId: ObjectId,
		{ locale, signal }: IWithLocaleApiOptions = {}
	): Promise<Series> {
		this._assertIsClient();

		const result = QueryResult.unpackResult(
			await this.session.requestCmsApi(
				`/series/${seriesId}`,
				{
					params: {
						locale: locale || this._locale,
					},
					signal,
				}
			)
		);

		if (result) {
			const series = new Series(result, this);
			(this as this)._cache?.set(series.id, series.makeCache());
			return series;
		}
		throw new NotFoundError(`series:${seriesId}`);
	}

	public async getSeasonsBySeriesId(
		seriesId: ObjectId,
		{ preferredAudioLanguage, locale, signal }: ISeasonsBySeriesOptions = {}
	): Promise<QuerySeasons> {
		this._assertIsClient();

		const result = QueryResult.fromSpecifiedType(
			await this.session.requestCmsApi(
				`/series/${seriesId}/seasons`,
				{
					params: {
						locale: locale || this._locale,
						preferred_audio_language: preferredAudioLanguage || this._preferredAudioLanguage,
					},
					signal,
				}
			),
			Season,
			this
		);
		if (result.total) {
			for (const season of result) {
				(this as this)._cache?.set(season.id, season.makeCache());
			}
		}
		return result;
	}

	public async getSeason(
		seasonId: ObjectId,
		{ locale, signal }: IWithLocaleApiOptions = {}
	): Promise<Season> {
		this._assertIsClient();

		const cachedSeason = (this as this)._cache?.get(seasonId);
		if (cachedSeason) {
			if (cachedSeason.type !== Season) {
				throw new NotFoundError(`season:${seasonId}`);
			}
			return cachedSeason.clone() as Season;
		}
		const result = QueryResult.unpackResult(
			await this.session.requestCmsApi(
				`/seasons/${seasonId}`,
				{
					params: {
						locale: locale || this._locale,
					},
					signal,
				}
			)
		);
		if (result) {
			const season = new Season(result, this);
			(this as this)._cache?.set(seasonId, season.makeCache());
			return season;
		}
		throw new NotFoundError(`season:${seasonId}`);
	}

	public async getEpisodesBySeasonId(
		seasonId: ObjectId,
		{ locale, signal }: IWithLocaleApiOptions = {}
	): Promise<QueryEpisodes> {
		this._assertIsClient();

		const result = QueryResult.fromSpecifiedType(
			await this.session.requestCmsApi(
				`/seasons/${seasonId}/episodes`,
				{
					signal,
					params: {
						locale: locale || this._locale,
					},
				}
			),
			Episode,
			this
		);
		if (result.total) {
			for (const episode of result) {
				(this as this)._cache?.set(episode.id, episode.makeCache());
			}
		}
		return result;
	}

	public async getEpisode(
		episodeId: ObjectId,
		{ locale, signal }: IWithLocaleApiOptions = {}
	): Promise<Episode> {
		this._assertIsClient();

		const cachedSeason = (this as this)._cache?.get(episodeId);
		if (cachedSeason) {
			if (cachedSeason.type !== Episode) {
				throw new NotFoundError(`episode:${episodeId}`);
			}
			return cachedSeason.clone() as Episode;
		}
		const result = QueryResult.unpackResult(
			await this.session.requestCmsApi(
				`/episodes/${episodeId}`,
				{
					params: {
						locale: locale || this._locale,
					},
					signal,
				}
			)
		);
		if (result) {
			const episode = new Episode(result, this);
			(this as this)._cache?.set(episodeId, episode.makeCache());
			return episode;
		}
		throw new NotFoundError(`episode:${episodeId}`);
	}

}
