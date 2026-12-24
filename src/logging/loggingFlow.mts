import EventEmitter from 'node:events';

import pTimeout from 'p-timeout';

import { TargetChat } from '../environment.mjs';
import { sendMessage } from '../upload/messages.mjs';
import { NullWeakRef } from '../utils.mjs';

type Level = 'debug' | 'info' | 'warn' | 'error';

interface LoggingFlowEvents {
	loggingStart: [];
	loggingMessage: [level: Level, content: string, data: unknown[]];
	error: [error: unknown];
	flushCompleted: [];
	destroy: [];
}

export interface ILoggingFlow {
	appendLog(level: Level, content: string, data?: unknown[]): void;
	start(): void;
	flush(): Promise<void>;
	destroy(): void;
}

const destroyFactory = new FinalizationRegistry<WeakRef<ILoggingFlow>>((flow) => flow.deref()?.destroy());

// eslint-disable-next-line unicorn/prefer-event-target
abstract class LoggingFlow extends EventEmitter<LoggingFlowEvents> implements ILoggingFlow {
	#isRunning = false;
	#destroyed = false;
	#flushing = false;

	public constructor() {
		super();
		destroyFactory.register(this, new WeakRef(this), this);
		this.on('loggingStart', () => {
			this.#isRunning = true;
		});
		this.on('flushCompleted', () => {
			this.#isRunning = false;
		});
		this.on('destroy', () => {
			destroyFactory.unregister(this);
		});
	}

	#checkRunning(method: string) {
		if (!this.#isRunning) {
			throw new Error(`Unable to call LoggingFlow.${method}() that has not yet started execution.`);
		}
	}

	#checkDestroy(method: string) {
		if (this.#destroyed) {
			throw new Error(`Unable to call LoggingFlow.${method}() that has been destroyed.`);
		}
	}

	public appendLog(level: Level, content: string, data: unknown[] = []): void {
		this.#checkDestroy('appendLog');
		this.#checkRunning('appendLog');
		console[level](content, ...data);
		this.emit('loggingMessage', level, content, data);
	}

	public start(): void {
		this.#checkDestroy('start');
		this.emit('loggingStart');
	}

	public async flush(): Promise<void> {
		this.#checkDestroy('flush');
		if (this.#flushing) {
			return new Promise<void>((resolve) => {
				this.once('flushCompleted', () => resolve());
			});
		}
		this.#flushing = true;
		try {
			await pTimeout(
				this._flush(),
				{
					milliseconds: 20_000,
				}
			);
		} catch (error) {
			this.emit('error', error);
		}
		this.#flushing = false;
		this.emit('flushCompleted');
	}

	protected _flush(): Promise<void> {
		return Promise.resolve();
	}

	public destroy(): void {
		this.#checkDestroy('destroy');
		this._destroy();
		this.emit('destroy');
		this.removeAllListeners();
		this.#destroyed = true;
	}

	protected _destroy(): void {
		this.#isRunning = false;
	}
}

export class NullLoggingFlow extends LoggingFlow {
	public constructor() {
		super();
		this.emit('loggingStart');
	}
}

export class TelegramLoggingFlow extends LoggingFlow {
	#logQueue: string[] = [];
	#flushInterval: number | NodeJS.Timeout | undefined;
	#flushing = false;
	#controllerRef: WeakRef<AbortController>;
	#signalRef: WeakRef<AbortSignal>;

	public constructor() {
		super();

		const controller = new AbortController();
		this.#controllerRef = new WeakRef(controller);
		this.#signalRef = new WeakRef(controller.signal);
		this.#init();
	}

	#init() {
		this.on('loggingStart', () => {
			const interval = 3000;
			const callback = async () => {
				const signal = this.#signalRef.deref();
				if (!signal || signal.aborted) {
					return;
				}

				if (this.#logQueue.length > 0) {
					let index = 0;
					let currentLength = 0;
					const maxLength = 4000;

					while (index < this.#logQueue.length && currentLength + this.#logQueue[index].length < maxLength) {
						currentLength += this.#logQueue[index].length + 2;
						index++;
					}

					const message = this.#logQueue.splice(0, index).join('\n');
					console.log(message);

					try {
						await sendMessage(TargetChat.debug, message, {}, signal);
					} catch (error) {
						this.emit('error', error);
					}
				}
				// eslint-disable-next-line @typescript-eslint/no-misused-promises
				this.#flushInterval = setTimeout(callback, interval);
			};
			// eslint-disable-next-line @typescript-eslint/no-misused-promises
			this.#flushInterval = setTimeout(callback, interval);
		});

		this.on('loggingMessage', (level: Level, content: string, data: unknown[]) => {
			const signal = this.#signalRef.deref();
			if (this.#flushing || !signal || signal.aborted || level === 'debug') {
				return;
			}

			let message = `[${new Date().toISOString()}][${level.toUpperCase()}] ${content.trim()}`;
			if (data?.length) {
				message += `\n${data.join('\n')}`;
			}
			this.#logQueue.push(message);
		});

		this.on('destroy', () => {
			this.#controllerRef.deref()?.abort();
			this.#signalRef = new NullWeakRef();
			this.#controllerRef = new NullWeakRef();
		});
	}

	protected override async _flush(): Promise<void> {
		await new Promise<void>((resolve) => {
			const internal = setInterval(() => {
				const signal = this.#signalRef.deref();
				if (this.#logQueue.length === 0 || !signal || signal.aborted) {
					resolve();
					clearInterval(internal);
				}
			}, 2000);
		});
	}

	protected override _destroy(): void {
		clearTimeout(this.#flushInterval);
		super._destroy();
	}
}
