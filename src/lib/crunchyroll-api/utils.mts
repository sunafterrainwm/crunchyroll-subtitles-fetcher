import type { UUID } from 'node:crypto';

export type IsNever<T> = [T] extends [never] ? true : false;

const rUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUUID(value: string): value is UUID {
	return rUUID.test(value);
}

export function capitalize<S extends string>(value: S): Capitalize<S> {
	if (!value) {
		return value as Capitalize<S>;
	}
	const split = [...value];
	split[0] = split[0].toUpperCase();
	return split.join('') as Capitalize<S>;
}
