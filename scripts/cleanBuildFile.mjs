// @ts-check
import fs from 'node:fs';
import path from 'node:path';

import { Glob } from 'glob';

const __dirname = import.meta.dirname;
const projectRoot = path.dirname(__dirname);

/**
 * @param {Glob<import('glob').GlobOptionsWithFileTypesTrue>} glob
 * @return {Promise<number>}
 */
async function removeFiles(glob) {
	let count = 0;
	for await (const file of glob) {
		try {
			// eslint-disable-next-line security/detect-non-literal-fs-filename
			await fs.promises.unlink(file.fullpath());
		} catch (error) {
			console.warn(error);
		}
		count++;
	}
	return count;
}

async function removeBuildInfoInternal() {
	const glob = new Glob(
		['**/*.tsbuildinfo'],
		{
			withFileTypes: true,
			cwd: projectRoot,
			ignore: ['node_modules/**', '.*/**'],
		}
	);
	return removeFiles(glob);
}

let removedCount = 0;
for (const rootToTest of ['src', 'config']) {
	const glob = new Glob(
		['**/*.{mjs,mjs.map}'],
		{
			withFileTypes: true,
			cwd: path.join(projectRoot, rootToTest),
		}
	);
	removedCount += await removeFiles(glob);
}
removedCount += await removeBuildInfoInternal();
console.log(`${removedCount} file(s) have been deleted.`);
