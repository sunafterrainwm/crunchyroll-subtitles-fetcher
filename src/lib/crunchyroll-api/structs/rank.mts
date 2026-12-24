import type { ObjectId } from '../objectId.mjs';

export interface SeriesRankItem {
	displayed: string;
	percentage: number;
	unit: string;
}

export interface SeriesRank {
	'1s': SeriesRankItem;
	'2s': SeriesRankItem;
	'3s': SeriesRankItem;
	'4s': SeriesRankItem;
	'5s': SeriesRankItem;
	average: string;
	total: number;
}

export interface EpisodeRankItem {
	displayed: string;
	unit: string;
}

export interface EpisodeRank {
	up: EpisodeRankItem,
	down: EpisodeRankItem,
	total: number
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `/content-reviews/v3/rating/series/${ObjectId}`]: {
			[HttpMethod.GET](): ApiReturn.Json<SeriesRank>;
		};
		[key: `/content-reviews/v3/rating/episode/${ObjectId}`]: {
			[HttpMethod.GET](): ApiReturn.Json<EpisodeRank>;
		};
		[key: `/content-reviews/v3/rating/movie_listing/${ObjectId}`]: {
			[HttpMethod.GET](): ApiReturn.Json<SeriesRank>;
		};
	}
}
