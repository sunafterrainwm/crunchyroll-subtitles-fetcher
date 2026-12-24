import type { Client } from '../client.mjs';
import type { ObjectId, ObjectIdOrList } from '../objectId.mjs';
import { CacheValue } from './cacheValue.mjs';
import { Content } from './content.mjs';
import type { ContentType } from '../constants.mjs';
import type { CmsPrefix } from './cms.mjs';
import type { Images } from './images.mjs';
import type { IAvailability, ICommonData, IIndependent, IMatureMetadata, IObject, IWithAdBreaks } from './object.mjs';
import type { IQueryResult } from './query.mjs';
import type { SeriesRank } from './rank.mjs';

export interface IMovieMetadata extends IMatureMetadata, IWithAdBreaks, IAvailability {
	closed_captions_available: boolean;
	duration_ms: number;
	is_dubbed: boolean;
	is_premium_only: boolean;
	is_subbed: boolean;
}

export type IMovieIndependent = IIndependent<
	IMovieMetadata,
	{
		media_type: 'movie';
		listing_id: ObjectId;
		audio_locale: string;
	}
>;

export type IMovieObject = IObject<
	ContentType.Movie,
	IMovieMetadata & {
		SeriesGUID: string;

		movie_listing_id: ObjectId;
		movie_listing_slug_title: string;
		movie_listing_title: string;
	},
	SeriesRank
>;

export type IMovie = ICommonData & IMovieMetadata & {
	audio_locale?: string;

	listing_id?: ObjectId;
	movie_listing_id?: ObjectId;
	movie_listing_slug_title?: string;
	movie_listing_title?: string;
} & ({
	listing_id: ObjectId;
} | {
	movie_listing_id: ObjectId;
});

export class MovieInfo extends Content {
	public id: ObjectId;
	public images: Images;

	public constructor(public raw: IMovie) {
		super();

		this.id = raw.id;
		this.images = raw.images;
	}
}

export type MovieCache = CacheValue<IMovie, Movie, typeof Movie>;

export class Movie extends MovieInfo {
	public constructor(raw: IMovie, protected client: Client) {
		super(raw);
	}

	public makeCache(): MovieCache {
		return new CacheValue(this.client, Movie, this.raw);
	}

	public getMovies(
		preferredAudioLanguage?: string,
		locale?: string,
		signal?: AbortSignal
	) {
		// @ts-expect-error TS2339
		// eslint-disable-next-line @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-call
		return this.client.getMoviesByMovieListingId(
			this.id,
			preferredAudioLanguage,
			locale,
			signal
		);
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `${CmsPrefix}/movie_listings/${ObjectIdOrList}/movies`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IMovieIndependent>>;
		};
		[key: `${CmsPrefix}/movies/${ObjectIdOrList}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IMovieIndependent>>;
		};
	}
}
