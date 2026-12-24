export type CmsBucket = string & {
	__CrunchyrollCMSBucket: true;
};

export type CmsPrefix =
	| '/content/v2/cms'
	| `/cms/v2${CmsBucket}`;

export interface CmsBucketObject {
	bucket: CmsBucket;
	policy: string;
	signature: string;
	key_pair_id: string;
	expires: string;
}

export interface CmsBucketResult {
	cms: CmsBucketObject;
	cms_beta: CmsBucketObject;
	cms_web: CmsBucketObject;
	service_available?: boolean;
	default_marketing_opt_in?: boolean;
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		'/index/v2': {
			[HttpMethod.GET](): ApiReturn.Json<CmsBucketResult>;
		};
	}
}
