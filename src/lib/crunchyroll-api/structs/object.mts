import type { ObjectContentType } from '../constants.mjs';
import type { ObjectId } from '../objectId.mjs';
import type { Images } from './images.mjs';

export interface ICommonData {
	id: ObjectId;
	channel_id: string;

	title: string;
	slug: string;
	slug_title: string;
	description: string;
	images: Images;
}

export interface IMultiVersion {
	audio_locale: string;
	guid: string;
	original: boolean;
	variant: string;
}

export interface IMatureMetadata {
	content_descriptors: string[];
	is_mature: boolean;
	mature_blocked: boolean;
	maturity_ratings: string[];
	extended_maturity_rating: Record<string, string>;
}

export interface IWithAdBreaks {
	/** 廣告中斷點（Premium 帳戶的回傳值不會看到） */
	ad_breaks?: {
		offset_ms: number,
		type: 'preroll' | 'midroll'
	}[];
}

export interface IAvailability {
	availability_status: 'available' | 'premium_only';
	availability_notes: string;

	available_date: null;
	premium_date: null;
	free_available_date: string;
	premium_available_date: string;
	available_offline: boolean;
}

export interface ITenantCategory {
	tenant_categories: string[];
}

export type IObject<T extends ObjectContentType, M, R = never> = ICommonData & M & {
	[key in `${T}_metadata`]: M;
} & {
	type: M;

	rating?: R;

	linked_resource_key: string;
	external_id: string;

	promo_title: string;
	promo_description: string;
};

export type IIndependent<M, D> = ICommonData & M & D;
