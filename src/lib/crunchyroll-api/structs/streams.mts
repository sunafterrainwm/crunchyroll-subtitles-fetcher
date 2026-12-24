import type { IApiOptions } from '../apiMethods/base.mjs';
import type { DefaultPlaybackApiVersion } from '../apiMethods/stream.mjs';
import type { Client } from '../client.mjs';
import type { DeviceToPlayStream, ValidDevice } from '../device.mjs';
import type { AudioLocale, NoneSubtitlesLocale, SubtitlesLocale } from '../locales.mjs';
import type { ObjectId } from '../objectId.mjs';
import { Content } from './content.mjs';

export type StreamToken = string & {
	__crunchyrollStreamToken: true;
};

export enum PlaybackVersion {
	V1 = 1,
	V2 = 2,
	V3 = 3,
}

export interface INoneSubtitlesStream {
	language: NoneSubtitlesLocale;
}
export interface ISubtitlesStream {
	format: string;

	language: SubtitlesLocale;

	url: string;
}
export type TSubtitlesStreams<EnableNone extends boolean = false> = EnableNone extends true
	? Record<SubtitlesLocale, ISubtitlesStream> & { none: INoneSubtitlesStream; }
	: Record<SubtitlesLocale, ISubtitlesStream>;

export interface IHardSubsStream<Lang extends string = SubtitlesLocale | NoneSubtitlesLocale> {
	hlang: Lang;

	url: string;

	quality: string;
}
export type THardSubsStreams<EnableNone extends boolean = false> = EnableNone extends true
	? Record<SubtitlesLocale | NoneSubtitlesLocale, IHardSubsStream<SubtitlesLocale | NoneSubtitlesLocale>>
	: Record<SubtitlesLocale, IHardSubsStream<SubtitlesLocale>>;

export interface IVersion<PV extends PlaybackVersion = DefaultPlaybackApiVersion> {
	audio_locale: AudioLocale;
	guid: string;
	is_premium_only: boolean;
	media_guid: string;
	original: boolean;
	season_guid: string;
	variant: string;
	roles: PV extends PlaybackVersion.V3 ? string : never;
}

/**
 * Info about streams of a media content.
 */
export interface IMediaStream<PV extends PlaybackVersion = DefaultPlaybackApiVersion> {
	assetId: string;

	/*
	 * Audio language code of the media.
	 */
	audioLocale: AudioLocale;

	audioRole: PV extends PlaybackVersion.V3 ? string : never;

	bifs: string;

	burnedInLocale: string;

	captions: unknown;

	/**
	 * List of available hardSubs stream.
	 */
	hardSubs: THardSubsStreams<PV extends PlaybackVersion.V1 ? false : true>;

	playbackType: string;

	session: {
		noNetworkRetryCount: number;
		noNetworkRetryIntervalSeconds: number;
		noNetworkTimeoutSeconds: number;
		renewSeconds: number;
		endOfVideoUnloadSeconds: number;
		maximumPauseSeconds: number;
		sessionExpirationSeconds: number;
		usesStreamLimits?: boolean;
	}

	/**
	 * List of available subtitles stream.
	 */
	subtitles: TSubtitlesStreams<PV extends PlaybackVersion.V1 ? false : true>;

	/**
	 * Token of the media. Used in license requests.
	 */
	token: StreamToken;

	/**
	 * Manifest URL to raw media (No subtitles)
	 */
	url: string;

	versions: IVersion<PV>[];
}

export type IDownloadMediaStream<PV extends PlaybackVersion = DefaultPlaybackApiVersion> = Omit<
	IMediaStream<PV>,
	'hardSubs' | 'burnedInLocale'
> & {
	// for typescript
	hardSubs: never;
	burnedInLocale: never;
};

export class MediaStreamInfo<
	PV extends PlaybackVersion = DefaultPlaybackApiVersion,
	DMS extends boolean = false // is download media stream
> extends Content {
	/*
	 * Audio language code of the media..
	 */
	public audioLocale: AudioLocale;

	/**
	 * Manifest URL to raw media (No subtitles)
	 */
	public url: string;

	/**
	 * Token of the media. Used in license requests.
	 */
	public token: StreamToken;

	/**
	 * List of available subtitles stream.
	 */
	public subtitles: TSubtitlesStreams<PV extends PlaybackVersion.V1 ? false : true>;

	/**
	 * List of available hardsubs stream.
	 */
	public hardSubs: DMS extends true ? never : THardSubsStreams<PV extends PlaybackVersion.V1 ? false : true>;

	public versions: IVersion<PV>[];

	public constructor(
		public mediaId: ObjectId,
		public raw: DMS extends true ? IDownloadMediaStream<PV> : IMediaStream<PV>
	) {
		super();
		this.audioLocale = raw.audioLocale;
		this.url = raw.url;
		this.versions = raw.versions;
		this.token = raw.token;
		this.subtitles = raw.subtitles;
		// @ts-expect-error TS2322
		this.hardSubs = raw.hardSubs;
	}
}

interface AsyncDispose {
	[Symbol.asyncDispose](): Promise<void>;
}

export class MediaStream<
	PV extends PlaybackVersion = DefaultPlaybackApiVersion,
	DMS extends boolean = false // is download media stream
>
	extends MediaStreamInfo<PV, DMS>
	implements AsyncDispose {
	protected _useDispose = false;
	public closed: boolean = false;

	protected async _realDispose() {
		return this.close().catch(this._client._errorCallback);
	}

	public constructor(
		mediaId: ObjectId,
		raw: DMS extends true ? IDownloadMediaStream<PV> : IMediaStream<PV>,
		protected _client: Client,
		protected _closeSignal?: AbortSignal
	) {
		super(mediaId, raw);
	}

	public get [Symbol.asyncDispose]() {
		this._useDispose = true;
		return this._realDispose.bind(this);
	}

	public asStreamInfo(): MediaStreamInfo<PV, DMS> {
		if (!this._useDispose && !this.closed) {
			process.emitWarning('MediaStreams#asStreamInfo: To call this function, you must use `await using` or explicitly call `.close()` to force close the stream');
			// eslint-disable-next-line @typescript-eslint/no-floating-promises
			this._realDispose();
		}
		return new MediaStreamInfo<PV, DMS>(this.mediaId, this.raw);
	}

	/**
	 * @ignore
	 */
	public _setCloseSignal(signal?: AbortSignal) {
		this._closeSignal = signal;
	}

	public async close(options: IApiOptions = {}) {
		this._useDispose = true;
		if (this.closed) {
			return;
		}
		options.signal ??= this._closeSignal;
		await this._client.deleteActiveStream(this.mediaId, this.token, options);
		this.closed = true;
	}
}

export interface IActivatedStream {
	accountId: string;

	deviceId: string;
	// playStream = deviceType/deviceSubtype
	deviceSubtype: string;
	deviceType: string;

	contentId: ObjectId;
	token: StreamToken;

	createdTimestamp: number;
	lastKeepAliveTimestamp: number;

	subscription: string;
	maxKeepAliveSeconds: number;
	ttl: number;
	tabId: string;
	episodeIdentity: string;
	country: string;
	clientId: string;
	active: boolean;
	assetId: string;
	sessionType: string;
	usesStreamLimits: boolean;
	playbackType: string;
	pk: string;
	id: string;
}

export class ActivatedStream {
	public deviceId: string;
	public contentId: ObjectId;
	public token: StreamToken;
	public createdTimestamp: Date;
	public lastKeepAliveTimestamp: Date;

	public closed: boolean = false;

	public constructor(public raw: IActivatedStream, protected _client: Client) {
		this.deviceId = raw.deviceId;

		this.contentId = raw.contentId;
		this.token = raw.token;

		this.createdTimestamp = new Date(raw.createdTimestamp);
		this.lastKeepAliveTimestamp = new Date(raw.lastKeepAliveTimestamp);
	}

	public async close(signal: AbortSignal | undefined) {
		if (this.closed) {
			return;
		}
		await this._client.deleteActiveStream(this.contentId, this.token, { signal });
		this.closed = true;
	}

	public toJson() {
		return this.raw;
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		// play
		[key: `/playback/v1/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V1>>;
		};
		[key: `/playback/v2/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V2>>;
		};
		[key: `/playback/v3/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V3>>;
		};
		// play+mv
		[key: `/playback/v1/music/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V1>>;
		};
		[key: `/playback/v2/music/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V2>>;
		};
		[key: `/playback/v3/music/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/play`]: {
			[HttpMethod.GET](): ApiReturn.Json<IMediaStream<PlaybackVersion.V3>>;
		};
		// download
		[key: `/playback/v1/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/download`]: {
			[HttpMethod.GET](): ApiReturn.Json<IDownloadMediaStream<PlaybackVersion.V1>>;
		};
		[key: `/playback/v2/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/download`]: {
			[HttpMethod.GET](): ApiReturn.Json<IDownloadMediaStream<PlaybackVersion.V2>>;
		};
		[key: `/playback/v3/${ObjectId}/${DeviceToPlayStream<ValidDevice>}/download`]: {
			[HttpMethod.GET](): ApiReturn.Json<IDownloadMediaStream<PlaybackVersion.V3>>;
		};
		// streaming
		'/playback/v1/sessions/streaming': {
			[HttpMethod.GET](): ApiReturn.Json<{ items: IActivatedStream[]; }>;
		};
		// token
		[key: `/playback/v1/token/${ObjectId}/${StreamToken}`]: {
			[HttpMethod.DELETE](): ApiReturn.NoContent;
		};
		[key: `/playback/v1/token/${ObjectId}/${StreamToken}/activate`]: {
			[HttpMethod.PATCH](): ApiReturn.NoContent;
		};
		[key: `/playback/v1/token/${ObjectId}/${StreamToken}/inactive`]: {
			[HttpMethod.PATCH](): ApiReturn.NoContent;
		};
		[key: `/playback/v1/token/${ObjectId}/${StreamToken}/keepAlive`]: {
			[HttpMethod.PATCH](): ApiReturn.NoContent;
		};
	}
}
