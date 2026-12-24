import type { Client } from '../client.mjs';
import { Content } from './content.mjs';

export interface IQueryResult<D> {
	total: number;
	data: D[];
	meta: Record<string, unknown>;
}

export class QueryResult<D, T> extends Content {
	public total: number;
	public items: T[];
	public meta: Record<string, unknown>;

	public constructor(
		public readonly raw: IQueryResult<D>,
		items: T[]
	) {
		super();
		this.total = raw.total;
		this.items = [...items];
		this.meta = raw.meta;
	}

	public *[Symbol.iterator]() {
		for (const item of this.items) {
			yield item;
		}
	}

	public static fromSpecifiedType<D, T>(
		raw: IQueryResult<D>,
		Constructor: new (raw: D, client: Client) => T,
		client: Client
	): QueryResult<D, T> {
		return new QueryResult<D, T>(
			raw,
			raw.data.map((item) => new Constructor(item, client))
		);
	}

	public static unpackResult<D>(result: IQueryResult<D>): D | undefined {
		return result.total ? result.data[0] : undefined;
	}
}
