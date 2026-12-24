import { randomInt } from 'node:crypto';

import bodyParser from 'body-parser';
import express from 'express';
import expressWs from 'express-ws';
import pTimeout from 'p-timeout';

// eslint-disable-next-line import/order
import './logging/consoleHook.mjs';

// import { abortMiddleware } from './abortMiddleware.mjs';
import {
	seriesHandler as fetchSeriesHandler,
	seasonHandler as fetchSeasonHandler,
	episodeHandler as fetchEpisodeHandler,
	forceReuploadEpisodeHandler
} from './api/fetchSubtitles.mjs';
import {
	seriesHandler as getSeriesHandler,
	seasonHandler as getSeasonHandler,
	episodeHandler as getEpisodeHandler
} from './api/getApiData.mjs';
import { resetEpisodeHandler } from './api/resetStatus.mjs';
import { seasonInfoHandler } from './api/seasonInfo.mjs';
import { apiClient } from './apiClient.mjs';
import { CrunchyrollOptions } from './environment.mjs';
import { AuthError, InvalidAuthTokenError } from './lib/crunchyroll-api/error.mjs';
import { requestIdStore } from './logging/requestId.mjs';
import { cast } from './utils.mjs';

const app = express();

expressWs(app);

cast<express.Application, expressWs.Application>(app);

app.use((_request, _response, next) => {
	requestIdStore.run(randomInt(16 ** 8, 16 ** 9).toString(16), () => {
		next();
	});
});
// app.use(abortMiddleware);

// Route: GET /get/series/:seriesId
app.use('/get/series/:seriesId', getSeriesHandler);

// Route: GET /get/season/:seasonId
app.use('/get/season/:seasonId', getSeasonHandler);

// Route: GET /get/episode/:episodeId
app.use('/get/episode/:episodeId', getEpisodeHandler);

// Route: POST /fetch/series/:seriesId
app.use('/fetch/series/:seriesId', fetchSeriesHandler);

// Route: POST /fetch/season/:seasonId
app.use('/fetch/season/:seasonId', fetchSeasonHandler);

// Route: POST /fetch/episode/:episodeId
app.use('/fetch/episode/:episodeId', fetchEpisodeHandler);

// Route: POST /reupload/episode/:episodeId
app.use('/reupload/episode/:episodeId', forceReuploadEpisodeHandler);

// Route: GET, PUT, PATCH, DELETE /seasonInfo/:seasonId.json
app.use(
	'/seasonInfo/:seasonId.json',
	bodyParser.json({
		inflate: true,
		strict: true,
	}),
	seasonInfoHandler
);

// Route: POST /reset/episode/:episodeId
app.post('/reset/episode/:episodeId', resetEpisodeHandler);

// Route: GET /debug/auth
app.get('/debug/auth', async (_request, response) => {
	try {
		const token = await pTimeout(
			apiClient.session._getPublicToken(),
			{ milliseconds: 20_000 }
		);
		response.status(200).contentType('text').send(token);
	} catch (error) {
		console.error(error);
		response.status(500).end();
	}

});

// Route: GET /ping
app.get('/ping', (_request, response) => {
	response.send('pong');
});

app.use((_request, response) => {
	response.status(404).end();
});

const PORT = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 8080;

async function startApiClient() {
	if (apiClient.isAnonymous) {
		console.warn('Anonymous mode is enabled. Some features may not work.');
	} else {
		console.info('Trying to load session...');
		if (await apiClient.loadSession()) {
			console.info('Session loaded successfully.');
			try {
				await apiClient.retrieveSession(true);
				return;
			} catch (error) {
				if (error instanceof InvalidAuthTokenError || error instanceof AuthError) {
					console.warn('Session invalid. Try to login...');
					await apiClient.invalidSession();
				} else {
					throw error;
				}
			}
		} else {
			console.warn('Failed to load session. Trying to login...');
		}
	}

	// eslint-disable-next-line unicorn/prefer-ternary
	if (CrunchyrollOptions.refreshToken) {
		await apiClient.session.loginByToken(CrunchyrollOptions.refreshToken);
	} else {
		await apiClient.start();
	}
}

await startApiClient();

app.listen(PORT, () => {
	console.info(`Server is running on port ${PORT}`);
});
