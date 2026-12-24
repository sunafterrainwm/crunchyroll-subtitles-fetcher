import { downloadSubtitlesWithData, getMatchLanguages, saveEpisodeInfoToFile } from '../../download/episodeSubtitles.mjs';
import type { IEpisode, IMediaStream, IDownloadMediaStream } from '../../lib/crunchyroll-api/index.mjs';
import { EpisodeInfo, MediaStreamInfo } from '../../lib/crunchyroll-api/index.mjs';
import type { SubtitlesLocale } from '../../lib/crunchyroll-api/locales.mjs';
import { isValidCrunchyrollObjectId, type ObjectId } from '../../lib/crunchyroll-api/objectId.mjs';
import type { ILoggingFlow } from '../../logging/loggingFlow.mjs';
import { uploadSubtitlesAss, uploadSubtitlesSrt } from '../../upload/uploadSubtitles.mjs';
import type { IRequestLike, IResponse, ISuccessResponse } from '../typings.mjs';

export const ACTION = '/playStream/transfer';

export interface ITransferPlayStreamRequest extends IRequestLike {
	action: typeof ACTION;
	episodeId: ObjectId;
	episode: IEpisode;
	stream: IMediaStream | IDownloadMediaStream;
}

declare module '../typings.mjs' {
	interface IRequestDataDict {
		[ACTION]: ITransferPlayStreamRequest;
	}
}

export interface ITransferPlayStreamSuccessResponse extends ISuccessResponse {
	downloaded: SubtitlesLocale[];
}

export async function process(
	requestData: ITransferPlayStreamRequest,
	loggingFlow: ILoggingFlow
): Promise<IResponse<ITransferPlayStreamSuccessResponse>> {
	const episodeId = requestData.episodeId;
	if (!isValidCrunchyrollObjectId(episodeId)) {
		return {
			success: false,
			error: 'ERR_BAD_OBJECTID',
		};
	}
	if (
		typeof requestData.episode !== 'object' || !requestData.episode ||
		typeof requestData.stream !== 'object' || !requestData.stream
	) {
		return {
			success: false,
			error: 'ERR_BAD_PAYLOAD',
		};
	}
	const episode = new EpisodeInfo(requestData.episode);
	const stream = new MediaStreamInfo(episodeId, requestData.stream);

	const languages = getMatchLanguages(episode);
	try {
		const languagesToDownload = await downloadSubtitlesWithData(episode, stream, languages);
		if (languagesToDownload.length > 0) {
			loggingFlow.appendLog('info', `Fetching subtitles of episode "${episodeId}"...`);
			await saveEpisodeInfoToFile(episode);
			await uploadSubtitlesAss(loggingFlow, episode, languagesToDownload);
		}

		await uploadSubtitlesSrt(loggingFlow, episode, false);

		return {
			success: true,
			downloaded: languagesToDownload,
		};
	} catch (error) {
		loggingFlow.appendLog('error', `Failed to completion fetch subtitles of episode "${episode.id}".`, [error]);
		return {
			success: false,
			error: 'ERR_SOMETHING_ERROR',
		};
	}
}
