import type { Client } from '../client.mjs';
import type { ObjectId, ObjectIdOrList } from '../objectId.mjs';
import { CacheValue } from './cacheValue.mjs';
import { Content } from './content.mjs';
import type { ContentType } from '../constants.mjs';
import type { CmsPrefix } from './cms.mjs';
import type { Images } from './images.mjs';
import type { ICommonData, IIndependent, IMatureMetadata, IMultiVersion, IObject } from './object.mjs';
import type { IQueryResult } from './query.mjs';
import type { IWithLocaleApiOptions } from '../apiMethods/base.mjs';
import type { AudioLocale, SubtitlesLocale } from '../locales.mjs';

export interface ISeasonMetadata extends IMatureMetadata {
	audio_locale: AudioLocale;
	audio_locales: AudioLocale[];
	identifier: string;
	season_display_number: string;
	season_sequence_number: number;
	subtitle_locales: SubtitlesLocale[];
	versions: IMultiVersion[];
}

export type ISeasonIndependent = IIndependent<
	ISeasonMetadata,
	{
		series_id: ObjectId;

		season_number: number;

		number_of_episodes: number;

		availability_notes: string;

		is_complete: boolean;
		is_subbed: boolean;
		is_dubbed: boolean;
		is_simulcast: boolean;

		keywords: string[];

		season_tags: string[];

		seo_title: string;
		seo_description: string;
	}
>;

export type ISeasonObject = IObject<
	ContentType.Season,
	ISeasonMetadata
>;

export interface ISeason extends ICommonData, ISeasonMetadata {
	series_id?: ObjectId;

	season_number?: number;

	number_of_episodes?: number;

	is_complete?: boolean;
	is_subbed?: boolean;
	is_dubbed?: boolean;
	is_simulcast?: boolean;

	keywords?: string[];

	season_tags?: string[];
}

export class SeasonInfo extends Content {
	public id: ObjectId;
	public identifier: string;
	public images: Images;

	public title: string;
	public slugTitle: string;
	public description: string;
	public keywords?: string[];

	public seasonDisplayNumber: string;
	public seasonSequenceNumber: number;
	public seasonNumber?: number;
	public numberOfEpisodes?: number;
	public isComplete?: boolean;
	public seasonTags?: string[];
	public versions: IMultiVersion[];

	public contentDescriptors: string[];
	public maturityRatings: string[];
	public extendedMaturityRating: Record<string, string>;

	public seriesId?: string;
	public audioLocales: AudioLocale[];

	public isMature: boolean;
	public isMatureBlocked: boolean;
	public isSubbed?: boolean;
	public subtitleLocales: SubtitlesLocale[];
	public isDubbed?: boolean;
	public audioLocale: AudioLocale;

	public isSimulcast?: boolean;

	public constructor(public raw: ISeason) {
		super();

		this.id = raw.id;
		this.identifier = raw.identifier;
		this.images = raw.images;

		this.title = raw.title;
		this.slugTitle = raw.slug_title;
		this.description = raw.description;
		this.keywords = raw.keywords;

		this.seasonDisplayNumber = raw.season_display_number;
		this.seasonSequenceNumber = raw.season_sequence_number;
		this.seasonNumber = raw.season_number;
		this.numberOfEpisodes = raw.number_of_episodes;
		this.isComplete = raw.is_complete;
		this.seasonTags = raw.season_tags;
		this.versions = raw.versions;

		this.contentDescriptors = raw.content_descriptors;
		this.maturityRatings = raw.maturity_ratings;
		this.extendedMaturityRating = raw.extended_maturity_rating;

		this.seriesId = raw.series_id;
		this.audioLocales = raw.audio_locales;

		this.isMature = raw.is_mature;
		this.isMatureBlocked = raw.mature_blocked;
		this.isSubbed = raw.is_subbed;
		this.subtitleLocales = raw.subtitle_locales;
		this.isDubbed = raw.is_dubbed;
		this.audioLocale = raw.audio_locale;

		this.isSimulcast = raw.is_simulcast;
	}
}

export type SeasonCache = CacheValue<ISeason, Season, typeof Season>;

export class Season extends SeasonInfo {
	public constructor(raw: ISeason, protected client: Client) {
		super(raw);
	}

	public makeCache(): SeasonCache {
		return new CacheValue(this.client, Season, this.raw);
	}

	public getEpisodes(options?: IWithLocaleApiOptions) {
		return this.client.getEpisodesBySeasonId(this.id, options);
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `${CmsPrefix}/series/${ObjectId}/seasons`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<ISeasonIndependent>>;
		};
		[key: `${CmsPrefix}/seasons/${ObjectIdOrList}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<ISeasonIndependent>>;
		};
	}
}
