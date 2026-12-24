import type { RequestHandler } from 'express-serve-static-core';

import { PathFactory } from '../files.mjs';
import type { File } from '../fs.mjs';
import { chineseSubCrunchyrollLangMap, chineseSubVariantMap, assertValidCrunchyrollObjectId } from '../utils.mjs';
import { wrapApi, assertMethodMatch, HTTPSuccess } from '../wrapApi.mjs';

async function safeRemoveFile(file: File | false | undefined) {
	if (file && file.existsSync(true)) {
		await file.rmAsync(true);
	}
}

type ResetEpisodeParameters = { episodeId: string; };
export const resetEpisodeHandler: RequestHandler<ResetEpisodeParameters> = wrapApi<ResetEpisodeParameters>(
	async (_loggingFlow, request) => {
		assertMethodMatch(['POST'], request);

		const { episodeId } = request.params;
		assertValidCrunchyrollObjectId(episodeId);

		const episodeInfoPath = PathFactory.episodeInfo(episodeId);
		await safeRemoveFile(episodeInfoPath);

		const hansAss = PathFactory.languageSubtitles(episodeId, chineseSubCrunchyrollLangMap.hans);
		await safeRemoveFile(hansAss);
		const hantAss = PathFactory.languageSubtitles(episodeId, chineseSubCrunchyrollLangMap.hant);
		await safeRemoveFile(hantAss);

		const hansSrt = PathFactory.convertedSubtitles(episodeId, chineseSubVariantMap.hans);
		await safeRemoveFile(hansSrt);
		const hantSrt = PathFactory.convertedSubtitles(episodeId, chineseSubVariantMap.hant);
		await safeRemoveFile(hantSrt);

		const markFile = PathFactory.uploadedFlagMark(episodeId);
		await safeRemoveFile(markFile);

		return new HTTPSuccess();
	}
);
