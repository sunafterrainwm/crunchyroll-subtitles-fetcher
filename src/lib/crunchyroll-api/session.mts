import assert from 'node:assert';
import type { UUID } from 'node:crypto';
import crypto from 'node:crypto';
// eslint-disable-next-line @internal/no-direct-fs-import-export
import fs from 'node:fs';
import type { PathLike } from 'node:fs';

import { capitalize } from 'lodash-es';
import type { GetCookiesOptions } from 'tough-cookie';
import { CookieJar } from 'tough-cookie';

import type { GetApiJsonResponse, GetApiResponse } from './apiPaths.mjs';
import { HttpMethod } from './apiPaths.mjs';
import type { Client } from './client.mjs';
import {
	crunchyrollBundleJs,
	ApiHost,
	BasicWebAnonymousToken,
	PublicToken,
	WebPublicToken
} from './constants.mjs';
import type { ValidDevice } from './device.mjs';
import {
	DefaultAndroidDeviceName,
	DefaultAndroidDeviceType,
	DefaultAndroidTVUserAgent,
	DefaultAndroidUserAgent,
	DefaultIPhoneDeviceName,
	DefaultIPhoneDeviceType,
	DefaultIPhoneUserAgent,
	DefaultWebPlatformSuffix,
	deviceList,
	DeviceType
} from './device.mjs';
import {
	InvalidAuthTokenError,
	JSONError,
	NotFoundError,
	AuthError,
	PlainTextError,
	ResourceNotFoundError,
	TooManyActiveStreamsError,
	InitialError,
	HTTPError
} from './error.mjs';
import type { IsNever } from './utils.mjs';
import type { FetchFunction, BodyInit } from '../../network.mjs';
import { Request, safeCancelBody } from '../../network.mjs';
import { signalAttachTimeout } from '../../utils.mjs';
import type { AccountAuth, AnonymousAuth } from './structs/auth.mjs';
import type { CmsBucketResult, CmsPrefix } from './structs/cms.mjs';

export interface RequestExtra {
	params?: Record<string, string> | URLSearchParams;
	headers?: Record<string, string> | Headers;
	payload?: BodyInit | null;
	omitSession?: boolean;
	signal?: AbortSignal;
}

export interface CrunchyrollErrorJSON {
	code: string | number;
	context: {
		code: string;
		field: string;
	}[];
	error?: string;
	reason?: string;
}

export interface GetTokenResponse {
	access_token: string;
	expires_in: number;
	token_type: string;
	scope: string;
	country: string;
}

export interface AccountGetTokenResponse extends GetTokenResponse {
	refresh_token: string;
	account_id: string;
	profile_id: string;
}

export interface SessionData {
	accessToken: string;
	refreshToken?: string;
	expiration: Date | string;
}

const cfCustom5xxCodes = new Set([
	520, // web server returns an unknown error
	521, // web server is down
	522, // connection timed out
	523, // origin is unreachable
	524, // a timeout occurred
	525, // SSL handshake failed
	526, // invalid SSL certificate
	530, // unable to resolve the origin hostname
]);

type CmsApiResp<R extends string> = GetApiJsonResponse<HttpMethod.GET, ApiHost.Web, `${CmsPrefix}${R}`>;

export class Session {
	#email?: string;
	#password?: string;
	#cookieJar = new CookieJar();

	public accountId?: UUID;
	public profileId?: UUID;
	public region?: string;

	protected _userAgent?: string;
	public simulationDevice: ValidDevice = deviceList.IPhone;
	public playStreamSimulationDevice: ValidDevice | undefined;
	public deviceId: UUID = crypto.randomUUID();
	public deviceType?: string;
	public deviceName?: string;

	public autoSave?: boolean = false;

	#sessionFileHash: string | false = false;
	protected _isAnonymous = false;

	protected _cmsToken: CmsBucketResult | false = false;
	public preferSignedCms?: boolean = false;

	#fetch: FetchFunction;

	#sessionFileKey?: string;
	#accessToken?: string | undefined;
	#refreshToken?: string | undefined;
	#expiration?: Date | undefined;

	public constructor(
		protected _client: Client,
		fetch: FetchFunction,
		public sessionFile?: PathLike,
		sessionFileKey?: string
	) {
		this.#sessionFileKey = sessionFileKey;
		this.#fetch = fetch;
	}

	static #salt = 'CrunchyrollSession';

	#hashSessionFileKey() {
		if (!this.#sessionFileKey) {
			throw new Error("sessionFileKey isn't set.");
		}

		return crypto.scryptSync(this.#sessionFileKey, Session.#salt, 32);
	}

	async #writeSessionFile(data: SessionData, overrideTarget?: PathLike) {
		const target = overrideTarget || this.sessionFile;
		if (!target) {
			throw new Error("sessionFile isn't set.");
		}

		let buffer = Buffer.from(JSON.stringify(data), 'utf8');
		if (this.#sessionFileKey) {
			const iv = crypto.randomBytes(12);
			const cipher = crypto.createCipheriv('aes-256-gcm', this.#hashSessionFileKey(), iv);
			buffer = Buffer.concat([iv, cipher.update(buffer), cipher.final(), cipher.getAuthTag()]);
		}

		// eslint-disable-next-line security/detect-non-literal-fs-filename
		await fs.promises.writeFile(target, buffer);
	}

	async #readSessionFile(): Promise<SessionData> {
		if (!this.sessionFile) {
			throw new Error("sessionFile isn't set.");
		}

		// eslint-disable-next-line security/detect-non-literal-fs-filename
		let buffer = await fs.promises.readFile(this.sessionFile);

		if (
			this.#sessionFileKey &&
			// 包含 IV 和 AuthTag 的密文至少要大於 28 bytes
			buffer.length > 28
		) {
			try {
				const iv = buffer.subarray(0, 12);
				const authTag = buffer.subarray(-16);
				const decipher = crypto.createDecipheriv('aes-256-gcm', this.#hashSessionFileKey(), iv);
				decipher.setAuthTag(authTag);
				buffer = Buffer.concat([decipher.update(buffer.subarray(12, -16)), decipher.final()]);
			} catch (error) {
				// 如果開頭是 {，代表可能是明文 JSON
				// 留給 JSON.parse 處理
				if (buffer[0] !== /* { */ 0x7B) {
					throw new SyntaxError(error instanceof Error ? error.message : String(error), { cause: error });
				}
			}
		}
		return JSON.parse(buffer.toString('utf8')) as SessionData;
	}

	#productionToken: string | undefined;
	protected async _getProductionToken(): Promise<string> {
		// https://github.com/anidl/multi-downloader-nx/commit/81429bbea531b1a158d546e42fc040866f405d28
		this.#productionToken ??= await (async () => {
			const tokenResponse = await this.#fetch(crunchyrollBundleJs);

			if (!tokenResponse.ok) {
				throw new InitialError('Failed to get Production Token');
			}

			const rawJs = await tokenResponse.text();

			const tokens = rawJs.match(/prod="([\w-]+:[\w-]+)"/);

			if (!tokens) {
				throw new InitialError('Failed to find Production Token in js');
			}

			return Buffer.from(tokens[1], 'latin1').toString('base64');
		})();

		return this.#productionToken;
	}

	// eslint-disable-next-line @typescript-eslint/require-await
	public async _getPublicToken(): Promise<string> {
		// return await this._getProductionToken();
		return PublicToken;
	}

	public get isAccessible() {
		return (
			!!this.#accessToken &&
			!!this.#expiration &&
			+this.#expiration > Date.now()
		);
	}

	public get isAuthorized() {
		return !!this.#accessToken && !!this.#refreshToken;
	}

	public get isAnonymous() {
		return this._isAnonymous;
	}

	public setAnonymous() {
		this._isAnonymous = true;
	}

	public setUser(email: string, password: string) {
		this._isAnonymous = false;
		this.#email = email;
		this.#password = password;
	}

	public get userAgent(): string {
		switch (this.simulationDevice) {
			case deviceList.Android:
				return this._userAgent || DefaultAndroidUserAgent;

			case deviceList.IPhone:
				return this._userAgent || DefaultIPhoneUserAgent;

			case deviceList.AndroidTV:
				return this._userAgent || DefaultAndroidTVUserAgent;

			default:
				if (!this._userAgent) {
					throw new Error('userAgent is missing.');
				}
				return this._userAgent;

		// No default
		}
	}
	public set userAgent(ua: string | undefined) {
		this._userAgent = ua;
	}

	public async loadSessionFromFile(missingOk = true): Promise<boolean> {
		if (!this.sessionFile) {
			throw new Error("sessionFile isn't set.");
		}

		try {
			this.loadSessionFromData(await this.#readSessionFile());
			this.#sessionFileHash = this._calculateSessionDataHash();

			return true;
		} catch (error) {
			if (
				missingOk &&
				error &&
				typeof error === 'object' &&
				error instanceof Error &&
				'code' in error &&
				error.code === 'ENOENT'
			) {
				return false;
			} else if (error instanceof SyntaxError) {
				await fs.promises.rm(this.sessionFile, { force: true }).catch(this._client._errorCallback);
			}

			throw error;
		}
	}

	public loadSessionFromData(data: SessionData, invalidOk?: false): true;
	public loadSessionFromData(data: SessionData, invalidOk: true): boolean;
	public loadSessionFromData(data: SessionData, invalidOk = false): boolean {
		if (!data.accessToken || !data.expiration) {
			if (invalidOk) {
				return false;
			}
			throw new Error('Session is incompletion.');
		}
		this.#accessToken = data.accessToken;
		if (data.refreshToken) {
			this._isAnonymous = false;
			this.#refreshToken = data.refreshToken;
		} else {
			this._isAnonymous = true;
			this.#refreshToken = undefined;
		}

		this.#expiration = new Date(data.expiration);
		return true;
	}

	public async saveSessionTo(
		invalidOk = false,
		overrideTarget: PathLike | undefined = this.sessionFile
	): Promise<boolean> {
		if (!this.#accessToken || !this.#refreshToken || !this.#expiration) {
			if (invalidOk) {
				return false;
			}
			throw new Error('Session is incompletion.');
		}
		await this.#writeSessionFile(
			{
				accessToken: this.#accessToken,
				refreshToken: this.#refreshToken,
				expiration: this.#expiration,
			} satisfies SessionData,
			overrideTarget
		);
		this.#sessionFileHash = this._calculateSessionDataHash();
		return true;
	}

	protected _assertAuthorized() {
		assert(this.isAuthorized, 'Client is not authorized yet.');
	}

	protected async _doAutoSave() {
		if (
			this.sessionFile &&
			this.autoSave &&
			this.#sessionFileHash ?
				this.#sessionFileHash !== this._calculateSessionDataHash() :
				true
		) {
			try {
				await this.saveSessionTo();
			} catch (error) {
				this._client._errorCallback(error);
			}
		}
	}

	public async invalidSession() {
		this.#accessToken = undefined;
		this.#refreshToken = undefined;
		this.#expiration = undefined;
		if (this.sessionFile && this.#sessionFileHash) {
			await fs.promises.rm(this.sessionFile, { force: true }).catch(this._client._errorCallback);
		}
	}

	public async retrieveSession(force = false) {
		if (this._isAnonymous) {
			if (force || !this.isAccessible) {
				await this.getAnonymousToken();
				await this._doAutoSave();
			}
		} else {
			this._assertAuthorized();
			if (force || !this.isAccessible) {
				await this.refreshAuthorized();
				await this._doAutoSave();
			}
		}
	}

	protected _addDeviceInfo(headers: Headers, payload: URLSearchParams) {
		payload.set('device_id', this.deviceId);
		// if (this.simulationType === SimulationType.Android) {
		// payload.set('device_type', this.deviceType || DefaultAndroidDeviceType);
		// payload.set('device_name', this.deviceName || DefaultAndroidDeviceName);
		// } else
		if (this.simulationDevice.type === DeviceType.Web) {
			headers.append('Cookie', `device_id=${this.deviceId}`);
			if (this.deviceType) {
				payload.set('device_type', this.deviceType);
			} else {
				payload.set(
					'device_type',
					`${capitalize(this.simulationDevice.subType)}${DefaultWebPlatformSuffix}`
				);
			}
		} else if (this.simulationDevice === deviceList.Android) {
			payload.set('device_type', this.deviceType || DefaultAndroidDeviceType);
			payload.set('device_name', this.deviceName || DefaultAndroidDeviceName);
		} else if (this.simulationDevice === deviceList.IPhone) {
			payload.set('device_type', this.deviceType || DefaultIPhoneDeviceType);
			payload.set('device_name', this.deviceName || DefaultIPhoneDeviceName);
		} else {
			assert(this.deviceType, 'deviceType is required.');
			assert(this.deviceName, 'deviceName is required.');
			payload.set('device_type', this.deviceType);
			payload.set('device_name', this.deviceName);
		}
	}

	protected async _getBaseAuth() {
		if (this.simulationDevice.type === DeviceType.Web) {
			return `Basic ${WebPublicToken}`;
		}
		switch (this.simulationDevice) {
			case deviceList.Android:
			case deviceList.IPhone:
				return `Basic ${await this._getPublicToken()}`;

			default:
				throw new Error('Not implemented.');
		}
	}

	protected _processAuthResponse(response: AnonymousAuth | AccountAuth) {
		if (this.isAnonymous) {
			this.loadSessionFromData({
				accessToken: response.access_token,
				expiration: new Date(Date.now() + response.expires_in * 1000),
			});
		} else {
			assert('account_id' in response);

			this.accountId = response.account_id;
			this.profileId = response.profile_id;
			this.region = response.country;

			this.loadSessionFromData({
				accessToken: response.access_token,
				refreshToken: response.refresh_token,
				expiration: new Date(Date.now() + response.expires_in * 1000),
			});
		}
	}

	public async getAnonymousToken() {
		const headers = new Headers({
			'User-Agent': this.userAgent,
		});
		const payload = new URLSearchParams({
			grant_type: 'client_id',
		});

		if (this.simulationDevice.type === DeviceType.Web) {
			headers.set('Authorization', `Basic ${BasicWebAnonymousToken}`);
		} else {
			headers.set('Authorization', await this._getBaseAuth());
			payload.append('scope', 'offline_access');
			this._addDeviceInfo(headers, payload);
		}

		// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
		const response = await this.requestJson(
			HttpMethod.POST,
			ApiHost.Web,
			'/auth/v1/token',
			{
				headers,
				payload,
				omitSession: true,
			}
		) as AnonymousAuth;
		this.loadSessionFromData({
			accessToken: response.access_token,
			expiration: new Date(Date.now() + response.expires_in * 1000),
		});
		return response;
	}

	public async login() {
		if (this.simulationDevice.type === DeviceType.Web) {
			// POST https://sso.crunchyroll.com/api/login
			// body format: json
			// email: "(email)"
			// eventSettings: {}
			// password: "password"
			// recaptchaToken: "(recaptchaV3EnterpriseToken)"
			// return set-cookie etp_rt=uuid; Path=/; Domain=crunchyroll.com; Secure; HttpOnly
			throw new Error('Not implemented. Please use session.loginByToken(etpToken) instead.');
		}

		if (!this.#email || !this.#password) {
			throw new Error('missing email or password.');
		}

		const headers = new Headers();
		const payload = new URLSearchParams({
			username: this.#email,
			password: this.#password,
			grant_type: 'password',
			scope: 'offline_access',
		});
		this._addDeviceInfo(headers, payload);
		// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
		const response = await this.requestJson(
			HttpMethod.POST,
			ApiHost.Web,
			'/auth/v1/token',
			{
				headers: {
					Authorization: await this._getBaseAuth(),
				},
				payload,
				omitSession: true,
			}
		) as AccountAuth;
		this._processAuthResponse(response);
		return response;
	}

	/**
	 * 利用 etpToken 或 refreshToken 登入
	 *
	 * @param {string} token etpToken 或 refreshToken
	 */
	public async loginByToken(token: string) {
		let success = false;
		const previousIsAnonymous = this._isAnonymous;
		this._isAnonymous = false;
		this.#refreshToken = token;
		try {
			await this.refreshAuthorized();
			success = true;
			await this._doAutoSave();
		} finally {
			if (!success) {
				this._isAnonymous = previousIsAnonymous;
				this.#refreshToken = undefined;
			}
		}
	}

	public async refreshAuthorized() {
		if (this.isAnonymous) {
			throw new Error('Anonymous users should refresh their tokens via .getAnonymousToken()');
		}

		if (!this.#refreshToken) {
			throw new Error('refreshToken is missing.');
		}

		const headers = new Headers({
			'User-Agent': this.userAgent,
			Authorization: await this._getBaseAuth(),
		});
		const payload = new URLSearchParams();

		if (this.simulationDevice.type === DeviceType.Web) {
			payload.append('grant_type', 'etp_rt_cookie');
			headers.append('Cookie', `etp_rt=${this.#refreshToken}`);
		} else {
			payload.append('scope', 'offline_access');
			payload.append('grant_type', 'refresh_token');
			payload.append('refresh_token', this.#refreshToken);
		}
		this._addDeviceInfo(headers, payload);

		try {
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
			const response = await this.requestJson(
				HttpMethod.POST,
				ApiHost.Web,
				'/auth/v1/token',
				{
					headers,
					payload,
					omitSession: true,
				}
			) as AccountAuth;
			this._processAuthResponse(response);
			return response;
		} catch (error) {
			if (
				(
					error instanceof AuthError ||
					error instanceof InvalidAuthTokenError ||
					(error instanceof HTTPError && error.status === 403)
				) &&
				this.sessionFile &&
				// eslint-disable-next-line security/detect-non-literal-fs-filename
				fs.existsSync(this.sessionFile)
			) {
				// 可能是拿到舊的無效 session
				await fs.promises.rm(this.sessionFile).catch(() => {});
			}
			throw error;
		}
	}

	public async switchProfile(profileId: UUID, signal?: AbortSignal): Promise<AccountAuth | false> {
		if (this.isAnonymous) {
			throw new Error('Anonymous users can\'t have profile.');
		}

		if (!this.#refreshToken) {
			throw new Error('No refreshToken found.');
		}

		if (profileId === this.profileId) {
			// nothing to do.
			return false;
		}

		const headers = new Headers({
			'User-Agent': this.userAgent,
			Authorization: await this._getBaseAuth(),
		});
		const payload = new URLSearchParams();
		payload.append('grant_type', 'refresh_token_profile_id');
		payload.append('profile_id', profileId);

		if (this.simulationDevice.type === DeviceType.Web) {
			headers.append('Cookie', `etp_rt=${this.#refreshToken}`);
		} else {
			payload.append('scope', 'offline_access');
			payload.append('grant_type', 'refresh_token');
			payload.append('refresh_token', this.#refreshToken);
		}
		this._addDeviceInfo(headers, payload);

		try {
			// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion
			const response = await this.requestJson(
				HttpMethod.POST,
				ApiHost.Web,
				'/auth/v1/token',
				{
					headers,
					payload,
					signal,
					omitSession: true,
				}
			) as AccountAuth;
			this._processAuthResponse(response);
			return response;
		} catch (error) {
			if (error instanceof AuthError && error.errorJson.code === 'auth.obtain_access_token.forbidden') {
				throw new Error(`Profile ${profileId} not found.`);
			}
			throw error;
		}
	}

	public async start() {
		if (this._isAnonymous) {
			await this.getAnonymousToken();
			await this._doAutoSave();
		} else if (this.isAuthorized) {
			await this.retrieveSession();
		} else {
			await this.login();
			await this._doAutoSave();
		}
	}

	protected _calculateSessionDataHash() {
		const hash = crypto.createHash('sha256');
		if (this.#accessToken) {
			hash.update(`accessToken=${this.#accessToken};\n`);
		}
		if (this.#refreshToken) {
			hash.update(`refreshToken=${this.#refreshToken};\n`);
		}
		if (this.#expiration) {
			hash.update(`expiration=${+new Date(this.#expiration)};\n`);
		}
		return hash.digest('hex');
	}

	async #request(
		method: string,
		host: ApiHost,
		pathname: string,
		{ params, headers, payload, omitSession, signal }: RequestExtra = {}
	): Promise<string> {
		const url = new URL(pathname, `https://${host}`);
		if (params) {
			if (!(params instanceof URLSearchParams)) {
				params = new URLSearchParams(params);
			}
			for (const [key, value] of params) {
				url.searchParams.set(key, value);
			}
		}

		const sameSiteContext: GetCookiesOptions['sameSiteContext'] = 'strict'; // 所有請求都是模擬 XMLHTTPRequest / fetch，不適用 lax

		headers = new Headers(headers);
		if (!headers.has('Authorization') && !omitSession) {
			await this.retrieveSession();
			headers.set('Authorization', `Bearer ${this.#accessToken}`);
		}
		headers.set('Connection', 'Keep-Alive');
		headers.set('User-Agent', this.userAgent);
		headers.append('Cookie', this.#cookieJar.getCookieStringSync(url.href, {
			sameSiteContext,
		}));
		let referrer: string;
		if (this.simulationDevice.type === DeviceType.Web) {
			headers.set('Origin', 'https://www.crunchyroll.com');
			referrer = 'https://www.crunchyroll.com/';
		} else {
			referrer = '';
		}

		const request = new Request(url, {
			method,
			headers,
			body: payload,
			referrer,
			signal: signalAttachTimeout(signal),
		});
		const response = await this.#fetch(request);
		const isCfErrorPage = (
			cfCustom5xxCodes.has(response.status) ||
			(
				response.status === 403 &&
				(
					response.headers.get('cf-mitigated') === 'challenge' ||
					response.headers.get('content-type')?.includes('text/html')
				)
			)
		);
		if (!isCfErrorPage) {
			const now = response.headers.has('Date') ? new Date(response.headers.get('Date')!) : new Date();
			for (const setCookie of response.headers.getSetCookie()) {
				this.#cookieJar.setCookieSync(setCookie, response.url, {
					sameSiteContext,
					ignoreError: true,
					now,
				});
			}
		}
		try {
			if (response.ok) {
				return response.text();
			}

			const loggingUrl = url.href.split('?')[0];
			if (response.status === 404) {
				// Crunchyroll 的 404 根本不返回 JSON
				// 而是返回一般的 404 HTML 頁面
				// 故捨棄不用
				throw new NotFoundError(loggingUrl);
			}

			const text = await response.text();
			if (text.charAt(0) === '{') {
				const json = JSON.parse(text) as CrunchyrollErrorJSON;
				if (InvalidAuthTokenError.test(json.code)) {
					throw new InvalidAuthTokenError(json, loggingUrl, response.status);
				} else if (AuthError.test(json.code)) {
					throw new AuthError(json, loggingUrl, response.status);
				} else if (ResourceNotFoundError.test(json.code)) {
					throw new ResourceNotFoundError(json, loggingUrl, response.status);
				} else if (TooManyActiveStreamsError.ERROR_MSG === json.error) {
					throw new TooManyActiveStreamsError(json, loggingUrl, response.status);
				}
				throw new JSONError(json, loggingUrl, response.status);
			} else {
				throw new PlainTextError(text, loggingUrl, response.status);
			}
		} finally {
			safeCancelBody(response);
		}
	}

	async #requestJson<J>(...args: Parameters<Session['request']>): Promise<J> {
		return JSON.parse(await this.#request(...args)) as J;
	}

	public async request<
		M extends HttpMethod,
		H extends ApiHost,
		R extends string,
		Resp extends GetApiResponse<M, H, R> = GetApiResponse<M, H, R>
	>(
		method: IsNever<Resp> extends true ? never : M,
		host: IsNever<Resp> extends true ? never : H,
		pathname: IsNever<Resp> extends true ? never : R,
		extra?: IsNever<Resp> extends true ? never : RequestExtra,
	): Promise<string>;
	public async request(...args: Parameters<Session['request']>) {
		return this.#request(...args);
	}

	public async requestJson<
		M extends HttpMethod,
		H extends ApiHost,
		R extends string,
		Resp extends GetApiJsonResponse<M, H, R> = GetApiJsonResponse<M, H, R>
	>(
		method: IsNever<Resp> extends true ? never : M,
		host: IsNever<Resp> extends true ? never : H,
		pathname: IsNever<Resp> extends true ? never : R,
		extra?: IsNever<Resp> extends true ? never : RequestExtra,
	): Promise<Resp>;
	// public async requestJson<J>(...args: Parameters<Session['request']>): Promise<J>;
	public async requestJson<J>(...args: Parameters<Session['request']>): Promise<J> {
		return this.#requestJson(...args);
	}

	protected get _isCmsTokenExpired() {
		return this._cmsToken && Date.now() >= new Date(this._cmsToken.cms_web.expires).getTime();
	}

	public async loadCmsBucketToken(force = false): Promise<void> {
		this._assertAuthorized();

		if (!force && this._cmsToken && !this._isCmsTokenExpired) {
			return;
		}

		this._cmsToken = await this.requestJson(
			HttpMethod.GET,
			ApiHost.Web,
			'/index/v2'
		);
	}

	/**
	 * @param {string} route
	 * @param {RequestExtra} [extra]
	 * @param {boolean} [forceSignedCms] 強制使用 signed cms api (/cms/v2) 而不是 /content/v2/cms
	 */
	public async requestCmsApi<
		R extends string,
		Resp extends CmsApiResp<R> = CmsApiResp<R>
	>(
		route: IsNever<Resp> extends true ? never : R,
		extra?: IsNever<Resp> extends true ? never : RequestExtra,
		forceSignedCms?: boolean
	): Promise<Resp>;
	public async requestCmsApi<J>(
		route: string,
		extra?: RequestExtra,
		forceSignedCms = false
	): Promise<J> {
		this._assertAuthorized();

		if (forceSignedCms || this.preferSignedCms) {
			await this.loadCmsBucketToken();
		}

		if (this._cmsToken) {
			extra ??= {};
			extra.params ??= new URLSearchParams();
			if (!(extra.params instanceof URLSearchParams)) {
				extra.params = new URLSearchParams(extra.params);
			}
			extra.params.append('Policy', this._cmsToken.cms_web.policy);
			extra.params.append('Signature', this._cmsToken.cms_web.signature);
			extra.params.append('Key-Pair-Id', this._cmsToken.cms_web.key_pair_id);

			return this.#requestJson(
				HttpMethod.GET,
				ApiHost.Web,
				`/cms/v2${this._cmsToken.cms_web.bucket}${route}`
			);
		} else {
			return this.#requestJson(
				HttpMethod.GET,
				ApiHost.Web,
				`/content/v2/cms${route}`
			);
		}
	}
}
