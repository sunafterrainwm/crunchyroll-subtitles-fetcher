import type { UUID } from 'node:crypto';
import type { PathLike } from 'node:fs';

import { LRUCache } from 'lru-cache';

import { BaseApiMethods, type AnyCacheObject } from './apiMethods/base.mjs';
import { EpisodeMethods } from './apiMethods/episode.mjs';
import { StreamMethods } from './apiMethods/stream.mjs';
import { validateSimulatingDevice, type AllowedSimulatingDevice } from './device.mjs';
import { Mixin } from './mixin.mjs';
import type { ObjectId } from './objectId.mjs';
import { Session } from './session.mjs';
import { fetch } from '../../network.mjs';

export interface ClientOptions {
	/** 用戶的電子郵件地址 */
	email?: string;
	/** 用戶的密碼 */
	password?: string;
	/** 自訂的 User-Agent 字串 */
	userAgent?: string;

	/** 快取存活時間（秒） */
	cacheTtl?: number;
	/** 快取的最大項目數（僅在 `cacheTtl` 存在時才有意義） */
	cacheMax?: number;

	/** 模擬裝置的類型 */
	type?: AllowedSimulatingDevice;
	/** 裝置的唯一識別碼（uuid） */
	deviceId?: UUID;
	/** 裝置的型號或類型 */
	deviceType?: string;
	/** 裝置名稱 */
	deviceName?: string;

	/** 播放串流時模擬裝置的類型，預設為模擬裝置的類型 */
	playStreamType?: AllowedSimulatingDevice;

	/** 語言地區設定 */
	locale?: string;
	/** 偏好的音訊語言 */
	preferredAudioLanguage?: string;

	/** 儲存 session 的檔案路徑 */
	sessionFile?: PathLike;
	/** session 檔案的加密金鑰 */
	sessionFileKey?: string;
	/** 是否自動儲存 session */
	autoSaveSession?: boolean;
	/** 是否以匿名模式登入 */
	anonymous?: boolean;

	/** 優先使用 signed cms api */
	preferSignedCms?: boolean;

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	fetch?(this: void, input: any, init?: any): any;

	/** 發生錯誤時的回呼函式 */
	errorCallback?(this: void, error: unknown): void;
}

const Mixins = [
	BaseApiMethods,
	EpisodeMethods,
	StreamMethods,
] as const;

export class Client extends Mixin(...Mixins) {
	public readonly session: Session;
	/** @internal */
	public readonly _locale: string;
	/** @internal */
	public readonly _preferredAudioLanguage: string;

	/** @inheritdoc */
	protected override readonly _isFullyClient = true;

	protected _cache?: LRUCache<ObjectId, AnyCacheObject>;

	/** @internal */
	public readonly _errorCallback: (error: unknown) => void;

	public constructor(protected options: ClientOptions) {
		super();
		this.session = new Session(
			this,
			options.fetch || fetch,
			options.sessionFile,
			options.sessionFileKey
		);
		if (options.anonymous) {
			this.session.setAnonymous();
		} else if (options.email && options.password) {
			this.session.setUser(options.email, options.password);
		}
		delete options.sessionFileKey;
		delete options.email;
		delete options.password;
		if (options.type) {
			this.session.simulationDevice = validateSimulatingDevice(options.type);
		}
		if (options.playStreamType) {
			this.session.playStreamSimulationDevice = validateSimulatingDevice(options.playStreamType);
		}
		if (options.deviceId) {
			this.session.deviceId = options.deviceId;
		}
		this.session.deviceType = options.deviceName;
		this.session.deviceName = options.deviceType;
		this.session.userAgent = options.userAgent;
		this.session.autoSave = options.autoSaveSession;
		this.session.preferSignedCms = options.preferSignedCms;

		this._locale = options.locale || 'en-US';
		this._preferredAudioLanguage = options.preferredAudioLanguage || 'ja-JP';

		const cacheTtl = options.cacheTtl ?? 0;
		if (cacheTtl > 0) {
			this._cache = new LRUCache({
				max: options.cacheMax,
				ttl: cacheTtl,
				ttlAutopurge: false,
			});
		}

		this._errorCallback = options.errorCallback || ((error) => {
			process.nextTick(() => {
				throw error;
			});
		});
	}

	public async loadSession(missingOk = true): Promise<boolean> {
		return this.session.loadSessionFromFile(missingOk);
	}

	public async saveSession(invalidOk: boolean = false): Promise<boolean> {
		return this.session.saveSessionTo(invalidOk);
	}

	public async retrieveSession(force?: boolean): Promise<void> {
		return this.session.retrieveSession(force);
	}

	public async invalidSession(): Promise<void> {
		return this.session.invalidSession();
	}

	public get isAnonymous(): boolean {
		return this.session.isAnonymous;
	}

	public async start(): Promise<void> {
		return this.session.start();
	}
}
