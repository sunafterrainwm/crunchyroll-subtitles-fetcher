import cloneDeep from 'lodash-es/cloneDeep.js';

import type { Client } from '../client.mjs';

export class CacheValue<D, T, C extends new (raw: D, client: Client) => T> {
	#client: Client;
	#type: C;
	#raw: D;

	public constructor(client: Client, type: C, raw: D) {
		this.#client = client;
		this.#type = type;
		this.#raw = cloneDeep(raw);
	}

	public get type() {
		return this.#type;
	}

	public clone(): T {
		return new this.#type(cloneDeep(this.#raw), this.#client);
	}
}
