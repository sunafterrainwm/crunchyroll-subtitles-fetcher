import type { ObjectId } from '../objectId.mjs';
import type { IApiOptions, IWithLocaleApiOptions } from './base.mjs';
import { BaseApiMethods } from './base.mjs';
import { HttpMethod } from '../apiPaths.mjs';
import { ApiHost } from '../constants.mjs';
import type { AllowedSimulatingDevice } from '../device.mjs';
import { validateSimulatingDevice } from '../device.mjs';
import type { MediaStreamInfo, StreamToken } from '../structs/streams.mjs';
import { ActivatedStream, MediaStream, PlaybackVersion } from '../structs/streams.mjs';

const defaultApiVersion = PlaybackVersion.V2;
export type DefaultPlaybackApiVersion = typeof defaultApiVersion;

export interface IOpenStreamOptions<
	PV extends PlaybackVersion = DefaultPlaybackApiVersion
> extends IWithLocaleApiOptions {
	apiVersion?: PV;
	overridePlayStream?: AllowedSimulatingDevice
}

export abstract class StreamMethods extends BaseApiMethods {
	protected _getPlayStream(overridePlayStream?: AllowedSimulatingDevice) {
		const device = overridePlayStream ?
			validateSimulatingDevice(overridePlayStream) :
			(this.session.playStreamSimulationDevice || this.session.simulationDevice);

		return device.asPlayStream();
	}

	private async _getStreams(
		mediaId: ObjectId,
		{
			apiVersion = defaultApiVersion,
			locale,
			signal,
			closeSignal,
			overridePlayStream,
		}: IOpenStreamOptions & { closeSignal?: AbortSignal } = {}
	): Promise<MediaStream> {
		this._assertIsClient();

		const stream = new MediaStream(
			mediaId,
			await this.session.requestJson(
				HttpMethod.GET,
				ApiHost.Web,
				`/playback/v${apiVersion}/${mediaId}/${this._getPlayStream(overridePlayStream)}/play`,
				{
					params: {
						queue: 'false',
						locale: locale || this._locale,
					},
					signal,
				}
			),
			this,
			closeSignal
		);

		return stream;
	}

	/**
	 * 獲取一影片的流
	 *
	 * 取用完後請務必呼叫 stream.close() 或是用 `using` 關鍵字以免觸發同時播放的裝置數過多的錯誤
	 *
	 * @example
	 * {
	 *     await using stream = client.getPlayStream(episodeId, 'en-US', signal);
	 *     // do something ...
	 * }
	 *
	 * @see {ApiMethods#getStreamsInfo} 取得資訊後自動呼叫關閉函數
	 * @param {string} mediaId
	 * @param {IOpenStreamOptions} [options]
	 * @return {Promise<MediaStream>}
	 */
	public async getPlayStream<PV extends PlaybackVersion>(
		mediaId: ObjectId,
		options: IOpenStreamOptions<PV>
	): Promise<MediaStream<PV>>;
	public async getPlayStream(
		mediaId: ObjectId,
		options?: IOpenStreamOptions<never>
	): Promise<MediaStream<DefaultPlaybackApiVersion>>;
	public async getPlayStream(
		mediaId: ObjectId,
		options?: IOpenStreamOptions
	): Promise<MediaStream> {
		return this._getStreams(mediaId, options);
	}

	/**
	 * 獲取一影片的資訊並自動關閉流
	 *
	 * @example
	 * const info = await client.getStreamInfo();
	 * // do something ...
	 * // 視訊流已在上面的 await 期間就關閉了，無需手動關閉
	 *
	 * @param {string} mediaId
	 * @param {IOpenStreamOptions} [options]
	 * @return {Promise<MediaStream>}
	 */
	public async getStreamInfo<PV extends PlaybackVersion>(
		mediaId: ObjectId,
		options: IOpenStreamOptions<PV>
	): Promise<MediaStreamInfo<PV>>;
	public async getStreamInfo(
		mediaId: ObjectId,
		options?: IOpenStreamOptions<never>
	): Promise<MediaStreamInfo<DefaultPlaybackApiVersion>>;
	public async getStreamInfo(
		mediaId: ObjectId,
		options?: IOpenStreamOptions
	): Promise<MediaStreamInfo> {
		await using stream = await this._getStreams(mediaId, { ...options, closeSignal: options?.signal });

		return stream.asStreamInfo();
	}

	public async getDownloadStream<PV extends PlaybackVersion>(
		mediaId: ObjectId,
		options: IOpenStreamOptions<PV>
	): Promise<MediaStream<PV, true>>;
	public async getDownloadStream(
		mediaId: ObjectId,
		options?: IOpenStreamOptions<never>
	): Promise<MediaStream<DefaultPlaybackApiVersion, true>>;
	public async getDownloadStream(
		mediaId: ObjectId,
		{
			apiVersion = defaultApiVersion,
			locale,
			signal,
			closeSignal,
			overridePlayStream,
		}: IOpenStreamOptions & { closeSignal?: AbortSignal } = {}
	): Promise<MediaStream<DefaultPlaybackApiVersion, true>> {
		this._assertIsClient();

		const stream = new MediaStream<DefaultPlaybackApiVersion, true>(
			mediaId,
			await this.session.requestJson(
				HttpMethod.GET,
				ApiHost.Web,
				`/playback/v${apiVersion}/${mediaId}/${this._getPlayStream(overridePlayStream)}/download`,
				{
					params: {
						queue: 'false',
						locale: locale || this._locale,
					},
					signal,
				}
			),
			this,
			closeSignal
		);

		return stream;
	}

	public async getActivatedStreams({ signal }: IApiOptions = {}): Promise<ActivatedStream[]> {
		this._assertIsClient();

		const result = await this.session.requestJson(
			HttpMethod.GET,
			ApiHost.Web,
			'/playback/v1/sessions/streaming',
			{
				signal,
			}
		);
		return result.items.map((raw) => new ActivatedStream(raw, this));
	}

	public async deleteActiveStream(
		mediaId: ObjectId,
		token: StreamToken,
		{ signal }: IApiOptions = {}
	): Promise<void> {
		this._assertIsClient();

		await this.session.request(
			HttpMethod.DELETE,
			ApiHost.Web,
			`/playback/v1/token/${mediaId}/${token}`,
			{
				signal,
			}
		);
	}
}
