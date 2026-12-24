import type { Request, Response, NextFunction } from 'express';

declare module 'express-serve-static-core' {
	interface Request {
		signal?: AbortSignal;
	}
}

/**
 * 中間件：為每個請求附加 AbortController，並在請求中斷時觸發 abort
 *
 * @param {Request} request
 * @param {Response} response
 * @param {NextFunction} next
 */
export function abortMiddleware(request: Request, response: Response, next: NextFunction) {
	const controller = new AbortController();
	request.signal = controller.signal;

	request.on('close', () => {
		if (
			!controller.signal.aborted &&
            !response.writableEnded // 請求已完成進行最後處理前不嘗試打斷
		) {
			controller.abort();
		}
	});

	next();
}
