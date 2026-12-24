import type { UUID } from 'node:crypto';

interface BaseAuth {
	access_token: string;
	expires_in: number;
	token_type: string;
	scope: string;
	country: string;
}

export type AnonymousAuth = BaseAuth;

export interface AccountAuth extends BaseAuth {
	refresh_token: UUID;
	account_id: UUID;
	profile_id: UUID;
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		'/auth/v1/token': {
			[HttpMethod.POST](): ApiReturn.Json<AnonymousAuth | AccountAuth>;
		};
	}
}
