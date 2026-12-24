/* eslint-disable @internal/no-direct-fs-import-export */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { LRUCache } from 'lru-cache';

// 快取的檔案不能超過 60 KB
const MaxSingleFileCacheSize = 60 * 1024;

const existsCache = new LRUCache<string, boolean>({
	max: 100,
	ttl: 600 * 1000, // 10 min
});

const contentCache = new LRUCache<string, Buffer>({
	max: 100,
	maxSize: 1 * 1024 * 1024, // 1 MB
	ttl: 60 * 60 * 1000, // 1 hr
	sizeCalculation(value) {
		// 註：Buffer 物件被記成 1 byte 避免 sizeCalculation 無法計算
		return value.length + 1;
	},
});

function existsSync(pathname: string, forceRefresh = false) {
	if (!forceRefresh) {
		if (contentCache.has(pathname)) {
			// 有檔案內容的快取紀錄 = 檔案存在
			return true;
		} else if (existsCache.has(pathname)) {
			return !!existsCache.get(pathname);
		}
	}
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	const result = fs.existsSync(pathname);
	existsCache.set(pathname, result);
	return result;
}

async function readFileAsync(
	pathname: string,
	encoding: BufferEncoding,
	forceRefresh = false
): Promise<Buffer | string> {
	let contentBuffer: Buffer;
	if (!forceRefresh && contentCache.has(pathname)) {
		contentBuffer = contentCache.get(pathname)!;
	} else {
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		contentBuffer = await fs.promises.readFile(pathname);
		if (contentBuffer.length <= MaxSingleFileCacheSize) {
			contentCache.set(pathname, contentBuffer);
		}
	}

	return encoding === 'binary' ? Buffer.from(contentBuffer) : contentBuffer.toString(encoding);
}

async function writeFileAsync(
	pathname: string,
	data: string | Buffer,
	encoding?: BufferEncoding
): Promise<void> {
	const buffer = typeof data === 'string' ? Buffer.from(data, encoding) : data;
	if (!Buffer.isBuffer(buffer)) {
		throw new TypeError('File.prototype.writeFileAsync: data must be a string or a buffer.');
	}

	const cachedContentBuffer = contentCache.has(pathname) ? contentCache.get(pathname)! : false;
	if (cachedContentBuffer && cachedContentBuffer.equals(buffer)) {
		// 內容一樣就不要重新寫入
		return;
	}

	// eslint-disable-next-line security/detect-non-literal-fs-filename
	await fs.promises.writeFile(pathname, buffer, encoding);
	existsCache.set(pathname, true);
	if (buffer.length <= MaxSingleFileCacheSize) {
		contentCache.set(pathname, buffer);
	} else {
		contentCache.delete(pathname);
	}
}

export class File {
	#pathname: string;

	public constructor(pathname: fs.PathLike) {
		this.#pathname = File.assertValidPathname(pathname);
	}

	public get pathname(): string {
		return this.#pathname;
	}

	public get dirname() {
		return path.dirname(this.#pathname);
	}

	public get basename() {
		return path.basename(this.#pathname);
	}

	public withExtension(extension: string) {
		return new File(path.join(this.dirname, `${path.basename(this.#pathname, path.extname(this.#pathname))}${extension}`));
	}

	public static assertValidPathname(pathname: fs.PathLike): string {
		if (Buffer.isBuffer(pathname)) {
			pathname = pathname.toString('utf8');
		}
		const isWin32 = process.platform === 'win32';
		if (pathname instanceof URL || (typeof pathname === 'string' && pathname.startsWith('file:'))) {
			try {
				pathname = fileURLToPath(pathname);
			} catch (error) {
				pathname = pathname instanceof URL ? pathname.href : pathname;
				throw new TypeError(`Pathname "${pathname}" isn't a valid file url.`, { cause: error });
			}
		} else if (
			typeof pathname !== 'string' ||
			pathname.length === 0 ||
			!path.isAbsolute(pathname) ||
			/%[\da-f]{2}/i.test(pathname) ||
			pathname.split(isWin32 ? /[/\\]/ : '/').some(p => p === '.' || p === '..')
		) {
			// 明顯判讀錯了
			throw new TypeError(`Pathname "${pathname}" isn't a valid absolute path.`);
		}

		pathname = path.normalize(pathname);

		if (/[[\]#%&{}<>*?\b\0$|+^`]/.test(pathname)) {
			throw new Error(`Pathname "${pathname}" contains invalid characters.`);
		}

		if (process.platform === 'win32') {
			const parsedPath = path.parse(pathname);
			const directoryWithoutDisk = parsedPath.dir.slice(parsedPath.root.length);

			if (/[<>:"|?*]/.test(directoryWithoutDisk)) {
				throw new Error(`Pathname "${pathname}" contains invalid characters for Windows.`);
			}

			if (!/^[a-z]:/i.test(parsedPath.root)) {
				throw new Error(`Invalid Windows absolute path format: ${pathname}`);
			}
		}

		return pathname;
	}

	/** @deprecated */
	public createReadStream(): fs.ReadStream {
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return fs.createReadStream(this.#pathname);
	}

	/** @deprecated */
	public createWriteStream(): fs.WriteStream {
		// fs.createWriteStream 寫入了什麼內容難以 cache，所以刪除 cache
		existsCache.delete(this.#pathname);
		contentCache.delete(this.#pathname);
		// eslint-disable-next-line security/detect-non-literal-fs-filename
		return fs.createWriteStream(this.#pathname);
	}

	public existsSync(forceRefresh: boolean = false): boolean {
		return existsSync(this.#pathname, forceRefresh);
	}

	public async touchAsync(): Promise<void> {
		const current = new Date();
		await (
			this.existsSync() ?
				// eslint-disable-next-line security/detect-non-literal-fs-filename
				fs.promises.utimes(this.#pathname, current, current) :
				// eslint-disable-next-line unicorn/no-await-expression-member, security/detect-non-literal-fs-filename
				(await fs.promises.open(this.#pathname, 'a')).close()
		);
		existsCache.set(this.#pathname, true);
		contentCache.set(this.#pathname, Buffer.alloc(0));
	}

	public readFileAsync(encoding?: 'binary', forceRefresh?: boolean): Promise<Buffer>;
	public readFileAsync(encoding: Exclude<BufferEncoding, 'binary'>, forceRefresh?: boolean): Promise<string>;
	public readFileAsync(encoding: BufferEncoding = 'binary', forceRefresh = false): Promise<string | Buffer> {
		return readFileAsync(this.#pathname, encoding, forceRefresh);
	}

	public async writeFileAsync(
		data: string | Buffer,
		encoding?: BufferEncoding
	): Promise<void> {
		return writeFileAsync(this.#pathname, data, encoding);
	}

	public async rmAsync(force: boolean = false): Promise<void> {
		try {
			return await fs.promises.rm(this.#pathname, { force });
		} finally {
			existsCache.delete(this.#pathname);
			contentCache.delete(this.#pathname);
		}
	}

	public static async linkAsync(source: File, destination: File, forceNotSymlink?: boolean) {
		const linkFunc = (process.platform === 'win32' || forceNotSymlink) ? fs.promises.link : fs.promises.symlink;
		await linkFunc(
			source.pathname,
			destination.pathname
		);
		existsCache.set(destination.pathname, true);
	}

	public refreshIfMissing() {
		if (this.existsSync()) {
			return true;
		}
		return this.existsSync(true);
	}

	public toString() {
		return `File<${this.#pathname}>`;
	}
}

export async function mkdirpAsync(pathname: fs.PathLike, mode?: fs.Mode) {
	// eslint-disable-next-line security/detect-non-literal-fs-filename
	await fs.promises.mkdir(pathname, {
		recursive: true,
		mode,
	});
}

export const fsConstants = fs.constants;

export function safeJoin(base: string, ...paths: string[]) {
	if (paths.length === 0) {
		throw new TypeError('Nothing to join.');
	}

	for (const part of paths) {
		if (
			path.isAbsolute(part) ||
			part.split(process.platform === 'win32' ? /[\\/]/g : '/').some(p => !p || p.trim() !== p || p.match(/^\.+$/))
		) {
			throw new Error(`Unsafe part to join: ${part}.`);
		}
	}

	const result = path.normalize(path.join(base, ...paths));

	if (path.relative(base, result).startsWith('..')) {
		throw new Error('The joined target is not within the base directory.');
	}

	return result;
}
