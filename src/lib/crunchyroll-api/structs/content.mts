import { isPlainObject } from 'lodash-es';

export abstract class Content {
	protected constructor() {}

	public toJSON() {
		const result: Record<PropertyKey, unknown> = {};
		for (const key of Object.keys(this)) {
			if (key === 'raw') {
				continue;
			}
			const value = this[key as keyof this];
			if (!value || typeof value !== 'object' || Array.isArray(value) || isPlainObject(value)) {
				result[key] = value;
			} else if (value instanceof Content) {
				result[key] = value.toJSON();
			}
		}
		return result;
	}
}
