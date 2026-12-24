import { inspect, promisify } from 'node:util';
import zlib from 'node:zlib';

import { JsonFileOption } from './environment.mjs';
import { File } from './fs.mjs';

export interface OpenOptions {
	useGzip?: boolean;
	writeMode?: boolean;
	allowNormalFile?: boolean;
}

export class JSONFile<T> extends File {
	public static readonly gzipSuffix = '.gz';
	public static readonly defaultUseGzip = !JsonFileOption.noGzip;

	#useGzip: boolean;

	public get useGzip(): boolean {
		return this.#useGzip;
	}

	public constructor(pathname: string, options: OpenOptions = {}) {
		let useGzip = JSONFile.defaultUseGzip;
		if ('useGzip' in options) {
			useGzip = !!options.useGzip;
		} else if (!options.writeMode) {
			useGzip = JSONFile.#checkExistsJson(pathname, options.allowNormalFile);
		}

		if (useGzip) {
			pathname += JSONFile.gzipSuffix;
		}

		super(pathname);
		this.#useGzip = useGzip;
	}

	public static fromFile<T>(file: File, options: OpenOptions = {}): JSONFile<T> {
		return new JSONFile<T>(file.pathname, options);
	}

	public async readJsonAsync(): Promise<T | undefined> {
		if (!this.existsSync()) {
			return;
		}

		const jsonData = this.#useGzip ?
			// eslint-disable-next-line unicorn/no-await-expression-member
			(await promisify(zlib.gunzip)(await this.readFileAsync())).toString('utf8') :
			(await this.readFileAsync('utf8'));

		try {
			// eslint-disable-next-line @typescript-eslint/no-unsafe-return
			return JSON.parse(jsonData) satisfies T;
		} catch (error) {
			if (error instanceof SyntaxError) {
				console.warn(`[JSONFile.readJsonAsync] Fail to load ${this.pathname}: not a valid json.`);
				console.warn('[JSONFile.readJsonAsync]', inspect(error));
				await this.rmAsync(true).catch(() => {});
				return;
			}
			throw error;
		}
	}

	public async writeJsonAsync(input: T): Promise<void> {
		let jsonBuffer: Buffer = Buffer.from(JSON.stringify(input), 'utf8');

		if (this.#useGzip) {
			jsonBuffer = await promisify(zlib.gzip)(jsonBuffer);
		}

		await this.writeFileAsync(jsonBuffer);
	}

	public static async linkJson(source: string, destination: string, force = false) {
		const sourceFile = new this(source);
		if (!sourceFile.existsSync()) {
			return;
		}

		let destinationFile = new this(destination);
		if (destinationFile.existsSync()) {
			if (force) {
				await destinationFile.rmAsync();
			} else {
				console.debug(`[linkJson] Alias file "${destination}" already exist.`);
				return;
			}
		}
		console.debug(`[linkJson] Make alias file "${source}" -> "${destination}".`);
		if (sourceFile.#useGzip !== destinationFile.useGzip) {
			destinationFile = new this(destination, { useGzip: sourceFile.#useGzip });
		}
		await File.linkAsync(sourceFile, destinationFile, JsonFileOption.noSymlink);
	}

	static #checkExistsJson(pathname: string, allowNormalFile = false): boolean {
		const test: [pathname: string, useGzip: boolean][] = [
			[pathname + this.gzipSuffix, true],
		];
		if (!this.defaultUseGzip || allowNormalFile) {
			test.unshift([pathname, false]);
		}
		for (const [targetPathname, useGzip] of test) {
			const file = new File(targetPathname);
			if (file.existsSync()) {
				return useGzip;
			}
		}
		return this.defaultUseGzip;
	}
}
