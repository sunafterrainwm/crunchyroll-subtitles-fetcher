import { apiClient } from '../apiClient.mjs';
import { CrunchyrollOptions } from '../environment.mjs';
import { PathFactory } from '../files.mjs';
import { JSONFile } from '../json.mjs';
import {
	type ObjectId,
	type Episode,
	EpisodeInfo,
	type IEpisode,
	type MediaStreamInfo,
	type SubtitlesLocale
} from '../lib/crunchyroll-api/index.mjs';
import { type ILoggingFlow, NullLoggingFlow } from '../logging/loggingFlow.mjs';
import { fetch } from '../network.mjs';
import { chineseSubCrunchyrollLangMap } from '../utils.mjs';

export const chineseSubLangs = Object.values(chineseSubCrunchyrollLangMap);

export function getEpisodeNumber(episode: EpisodeInfo): number | string | undefined {
	return episode.episodeNumber ??
		(episode.seasonTitle.toLowerCase() === episode.title.toLowerCase() ? undefined : episode.title);
}

function getMarkForEpisode(episode: EpisodeInfo): string {
	const episodeNumber = getEpisodeNumber(episode);
	return episodeNumber ?
		`"${episode.seasonTitle}"#${typeof episodeNumber === 'string' ? `"${episodeNumber}"` : episodeNumber} [${episode.id}]` :
		`"${episode.seasonTitle}" [${episode.id}]`;
}

export async function saveEpisodeInfoToFile(episode: EpisodeInfo): Promise<void> {
	const file = JSONFile.fromFile<IEpisode>(PathFactory.episodeInfo(episode.id), { writeMode: true });
	await file.writeJsonAsync(episode.raw);
}

export async function loadEpisodeInfoFromFile(episodeId: ObjectId): Promise<EpisodeInfo | undefined> {
	const file = JSONFile.fromFile<IEpisode>(PathFactory.episodeInfo(episodeId));
	const info = await file.readJsonAsync();
	return info ? new EpisodeInfo(info) : undefined;
}

export function getMatchLanguages(episode: EpisodeInfo): SubtitlesLocale[] {
	if (episode.subtitleLocales.length === 0) {
		return [];
	}

	const languages: SubtitlesLocale[] = [];
	for (const language of chineseSubLangs) {
		if (episode.subtitleLocales.includes(language)) {
			languages.push(language);
		}
	}

	return languages;
}

export function isEpisodeAbleToFetch(
	episode: EpisodeInfo,
	loggingFlow: ILoggingFlow = new NullLoggingFlow()
): boolean {
	const mark = getMarkForEpisode(episode);

	if (!episode.isAvailable) {
		loggingFlow.appendLog('warn', `Skipping ${mark}: Unavailable (availabilityStatus = ${episode.availabilityStatus}).`);
		return false;
	} else if (episode.isPremiumOnly && (apiClient.isAnonymous || CrunchyrollOptions.disablePremium)) {
		loggingFlow.appendLog('warn', `Skipping ${mark}: Premium Episode.`);
		return false;
	}

	return true;
}

export function getLanguagesToDownload(
	episode: EpisodeInfo,
	testLanguages: SubtitlesLocale[] = chineseSubLangs
): SubtitlesLocale[] {
	const mark = getMarkForEpisode(episode);

	const languages: SubtitlesLocale[] = [];
	for (const language of testLanguages) {
		if (
			episode.subtitleLocales.includes(language) &&
			!PathFactory.languageSubtitles(episode.id, language).existsSync()
		) {
			console.info(`${mark}: Detected ${language} subtitles not downloaded, added to queue.`);
			languages.push(language);
		}
	}

	return languages;
}

async function downloadSubtitlesByLanguage(
	streams: MediaStreamInfo,
	language: SubtitlesLocale,
	forceReDownload = false
): Promise<void> {
	const targetFile = PathFactory.languageSubtitles(streams.mediaId, language);

	if (targetFile.existsSync() && !forceReDownload) {
		return;
	}

	const subtitleStream = Object.entries(streams.subtitles)
		.find(([, subtitles]) => subtitles.language === language)?.[1];

	if (!subtitleStream || !('url' in subtitleStream)) {
		throw new Error(`No valid subtitles found for ${streams.mediaId} in ${language}.`);
	}

	const response = await fetch(subtitleStream.url);
	// const buffer = Buffer.from(await response.arrayBuffer());
	const subtitlesText = await response.text();
	const buffer = Buffer.from(subtitlesText.toWellFormed(), 'utf8');

	await targetFile.writeFileAsync(buffer);
}

export async function downloadSubtitles(
	episode: Episode,
	languages: SubtitlesLocale[] = chineseSubLangs,
	forceReDownload = false
): Promise<SubtitlesLocale[]> {
	if (!forceReDownload) {
		languages = getLanguagesToDownload(episode, languages);
	}

	// log total languages to download & is forceReDownload
	console.info(`${getMarkForEpisode(episode)}: ${languages.length} languages to download (forceReDownload = ${forceReDownload}).`);

	if (languages.length > 0) {
		const streams = await episode.getStreamsInfo();
		for (const language of languages) {
			await downloadSubtitlesByLanguage(streams, language, forceReDownload);
		}
	}

	return languages;
}

export async function downloadSubtitlesWithData(
	episode: EpisodeInfo,
	stream: MediaStreamInfo,
	languages: SubtitlesLocale[] = chineseSubLangs,
	forceReDownload = false
): Promise<SubtitlesLocale[]> {
	if (!forceReDownload) {
		languages = getLanguagesToDownload(episode, languages);
	}

	// log total languages to download & is forceReDownload
	console.info(`[${getMarkForEpisode(episode)}]: ${languages.length} languages to download (forceReDownload = ${forceReDownload}).`);

	if (languages.length > 0) {
		for (const language of languages) {
			await downloadSubtitlesByLanguage(stream, language, forceReDownload);
		}
	}

	return languages;
}

export function getDownloadedSubtitlesLanguages(episodeId: ObjectId): SubtitlesLocale[] {
	const languages: SubtitlesLocale[] = [];
	for (const language of chineseSubLangs) {
		if (PathFactory.languageSubtitles(episodeId, language).existsSync()) {
			languages.push(language);
		}
	}
	return languages;
}

export async function getDownloadedSubtitles(
	episodeId: ObjectId,
	subtitleLanguage: string
): Promise<Buffer> {
	const targetFile = PathFactory.languageSubtitles(episodeId, subtitleLanguage);

	if (targetFile.existsSync()) {
		return await targetFile.readFileAsync();
	}

	throw new Error(`Target ${targetFile.basename} no exists.`);
}
