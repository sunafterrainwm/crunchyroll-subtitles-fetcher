import { FilePrefix } from './environment.mjs';
import { File, safeJoin } from './fs.mjs';
import type { ObjectId } from './lib/crunchyroll-api/objectId.mjs';

type HandlerReturn = {
	base: string;
	paths: string[];
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handler = (...args: any[]) => HandlerReturn;

type PathFactory<T extends Record<string, Handler>> = {
	[M in keyof T]: (...args: Parameters<T[M]>) => File;
} & {
	<M extends keyof T>(method: M, ...args: Parameters<T[M]>): File;
};

class PathFactoryWrapper<T extends Record<PropertyKey, Handler>> {
	#handlers: T;

	public constructor(handlers: T) {
		this.#handlers = handlers;
	}

	public get<M extends keyof T>(_target: unknown, method: M) {
		return <M extends keyof T>(...args: Parameters<T[M]>) => {
			// @ts-expect-error TS2556
			return this.apply(undefined, undefined, [method, ...args]);
		};
	}

	public apply<M extends keyof T>(
		_target: unknown,
		_thisArgument: unknown,
		argumentArray: [method: M, ...args: Parameters<T[M]>]
	) {
		const [method, ...restArgs] = [...argumentArray]; // copy array
		const targetFunction = Reflect.get(this.#handlers, method);
		if (typeof targetFunction === 'function') {
			const { base, paths }: HandlerReturn = this.#handlers[method](...restArgs);
			return new File(safeJoin(base, ...paths));
		}
		throw new TypeError(`Method '${String(method)}' not found.`);
	}

	public makeProxy(): PathFactory<T> {
		return new Proxy({} as unknown as PathFactory<T>, {
			get: this.get.bind(this),
			apply: this.apply.bind(this),
		});
	}
}

export const PathFactory = new PathFactoryWrapper({
	seasonInfo(seasonId: ObjectId): HandlerReturn {
		return {
			base: FilePrefix.seasonInfo,
			paths: [`${seasonId}.json`],
		};
	},
	episodeInfo(episodeId: ObjectId): HandlerReturn {
		return {
			base: FilePrefix.subtitles,
			paths: [`${episodeId}.info.json`],
		};
	},
	languageSubtitles(
		episodeId: ObjectId,
		lang: string,
		extension: string = '.ass'
	): HandlerReturn {
		return {
			base: FilePrefix.subtitles,
			paths: [`${episodeId}.${lang}${extension}`],
		};
	},
	convertedSubtitles(
		episodeId: ObjectId,
		variant: string,
		extension: string = '.srt'
	): HandlerReturn {
		return {
			base: FilePrefix.converted,
			paths: [`${episodeId}.${variant}${extension}`],
		};
	},
	uploadedFlagMark(episodeId: ObjectId): HandlerReturn {
		return {
			base: FilePrefix.uploadedFlags,
			paths: [`${episodeId}.txt`],
		};
	},
} as const).makeProxy();
