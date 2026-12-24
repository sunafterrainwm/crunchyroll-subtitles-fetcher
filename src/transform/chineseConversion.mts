import assert from 'node:assert';

import { InputFile } from 'grammy';

import { type File } from '../fs.mjs';
import type { SeasonInfo } from './seasonInfo.mjs';
import { assToSrt, CleanupCallback } from './subtitles.mjs';
import { PathFactory } from '../files.mjs';
import type { EpisodeInfo } from '../lib/crunchyroll-api/index.mjs';
import type { ConvertParameters } from '../lib/zhconvert/index.mjs';
import { ZhConvertClient, ZhConvertError } from '../lib/zhconvert/index.mjs';
import type { ChineseVariant } from '../utils.mjs';
import { chineseSubVariantMap, chineseSubCrunchyrollLangMap } from '../utils.mjs';

const zhconvert = new ZhConvertClient();

type LanguageDetectedResult = {
	fromFile: File;
	needConverted: boolean;
};
type DetectedConvertedTargetFileReturn = {
	source: Record<ChineseVariant, File | false>;
	target: Record<ChineseVariant, LanguageDetectedResult>;
};
function detectedConvertedTargetFile(
	episode: EpisodeInfo,
	seasonInfo: SeasonInfo
): DetectedConvertedTargetFileReturn {
	let hantFile: File | false = PathFactory.languageSubtitles(
		episode.id,
		chineseSubCrunchyrollLangMap.hant
	);
	if (!hantFile.existsSync()) {
		hantFile = false;
	}
	let hansFile: File | false = PathFactory.languageSubtitles(
		episode.id,
		chineseSubCrunchyrollLangMap.hans
	);
	if (!hansFile.existsSync()) {
		hansFile = false;
	}

	if (!hantFile && !hansFile) {
		throw new Error(
			`No subtitles file found for episode ${episode.id} in any language.`
		);
	}

	const haveBothHansHant = !!hansFile && !!hantFile;
	const bothShouldConvert = seasonInfo.forceCovertHant || (!seasonInfo.isChineseLicensee && !haveBothHansHant);

	return {
		source: { hant: hantFile, hans: hansFile },
		target: {
			hant: {
				fromFile: hantFile || (hansFile as File),
				needConverted: bothShouldConvert || !hantFile || (seasonInfo.hantFix?.length ?? 0) > 0,
			},
			hans: {
				fromFile: hansFile || (hantFile as File),
				needConverted: bothShouldConvert || !hansFile || (seasonInfo.hansFix?.length ?? 0) > 0,
			},
		},
	};
}

const enum Lang {
	hans = 'CHS',
	hant = 'CHT',
}
export const enum ConvertStatus {
	Initial,
	OK,
	ConvertFail,
	ConvertFailUnknownError,
	EmptyFile,
}
class ConvertResponse {
	private constructor(
		protected readonly lang: Lang,
		public readonly status: ConvertStatus,
		protected readonly result?: string,
		protected readonly error?: Error
	) {}

	public static fromContent(lang: Lang, result: string) {
		return result ?
			new this(
				lang,
				ConvertStatus.OK,
				result,
				undefined
			) :
			new this(
				lang,
				ConvertStatus.EmptyFile,
				undefined,
				undefined
			);
	}

	public static fromErrorResponse(lang: Lang, error: Error) {
		return error instanceof ZhConvertError ?
			new this(
				lang,
				ConvertStatus.ConvertFail,
				undefined,
				error
			) :
			new this(
				lang,
				ConvertStatus.ConvertFailUnknownError,
				undefined,
				error
			);
	}

	public getContent(): Buffer | false {
		if (this.status === ConvertStatus.OK) {
			assert(this.result);
			return Buffer.from(this.result, 'utf8');
		}
		return false;
	}

	public getInputFile(filePrefix: string): InputFile {
		if (this.status === ConvertStatus.OK) {
			assert(this.result);
			return new InputFile(Buffer.from(this.result, 'utf8'), `${this.lang} ${filePrefix}.srt`);
		}
		const failFilename = this.lang === Lang.hans ? '繁简转换失败.txt' : '繁簡轉換失敗.txt';
		if (this.status === ConvertStatus.ConvertFail) {
			assert(this.error);
			return new InputFile(Buffer.from(String(this.error), 'utf8'), failFilename);
		}
		if (this.status === ConvertStatus.EmptyFile || this.status === ConvertStatus.ConvertFailUnknownError) {
			const langName = this.lang === Lang.hans ? 'zh-hans' : 'zh-hant';
			return new InputFile(Buffer.from(`Fail to convert subtitles to ${langName}.`, 'utf8'), failFilename);
		}
		assert(false);
	}
}

async function convertAndCutConvertInfo(lang: Lang, parameters: ConvertParameters): Promise<ConvertResponse> {
	try {
		const convertResult = await zhconvert.convert(parameters);
		const lines = convertResult.text.trim().split(/\r?\n/g);
		const filteredBlocks: string[] = [];
		let currentBlock: string[] = [];

		for (const line of lines) {
			if (line === '') {
				if (currentBlock.length > 0) {
					const blockIndex = Number.parseInt(currentBlock[0], 10);
					if (Number.isNaN(blockIndex) || blockIndex > 0) {
						filteredBlocks.push(currentBlock.join('\n'));
					}
					currentBlock = [];
				}
			} else {
				currentBlock.push(line);
			}
		}

		if (currentBlock.length > 0) {
			const blockIndex = Number.parseInt(currentBlock[0], 10);
			if (Number.isNaN(blockIndex) || blockIndex > 0) {
				filteredBlocks.push(currentBlock.join('\n'));
			}
		}

		return ConvertResponse.fromContent(lang, filteredBlocks.join('\n\n'));
	} catch (error) {
		console.error('[chineseConversion] Fail to convert Chinese subtitles:', error);
		return ConvertResponse.fromErrorResponse(lang, error as Error);
	}
}

interface ConvertedResult {
	source: Record<ChineseVariant, File | false>;
	converted: Record<ChineseVariant, ConvertResponse>;
}

export async function getConvertedFile(
	episode: EpisodeInfo,
	seasonInfo: SeasonInfo,
	forceReConvert = false
): Promise<ConvertedResult> {
	const { source, target } = detectedConvertedTargetFile(episode, seasonInfo);
	const convertedFiles: Record<ChineseVariant, File> = {
		hant: PathFactory.convertedSubtitles(episode.id, chineseSubVariantMap.hant),
		hans: PathFactory.convertedSubtitles(episode.id, chineseSubVariantMap.hans),
	};
	let hansFile: ConvertResponse,
		hantFile: ConvertResponse;

	const toSrt = (content: string) => assToSrt(
		content,
		seasonInfo.isChineseLicensee ? CleanupCallback.None : CleanupCallback.MachineTranslation,
		/* loose */ true
	);

	if (target.hans.needConverted) {
		if (!forceReConvert && convertedFiles.hans.existsSync()) {
			hansFile = ConvertResponse.fromContent(
				Lang.hans,
				await convertedFiles.hans.readFileAsync('utf8')
			);
		} else {
			const origContent = toSrt(await target.hans.fromFile.readFileAsync('utf8'));
			if (origContent === '') {
				throw new Error('toSrt EmptyFile');
			}
			hansFile = await convertAndCutConvertInfo(
				Lang.hans,
				{
					converter: 'China',
					text: origContent,
					userPostReplace: seasonInfo.hansFix,
					modules: {
						QuotationMark: 1,
					},
				}
			);
			const content = hansFile.getContent();
			if (content) {
				await convertedFiles.hans.writeFileAsync(content, 'utf8');
			}
		}
	} else {
		hansFile = ConvertResponse.fromContent(
			Lang.hans,
			toSrt(await target.hans.fromFile.readFileAsync('utf8'))
		);
	}

	if (target.hant.needConverted) {
		if (!forceReConvert && convertedFiles.hant.existsSync()) {
			hantFile = ConvertResponse.fromContent(
				Lang.hant,
				await convertedFiles.hant.readFileAsync('utf8')
			);
		} else {
			const origContent = toSrt(await target.hant.fromFile.readFileAsync('utf8'));
			if (origContent === '') {
				throw new Error('toSrt EmptyFile');
			}
			hantFile = await convertAndCutConvertInfo(
				Lang.hant,
				{
					converter: 'Taiwan',
					text: origContent,
					userPostReplace: seasonInfo.hantFix,
					modules: {
						QuotationMark: 1,
					},
				}
			);
			const content = hantFile.getContent();
			if (content) {
				await convertedFiles.hant.writeFileAsync(content, 'utf8');
			}
		}
	} else {
		hantFile = ConvertResponse.fromContent(
			Lang.hant,
			toSrt(await target.hant.fromFile.readFileAsync('utf8'))
		);
	}

	return {
		source,
		converted: {
			hans: hansFile,
			hant: hantFile,
		},
	};
}
