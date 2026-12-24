import pick from 'lodash-es/pick.js';

export enum Locale {
	arSA = 'ar-SA',
	caES = 'ca-ES',
	deDE = 'de-DE',
	enIN = 'en-IN',
	enUS = 'en-US',
	es419 = 'es-419',
	esES = 'es-ES',
	frFR = 'fr-FR',
	hiIN = 'hi-IN',
	idID = 'id-ID',
	itIT = 'it-IT',
	koKR = 'ko-KR',
	msMY = 'ms-MY',
	plPL = 'pl-PL',
	ptBR = 'pt-BR',
	ptPT = 'pt-PT',
	ruRU = 'ru-RU',
	taIN = 'ta-IN',
	teIN = 'te-IN',
	thTH = 'th-TH',
	trTR = 'tr-TR',
	viVN = 'vi-VN',
	zhCN = 'zh-CN',
	zhHK = 'zh-HK',
	zhTW = 'zh-TW',
}

const languageNameMap = {
	[Locale.arSA]: 'العربية',
	[Locale.caES]: 'Català',
	[Locale.deDE]: 'Deutsch',
	[Locale.enIN]: 'English (India)',
	[Locale.enUS]: 'English',
	[Locale.es419]: 'Español (América Latina)',
	[Locale.esES]: 'Español (España)',
	[Locale.frFR]: 'Français',
	[Locale.hiIN]: 'हिंदी',
	[Locale.idID]: 'Bahasa Indonesia',
	[Locale.itIT]: 'Italiano',
	[Locale.koKR]: '한국어',
	[Locale.msMY]: 'Bahasa Melayu',
	[Locale.plPL]: 'Polski',
	[Locale.ptBR]: 'Português (Brasil)',
	[Locale.ptPT]: 'Português (Portugal)',
	[Locale.ruRU]: 'Русский',
	[Locale.taIN]: 'தமிழ்',
	[Locale.teIN]: 'తెలుగు',
	[Locale.thTH]: 'ไทย',
	[Locale.trTR]: 'Türkçe',
	[Locale.viVN]: 'Tiếng Việt',
	[Locale.zhCN]: '中文 (简体)',
	[Locale.zhHK]: '中文 (繁体)',
};

const chineseAudioNameMapOverride = {
	[Locale.zhCN]: '中文 (普通话)',
	[Locale.zhHK]: '中文 (粵語)',
	[Locale.zhTW]: '中文 (國語)',
};

// https://static.crunchyroll.com/config/i18n/v3/audio_languages.json
export type AudioLocale = Locale;
export const audioLocaleNameMap = {
	...languageNameMap,
	...chineseAudioNameMapOverride,
} as Record<AudioLocale, string>;

// https://static.crunchyroll.com/config/i18n/v3/timed_text_languages.json
export type SubtitlesLocale =
	| Locale.arSA
	| Locale.caES
	| Locale.deDE
	| Locale.enUS
	| Locale.es419
	| Locale.esES
	| Locale.frFR
	| Locale.hiIN
	| Locale.idID
	| Locale.itIT
	| Locale.msMY
	| Locale.plPL
	| Locale.ptBR
	| Locale.ptPT
	| Locale.ruRU
	| Locale.taIN
	| Locale.teIN
	| Locale.thTH
	| Locale.trTR
	| Locale.viVN
	| Locale.zhCN
	| Locale.zhHK;

export const subtitlesLocaleNameMap = pick(languageNameMap, [
	Locale.enUS,
	Locale.idID,
	Locale.msMY,
	Locale.caES,
	Locale.deDE,
	Locale.es419,
	Locale.esES,
	Locale.frFR,
	Locale.itIT,
	Locale.plPL,
	Locale.ptBR,
	Locale.ptPT,
	Locale.viVN,
	Locale.trTR,
	Locale.ruRU,
	Locale.arSA,
	Locale.hiIN,
	Locale.taIN,
	Locale.teIN,
	Locale.zhCN,
	Locale.zhHK,
	Locale.thTH,
]) as Record<SubtitlesLocale, string>;

export type NoneSubtitlesLocale = 'none';
