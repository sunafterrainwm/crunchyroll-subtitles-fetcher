export interface IBenefit {
	benefit: string;
	source: string;
}

export interface IBenefits {
	subscription_country: string;
	total: number;
	items: {
		benefit: string;
		source: string;
	}[]
}

export class Benefits {
	/** 訂閱區域 */
	public readonly subscriptionCountry: string;

	/**
	 * 是否有訂閱任何層級
	 *
	 * * FAN (premium)
	 * * MEGA FAN (fan_pack)
	 * * ULTIMATE FAN (super_fan_pack)
	 */
	public readonly isPremium: boolean = false;
	/** 是否是 MEGA FAN 或以上（MEGA FAN / ULTIMATE FAN） */
	public readonly isFanPack: boolean = false;
	/** 是否是 ULTIMATE FAN 或以上（並非 /subs/v2/products 定義的 premium_plus） */
	public readonly isPremiumPlus: boolean = false;

	/** 無廣告 */
	public readonly noAds: boolean = false;
	/** Crunchyroll Game Vault */
	public readonly catalog: boolean = false;
	public readonly simulcast: boolean = false;
	/** 同時可串流的設備數（MEGA FAN 為 4，ULTIMATE FAN 為 6，其他為 1） */
	public readonly concurrentStreams: number = 1;
	/** App 可離線觀看 */
	public readonly offlineViewing: boolean = false;
	/** 季度訂閱折扣 % 數（年度訂閱為 16，其他為 0） */
	public readonly annualDiscount: number = 0;
	public readonly bento: boolean = false;
	public readonly manga: boolean = false;
	/** 連續訂閱 12 個月後可獲贈專屬禮品袋 */
	public readonly annualSwagBag: boolean = false;
	/** Crunchyroll 商店優惠：指定商品 XX% 折扣；會員專屬優惠及提前購買優惠（false 表示無優惠） */
	public readonly storeMemberOffersAndEarlyAccessAndPercentOff: number | false = false;
	/**
	 * 美國境內免費送貨（值表示需大於該金額，true 表示無論多少金額都免費配送）
	 *
	 * @example '50 USD'
	 */
	public readonly storeFreeShippingAmount: string | boolean = false;
	/** 購買 Crunchyroll-Hime 黏土人偶時有優惠 */
	public readonly himeFigureDiscount: boolean = false;

	public get total() {
		return this.raw.total;
	}

	public constructor(public readonly raw: IBenefits) {
		this.subscriptionCountry = raw.subscription_country;
		for (const item of raw.items) {
			switch (item.benefit) {
				case 'cr_premium':
					this.isPremium = true;
					break;
				case 'cr_fan_pack':
					this.isFanPack = true;
					break;
				case 'cr_premium_plus':
					this.isPremiumPlus = true;
					break;

				case 'no_ads':
					this.noAds = true;
					break;
				case 'catalog':
					this.catalog = true;
					break;
				case 'simulcast':
					this.simulcast = true;
					break;
				case 'concurrent_streams.4':
					// MEGA FAN
					this.concurrentStreams = 4;
					break;
				case 'concurrent_streams.6':
					// ULTIMATE FAN
					this.concurrentStreams = 6;
					break;

				case 'offline_viewing':
					this.offlineViewing = true;
					break;
				case 'annual_swag_bag':
					this.annualSwagBag = true;
					break;
				case 'annual_discount.percent_16':
					this.annualDiscount = 16;
					break;
				case 'hime_figure_discount':
					this.annualDiscount = 16;
					break;

				case 'cr_bento':
					this.bento = true;
					break;

				case 'cr_store.member_offers_and_early_access_and_percent_off.5':
					this.storeMemberOffersAndEarlyAccessAndPercentOff = 5;
					break;
				case 'cr_store.member_offers_and_early_access_and_percent_off.10':
					this.storeMemberOffersAndEarlyAccessAndPercentOff = 10;
					break;
				case 'cr_store.member_offers_and_early_access_and_percent_off.15':
					this.storeMemberOffersAndEarlyAccessAndPercentOff = 15;
					break;

				case 'cr_store.free_shipping_amount.50.USD':
					this.storeFreeShippingAmount = '50 USD';
					break;
				case 'cr_store.free_shipping_amount.0.USD':
					this.storeFreeShippingAmount = true;
					break;

				case 'cr_manga':
					this.manga = true;
					break;

				default:
					break;
			}
		}
	}
}
