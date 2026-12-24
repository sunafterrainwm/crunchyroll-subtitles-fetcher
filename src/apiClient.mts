import { CrunchyrollOptions } from './environment.mjs';
import { deviceList } from './lib/crunchyroll-api/device.mjs';
import type { ClientOptions } from './lib/crunchyroll-api/index.mjs';
import { Client } from './lib/crunchyroll-api/index.mjs';

const crunchyrollClientOptions: ClientOptions = {
	email: CrunchyrollOptions.username,
	password: CrunchyrollOptions.password,
	cacheTtl: 300,
	cacheMax: 30,
	sessionFile: CrunchyrollOptions.sessionFile,
	sessionFileKey: CrunchyrollOptions.sessionFileKey,
	deviceId: CrunchyrollOptions.deviceId,
	deviceName: CrunchyrollOptions.deviceName,
	deviceType: CrunchyrollOptions.deviceType,
	userAgent: CrunchyrollOptions.userAgent,
	type: CrunchyrollOptions.type || deviceList.IPhone,
	playStreamType: CrunchyrollOptions.playStreamType || deviceList.Android,
	autoSaveSession: true,
};
export const apiClient = new Client(crunchyrollClientOptions);
