
import express from 'express';
import multer from 'multer';
import is from 'type-is';

import { isValidCrunchyrollObjectId, type ObjectId } from '../lib/crunchyroll-api/objectId.mjs';
import { assertMethodMatch, wrapApi, HTTPError, HTTPSuccess, HTTPStatus } from '../wrapApi.mjs';
import { assertValidCrunchyrollObjectId, isFormData, isMethod } from '../utils.mjs';
import { EpisodeInfo, IDownloadMediaStream, IEpisode, IMediaStream, MediaStreamInfo } from '../lib/crunchyroll-api/index.mjs';
import assert from 'node:assert';
import { getMatchLanguages, downloadSubtitlesWithData, saveEpisodeInfoToFile } from '../download/episodeSubtitles.mjs';
import { uploadSubtitlesAss, uploadSubtitlesSrt } from '../upload/uploadSubtitles.mjs';

const upload = multer({
	limits: {
		fieldSize: 102400, // 100KB
		fileSize: 10485760, // 10MB
	},
});

type TransferPlayStreamParameters = {
	episodeId: ObjectId;
};

/**
 * Handle the transfer for episode play stream.
 * Route: POST /submit/transferEpisode/:episodeId
 */
export const transferRoute = express.Router().use(
	isMethod(['POST']),
	isFormData,
	express.urlencoded({
		parameterLimit: 100000,
	}),
	upload.fields([
		{ name: 'episode', maxCount: 1 },
		{ name: 'stream', maxCount: 1 },
	]),
	wrapApi<TransferPlayStreamParameters>(
		async (loggingFlow, request) => {
			assertMethodMatch(['POST'], request);

			const { episodeId } = request.params;
			assertValidCrunchyrollObjectId(episodeId);

			let episodeJsonText: string | undefined;
			let episodeData: IEpisode;
			let streamJsonText: string | undefined;
			let streamData: IMediaStream | IDownloadMediaStream;

			if (is(request, 'urlencoded')) {
				episodeJsonText = request.body?.episode;
				streamJsonText = request.body?.stream;
			} else if (is(request, 'multipart')) {
				assert(!Array.isArray(request.files));
				episodeJsonText = request.files?.episode?.[0]?.buffer?.toString('utf-8');
				streamJsonText = request.files?.stream?.[0]?.buffer?.toString('utf-8');
			} else {
				throw new HTTPError({ status: HTTPStatus.InternalServerError });
			}

			try {
				assert(episodeJsonText);
				episodeData = JSON.parse(episodeJsonText);
				assert(episodeData);
				assert(episodeData?.id === episodeId);
				assert(episodeData?.series_id);
				assert(episodeData?.season_id);
			} catch (error) {
				console.error('Fail to parse field episode: ', error);
				throw new HTTPError({
					status: HTTPStatus.UnprocessableContent,
					detail: 'Fail to parse field episode.'
				});
			}

			try {
				assert(streamJsonText);
				streamData = JSON.parse(streamJsonText);
				assert(streamData);
				const streamVersion = streamData?.versions?.find(version => version.guid === episodeId);
				assert(streamVersion);
				assert(streamVersion.audio_locale === streamData.audioLocale);
				assert(streamVersion.season_guid === episodeData.season_id);
				let url = streamData?.url;
				assert(url);
				if (url.includes('?')) {
					url = url.slice(0, url.indexOf('?'));
					streamData.url = url;
				}
				assert(url.startsWith('https://www.crunchyroll.com/playback/') && url.includes(`/manifest/${episodeId}/`));
			} catch (error) {
				console.error('Fail to parse field stream: ', error);
				throw new HTTPError({
					status: HTTPStatus.UnprocessableContent,
					detail: 'Fail to parse field stream.'
				});
			}

			const episode = new EpisodeInfo(episodeData);
			const stream = new MediaStreamInfo(episodeId, streamData);

			const languages = getMatchLanguages(episode);
			try {
				const languagesToDownload = await downloadSubtitlesWithData(episode, stream, languages);
				if (languagesToDownload.length > 0) {
					loggingFlow.appendLog('info', `Fetching subtitles of episode "${episodeId}"...`);
					await saveEpisodeInfoToFile(episode);
					await uploadSubtitlesAss(loggingFlow, episode, languagesToDownload);
				}

				await uploadSubtitlesSrt(loggingFlow, episode, false);

				return new HTTPSuccess({
					downloaded: languagesToDownload,
				});
			} catch (error) {
				throw new HTTPError({
					status: HTTPStatus.InternalServerError,
					code: 'ERR_SOMETHING_ERROR',
				});
			}

		}
	)
);
