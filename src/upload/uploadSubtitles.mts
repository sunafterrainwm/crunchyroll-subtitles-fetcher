import assert from 'node:assert';

import { InputFile } from 'grammy';

import { getEpisodeNumber, getDownloadedSubtitles } from '../download/episodeSubtitles.mjs';
import { TargetChat } from '../environment.mjs';
import { sendMessageRetry, EntitiesFactory, escapeTag, sendDocumentRetry, sendMediaGroupRetry } from './messages.mjs';
import { PathFactory } from '../files.mjs';
import type { EpisodeInfo, SubtitlesLocale } from '../lib/crunchyroll-api/index.mjs';
import type { ILoggingFlow } from '../logging/loggingFlow.mjs';
import { getConvertedFile } from '../transform/chineseConversion.mjs';
import { getTranslator } from '../transform/getTranslator.mjs';
import { matchSeasonTitle } from '../transform/nameMap.mjs';
import { getSeasonInfo } from '../transform/seasonInfo.mjs';
import { simpleParseAssOrSrt } from '../transform/subtitles.mjs';

export async function uploadSubtitlesAss(
	loggingFlow: ILoggingFlow,
	episode: EpisodeInfo,
	languages: SubtitlesLocale[],
	signal?: AbortSignal
): Promise<void> {
	const seasonInfo = await getSeasonInfo(episode.seasonId);
	const chineseSeasonTitle = seasonInfo ?
		seasonInfo.name :
		await matchSeasonTitle(episode.seasonTitle, episode.seriesTitle);
	const filenameSeasonTitle = seasonInfo && seasonInfo.filename || chineseSeasonTitle;

	const episodeNumber = getEpisodeNumber(episode);
	const episodeNumberFilename = typeof episodeNumber === 'number' ? `EP${String(episodeNumber).padStart(2, '0')}` : episodeNumber;
	const episodeNumberDisplay = typeof episodeNumber === 'number' ? `第${episodeNumber}集` : episodeNumber;
	loggingFlow.appendLog(
		'info',
		'Found Crunchyroll Chinese subtitles:',
		[
			`series=${episode.seriesTitle} (${episode.seriesId})`,
			`season=${episode.seasonTitle} (${episode.seasonId})`,
			`episode=${episode.title} (${episode.id})`,
			`languages=${languages.join(',')}`,
		]
	);
	const infos = [
		`${chineseSeasonTitle || episode.seasonTitle}`,
		[episodeNumberDisplay, episode.title].map((x) => x?.trim()).filter(Boolean).join(' - '),
		`#Crunchyroll${chineseSeasonTitle ? ` #${escapeTag(chineseSeasonTitle)}` : ''}`,
		'',
		`seriesTitle=${episode.seriesTitle}`,
		`seriesSlug=${episode.seriesSlugTitle}`,
		`seriesId=${episode.seriesId}`,
		`seasonTitle=${episode.seasonTitle}`,
		`seasonId=${episode.seasonId}`,
		`episodeTitle=${episode.title}`,
		`episodeNumber=${episode.episodeNumber}`,
		`episodeId=${episode.id}`,
		...languages.map((language, index) => `language${index + 1}=${language}`),
		`hasSeasonInfo=${!!seasonInfo}`,
		`chineseSeasonTitle=${chineseSeasonTitle}`,
	];
	if (seasonInfo) {
		if (seasonInfo.tags) {
			infos.push(...seasonInfo.tags.map((tag, index) => `tag${index + 1}=${tag}`));
		}
		if (seasonInfo.filename) {
			infos.push(`filename=${seasonInfo.filename}`);
		}
	}
	await sendMessageRetry(
		TargetChat.notify,
		infos.join('\n'),
		{},
		signal
	);

	for (const language of languages) {
		const entities = new EntitiesFactory();
		entities.addText(`${chineseSeasonTitle || episode.seasonTitle} ${episodeNumberDisplay} ${episode.title}\n`);
		if (seasonInfo) {
			for (const tag of seasonInfo?.tags || [seasonInfo.name]) {
				entities.addText(`#${escapeTag(tag)}\n`);
			}
		} else {
			entities.addText(`#${escapeTag(episode.seasonTitle)}\n`);
			if (chineseSeasonTitle && escapeTag(episode.seasonTitle) !== escapeTag(chineseSeasonTitle)) {
				entities.addText(`#${escapeTag(chineseSeasonTitle)}\n`);
			}
		}
		entities
			.addText('系列：')
			.addTextEntity(episode.seriesId, {
				type: 'text_link',
				url: `https://www.crunchyroll.com/series/${episode.seriesId}/${episode.seriesSlugTitle}`,
			})
			.addText(`\n季數：${episode.seasonId}`)
			.addText('\n集數：')
			.addTextEntity(episode.id, {
				type: 'text_link',
				url: `https://www.crunchyroll.com/watch/${episode.id}/${episode.slugTitle}`,
			})
			.addText(`\n字幕語言：${language}\n`)
			.addText('字幕來源：')
			.addTextEntity('Crunchyroll', {
				type: 'bold',
			})
			.addText('\n')
			.addText('#Crunchyroll #ASS');
		await sendDocumentRetry(
			TargetChat.subtitlesCache,
			new InputFile(
				await getDownloadedSubtitles(episode.id, language),
				filenameSeasonTitle ?
					`${filenameSeasonTitle} ${episodeNumberFilename}_Crunchyroll.${language}.ass` :
					`${episode.id}.${language}.ass`
			),
			{
				...entities.getCaptionOutput(),
			},
			signal
		);
	}
}

const TranslatorExtractFail = '（提取失敗）';

function hasUntranslatedSentences(subtitlesContent: string): boolean {
	const subtitlesLines = simpleParseAssOrSrt(subtitlesContent);
	for (const { text } of subtitlesLines) {
		let count = 0;
		for (const char of text.toLowerCase()) {
			const charCode = char.codePointAt(0)!;
			if (charCode >= 97 && charCode <= 122) { // 97 = a, 122 = z
				count++;
			}
		}
		if (count >= 10) {
			return true;
		}
	}
	return false;
}

export async function uploadSubtitlesSrt(
	loggingFlow: ILoggingFlow,
	episode: EpisodeInfo,
	force = false,
	signal?: AbortSignal
): Promise<void> {
	const seasonInfo = await getSeasonInfo(episode.seasonId);
	const loggingData = [
		`series=${episode.seriesTitle} (${episode.seriesId})`,
		`season=${episode.seasonTitle} (${episode.seasonId})`,
		`episode=${episode.episodeNumber} - ${episode.title} (${episode.id})`,
	];

	if (!seasonInfo) {
		loggingFlow.appendLog(
			'debug',
			'Skip uploading Crunchyroll Chinese srt subtitles because season info is not found:',
			loggingData
		);
		return;
	}

	const markFile = PathFactory.uploadedFlagMark(episode.id);
	if (!force && markFile.existsSync()) {
		loggingFlow.appendLog(
			'debug',
			'Skip uploading Crunchyroll Chinese srt subtitles because the flag file exists:',
			loggingData
		);
		return;
	}

	loggingFlow.appendLog(
		'info',
		'Uploading Crunchyroll Chinese srt subtitles:',
		loggingData
	);
	try {
		const episodeNumber = getEpisodeNumber(episode);
		const episodeNumberFilename = typeof episodeNumber === 'number' ? `EP${String(episodeNumber).padStart(2, '0')}` : episodeNumber;
		const episodeNumberDisplay = typeof episodeNumber === 'number' ? `第${episodeNumber}集` : episodeNumber;

		const { source, converted } = await getConvertedFile(episode, seasonInfo, true);
		const seasonNameFile = seasonInfo.filename || seasonInfo.name;
		const filePrefix = `${seasonNameFile} ${episodeNumberFilename}_Crunchyroll`;
		const entities = new EntitiesFactory();
		entities.addText(`${seasonInfo.name} ${episodeNumberDisplay} ${episode.title}\n`);
		for (const tag of seasonInfo?.tags || [seasonInfo.name]) {
			entities.addText(`#${escapeTag(tag)}\n`);
		}
		entities
			.addText('字幕來源：')
			.addTextEntity('Crunchyroll', {
				type: 'text_link',
				url: `https://www.crunchyroll.com/series/${episode.seriesId}/${episode.seriesSlugTitle}`,
			});

		const infos = [
			`${seasonInfo.name}`,
			[episodeNumberDisplay, episode.title].map((x) => x?.trim()).filter(Boolean).join(' - '),
			`#Crunchyroll${(seasonInfo?.tags || [seasonInfo.name]).map(title => ` #${escapeTag(title)}`).join('')}`,
			'',
			`file1=/${seasonNameFile}/CHT ${filePrefix}.srt`,
			`file2=/${seasonNameFile}/CHS ${filePrefix}.srt`,
			`seriesTitle=${episode.seriesTitle}`,
			`seriesSlug=${episode.seriesSlugTitle}`,
			`seriesId=${episode.seriesId}`,
			`episodeTitle=${episode.title}`,
			`episodeNumber=${episode.episodeNumber}`,
			`episodeNumberDisplay=${episodeNumberDisplay}`,
			`episodeId=${episode.id}`,
		];
		const translators: { language: string; translator: string }[] = [];
		if (seasonInfo.isChineseLicensee) {
			infos.push('isChineseLicensee=true');
		} else {
			let anyAssSource: string | false = false;
			if (source.hans) {
				const hansContent = await source.hans.readFileAsync('utf8');
				if (anyAssSource === false) {
					anyAssSource = hansContent;
				}
				const hansTranslator = await getTranslator(hansContent, loggingFlow, signal);
				translators.push({
					language: 'CHS',
					translator: `${hansTranslator || TranslatorExtractFail}`,
				});
			}
			if (source.hant) {
				const hantContent = await source.hant.readFileAsync('utf8');
				if (anyAssSource === false) {
					anyAssSource = hantContent;
				}
				const hantTranslator = await getTranslator(hantContent, loggingFlow, signal);
				translators.push({
					language: 'CHT',
					translator: `${hantTranslator || TranslatorExtractFail}`,
				});
			}
			if (translators) {
				entities.addText(`\n字幕譯者：${translators.map(({ language, translator }) => `${translator}（${language}）`).join('／')}`);

				for (const { language, translator } of translators) {
					infos.push(`translator${language}=${translator}`);
				}
			}

			entities.addText('\n\n');
			if (hasUntranslatedSentences(anyAssSource || '')) {
				entities.addTextEntity('此字幕疑似有沒有翻譯的句子。', { type: 'bold' });
				entities.addText('\n');
			}
			entities.addTextEntities('Crunchyroll 字幕提醒', [
				{ type: 'bold' },
				{ type: 'text_link', url: 'https://t.me/anime_chinese_subtitles/36658' },
			]);
			if ([
				'出租女友 第四季',
				'強者的新傳說',
				'渡同學的××瀕臨崩壞',
				'轉生成自動販賣機的我今天也在迷宮徘徊 第二季',
				'遊樂場少女的異文化交流',
			].includes(seasonInfo.name)) {
				entities.addText('\n');
				entities.addTextEntities('MyVideo 上架的 Crunchyroll 七月新番情報彙整', [
					{ type: 'bold' },
					{ type: 'text_link', url: 'https://t.me/anime_chinese_subtitles/32776' },
				]);
			}
		}

		await sendMessageRetry(
			TargetChat.notifySrt,
			infos.join('\n'),
			{},
			signal
		);

		assert(converted.hant, 'converted.hant is empty but converted.hant !== kEmptyFile');
		assert(converted.hans, 'converted.hans is empty but converted.hans !== kEmptyFile');
		await sendMediaGroupRetry(
			seasonInfo.category === 'old' ? TargetChat.destinationOld :
				(seasonInfo.category === 'cn' ? TargetChat.destinationCn :
					TargetChat.destination),
			[
				{
					type: 'document',
					media: converted.hant.getInputFile(filePrefix),
				},
				{
					type: 'document',
					media: converted.hans.getInputFile(filePrefix),
					...entities.getCaptionOutput(),
				},
			],
			{},
			signal
		);

		await markFile.touchAsync();
	} catch (error) {
		loggingFlow.appendLog(
			'error',
			`Failed to upload Crunchyroll Chinese srt subtitles: ${String(error)}`
		);
		throw error;
	}
}
