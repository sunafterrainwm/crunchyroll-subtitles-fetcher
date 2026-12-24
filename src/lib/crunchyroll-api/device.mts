import { type InspectOptionsStylized, inspect } from 'node:util';

export enum DeviceType {
	Web = 'web',
	Console = 'console',
	TV = 'tv',
	Android = 'android',
	IOS = 'ios',
}

class Device<T extends DeviceType, S extends string> {
	#type: T;
	#subType: S;

	public constructor(type: T, subType: S) {
		this.#type = type;
		this.#subType = subType;
	}

	public get type() {
		return this.#type;
	}

	public get subType() {
		return this.#subType;
	}

	public [inspect.custom](depth: number, options: InspectOptionsStylized) {
		if (depth < 0) {
			return options.stylize('[Device]', 'special');
		}

		return `${options.stylize('Device', 'special')}<${options.stylize(this.asPlayStream(), 'string')}>`;
	};

	public toJSON() {
		return {
			type: this.#type,
			subType: this.#subType,
		};
	}

	public asPlayStream(): DeviceToPlayStream<Device<T, S>> {
		return `${this.#type}/${this.#subType}`;
	}

	public toString(): DeviceToPlayStream<Device<T, S>> {
		return this.asPlayStream();
	}
}

export type { Device };

export type DeviceToPlayStream<D extends Device<DeviceType, string>> =
	D extends Device<infer T extends DeviceType, string>
		? D extends Device<DeviceType, infer S extends string>
			? `${T}/${S}`
			: never
		: never;

export const deviceList = {
	Chrome: new Device(DeviceType.Web, 'chrome'),
	Firefox: new Device(DeviceType.Web, 'firefox'),
	Safari: new Device(DeviceType.Web, 'safari'),
	Edge: new Device(DeviceType.Web, 'edge'),
	Fallback: new Device(DeviceType.Web, 'fallback'),
	Ps4: new Device(DeviceType.Console, 'ps4'),
	Ps5: new Device(DeviceType.Console, 'ps5'),
	Switch: new Device(DeviceType.Console, 'switch'),
	XBoxOne: new Device(DeviceType.Console, 'xbox_one'),
	Vidaa: new Device(DeviceType.TV, 'vidaa'),
	SamsungTV: new Device(DeviceType.TV, 'samsung'),
	LGTV: new Device(DeviceType.TV, 'lg'),
	RokuTV: new Device(DeviceType.TV, 'roku'),
	FireTV: new Device(DeviceType.TV, 'fire_tv'),
	AndroidTV: new Device(DeviceType.TV, 'android_tv'),
	Android: new Device(DeviceType.Android, 'phone'),
	AndroidTab: new Device(DeviceType.Android, 'tablet'),
	IPhone: new Device(DeviceType.IOS, 'phone'),
	IPad: new Device(DeviceType.IOS, 'ipad'),
} as const;

export type ValidDevice = typeof deviceList[keyof typeof deviceList];

const deviceAlias = {
	chrome: deviceList.Chrome,
	firefox: deviceList.Firefox,
	safari: deviceList.Safari,
	edge: deviceList.Edge,
	fallback: deviceList.Fallback,
	ps4: deviceList.Ps4,
	ps5: deviceList.Ps5,
	switch: deviceList.Switch,
	xboxone: deviceList.XBoxOne,
	vidaa: deviceList.Vidaa,
	samsungtv: deviceList.SamsungTV,
	lg: deviceList.LGTV,
	lgtv: deviceList.LGTV,
	roku: deviceList.RokuTV,
	rokutv: deviceList.RokuTV,
	firetv: deviceList.FireTV,
	androidtv: deviceList.AndroidTV,
	android: deviceList.Android,
	tablet: deviceList.AndroidTab,
	androidtab: deviceList.AndroidTab,
	iphone: deviceList.IPhone,
	ipad: deviceList.IPad,
} as const;

const playStreamMapDevice = Object.fromEntries(
	Object.values(deviceList)
		.map((device) => ([device.asPlayStream(), device]))
);

export type AllowedSimulatingDevice =
	| ValidDevice
	| DeviceToPlayStream<ValidDevice>
	| keyof typeof deviceList
	| keyof typeof deviceAlias;

export function validateSimulatingDevice(type: AllowedSimulatingDevice): ValidDevice {
	if (type instanceof Device) {
		return type;
	} else if (typeof type === 'string') {
		if (type in deviceList) {
			return deviceList[type as keyof typeof deviceList];
		} else if (type in deviceAlias) {
			return deviceAlias[type as keyof typeof deviceAlias];
		} else if (type in playStreamMapDevice) {
			return playStreamMapDevice[type];
		}
	}
	throw new Error(`Unknown type "${type}".`);
}

export const DefaultAndroidUserAgent = 'Crunchyroll/3.60.0 Android/13 okhttp/4.12.0';
export const DefaultAndroidDeviceName = 'RMX2170';
export const DefaultAndroidDeviceType = 'realme RMX2170';

export const DefaultIPhoneUserAgent = 'Crunchyroll/4.71.0 (bundle_identifier:com.crunchyroll.iphone; build_number:4052956.474096152) iOS/18.3.2 Gravity/4.71.0';
export const DefaultIPhoneDeviceName = 'iPhone';
export const DefaultIPhoneDeviceType = 'iPhone 13';

export const DefaultAndroidTVUserAgent = 'Crunchyroll/ANDROIDTV/3.45.0_22272 (Android 16; en-US; sdk_gphone64_x86_64)';

export const DefaultWebPlatformSuffix = ' on Windows';
