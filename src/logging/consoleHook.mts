import { format, inspect } from 'node:util';

import { requestIdStore } from './requestId.mjs';

function formatWrapper(...args: unknown[]): string {
	return format(
		...args.map((argument) => {
			if (argument && typeof argument === 'object' && argument instanceof Error) {
				return inspect(argument);
			}

			return argument;
		})
	);
}

function addRequestId() {
	const currentId = requestIdStore.getStore();
	return currentId === undefined ? '' : `[req:${currentId}] `;
}

const timerLabels = new Map();
const previousConsoleLog = console.log;
console.log = function (...args) {
	previousConsoleLog(`${addRequestId()}[${new Date().toISOString()}] ${formatWrapper(...args)}`);
};

for (const level of ['error', 'warn', 'info', 'debug'] as const) {
	const previousFunc = console[level];
	console[level] = function (...args) {
		previousFunc(`${addRequestId()}[${new Date().toISOString()}] [${level}] ${formatWrapper(...args)}`);
	};
}

function safeToFixed(inputNumber: number, precision: number): string {
	if (!Number.isInteger(precision) || precision < 0) {
		throw new Error('Precision must be a non-negative integer.');
	}

	const isNegative = inputNumber < 0;
	const absoluteValue = Math.abs(inputNumber);
	const integerPart = Math.floor(absoluteValue);
	const fractionalPart = (absoluteValue - integerPart).toFixed(precision).slice(2);

	return `${isNegative ? '-' : ''}${integerPart}.${fractionalPart}`;
}

console.time = function (label) {
	if (timerLabels.has(label)) {
		process.emitWarning(`Label '${label}' already exists for console.time()`);
	} else {
		timerLabels.set(label, performance.now());
	}
};

console.timeLog = function (label, ...data) {
	if (timerLabels.has(label)) {
		const elapsed = performance.now() - timerLabels.get(label);
		// eslint-disable-next-line @typescript-eslint/no-unsafe-argument
		console.log('[timeLog] %s: %ss', label, safeToFixed(elapsed / 1000, 6), ...data);
	} else {
		process.emitWarning(`No such label '${label}' for console.timeLog()`);
	}
};

console.timeEnd = function (label) {
	if (timerLabels.has(label)) {
		const elapsed = (performance.now() - timerLabels.get(label)) / 1000;
		console.log('[timeEnd] %s: %ss', label, safeToFixed(elapsed / 1000, 6));
		timerLabels.delete(label);
	} else {
		process.emitWarning(`No such label '${label}' for console.timeEnd()`);
	}
};

process.on('warning', (warning) => {
	if (warning.name === 'DeprecationWarning' && process.traceDeprecation) {
		console.warn(inspect(warning));
	} else {
		console.warn(String(warning));
	}
});

process.on('uncaughtExceptionMonitor', (error, origin) => {
	console.error(`[${origin}]`, inspect(error));
});
