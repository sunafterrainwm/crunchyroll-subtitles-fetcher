import { getDownloadedSubtitlesLanguages } from '../../download/episodeSubtitles.mjs';
import type { SubtitlesLocale } from '../../lib/crunchyroll-api/locales.mjs';
import type { ObjectId } from '../../lib/crunchyroll-api/objectId.mjs';
import type { ILoggingFlow } from '../../logging/loggingFlow.mjs';
import type { IRequestLike, IResponse, ISuccessResponse } from '../typings.mjs';

export const ACTION = '/subtitles/list';

export interface IListExistsSubtitlesRequest extends IRequestLike {
	action: typeof ACTION;
	episodeIds: ObjectId[];
}

declare module '../typings.mjs' {
	interface IRequestDataDict {
		[ACTION]: IListExistsSubtitlesRequest;
	}
}

export interface IListExistsSubtitlesSuccessResponse extends ISuccessResponse {
	result: Record<ObjectId, SubtitlesLocale[]>;
}

export function process(
	requestData: IListExistsSubtitlesRequest,
	loggingFlow: ILoggingFlow
): IResponse<IListExistsSubtitlesSuccessResponse> {
	const episodeIds = requestData.episodeIds;
	const result: Record<ObjectId, SubtitlesLocale[]> = {};
	try {
		for (const episodeId of episodeIds) {
			result[episodeId] = getDownloadedSubtitlesLanguages(episodeId);
		}
		return {
			success: true,
			result,
		};
	} catch (error) {
		loggingFlow.appendLog('error', `Failed to list downloaded subtitles of episode "${episodeIds.join(',')}".`, [error]);
		return {
			success: false,
			error: 'ERR_SOMETHING_ERROR',
		};
	}
}
