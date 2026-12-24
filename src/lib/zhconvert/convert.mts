import type { Static } from '@sinclair/typebox';
import { Type } from '@sinclair/typebox';
import { TypeCompiler } from '@sinclair/typebox/compiler';

const JapaneseConversionStrategy = Type.Union([
	Type.Literal('none', { description: '無（當成中文處理）' }),
	Type.Literal('protect', { description: '保護' }),
	Type.Literal('protectOnlySameOrigin', { description: '僅保護原文與日文相同的字' }),
	Type.Literal('fix', { description: '修正' }),
]);

const ConvertParameters = Type.Object({
	// 必填
	/** 將要被轉換的文字。 */
	text: Type.String({
		description: '將要被轉換的文字。',
	}),
	/** 所要使用的轉換器。 */
	converter: Type.Union([
		Type.Literal('Simplified', { description: '簡體化' }),
		Type.Literal('Traditional', { description: '繁體化' }),
		Type.Literal('China', { description: '中國化' }),
		Type.Literal('Hongkong', { description: '香港化' }),
		Type.Literal('Taiwan', { description: '台灣化' }),
		Type.Literal('Pinyin', { description: '拼音化' }),
		Type.Literal('Bopomofo', { description: '注音化' }),
		Type.Literal('Mars', { description: '火星化' }),
		Type.Literal('WikiSimplified', { description: '維基簡體化' }),
		Type.Literal('WikiTraditional', { description: '維基繁體化' }),
	], {
		description: '所要使用的轉換器。',
	}),

	// 字幕樣式
	/** 不希望被處理的樣式，以逗號分隔所組成的字串。 */
	ignoreTextStyles: Type.Optional(Type.Array(Type.String(), {
		description: '不希望被處理的樣式，以逗號分隔所組成的字串。',
		default: [],
	})),
	/** 指定哪些樣式為日文處理，並關閉自動猜測。 */
	jpTextStyles: Type.Optional(Type.Array(Type.String(), {
		description: '指定哪些樣式為日文處理，並關閉自動猜測。',
		default: [],
	})),

	// 日文的處理策略
	/** 日文樣式的處理策略。 */
	jpStyleConversionStrategy: Type.Optional(Type.Union([JapaneseConversionStrategy], {
		description: '日文樣式的處理策略。',
		default: 'protectOnlySameOrigin',
	})),
	/** 日文區域的處理策略。 */
	jpTextConversionStrategy: Type.Optional(Type.Union([JapaneseConversionStrategy], {
		description: '日文區域的處理策略。',
		default: 'protectOnlySameOrigin',
	})),

	// 自訂取代
	/** 設定模組啟用/停用。 */
	modules: Type.Optional(Type.Record(Type.String(), Type.Union([
		Type.Literal(-1),
		Type.Literal(0),
		Type.Literal(1),
	]), {
		description: '設定模組啟用/停用。',
		default: {},
	})),
	/** 轉換後的額外取代，格式 `原始字詞=取代字詞`。 */
	userPostReplace: Type.Optional(Type.Array(Type.String(), {
		description: '轉換後的額外取代，格式 `原始字詞=取代字詞`。',
		default: [],
	})),
	/** 轉換前的額外取代，格式 `原始字詞=取代字詞`。 */
	userPreReplace: Type.Optional(Type.Array(Type.String(), {
		description: '轉換前的額外取代，格式 `原始字詞=取代字詞`。',
		default: [],
	})),
	/** 保護字詞不被修改。 */
	userProtectReplace: Type.Optional(Type.Array(Type.String(), {
		description: '保護字詞不被修改。',
		default: [],
	})),

	// 差異比較
	/** 是否使用字元級別差異比較。 */
	diffCharLevel: Type.Optional(Type.Boolean({
		description: '是否使用字元級別差異比較。',
		default: false,
	})),
	/** 輸出結果包含多少行上下文。 */
	diffContextLines: Type.Optional(Type.Integer({
		description: '輸出結果包含多少行上下文。',
		minimum: 0,
		maximum: 4,
		default: 1,
	})),
	/** 是否啟用差異比較。 */
	diffEnable: Type.Optional(Type.Boolean({
		description: '是否啟用差異比較。',
		default: false,
	})),
	/** 是否忽略英文大小寫差異。 */
	diffIgnoreCase: Type.Optional(Type.Boolean({
		description: '是否忽略英文大小寫差異。',
		default: false,
	})),
	/** 是否忽略空格差異。 */
	diffIgnoreWhiteSpaces: Type.Optional(Type.Boolean({
		description: '是否忽略空格差異。',
		default: false,
	})),
	/** 所使用的輸出模板。 */
	diffTemplate: Type.Optional(Type.Union([
		Type.Literal('Inline'),
		Type.Literal('SideBySide'),
		Type.Literal('Unified'),
		Type.Literal('Context'),
		Type.Literal('JsonHtml'),
		Type.Literal('JsonText'),
	], {
		description: '所使用的輸出模板。',
		default: 'Inline',
	})),

	// 文本整理
	/** 是否根據文本格式進行清理。 */
	cleanUpText: Type.Optional(Type.Boolean({
		description: '是否根據文本格式進行清理。',
		default: false,
	})),
	/** 確保文本結尾處有一個換行符。 */
	ensureNewlineAtEof: Type.Optional(Type.Boolean({
		description: '確保文本結尾處有一個換行符。',
		default: false,
	})),
	/** 將行開頭的 Tab 轉換為空格數量，-1 表示不轉換。 */
	translateTabsToSpaces: Type.Optional(Type.Integer({
		description: '將行開頭的 Tab 轉換為空格數量，-1 表示不轉換。',
		minimum: -1,
		maximum: 8,
		default: -1,
	})),
	/** 是否移除行尾多餘空格。 */
	trimTrailingWhiteSpaces: Type.Optional(Type.Boolean({
		description: '是否移除行尾多餘空格。',
		default: false,
	})),
	/** 是否統一說話人連字號為半形減號。 */
	unifyLeadingHyphen: Type.Optional(Type.Boolean({
		description: '是否統一說話人連字號為半形減號。',
		default: false,
	})),
});
export type ConvertParameters = Static<typeof ConvertParameters>;
const compiler = TypeCompiler.Compile(ConvertParameters);

export type ConvertParametersPassThrough = {
	[K in keyof ConvertParameters]: Required<ConvertParameters>[K] extends object
		? undefined extends ConvertParameters[K] ? string | undefined : string
		: ConvertParameters[K]
};

/**
 * 將輸入的參數轉換成 API 可以識別的形式
 *
 * @param {ConvertParameters} parameters
 * @return {ConvertParametersPassThrough}
 */
export function ConvertParametersToApiParameters(
	parameters: ConvertParameters
): ConvertParametersPassThrough {
	if (!compiler.Check(parameters)) {
		const error = compiler.Errors(parameters).First()!;
		throw new Error(`Fail to match schema ConvertParameters: Path ${error.path}: ${error.message}`, { cause: error });
	}
	return {
		...parameters,
		ignoreTextStyles: parameters.ignoreTextStyles?.join(','),
		jpTextStyles: parameters.jpTextStyles?.join(','),
		modules: parameters.modules ? JSON.stringify(parameters.modules) : '{}',
		userPostReplace: parameters.userPostReplace?.join('\n'),
		userPreReplace: parameters.userPreReplace?.join('\n'),
		userProtectReplace: parameters.userProtectReplace?.join('\n'),
	};
}

export interface ConvertResponse {
	converter: string;
	text: string;
	diff: string | null;
	textFormat: string;
	usedModules: string[];
	jpTextStyles: string[];
}
