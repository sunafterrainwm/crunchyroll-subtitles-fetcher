import { NotFoundError } from '../error.mjs';
import type { QueryMovies } from './base.mjs';
import { BaseApiMethods } from './base.mjs';
import type { ObjectId } from '../objectId.mjs';
import { Movie } from '../structs/movie.mjs';
import { MovieListing } from '../structs/movieListing.mjs';
import { QueryResult } from '../structs/query.mjs';

export abstract class MovieMethods extends BaseApiMethods {
	public async getMovieListing(
		movieListingId: ObjectId,
		locale?: string,
		signal?: AbortSignal
	): Promise<MovieListing> {
		this._assertIsClient();

		const result = QueryResult.unpackResult(
			await this.session.requestCmsApi(
				`/movie_listings/${movieListingId}`,
				{
					params: {
						locale: locale || this._locale,
					},
					signal,
				}
			)
		);

		if (result) {
			const movieListing = new MovieListing(result, this);
			(this as this)._cache?.set(movieListing.id, movieListing.makeCache());
			return movieListing;
		}

		throw new NotFoundError(`movieListing:${movieListingId}`);
	}

	public async getMoviesByMovieListingId(
		movieListingIdId: ObjectId,
		preferredAudioLanguage?: string,
		locale?: string,
		signal?: AbortSignal
	): Promise<QueryMovies> {
		this._assertIsClient();

		const result = QueryResult.fromSpecifiedType(
			await this.session.requestCmsApi(
				`/movie_listings/${movieListingIdId}/movies`,
				{
					params: {
						locale: locale || this._locale,
						preferred_audio_language: preferredAudioLanguage || this._preferredAudioLanguage,
					},
					signal,
				}
			),
			Movie,
			this
		);
		if (result.total) {
			for (const movie of result) {
				(this as this)._cache?.set(movie.id, movie.makeCache());
			}
		}
		return result;
	}
}
