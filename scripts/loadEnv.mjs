// @ts-check
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import dotenv from 'dotenv';
import envCmd from 'env-cmd';
import yaml from 'js-yaml';

// import.meta.dirname: ^20.11.0 || >=21.2.0
const __dirname =
	import.meta.dirname ?? path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.dirname(__dirname);

/** @type {NodeJS.Dict<string> | null} */
let environment = null;

/**
 * @param {string} filename
 */
async function loadEnvironmentFile(filename) {
	try {
		const environmentString = await fs.promises.readFile(filename, {
			encoding: 'utf-8',
		});
		if (
			path.extname(filename) === '.yaml' ||
			path.extname(filename) === '.json'
		) {
			let temporary =
				path.extname(filename) === '.yaml' ?
					yaml.load(environmentString, {
						filename,
						onWarning(e) {
							process.emitWarning(e);
						},
					}) :
					JSON.parse(environmentString);
			environment = {};
			if (!temporary || typeof temporary !== 'object') {
				throw new Error('Input yaml is not a object.');
			}
			for (const key of Object.keys(temporary)) {
				if (!['string', 'number', 'boolean'].includes(temporary[key])) {
					throw new Error('Bad key ' + key + ' in file.');
				}
				environment[key] = temporary[key] === false ? '' : String(temporary[key]);
			}
		} else {
			environment = dotenv.parse(environmentString);
		}
		return true;
	} catch (error) {
		console.error('Fail to load %s:', filename, error);
		return false;
	}
}

/**
 * @return {never}
 */
function printUsage() {
	console.error(
		'Usage: node scripts/loadEnv.mjs [--env envFile] [--] program args'
	);
	process.exit(1);
}

let forkArgs = process.argv.slice(2);
if (forkArgs.length === 0) {
	printUsage();
}

if (forkArgs[0] === '--env') {
	if (!(await loadEnvironmentFile(forkArgs[1]))) {
		process.exit(1);
	}
	if (!environment) {
		throw new Error('Internal Error.');
	}
	forkArgs = forkArgs.slice(2);
} else {
	const nameToTest = ['.env.local', '.env', '.env.json', '.env.yaml'];
	for (const name of nameToTest) {
		const environmentFile = path.join(projectRoot, name);
		if (fs.existsSync(environmentFile)) {
			if (await loadEnvironmentFile(environmentFile)) {
				break;
			} else {
				process.exit(1);
			}
		} else {}
	}
	if (!environment) {
		console.error('None of %s could be found to load.', nameToTest.join(', '));
		process.exit(1);
	}
}

if (forkArgs[0] === '--') {
	forkArgs = forkArgs.slice(1);
}
if (forkArgs.length === 0 || forkArgs[0][0] === '-') {
	printUsage();
}

let execExtension = path.extname(forkArgs[0]).toLowerCase();
if (forkArgs.length === 1) {
	let isJs = execExtension === '.js' || execExtension === '.cjs' || execExtension === '.mjs';
	let isTs = execExtension === '.ts' || execExtension === '.cts' || execExtension === '.mts';
	if (isJs) {
		forkArgs.unshift(process.execPath);
	} else if (isTs) {
		if (execExtension === '.mts') {
			forkArgs.unshift(process.execPath, '--loader', 'ts-node/esm');
		} else {
			forkArgs.unshift(process.execPath, '-r', 'ts-node/register');
		}
	}
	execExtension = path.extname(process.execPath).toLowerCase();
}

const [command, ...commandArgs] = forkArgs;
const proc = spawn(command, commandArgs, {
	env: Object.assign({}, process.env, environment),
	stdio: 'inherit',
	shell:
		process.platform === 'win32' && (execExtension === '.bat' || execExtension === '.cmd'),
});

/** @type {NodeJS.Signals[]} */
const SIGNALS_TO_HANDLE = ['SIGINT', 'SIGTERM', 'SIGHUP'];

proc.on('exit', (c, s) => {
	process.exit(c ?? 0);
});
proc.on('error', (error) => {
	throw error;
});
for (const signal of SIGNALS_TO_HANDLE) {
	process.on(signal, () => {
		proc.kill(signal);
	});
}
