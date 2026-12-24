import { scheduler } from 'node:timers/promises';

import type * as TT from '@grammyjs/types';
import type { RawApi } from 'grammy';
import { Bot, GrammyError } from 'grammy';
import cloneDeep from 'lodash-es/cloneDeep.js';

import { BotToken } from '../environment.mjs';
import { fetch } from '../network.mjs';
import { isSignalAttachedTimeout, signalAttachTimeout } from '../utils.mjs';

export type PartialEntity<E extends TT.MessageEntity = TT.MessageEntity> = Omit<
	E,
	'offset' | 'length'
>;
export type TPartialEntity =
	| PartialEntity<TT.MessageEntity.CommonMessageEntity>
	| PartialEntity<TT.MessageEntity.CustomEmojiMessageEntity>
	| PartialEntity<TT.MessageEntity.PreMessageEntity>
	| PartialEntity<TT.MessageEntity.TextLinkMessageEntity>
	| PartialEntity<TT.MessageEntity.TextMentionMessageEntity>;
export type EntityItem = { text: string; entity?: TPartialEntity };

const bot = new Bot(BotToken, {
	client: {
		fetch,
		sensitiveLogs: true,
	},
});

export type ApiParameters<T extends keyof RawApi> = Parameters<RawApi[T]>[0];

export class EntitiesFactory {
	#output = '';
	#entities: TT.MessageEntity[] = [];
	#parent?: EntitiesFactory | undefined;

	public addText(text: string): this {
		this.#output += text;
		return this;
	}

	public addTextEntity(text: string, entity: TPartialEntity): this {
		text = String(text);
		if (text.length > 0) {
			this.#entities.push({
				...entity,
				offset: this.#output.length,
				length: text.length,
			});
			this.#output += text;
		}
		return this;
	}

	public addTextEntities(text: string, entities: TPartialEntity[]): this {
		for (const entity of entities) {
			this.#entities.push({
				...entity,
				offset: this.#output.length,
				length: text.length,
			} as TT.MessageEntity);
		}
		this.#output += text;
		return this;
	}

	public addTextEntityList(items: EntityItem[]): this {
		for (const { text, entity } of items) {
			if (entity) {
				this.addTextEntity(text, entity);
			} else {
				this.#output += text;
			}
		}
		return this;
	}

	public getTextOutput(): Pick<ApiParameters<'sendMessage'>, 'text' | 'entities'> {
		return {
			text: this.#output,
			entities: this.#entities,
		};
	}

	public getCaptionOutput(): Pick<
		ApiParameters<'sendDocument'>,
		'caption' | 'caption_entities'
	> {
		return {
			caption: this.#output,
			caption_entities: this.#entities,
		};
	}

	public sortEntities() {
		this.#entities.sort((a, b) => a.offset - b.offset || a.length - b.length);
		return this;
	}

	public trimEnd(): this {
		const beforeTrimLength = this.#output.length;
		this.#output = this.#output.trimEnd();
		const afterTrimLength = this.#output.length;
		if (beforeTrimLength > afterTrimLength) {
			this.sortEntities();
			for (const [index, entity] of this.#entities.entries()) {
				if (entity.offset >= afterTrimLength) {
					// 排序過後 後面的 offset 一定大於等於當前值 故全部丟棄
					this.#entities.splice(index);
					break;
				} else if (entity.offset + entity.length > afterTrimLength) {
					entity.length = afterTrimLength - entity.offset;
				}
			}
		}
		return this;
	}

	public clone(): EntitiesFactory {
		const instance = new EntitiesFactory();
		instance.#output = this.#output;
		instance.#entities = cloneDeep(this.#entities);
		return instance;
	}

	public fork(): EntitiesFactory {
		const instance = new EntitiesFactory();
		instance.#parent = this;
		return instance;
	}

	public merge(): void {
		if (!this.#parent) {
			throw new Error('Not a fork or already merged.');
		}
		const parentLengthBeforeMerge = this.#parent.#output.length;
		this.#parent.#output += this.#output;
		this.#parent.#entities.push(
			...this.#entities.map((entity) => ({
				...entity,
				offset: entity.offset + parentLengthBeforeMerge,
			}))
		);
		this.#parent = undefined;
	}
}

function upperFirst(input: string) {
	return input.slice(0, 1).toUpperCase() + input.slice(1);
}

export function escapeTag(input: string) {
	// return input.replace(/[^\p{L}\p{N}_]/gu, "");
	return input
		.replaceAll(/["']/g, '') // It's => Its
		.split(/[^\p{L}\p{N}_]/gu)
		.map((s) => upperFirst(s))
		.join('');
}

type TextMessageOutput = Omit<ApiParameters<'sendMessage'>, 'chat_id'>;

export class TextMessage {
	#entities = new EntitiesFactory();
	#tags: string[] = [];
	public linkPreviewOptions?: TT.LinkPreviewOptions;

	public constructor() {}

	public addText(
		...args: Parameters<EntitiesFactory['addText']>
	): this {
		this.#entities.addText(...args);
		return this;
	}

	public addTextEntity(...args: Parameters<EntitiesFactory['addTextEntity']>): this {
		this.#entities.addTextEntity(...args);
		return this;
	}

	public addTextEntities(
		...args: Parameters<EntitiesFactory['addTextEntities']>
	): this {
		this.#entities.addTextEntities(...args);
		return this;
	}

	public addTextEntityList(
		...args: Parameters<EntitiesFactory['addTextEntityList']>
	): this {
		this.#entities.addTextEntityList(...args);
		return this;
	}

	public createListLine(): EntitiesFactory {
		const listLine = this.entities.fork();
		listLine.addText('\n• ');
		return listLine;
	}

	public pushListLine(line: EntityItem[]): this {
		const listLine = this.createListLine();
		listLine.addTextEntityList(line);
		listLine.merge();
		return this;
	}

	public get entities(): EntitiesFactory {
		return this.#entities;
	}

	public get tags(): string[] {
		return [...this.#tags];
	}

	public addTags(...tags: string[]) {
		this.#tags.push(...tags);
		return this;
	}

	public getOutput(): TextMessageOutput {
		const entities = this.entities.clone();

		entities.trimEnd().addText('\n\n');

		for (const tag of this.tags) {
			entities
				.addTextEntity(`#${escapeTag(tag)}`, { type: 'hashtag' })
				.addText(' ');
		}

		entities.trimEnd();

		const output: TextMessageOutput = entities.getTextOutput();
		if (this.linkPreviewOptions) {
			output.link_preview_options = this.linkPreviewOptions;
		}

		return output;
	}
}

async function callApi<M extends keyof RawApi>(
	method: M,
	payload: ApiParameters<M>,
	signal?: AbortSignal
): Promise<ReturnType<RawApi[M]>> {
	// @ts-expect-error TS2345
	return bot.api.raw[method](payload, signalAttachTimeout(signal));
}

export async function sendMessage(
	chatId: string | number,
	text: string,
	options: Omit<ApiParameters<'sendMessage'>, 'chat_id' | 'text'>,
	signal?: AbortSignal
): Promise<TT.Message.TextMessage> {
	return callApi(
		'sendMessage',
		{
			chat_id: chatId,
			text,
			...options,
		},
		signal
	);
}

export async function editMessageText(
	chatId: string | number,
	messageId: number,
	options: Omit<ApiParameters<'editMessageText'>, 'chat_id' | 'message_id'>,
	signal?: AbortSignal
): Promise<TT.Message.TextMessage | boolean> {
	return callApi(
		'editMessageText',
		{
			chat_id: chatId,
			message_id: messageId,
			...options,
		},
		signal
	);
}

export async function sendDocument(
	chatId: string | number,
	document: ApiParameters<'sendDocument'>['document'],
	options: Omit<ApiParameters<'sendDocument'>, 'chat_id' | 'document'>,
	signal?: AbortSignal
): Promise<TT.Message.DocumentMessage> {
	return callApi(
		'sendDocument',
		{
			chat_id: chatId,
			document,
			...options,
		},
		signal
	);
}

export async function sendMediaGroup(
	chatId: string | number,
	media: ApiParameters<'sendMediaGroup'>['media'],
	options: Omit<ApiParameters<'sendMediaGroup'>, 'chat_id' | 'media'>,
	signal?: AbortSignal
): Promise<ReturnType<RawApi['sendMediaGroup']>> {
	return callApi(
		'sendMediaGroup',
		{
			chat_id: chatId,
			media,
			...options,
		},
		signal
	);
}

function wrapRetryApi<A extends [chatId: string | number, info: unknown, options: unknown, signal?: AbortSignal], R>(
	target: (...args: A) => Promise<R>
): (...args: A) => Promise<R> {
	const retry = async (args: A, retryCount: number = 0): Promise<R> => {
		const signal = args[3];
		if (isSignalAttachedTimeout(signal)) {
			throw new Error('"*Retry" method does not allow attaching a timeout AbortSignal.');
		}
		try {
			return await target(...args);
		} catch (error) {
			if (error instanceof GrammyError) {
				let retryAfter: number = 0;
				if (error.parameters.retry_after) {
					retryAfter = error.parameters.retry_after;
				} else {
					const match = /retry after (\d+)/.exec(error.description);
					if (match) {
						retryAfter = Number.parseInt(match[1], 10);
					}
				}
				if (retryAfter && retryCount < 2) {
					++retryCount;
					await scheduler.wait(retryAfter * 1000);
					return retry(args, retryCount);
				}
			}
			throw error;
		}
	};
	return (...args: A) => retry(args);
}

export const sendMessageRetry = wrapRetryApi(sendMessage);
export const sendDocumentRetry = wrapRetryApi(sendDocument);
export const sendMediaGroupRetry = wrapRetryApi(sendMediaGroup);
