import type { Client } from '../client.mjs';
import type { ObjectId, ObjectIdOrList } from '../objectId.mjs';
import { CacheValue } from './cacheValue.mjs';
import { Content } from './content.mjs';
import type { ContentType } from '../constants.mjs';
import type { CmsPrefix } from './cms.mjs';
import type { Images } from './images.mjs';
import type { IAvailability, ICommonData, IIndependent, IMatureMetadata, IObject, IWithAdBreaks } from './object.mjs';
import type { IQueryResult } from './query.mjs';
import type { MediaStream, MediaStreamInfo, PlaybackVersion } from './streams.mjs';
import type { DefaultPlaybackApiVersion, IOpenStreamOptions } from '../apiMethods/stream.mjs';
import type { AudioLocale, SubtitlesLocale } from '../locales.mjs';

export interface IEpisodeVersion {
	audio_locale: AudioLocale;
	guid: string;
	is_premium_only: boolean;
	media_guid: string;
	original: boolean;
	season_guid: string;
	variant: string;
	roles?: string[];
}

export interface IEpisodeMetadata extends IMatureMetadata, IWithAdBreaks, IAvailability {
	identifier: string;

	/** episode number string */
	episode: string;
	episode_number: number;
	sequence_number: number;

	series_id: ObjectId;
	series_slug_title: string;
	series_title: string;

	season_display_number: string;
	season_id: ObjectId;
	season_number: number;
	season_sequence_number: number;
	season_slug_title: string;
	season_title: string;

	audio_locale: AudioLocale;
	duration_ms: number;
	subtitle_locales: SubtitlesLocale[];

	eligible_region: string;
	episode_air_date: string;
	availability_starts: string;
	availability_ends: string;

	streams_link?: string;

	upload_date: string;

	closed_captions_available: false;

	is_clip: boolean;
	is_dubbed: boolean;
	is_premium_only: boolean;
	is_subbed: boolean;

	roles?: string[];

	versions: IEpisodeVersion;
}

export type IEpisodeIndependent = IIndependent<
	IEpisodeMetadata,
	{
		media_type: 'episode';

		production_episode_id: string;

		next_episode_id: string;
		next_episode_title: string;

		listing_id: string;

		season_tags: string[];

		hd_flag: boolean;

		seo_title: string;
		seo_description: string;
	}
>;

export type IEpisodeObject = IObject<
	ContentType.Episode,
	IEpisodeMetadata
>;

export interface IEpisode extends ICommonData, IEpisodeMetadata {
	next_episode_id?: string;
	next_episode_title?: string;

	season_tags?: string[];

	hd_flag?: boolean;
}

export class EpisodeInfo extends Content {
	public id: ObjectId;
	public identifier: string;
	public streamsLink?: string;
	public images: Images;

	public title: string;
	public slugTitle: string;
	public episode: string;
	public episodeNumber: number | null;
	public sequenceNumber: number;
	public audioLocale: AudioLocale;

	public description: string;
	public durationMs: number;
	public contentDescriptors: string[];
	public maturityRatings: string[];
	public extendedMaturityRating: Record<string, string>;

	public availabilityStatus: string;
	public isAvailable: boolean;
	public episodeAirDate: Date;
	public uploadDate: Date;
	public availabilityStarts: Date;
	public availabilityEnds: Date;
	public freeAvailableDate: Date;
	public premiumAvailableDate: Date;

	/** 當前區域（ISO 3166-1 2位代碼） */
	public eligibleRegion: string;

	public nextEpisodeTitle?: string;
	public nextEpisodeId?: string;

	public seriesId: ObjectId;
	public seriesTitle: string;
	public seriesSlugTitle: string;

	public seasonId: ObjectId;
	public seasonTitle: string;
	public seasonSlugTitle: string;
	public seasonNumber: number;
	public seasonDisplayNumber: string;
	public seasonTags?: string[];
	public seasonSequenceNumber: number;

	public hdFlag?: boolean;
	public isClip: boolean;
	public isAvailableOffline: boolean;

	public isSubbed: boolean;
	public isClosedCaptionsAvailable: boolean;
	public subtitleLocales: SubtitlesLocale[];

	public isMature: boolean;
	public isMatureBlocked: boolean;

	public isDubbed: boolean;
	public isPremiumOnly: boolean;

	public constructor(public raw: IEpisode) {
		super();
		this.id = raw.id;
		this.identifier = raw.identifier;
		this.streamsLink = raw.streams_link;

		this.title = raw.title;
		this.slugTitle = raw.slug_title;
		this.episode = raw.episode;
		this.episodeNumber = raw.episode_number;
		this.sequenceNumber = raw.sequence_number;
		this.audioLocale = raw.audio_locale;

		this.description = raw.description;
		this.durationMs = raw.duration_ms;
		this.contentDescriptors = raw.content_descriptors;
		this.maturityRatings = raw.maturity_ratings;
		this.extendedMaturityRating = raw.extended_maturity_rating;

		this.availabilityStatus = raw.availability_status;
		this.isAvailable = raw.availability_status === 'available' || raw.availability_status === 'premium_only';
		this.episodeAirDate = new Date(raw.episode_air_date);
		this.uploadDate = new Date(raw.upload_date);
		this.availabilityStarts = new Date(raw.availability_starts);
		this.availabilityEnds = new Date(raw.availability_ends);
		this.freeAvailableDate = new Date(raw.free_available_date);
		this.premiumAvailableDate = new Date(raw.premium_available_date);

		this.eligibleRegion = raw.eligible_region;

		this.nextEpisodeTitle = raw.next_episode_title;
		this.nextEpisodeId = raw.next_episode_id;

		this.images = raw.images;

		this.seriesId = raw.series_id;
		this.seriesTitle = raw.series_title;
		this.seriesSlugTitle = raw.series_slug_title;

		this.seasonId = raw.season_id;
		this.seasonTitle = raw.season_title;
		this.seasonSlugTitle = raw.season_slug_title;
		this.seasonNumber = raw.season_number;
		this.seasonDisplayNumber = raw.season_display_number;
		this.seasonTags = raw.season_tags;
		this.seasonSequenceNumber = raw.season_sequence_number;

		this.hdFlag = raw.hd_flag;
		this.isClip = raw.is_clip;
		this.isAvailableOffline = raw.available_offline;

		this.isSubbed = raw.is_subbed;
		this.subtitleLocales = raw.subtitle_locales;
		this.isClosedCaptionsAvailable = raw.closed_captions_available;

		this.isMature = raw.is_mature;
		this.isMatureBlocked = raw.mature_blocked;

		this.isDubbed = raw.is_dubbed;
		this.isPremiumOnly = raw.is_premium_only;
	}
}

export type EpisodeCache = CacheValue<IEpisode, Episode, typeof Episode>;

export class Episode extends EpisodeInfo {
	public constructor(raw: IEpisode, protected client: Client) {
		super(raw);
	}

	public makeCache(): EpisodeCache {
		return new CacheValue(this.client, Episode, this.raw);
	}

	public async getStreams<PV extends PlaybackVersion>(
		options: IOpenStreamOptions<PV>
	): Promise<MediaStream<PV>>;
	public async getStreams(
		options?: IOpenStreamOptions<never>
	): Promise<MediaStream<DefaultPlaybackApiVersion>>;
	public async getStreams(
		options?: IOpenStreamOptions<PlaybackVersion>
	): Promise<MediaStream> {
		return this.client.getPlayStream(this.id, options as IOpenStreamOptions<PlaybackVersion>);
	}

	public async getStreamsInfo<PV extends PlaybackVersion>(
		options: IOpenStreamOptions<PV>
	): Promise<MediaStreamInfo<PV>>;
	public async getStreamsInfo(
		options?: IOpenStreamOptions<never>
	): Promise<MediaStreamInfo<DefaultPlaybackApiVersion>>;
	public async getStreamsInfo(
		options?: IOpenStreamOptions<PlaybackVersion>
	): Promise<MediaStreamInfo> {
		return this.client.getStreamInfo(this.id, options as IOpenStreamOptions<PlaybackVersion>);
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `${CmsPrefix}/seasons/${ObjectId}/episodes`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IEpisodeIndependent>>;
		};
		[key: `${CmsPrefix}/episodes/${ObjectIdOrList}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IEpisodeIndependent>>;
		};
	}
}
