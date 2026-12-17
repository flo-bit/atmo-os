import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { recordCid } from '@dasl/tile-loader/at';
import { card, detail } from './catalog.js';
import { createPreload } from './preload.js';
import type { Shown } from './tile.js';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const value = {
	tile: { name: 'Example', resources: { '/': { src: {} } }, sizing: { width: 422, height: 260 } }
};
const app: Shown = {
	did,
	rkey: '3aaa',
	uri: `at://${did}/ing.dasl.masl/3aaa`,
	cid: await recordCid(value),
	author: { did },
	name: 'Example',
	categories: [],
	bytes: 0,
	installs: 1
};
const apps = Array.from({ length: 20 }, (_, i) => ({
	...app,
	uri: app.uri + i,
	rkey: app.rkey + i
}));
beforeEach(() => {
	vi.stubGlobal('document', { hidden: false });
	vi.stubGlobal('navigator', { connection: { saveData: false } });
});
afterEach(() => vi.unstubAllGlobals());

it('reuses verified details only after a fresh moderation check for the exact URI and CID', async () => {
	const cache = createPreload();
	let current = { ...app, labels: [] as string[] };
	const fetch = vi.fn(async (url: string) =>
		url.includes('getApp?') ? Response.json({ app: current }) : Response.json({ value })
	);
	vi.stubGlobal('fetch', fetch);
	cache.warm([app, app]);
	expect((await cache.load(app))?.sizing).toEqual(value.tile.sizing);
	expect((await detail(app.uri, cache.load)).tile.sizing).toEqual(value.tile.sizing);
	expect(fetch).toHaveBeenCalledTimes(2);
	current.labels = ['!warn'];
	const warned = await detail(app.uri, cache.load);
	expect(warned.warning).toBeTruthy();
	expect(warned.tile.sizing).toBeUndefined();
	current.labels = ['security'];
	await expect(detail(app.uri, cache.load)).rejects.toThrow('Unavailable');
	expect(fetch).toHaveBeenCalledTimes(4);
	current = { ...app, labels: [], cid: await recordCid({ different: true }) };
	expect((await detail(app.uri, cache.load)).tile.sizing).toBeUndefined();
	expect(fetch).toHaveBeenCalledTimes(6);
	await createPreload().load(app);
	expect(fetch).toHaveBeenCalledTimes(7);
});

it('limits speculative reads to two at once and twelve total, prioritizing clicks', async () => {
	const cache = createPreload();
	const gate = Promise.withResolvers<void>();
	const fetch = vi.fn(async (_url: string, init: RequestInit) => {
		if (init.priority === 'low') await gate.promise;
		return Response.json({ value });
	});
	vi.stubGlobal('fetch', fetch);
	cache.warm(apps);
	const joined = cache.load(apps[0]);
	expect(fetch).toHaveBeenCalledTimes(2);
	expect((await cache.load(apps[5]))?.uri).toBe(apps[5].uri);
	expect(fetch).toHaveBeenCalledTimes(3);
	gate.resolve();
	await joined;
	await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(12));
	cache.warm(apps.slice(12));
	expect(fetch).toHaveBeenCalledTimes(13);
	expect(
		fetch.mock.calls.filter(([url]) => url.includes(encodeURIComponent(apps[5].uri)))
	).toHaveLength(1);
});

it('skips unavailable, covered, unpinned and data-saver reads; teardown aborts pending jobs', () => {
	const cache = createPreload();
	const fetch = vi.fn(
		(_url: string, init: RequestInit) =>
			new Promise<Response>((_, reject) =>
				init.signal?.addEventListener('abort', () => reject(new Error('aborted')))
			)
	);
	vi.stubGlobal('fetch', fetch);
	cache.warm([
		{ uri: app.uri, unavailable: true },
		card({ ...app, labels: ['!warn'] })!,
		{ ...app, cid: null }
	]);
	vi.stubGlobal('navigator', { connection: { saveData: true } });
	cache.warm(apps);
	expect(fetch).not.toHaveBeenCalled();
	vi.stubGlobal('navigator', {});
	cache.warm(apps);
	cache.dispose();
	expect(fetch).toHaveBeenCalledTimes(2);
	expect(fetch.mock.calls.every(([, init]) => init.signal?.aborted)).toBe(true);
});

it('drops failed, oversized and mismatched records and allows a foreground retry', async () => {
	const cache = createPreload();
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ value, padding: 'x'.repeat(131072) }))
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValueOnce(Response.json({ value: { bad: true } }))
		.mockResolvedValueOnce(Response.json({ value }));
	vi.stubGlobal('fetch', fetch);
	cache.warm([app]);
	expect(await cache.load(app)).toBeNull();
	expect(await cache.load(app)).toBeNull();
	expect(await cache.load(app)).toBeNull();
	expect((await cache.load(app))?.sizing).toEqual(value.tile.sizing);
	expect(fetch).toHaveBeenCalledTimes(4);
});
