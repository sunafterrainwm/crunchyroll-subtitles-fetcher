import { NotImplementedError } from './error.mjs';

const blackListKeys = new Set<PropertyKey>([
	'__proto__',
	'__defineGetter__',
	'__defineSetter__',
	'__lookupGetter__',
	'__lookupSetter__',
	'__noSuchMethod__',
	'__parent__',
	'__count__',
]);

/**
 * Returns an array of all property keys (including symbol keys) found in the given object and its prototype chain.
 *
 * Iterates through the object's own properties and all inherited properties up the prototype chain,
 * collecting each unique property key. The result includes both string and symbol keys,
 * and does not include duplicates.
 *
 * @param {Object} object - The object whose property keys (including inherited ones) are to be retrieved.
 * @return {PropertyKey[]} An array of unique property keys (string and symbol) from the object and its prototypes.
 */
function getAllKeys(object: object): PropertyKey[] {
	const keys = new Set<PropertyKey>();

	while (object !== null) {
		for (const key of Reflect.ownKeys(object)) {
			keys.add(key);
		}
		// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
		object = Object.getPrototypeOf(object);
	}

	return [...keys].filter((key) => !blackListKeys.has(key));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type MixinClass = abstract new (...args: any[]) => any;

type ExtractStaticMethods<T extends MixinClass> = {
	[K in keyof Omit<T, 'constructor' | 'prototype'>]: T[K];
};

/**
 * Converts a union type `U` into an intersection type.
 *
 * @template U - The union type to be transformed into an intersection.
 * @return The intersection type of all members in the union `U`.
 *
 * @example
 * type A = { a: string };
 * type B = { b: number };
 * type Union = A | B;
 * type Intersection = UnionToIntersection<Union>; // { a: string } & { b: number }
 */
type UnionToIntersection<U> = (U extends unknown ? (x: U) => unknown : never) extends (x: infer R) => unknown
	? R
	: never;

type TMixedClass<
	TMixins extends readonly MixinClass[]
> = (abstract new () => UnionToIntersection<InstanceType<TMixins[number]>>)
	& (UnionToIntersection<ExtractStaticMethods<TMixins[number]>>);

/**
 * Combines multiple mixin classes into a single class.
 * NOTE: The constructor itself is ignored and will not be called by final class.
 *
 * @template {Function[]} TMixins - An array of constructor types to be mixed.
 * @param {...TMixins} mixins - The mixin classes to combine.
 * @return {Function} A class that implements all mixin instance types.
 */
export function Mixin<TMixins extends readonly MixinClass[]>(...mixins: TMixins): TMixedClass<TMixins> {
	class MixedClass {
		public constructor() {
			if (Object.getPrototypeOf(this) === MixedClass.prototype) {
				throw new NotImplementedError();
			}
		}
	}

	for (const MixinClass of mixins) {
		// 複製 static methods
		for (const property of Reflect.ownKeys(MixinClass)) {
			if (property === 'length' || property === 'name' || property === 'prototype') {
				continue;
			}
			const desc = Object.getOwnPropertyDescriptor(MixinClass, property);
			if (desc) {
				Object.defineProperty(MixedClass, property, desc);
			}
		}

		// 複製原型鏈
		// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
		for (const property of getAllKeys(MixinClass.prototype)) {
			if (property === 'constructor') {
				continue;
			}
			const desc = Object.getOwnPropertyDescriptor(MixinClass.prototype, property);
			if (desc) {
				Object.defineProperty(MixedClass.prototype, property, desc);
			}
		}

		// 設定 hasInstance 讓被混合的類別可以識別子類的實例
		const previousHasInstance = MixinClass[Symbol.hasInstance] || Function[Symbol.hasInstance];
		Object.defineProperty(MixinClass, Symbol.hasInstance, {
			value(this: MixinClass, instance: unknown) {
				return (
					(instance && typeof instance === 'object' && instance instanceof MixedClass) ||
					previousHasInstance.call(this, instance)
				);
			},
			configurable: true,
			enumerable: false,
		});
	}

	return MixedClass as TMixedClass<TMixins>;
}
