import { enrichment } from './catalog.js';
import { CID } from './site.js';
import {
	isCovered,
	isUnavailable,
	type LibraryEntry,
	type Shown,
	type TileDetail
} from './tile.js';

// One instance per mounted desktop, never a module cache or a cache of moderation decisions.
export function createPreload() {
	const records = new Map<string, Promise<TileDetail | null>>();
	const queue = new Map<string, Shown>();
	const controller = new AbortController();
	let remaining = 12;
	let active = 0;
	const key = (app: Shown) => `${app.uri}#${app.cid}`;

	function load(app: Shown, background = false) {
		const id = key(app);
		queue.delete(id); // A click skips the queue, or joins an already running read.
		const existing = records.get(id);
		if (existing) return existing;
		if (controller.signal.aborted) return Promise.resolve(null);
		const request = enrichment(app, background ? controller.signal : undefined)
			.catch(() => null)
			.then((value) => {
				if (!value && records.get(id) === request) records.delete(id);
				return value;
			});
		if (records.size >= 24) records.delete(records.keys().next().value!);
		records.set(id, request);
		return request;
	}

	function pump() {
		const network = (
			navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
		).connection;
		if (network?.saveData || network?.effectiveType?.endsWith('2g') || document.hidden) return;
		while (active < 2 && remaining && queue.size) {
			const app = queue.values().next().value!;
			remaining--;
			active++;
			void load(app, true).finally(() => {
				active--;
				pump();
			});
		}
	}

	function warm(apps: LibraryEntry[]) {
		if (controller.signal.aborted) return;
		for (const app of apps) {
			if (queue.size >= remaining) break;
			if (isUnavailable(app) || isCovered(app) || !app.cid || !CID.test(app.cid)) continue;
			if (!records.has(key(app))) queue.set(key(app), app);
		}
		pump();
	}

	function dispose() {
		controller.abort();
		queue.clear();
		records.clear();
	}
	return { warm, load, dispose };
}
