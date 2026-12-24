import type { LRUCache } from 'lru-cache';

import type { Client } from '../client.mjs';
import { NotImplementedError } from '../error.mjs';
import type { Locale } from '../locales.mjs';
import type { ObjectId } from '../objectId.mjs';
import type { Session } from '../session.mjs';
import type { Episode, EpisodeCache, IEpisode } from '../structs/episode.mjs';
import type { IMovie, Movie, MovieCache } from '../structs/movie.mjs';
import type { MovieListingCache } from '../structs/movieListing.mjs';
import type { QueryResult } from '../structs/query.mjs';
import type { ISeason, Season, SeasonCache } from '../structs/season.mjs';
import type { SeriesCache } from '../structs/series.mjs';

export type AnyCacheObject = SeriesCache | SeasonCache | EpisodeCache | MovieListingCache | MovieCache;
export type QuerySeasons = QueryResult<ISeason, Season>;
export type QueryEpisodes = QueryResult<IEpisode, Episode>;
export type QueryMovies = QueryResult<IMovie, Movie>;

export interface IApiOptions {
	signal?: AbortSignal;
}

export interface IWithLocaleApiOptions extends IApiOptions {
	locale?: Locale | Lowercase<Locale>;
}

export abstract class BaseApiMethods {
	protected _test = 0;

	public constructor() {
		throw new NotImplementedError();
	}

	public readonly abstract session: Session;
	/** @internal */
	public readonly abstract _preferredAudioLanguage: string;
	/** @internal */
	public readonly abstract _locale: string;
	protected abstract _cache?: LRUCache<ObjectId, AnyCacheObject>;

	/** @internal */
	public readonly abstract _errorCallback: (error: unknown) => void;

	/**
	 * Override by Client to assert this is fully client.
	 *
	 * @internal
	 */
	protected readonly _isFullyClient: boolean = false;

	protected _assertIsClient(): asserts this is (this & Client) {
		if (!this._isFullyClient) {
			throw new NotImplementedError();
		}
	}
}
