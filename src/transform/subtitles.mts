import { PathFactory } from '../files.mjs';
import type { EpisodeInfo } from '../lib/crunchyroll-api/index.mjs';

function padZeroStart(number: number | string, digits: number = 2) {
	return String(number).padStart(digits, '0');
}

export const enum TimestampMode {
	Loose = 'loose',
	SRT = '.srt',
	ASS = '.ass',
}

const TimestampModeReMap: Record<TimestampMode, RegExp> = {
	[TimestampMode.Loose]: /^(?<n>-)?(?<h>\d{1,2}):(?<m>\d+):(?<s>\d+)[.,](?<ms>\d+)$/,
	[TimestampMode.SRT]: /^(?<h>\d{2}):(?<m>\d{2}):(?<s>\d{2}),(?<ms>\d{3})$/,
	[TimestampMode.ASS]: /^(?<h>\d{1,2}):(?<m>\d{2}):(?<s>\d{2})\.(?<ms>\d{2})$/,
};

/**
 * 將字幕的 0.XXX 秒（X 可能為任意位數）轉成毫秒
 *
 * @param {number} input 整數的字串，代表 XXX 部分
 */
function convertToMilliseconds(input: string) {
	const number = Number.parseFloat(`0.${input}`);
	if (Number.isNaN(input) || number < 0 || number > 1) {
		throw new RangeError(`Fail to convert ${input} to milliseconds.`);
	}

	return number * 1000;
}

/**
 * 將毫秒轉為截斷在特定位數並且補 0 的字串
 */
function roundedMilliseconds(ms: number, digits: number) {
	if (ms >= 1000 || ms < 0) {
		throw new RangeError(`Fail to truncated milliseconds ${ms}.`);
	}
	const factor = 10 ** (digits - 3);
	return padZeroStart(String(Math.round(ms * factor)), digits);
}

export function srtAssTimeToMs(timeString: string, mode: TimestampMode = TimestampMode.ASS) {
	if (!timeString) {
		return 0;
	}

	const match = TimestampModeReMap[mode].exec(timeString || '');
	if (!match) {
		return 0;
	}
	// eslint-disable-next-line prefer-const
	let { n, h, m, s, ms } = match.groups!;

	return (
		(n ? -1 : 1) *
		(Number.parseInt(h, 10) * 3_600_000 +
			Number.parseInt(m, 10) * 60_000 +
			Number.parseInt(s, 10) * 1000 +
			convertToMilliseconds(ms))
	);
}

export function msToAssTime(ms: number): string {
	const h = Math.floor(ms / 3_600_000);
	const m = Math.floor((ms % 3_600_000) / 60_000);
	const s = Math.floor((ms % 60_000) / 1000);
	ms = Math.round(ms % 1000 / 10);
	return `${padZeroStart(h)}:${padZeroStart(m)}:${padZeroStart(s)}.${roundedMilliseconds(ms, 2)}`;
}

export function msToSrtTime(ms: number): string {
	ms = Math.round(ms);
	const h = Math.floor(ms / 3_600_000);
	const m = Math.floor((ms % 3_600_000) / 60_000);
	const s = Math.floor((ms % 60_000) / 1000);
	ms = Math.round(ms % 1000);
	return `${padZeroStart(h)}:${padZeroStart(m)}:${padZeroStart(s)},${roundedMilliseconds(ms, 3)}`;
}

interface Line {
	startTime: number;
	endTime: number;
	text: string;
}

const rMaySSAOrAss = /\r?\n\[V4\+? Styles\]\r?\n/;

function looseMatch(str: string, toMatch: string, loose: boolean) {
	return loose ? str.toLowerCase() === toMatch.toLowerCase() : str === toMatch;
}

// Note: 雖然函數名為 simpleParseAss，但理論上也能處理 SSA 字幕
export function simpleParseAss(assContent: string, loose = false): Line[] {
	if (!loose && !rMaySSAOrAss.test(assContent)) {
		// 明顯不是 SSA 或 ASS 字幕
		return [];
	}

	const lines: Line[] = [];
	const timestampMode = loose ? TimestampMode.Loose : TimestampMode.ASS;

	let isEventsStart = false,
		isEventsEnd = false,
		eventFormats: string[] | false = false,
		startFieldIndex = -1,
		endFieldIndex = -1;
	for (const line of assContent.split(/\r?\n/g)) {
		if (line.startsWith(';')) {
			// 註釋行
			continue;
		}
		const blockMatch = line.trimEnd().match(/^\[(.+)\]$/);
		if (blockMatch) {
			const block = blockMatch[1];
			if (looseMatch(block, 'Events', loose)) {
				isEventsStart = true;
			} else {
				isEventsEnd = isEventsStart;
			}
		}
		if (!isEventsStart) {
			// Events 區塊還沒有開始
			continue;
		} else if (isEventsEnd) {
			// Events 區塊已經結束了，停止解析
			break;
		}

		// eslint-disable-next-line prefer-const
		let [, key, value] = line.match(/^([A-Za-z\s]+)\s*:\s*(.*)$/) || [];
		if (!key) {
			continue;
		}
		if (looseMatch(key, 'Format', loose)) {
			if (eventFormats) {
				// 格式無效，Format 被多次定義
				break;
			}
			if (loose) {
				value = value.toLowerCase();
			}
			eventFormats = value.split(',').map((v) => v.trim());
			if (eventFormats.at(-1) !== (loose ? 'text' : 'Text')) {
				// 格式無效，無論是 SSA 還是 ASS，Text 都是最後一個參數
				break;
			}
			startFieldIndex = eventFormats.findIndex(field => looseMatch(field, 'Start', loose));
			endFieldIndex = eventFormats.findIndex(field => looseMatch(field, 'End', loose));
			if (startFieldIndex === -1 || endFieldIndex === -1) {
				// 格式無效，找不到時間戳
				break;
			}
		} else if (looseMatch(key, 'Dialogue', loose)) {
			if (!eventFormats) {
				// 格式無效，在 Dialogue 前方沒能找到 Format
				break;
			}
			const split = value.split(',');

			const fields = split.splice(
				0,
				eventFormats.length - 1 /** - text field */
			);
			if (split.length === 0) {
				// 欄位數不對
				continue;
			}
			const text = split
				.join(',')
				.replaceAll(/{[^}]+}/g, '')
				.split(/\\[Nn]/g)
				.map((v) => v.replaceAll(/^ +| +$/g, ''))
				.join('\n');
			const startTime = srtAssTimeToMs(
				fields[startFieldIndex]?.trim(),
				timestampMode
			);
			const endTime = srtAssTimeToMs(
				fields[endFieldIndex]?.trim(),
				timestampMode
			);

			if (startTime >= endTime) {
				// 丟棄掉持續時間小於等於 0 的行
				continue;
			}

			lines.push({ startTime, endTime, text });
		}
	}

	return lines;
}

export function simpleParseSrt(srtContent: string, loose = false): Line[] {
	const lines: Line[] = [];
	const blocks = srtContent.replaceAll('\r\n', '\n').split('\n\n');
	const timestampMode = loose ? TimestampMode.Loose : TimestampMode.SRT;

	for (const block of blocks) {
		const parts = block.trim().split('\n');
		if (parts.length < 3) {
			continue;
		}

		const index = Number.parseInt(parts[0], 10);
		if (Number.isNaN(index) || index <= 0) {
			// 丟棄掉行號 <= 0 的行
			continue;
		}

		const [start, end, ...unused] = parts[1].split('-->');
		if (!end || unused.length > 0) {
			// 丟棄看不出來是什麼的行
			continue;
		}

		const startTime = srtAssTimeToMs(start.trim(), timestampMode);
		const endTime = srtAssTimeToMs(end.trim(), timestampMode);

		if (startTime >= endTime) {
			// 丟棄掉持續時間小於等於 0 的行
			continue;
		}

		const text = parts.slice(2).join('\n');
		lines.push({ startTime, endTime, text });
	}

	return lines;
}

export function simpleParseAssOrSrt(subtitlesContent: string, loose = false): Line[] {
	return rMaySSAOrAss.test(subtitlesContent) ?
		simpleParseAss(subtitlesContent, loose) :
		simpleParseSrt(subtitlesContent, loose);
}

export function assToSrt(
	assContent: string,
	lineProcessCallback: (line: string, index: number) => string = (s) => s,
	loose = false
) {
	// Step 1: 將 ASS 字幕的行提取出來
	const lines: Line[] = simpleParseAss(assContent, loose);

	// Step 2: 將行按照時間排序，並合併相同的行
	const times = new Set<number>();
	for (const line of lines) {
		times.add(line.startTime);
		times.add(line.endTime);
	}

	const timePoints = [...times].sort((a, b) => a - b);

	const segments: Line[] = [];
	for (let index = 0; index < timePoints.length - 1; index++) {
		const startTime = timePoints[index];
		const endTime = timePoints[index + 1];
		const texts = lines
			.filter((line) => line.startTime < endTime && line.endTime > startTime)
			.map((line) => line.text);

		if (texts.length > 0) {
			segments.push({ startTime, endTime, text: texts.reverse().join('\n') });
		}
	}

	const mergedSegments: Line[] = [];
	for (const segment of segments) {
		const lastSegment = mergedSegments.at(-1);

		if (
			lastSegment &&
			lastSegment.endTime === segment.startTime &&
			lastSegment.text === segment.text
		) {
			lastSegment.endTime = segment.endTime;
		} else {
			mergedSegments.push(segment);
		}
	}

	// Step 3: 將合併後的行轉換成 SRT 格式
	return mergedSegments
		.map((seg, index) => {
			return [
				index + 1,
				`${msToSrtTime(seg.startTime)} --> ${msToSrtTime(seg.endTime)}`,
				lineProcessCallback(seg.text, index + 1).toWellFormed(),
				'',
			].join('\n');
		})
		.join('\n');
}

export const CleanupCallback = {
	MachineTranslation(this: void, line: string) {
		if (/\p{Script=Han}/gu.test(line)) {
			line = line
				.replaceAll('(', '（')
				.replaceAll(')', '）')
				.replaceAll('!', '！')
				.replaceAll('?', '？')
				.replaceAll(':', '：')
				.replaceAll('...', '…')
				.replaceAll(/ *([。，：（）]) */g, '$1')
				.replaceAll(/。{2,4} */g, '… ')
				.replaceAll(/^… /gm, '…')
				// replaceAll(/。 */g, " ")
				.replaceAll(/,(\p{Script=Han}+)/gu, '，$1')
				.replaceAll(/(\p{Script=Han}+),/gu, '$1，')
				.replaceAll('\u3000\u3000', ' -')
				.replaceAll(/(\p{Script=Han})- ?\1/gu, '$1… $1');
		}

		if ((line.match(/-/g) || []).length === 2) {
			line = line.replaceAll('- ', '-');
		}

		line = line
			.replaceAll(/[^\S\n]+/g, ' ')

			// 消掉沒有正常匹配的標籤
			.replaceAll(/<\/?[bi](?!>)|(?<!<)\/?[bi]>/g, '')

			.replaceAll('&rlm;', '')
			.replaceAll('&lrm;', '')
			.replaceAll('&amp;', '&');

		return (line.includes('\n') ? line.split('\n').map(x => x.trimEnd()).join('\n') : line.trim());
	},
	None(this: void, line: string) {
		return line.trim();
	},
};

// @deprecated
export async function batchAssToSrt(
	episode: EpisodeInfo,
	languages: string[],
	loose = false
) {
	for (const language of languages) {
		const assFile = PathFactory.languageSubtitles(episode.id, language);
		if (assFile) {
			const srtFile = assFile.withExtension('.srt');
			if (srtFile.existsSync()) {
				continue;
			}
			const assContent = await assFile.readFileAsync('utf8');
			const srtContent = assToSrt(assContent, CleanupCallback.MachineTranslation, loose);
			await srtFile.writeFileAsync(srtContent);
		}
	}
}
