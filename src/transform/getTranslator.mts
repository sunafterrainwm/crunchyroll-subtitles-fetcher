import { GoogleGenerativeAI, HarmBlockThreshold, HarmCategory, type GenerativeModel } from '@google/generative-ai';

import { Gemini } from '../environment.mjs';
import type { ILoggingFlow } from '../logging/loggingFlow.mjs';
import { NullLoggingFlow } from '../logging/loggingFlow.mjs';
import { signalAttachTimeout } from '../utils.mjs';

let geminiModel: GenerativeModel | false = false;

if (Gemini) {
	geminiModel = new GoogleGenerativeAI(Gemini.Token).getGenerativeModel({
		model: Gemini.Model,
		safetySettings: [
			{
				category: HarmCategory.HARM_CATEGORY_HARASSMENT,
				threshold: HarmBlockThreshold.BLOCK_NONE,
			},
		],
		generationConfig: {
			maxOutputTokens: 20,
			candidateCount: 1,
		},
	});
	console.info('[getTranslator] Gemini backend is enabled.');
}

function getTranslatorLegacy(lastLine: string): string | false {
	const match = /由(?:翻[译譯])?([^\n]+)翻[译譯]/.exec(lastLine) || /^([^\n]{2,})\s*翻[译譯]/.exec(lastLine);
	if (match) {
		return match[1].trim();
	}
	return false;
}

async function getTranslatorGemini(
	lastLine: string,
	loggingFlow: ILoggingFlow,
	signal?: AbortSignal
): Promise<string | false | void> {
	lastLine = lastLine.trim();
	if (geminiModel) {
		try {
			const result = await geminiModel.generateContent(
				[`Please analyze from the following line(s) who the subtitle translator is. If it's impossible to identify or the name is just a placeholder, please return 'null' **only**. Otherwise, please return the translator's name **exactly as it is** **only**.\n\n${lastLine}`],
				{
					signal: signalAttachTimeout(signal),
				}
			);
			const mayTranslator = result.response.text().trim().replace(/^\[(.*)\]$/, '$1');
			console.debug('[getTranslator] Translator detected by Gemini from string "%s": %s', lastLine, mayTranslator);
			if (mayTranslator.toLowerCase() !== 'null') {
				// gemini 有時候會倒垃圾吐出整句話，或是抓成 "XXX翻譯"
				return getTranslatorLegacy(mayTranslator) || mayTranslator;
			}
			return false;
		} catch (error) {
			loggingFlow.appendLog(
				'error',
				'[getTranslator] Failed to detect translator using Gemini API from string "%s":',
				[lastLine, error]
			);
		}
	}
}

export async function getTranslator(
	content: string,
	loggingFlow: ILoggingFlow = new NullLoggingFlow(),
	signal?: AbortSignal
): Promise<string | false> {
	const lastLine = content.split('\n')
		.reverse()
		.find(line => line.trim() !== '') ?? '';
	return await getTranslatorGemini(lastLine, loggingFlow, signal) ?? getTranslatorLegacy(lastLine);
}
