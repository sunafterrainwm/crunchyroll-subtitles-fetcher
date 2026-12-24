import type { Client } from '../client.mjs';
import type { ObjectId } from '../objectId.mjs';
import type { IQueryResult } from './query.mjs';

export interface IPlayHead {
	playhead: number;
	content_id: ObjectId;
	fully_watched: boolean;
	last_modified: string;
}

export class PlayHead {
	public playhead: number;
	public contentId: ObjectId;
	public fullyWatched: boolean;
	public last_modified: Date;

	public closed: boolean = false;

	public constructor(public raw: IPlayHead, protected _client: Client) {
		this.playhead = raw.playhead;
		this.contentId = raw.content_id;
		this.fullyWatched = raw.fully_watched;
		this.last_modified = new Date(raw.last_modified);
	}

	public toJson() {
		return this.raw;
	}
}

declare module '../apiPaths.mjs' {
	interface ApiPathWebApi {
		[key: `/content/v2/${string}/playheads`]: {
			[HttpMethod.GET](): ApiReturn.Json<IQueryResult<IPlayHead>>;
			[HttpMethod.POST](): ApiReturn.NoContent;
		};
	}
}
