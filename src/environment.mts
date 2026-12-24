import { AssertionError } from 'node:assert';
import type { UUID } from 'node:crypto';
import path from 'node:path';

import { mkdirpAsync, File } from './fs.mjs';
import type { AllowedSimulatingDevice } from './lib/crunchyroll-api/device.mjs';

const environmentFile = new File(path.join(path.dirname(import.meta.dirname), '.env'));
if (environmentFile.existsSync()) {
	process.loadEnvFile(environmentFile.pathname);
}

function toBool(input: string | undefined) {
	return !!(input && !['0', 'false'].includes(String(input).toLowerCase()));
}

const ThrowEnvironment = Symbol();

type RemoveNoStringValue<V> = V extends infer T extends string ? T : never;

function getEnvironment<V extends string>(key: string, defaultValue?: typeof ThrowEnvironment | string): V;
function getEnvironment<V extends string>(key: string, required: false): V | undefined;
function getEnvironment(
	key: string,
	defaultValue: string | false | typeof ThrowEnvironment = ThrowEnvironment
): string | void {
	const value = process.env[key];

	if (value) {
		return value;
	}

	if (defaultValue === ThrowEnvironment) {
		throw new AssertionError({
			message: `Environment value missing: ${key}`,
		});
	} else if (typeof defaultValue === 'string') {
		return defaultValue;
	}
}

const projectRoot = path.resolve(import.meta.dirname, '..');

export const ProxyUrl = getEnvironment('ALL_PROXY', false) ||
	getEnvironment('HTTPS_PROXY', false) ||
	getEnvironment('HTTP_PROXY', false);

export const BotToken = getEnvironment('TELEGRAM_BOT_TOKEN');

export const TargetChat = {
	destination: getEnvironment('TELEGRAM_DEST_CHAT'),
	destinationOld: getEnvironment('TELEGRAM_DEST_OLD_CHAT'),
	destinationCn: getEnvironment('TELEGRAM_DEST_CN_CHAT'),
	debug: getEnvironment('TELEGRAM_DEBUG_CHAT'),
	subtitlesCache: getEnvironment('TELEGRAM_SUBTITLES_CACHE_CHAT'),
	notify: getEnvironment('TELEGRAM_NOTIFY_CHAT'),
	notifySrt: getEnvironment('TELEGRAM_NOTIFY_SRT_CHAT'),
} as const;

type AllowedSimulatingDeviceString = RemoveNoStringValue<AllowedSimulatingDevice>;

export const CrunchyrollOptions = {
	username: getEnvironment('CRUNCHYROLL_USERNAME'),
	password: getEnvironment('CRUNCHYROLL_PASSWORD'),
	userAgent: getEnvironment('CRUNCHYROLL_USERAGENT'),
	refreshToken: getEnvironment('CRUNCHYROLL_REFRESH_TOKEN', false),
	sessionFile: path.resolve(projectRoot, getEnvironment('CRUNCHYROLL_SESSION_FILE')),
	sessionFileKey: getEnvironment('CRUNCHYROLL_SESSION_FILE_KEY'),
	deviceId: getEnvironment<UUID>('CRUNCHYROLL_DEVICE_ID'),
	deviceType: getEnvironment('CRUNCHYROLL_DEVICE_TYPE', false),
	deviceName: getEnvironment('CRUNCHYROLL_DEVICE_NAME', false),
	type: getEnvironment<AllowedSimulatingDeviceString>('CRUNCHYROLL_TYPE', false),
	playStreamType: getEnvironment<AllowedSimulatingDeviceString>('CRUNCHYROLL_PLAY_STREAM_TYPE', false),
	disablePremium: toBool(process.env.CRUNCHYROLL_DISABLE_PREMIUM),
} as const;

const subtitlesPath = path.resolve(projectRoot, getEnvironment('SUBTITLES_FILE_PREFIX'));
export const FilePrefix = {
	seasonInfo: path.resolve(projectRoot, getEnvironment('SEASON_INFO_FILE_PREFIX')),
	subtitles: subtitlesPath,
	converted: path.join(subtitlesPath, 'converted'),
	uploadedFlags: path.resolve(projectRoot, getEnvironment('UPLOAD_FLAGS_FILE_PREFIX')),
} as const;
await mkdirpAsync(FilePrefix.seasonInfo);
await mkdirpAsync(FilePrefix.subtitles);
await mkdirpAsync(FilePrefix.uploadedFlags);
await mkdirpAsync(FilePrefix.converted);

export const JsonFileOption = {
	noGzip: toBool(process.env.JSON_NO_GZIP),
	noSymlink: toBool(process.env.JSON_NO_SYMLINK),
} as const;

export const NameMapUpstream = getEnvironment('NAME_MAP_UPSTREAM');

const GeminiToken = getEnvironment('GEMINI_TOKEN', false);
export const Gemini = GeminiToken ? {
	Token: GeminiToken,
	Model: getEnvironment('GEMINI_MODEL'),
} : false;

const UseAuth = getEnvironment('USE_AUTH', false);
export const Auth = UseAuth ? {
	Public: getEnvironment('AUTH_PUBLIC', false),
	Private: getEnvironment('AUTH_PRIVATE'),
	TrustedPublic: getEnvironment('AUTH_TRUSTED_PUBLIC').split(';'),
} : false;
