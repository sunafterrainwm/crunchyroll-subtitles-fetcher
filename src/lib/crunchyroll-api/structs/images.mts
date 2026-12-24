import type { ImageType } from '../constants.mjs';

/**
 * Info about an image.
 */
export interface Image {
	width: number;
	height: number;
	source: string;
	type: ImageType;
}

/**
 * Images of a series, episode or movie.
 */
export interface Images {
	poster_tall?: Image[][];
	poster_wide?: Image[][];
	promo_image?: Image[][];
	thumbnail?: Image[][];
}
