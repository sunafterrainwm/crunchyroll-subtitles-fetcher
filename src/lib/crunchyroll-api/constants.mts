export const enum ApiHost {
	Web = 'www.crunchyroll.com',
	Beta = 'beta-api.crunchyroll.com',
	PlayService = 'cr-play-service.prd.crunchyrollsvc.com',
	License = 'cr-license-proxy.prd.crunchyrollsvc.com',
}

export const enum ContentType {
	Series = 'series',
	Season = 'season',
	Episode = 'episode',

	MovieListing = 'movie_listing',
	Movie = 'movie',

	MusicVideo = 'musicVideo',
	MusicConcert = 'musicConcert',
}

export type ObjectContentType =
	| ContentType.Series
	| ContentType.Season
	| ContentType.Episode
	| ContentType.MovieListing
	| ContentType.Movie;

export const enum SearchAbleContentType {
	TopResults = 'top_results',
	Series = 'series',
	Episode = 'episode',
	MovieListing = 'movie_listing',
	Music = 'music',
}

/**
 * Images type enumeration.
 */
export const enum ImageType {
	/**
	 * Image is vertical."
	 */
	POSTER_TALL = 'poster_tall',

	/**
	 * Image is horizontal.
	 */
	POSTER_WIDE = 'poster_wide',

	/**
	 * Promotional image.
	 */
	PROMO_IMAGE = 'promo_image',

	/**
	 * Thumbnail used for episodes.
	 */
	THUMBNAIL = 'thumbnail',
}

export const BasicWebAnonymousToken = '';
export const WebPublicToken = '';
export const PublicToken = '';
export const crunchyrollBundleJs = 'https://static.crunchyroll.com/vilos-v2/web/vilos/js/bundle.js';
