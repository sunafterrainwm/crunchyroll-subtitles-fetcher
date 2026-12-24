import type { Client } from '../client.mjs';
import type { ObjectId, ObjectIdOrList } from '../objectId.mjs';
import { CacheValue } from './cacheValue.mjs';
import { Content } from './content.mjs';
import type { ContentType } from '../constants.mjs';
import type { CmsPrefix } from './cms.mjs';
import type { Images } from './images.mjs';
import type { ICommonData, IIndependent, IMatureMetadata, IObject, ITenantCategory } from './object.mjs';
import type { IQueryResult } from './query.mjs';
import type { SeriesRank } from './rank.mjs';
import type { ISeasonsBySeriesOptions } from '../apiMethods/episode.mjs';
import type { AudioLocale, SubtitlesLocale } from '../locales.mjs';

export interface ISeriesMetadata extends IMatureMetadata {
	audio_locales: AudioLocale[];
	availability_notes: string;
	awards: {
		icon_url: string;
		is_current_award: boolean;
		is_winner: boolean;
		text: string;
	}[];
	episode_count: number;
	extended_description: string;
	is_dubbed: boolean;
	is_simulcast: boolean;
	is_subbed: boolean;
	season_count: number;
	series_launch_year: number;
	subtitle_locales: SubtitlesLocale[];
}

export type ISeriesIndependent = IIndependent<
	ISeriesMetadata,
	{
		media_count: number;

		content_provider: string;

		keywords: string[];
		season_tags: string[];

		seo_title: string;
		seo_description: string;
	}
>;

export type ISeriesObject = IObject<
	ContentType.Series,
	ISeriesMetadata & ITenantCategory,
	SeriesRank
>;

export interface ISeries extends ICommonData, ISeriesMetadata {
	content_provider?: string;
	keywords?: string[];
	season_tags?: string[];
};

export class SeriesInfo extends Content {
	public id: ObjectId;
	public images: Images;

	public title: string;
	public slugTitle: string;
	public seriesLaunchYear: number;
	public description: string;
	public contentProvider?: string;
	public keywords?: string[];

	public seasonTags?: string[];
	public seasonCount: number;
	public episodeCount: number;

	public contentDescriptors: string[];
	public maturityRatings: string[];
	public extendedMaturityRating: Record<string, string>;

	public isMature: boolean;
	public isMatureBlocked: boolean;

	public isSubbed: boolean;
	public subtitleLocales: SubtitlesLocale[];

	public isDubbed: boolean;
	public audioLocales: AudioLocale[];

	public isSimulcast: boolean;

	public constructor(public raw: ISeries) {
		super();

		this.id = raw.id;
		this.images = raw.images;

		this.title = raw.title;
		this.slugTitle = raw.slug_title;
		this.seriesLaunchYear = raw.series_launch_year;
		this.description = raw.description;
		this.contentProvider = raw.content_provider;
		this.keywords = raw.keywords;

		this.seasonTags = raw.season_tags;
		this.seasonCount = raw.season_count;
		this.episodeCount = raw.episode_count;

		this.contentDescriptors = raw.content_descriptors;
		this.maturityRatings = raw.maturity_ratings;
		this.extendedMaturityRating = raw.extended_maturity_rating;

		this.isMature = raw.is_mature;
		this.isMatureBlocked = raw.mature_blocked;

		this.isSubbed = raw.is_subbed;
		this.subtitleLocales = raw.subtitle_locales;

		this.isDubbed = raw.is_dubbed;
		this.audioLocales = raw.audio_locales;

		this.isSimulcast = raw.is_simulcast;
	}
}

export type SeriesCache = CacheValue<ISeries, Series, typeof Series>;

export class Series extends SeriesInfo {
	public constructor(raw: ISeries, protected client: Client) {
		super(raw);
	}

	public makeCache(): SeriesCache {
		return new CacheValue(this.client, Series, this.raw);
	}

	public getSeasons(options?: ISeasonsBySeriesOptions) {
		return this.client.getSeasonsBySeriesId(this.id, options);
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `${CmsPrefix}/series/${ObjectIdOrList}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<ISeriesIndependent>>;
		};
	}
}
