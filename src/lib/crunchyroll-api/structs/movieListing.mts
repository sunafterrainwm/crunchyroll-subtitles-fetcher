import type { Client } from '../client.mjs';
import type { ObjectId, ObjectIdOrList } from '../objectId.mjs';
import { CacheValue } from './cacheValue.mjs';
import { Content } from './content.mjs';
import type { ContentType } from '../constants.mjs';
import type { CmsPrefix } from './cms.mjs';
import type { Images } from './images.mjs';
import type { IAvailability, ICommonData, IIndependent, IMatureMetadata, IMultiVersion, IObject, ITenantCategory, IWithAdBreaks } from './object.mjs';
import type { IQueryResult } from './query.mjs';
import type { SeriesRank } from './rank.mjs';
import type { SubtitlesLocale } from '../locales.mjs';

export interface IMovieListingMetadata extends IMatureMetadata, IWithAdBreaks, IAvailability {
	extended_description: string;

	movie_release_year: number;
	duration_ms: number;

	first_movie_id: ObjectId;

	subtitle_locales: SubtitlesLocale[];

	is_dubbed: boolean;
	is_premium_only: boolean;
	is_subbed: boolean;
}

export type IMovieListingIndependent = IIndependent<
	IMovieListingMetadata,
	{
		content_provider: string;

		audio_locale: string;
		versions: IMultiVersion[];

		keywords: string[];
		season_tags: string[];

		hd_flag: boolean;

		seo_title: string;
		seo_description: string;
	}
>;

export type IMovieListingObject = IObject<
	ContentType.MovieListing,
	IMovieListingMetadata & ITenantCategory,
	SeriesRank
>;

export interface IMovieListing extends ICommonData, IMovieListingMetadata {
	content_provider?: string;
	keywords?: string[];
	season_tags?: string[];
	audio_locale?: string;
	versions?: IMultiVersion[];
};

export class MovieListingInfo extends Content {
	public id: ObjectId;
	public images: Images;

	public constructor(public raw: IMovieListing) {
		super();

		this.id = raw.id;
		this.images = raw.images;
	}
}

export type MovieListingCache = CacheValue<IMovieListing, MovieListing, typeof MovieListing>;

export class MovieListing extends MovieListingInfo {
	public constructor(raw: IMovieListing, protected client: Client) {
		super(raw);
	}

	public makeCache(): MovieListingCache {
		return new CacheValue(this.client, MovieListing, this.raw);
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
		[key: `${CmsPrefix}/movie_listings/${ObjectIdOrList}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IMovieListingIndependent>>;
		};
	}
}
