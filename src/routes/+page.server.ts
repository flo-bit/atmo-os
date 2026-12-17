import { isHttpError } from '@sveltejs/kit';
import { parseTilePointer } from '@atmo-dev/kit/tiles-data';
import { viewer } from '#lib/server/repo.js';
import { INSTALL } from '#lib/site.js';
import { MAX_INSTALL_RECORDS } from '#lib/server/installs.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	if (!locals.did) return { viewer: null, uris: [] };
	const repo = await viewer().catch((cause) => {
		if (isHttpError(cause, 401)) return null;
		throw cause;
	});
	if (!repo) return { viewer: null, uris: [] };
	try {
		const records = await repo.list(INSTALL, MAX_INSTALL_RECORDS);
		const uris = [
			...new Set(
				records.flatMap(({ value }) => {
					const uri = (value.subject as { uri?: unknown } | undefined)?.uri;
					return typeof uri === 'string' && parseTilePointer(uri)?.uri === uri ? [uri] : [];
				})
			)
		];
		return { viewer: { did: repo.did }, uris };
	} catch {
		return { viewer: { did: repo.did }, uris: null };
	}
};
