import type { UUID } from 'node:crypto';

import { HttpMethod } from '../apiPaths.mjs';
import { ApiHost } from '../constants.mjs';
import type { IApiOptions } from './base.mjs';
import { BaseApiMethods } from './base.mjs';
import type { IMyAccountInfo, IProfile } from '../structs/accountProfile.mjs';

interface IWithForceApiOptions extends IApiOptions {
	force?: boolean;
}

export abstract class AccountProfileMethods extends BaseApiMethods {
	protected _me?: IMyAccountInfo;

	protected _profiles?: IProfile[];
	protected _maxProfiles?: number;
	protected _tierMaxProfiles?: number;

	public async getMe({ signal, force }: IWithForceApiOptions = {}): Promise<IMyAccountInfo> {
		if (force) {
			delete this._me;
		}
		this._me ??= await this.session.requestJson(
			HttpMethod.GET,
			ApiHost.Web,
			'/accounts/v1/me',
			{ signal }
		);
		return this._me;
	}

	public async getProfiles({ signal, force }: IWithForceApiOptions = {}): Promise<IProfile[]> {
		if (force) {
			delete this._profiles;
			delete this._maxProfiles;
			delete this._tierMaxProfiles;
		}
		if (!this._profiles) {
			const resp = await this.session.requestJson(
				HttpMethod.GET,
				ApiHost.Web,
				'/accounts/v1/me/multiprofile',
				{ signal }
			);
			this._profiles = resp.profiles;
			this._maxProfiles = resp.max_profiles;
			this._tierMaxProfiles = resp.tier_max_profiles;
		}

		return this._profiles;
	}

	public async getProfile(profileId: UUID, { signal, force }: IWithForceApiOptions = {}): Promise<IProfile> {
		if (this._profiles && !force) {
			// 嘗試找到快取的個人檔案
			for (const profile of this._profiles) {
				if (profile.profile_id === profileId) {
					return profile;
				}
			}
		}

		const profile = await this.session.requestJson(
			HttpMethod.GET,
			ApiHost.Web,
			`/accounts/v1/me/multiprofile/${profileId}`,
			{ signal }
		);

		if (this._profiles) {
			// 嘗試加上抓來的個人檔案
			let replaced = false;
			for (const [index, previousProfile] of this._profiles.entries()) {
				if (profile.profile_id === profileId) {
					replaced = true;
					this._profiles[index] = previousProfile;
					break;
				}
			}
			if (!replaced) {
				this._profiles.push(profile);
			}
		}

		return profile;
	}

	/**
	 * 切換個人檔案
	 *
	 * @param {string} profileId
	 * @param {IApiOptions} options
	 * @return {boolean} - 是否已切換
	 */
	public async switchProfile(profileId: UUID, { signal }: IApiOptions = {}): Promise<boolean> {
		const resp = await this.session.switchProfile(profileId, signal);
		return !!resp;
	}

	public async deactivateDevice(deviceId: UUID, { signal }: IApiOptions = {}): Promise<void> {
		const me = await this.getMe({ signal });
		await this.session.request(
			HttpMethod.POST,
			ApiHost.Web,
			`/accounts/v1/${me.account_id}/devices/${deviceId}/deactivate`,
			{ signal }
		);
	}
}
