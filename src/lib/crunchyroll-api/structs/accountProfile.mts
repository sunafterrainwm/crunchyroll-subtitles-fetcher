import type { UUID } from 'node:crypto';

import { Content } from './content.mjs';

export interface IMyAccountInfo {
	account_id: UUID;
	external_id: string;
	email: string;
	phone: string;
	email_verified: boolean;
	has_password: boolean;
	created: string;
}

export interface IProfile {
	profile_id: UUID;
	email: string;
	profile_name: string;
	can_switch: boolean;
	is_primary: boolean;
	is_selected: boolean;
	avatar: string;
	wallpaper: string;
	maturity_rating: string;
	extended_maturity_rating: Record<string, string>;
	preferred_communication_language: string;
	preferred_content_audio_language: string;
	preferred_content_subtitle_language: string;
	prefer_description_audio_role: boolean;
	do_not_sell: boolean;
	age_consent: boolean;
}

export interface IProfiles {
	tier_max_profiles: number;
	max_profiles: number;
	profiles: IProfile[];
}

export class ProfilesQueryResult extends Content implements Iterable<IProfile> {
	public readonly tier_max_profiles: number;
	public readonly max_profiles: number;
	public profiles: IProfile[];

	public constructor(public readonly raw: IProfiles) {
		super();
		this.tier_max_profiles = raw.tier_max_profiles;
		this.max_profiles = raw.max_profiles;
		this.profiles = raw.profiles;
	}

	public *[Symbol.iterator]() {
		for (const profile of this.profiles) {
			yield profile;
		}
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		'/accounts/v1/me': {
			[HttpMethod.GET](): ApiReturn.Json<IMyAccountInfo>;
		};
		'/accounts/v1/me/profile': {
			[HttpMethod.GET](): ApiReturn.Json<IProfiles>;
		};
		'/accounts/v1/me/multiprofile': {
			[HttpMethod.GET](): ApiReturn.Json<IProfiles>;
		};
		[key: `/accounts/v1/me/multiprofile/${UUID}`]: {
			[HttpMethod.GET](): ApiReturn.Json<IProfile>;
			[HttpMethod.DELETE](): ApiReturn.NoContent;
		};
		[key: `/accounts/v1/${UUID}/devices/${UUID}/deactivate`]: {
			[HttpMethod.POST](): ApiReturn.NoContent;
		};
	}
}
