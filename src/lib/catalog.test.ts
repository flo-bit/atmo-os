import { afterEach, expect, it, vi } from 'vitest';
import { card, detail, library, moreTiles } from './catalog.js';
import { scopes } from './site.js';
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const app = {
	uri: `at://${did}/ing.dasl.masl/3aaa`,
	cid: 'bafyreifyrb6vrumqrerspo6jq2cukizpfs2n6poivxjv7tkjlcxtpcyceu',
	author: { did, handle: 'test.example', avatar: 'secret' },
	name: 'Clock',
	categories: ['tools'],
	installs: 1,
	icon: 'secret'
};
afterEach(() => vi.unstubAllGlobals());
it('requests only install management and new tile publishing on first login', () => {
	expect(scopes).toEqual([
		'atproto',
		'repo:ing.dasl.install?action=create&action=delete',
		'repo:ing.dasl.masl?action=create',
		'blob:application/octet-stream'
	]);
});
it('strips covered artwork and names, drops locked and incomplete cards', () => {
	const covered = card({ ...app, labels: ['!warn'] });
	expect(covered).toMatchObject({ covered: { reason: 'Content warning' } });
	expect(JSON.stringify(covered)).not.toMatch(/secret|Clock/);
	for (const labels of [['porn'], ['spam'], ['!takedown'], ['!no-unauthenticated']])
		expect(card({ ...app, labels })).toBeNull();
	expect(card({ ...app, covered: true })).toBeNull();
	expect(card({ ...app, author: { did: 'did:plc:other' } })).toBeNull();
});
it('checks playback independently of discovery and never enriches blocked records', async () => {
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ app: { ...app, labels: ['security'] } }));
	vi.stubGlobal('fetch', fetch);
	await expect(detail(app.uri)).rejects.toThrow();
	expect(fetch).toHaveBeenCalledTimes(1);
});
it('reads only the selected author anonymously and encodes search parameters', async () => {
	const fetch = vi.fn(async () => Response.json({ apps: [app] }));
	vi.stubGlobal('fetch', fetch);
	await moreTiles({ actor: did, sort: 'popular' });
	expect(fetch).toHaveBeenCalledWith(
		expect.stringContaining(`listByAuthor?limit=50&actor=${encodeURIComponent(did)}`),
		expect.objectContaining({ credentials: 'omit', redirect: 'manual' })
	);
	await moreTiles({ search: 'x&category=games', sort: 'new' });
	expect(fetch).toHaveBeenLastCalledWith(
		expect.stringContaining('search?limit=50&q=x%26category%3Dgames'),
		expect.anything()
	);
});
it('retains only the install URI for missing or blocked catalog results', async () => {
	const blocked = { ...app, uri: app.uri + 'blocked', labels: ['security'] };
	vi.stubGlobal(
		'fetch',
		vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 404 }))
			.mockResolvedValueOnce(Response.json({ app: blocked }))
	);
	expect(await library([app.uri, blocked.uri])).toEqual({
		partial: false,
		apps: [
			{ uri: app.uri, unavailable: true },
			{ uri: blocked.uri, unavailable: true }
		]
	});
});
it('keeps unavailable installs removable and signals partial results on service failure', async () => {
	vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 })));
	expect(await library([app.uri])).toEqual({
		partial: true,
		apps: [{ uri: app.uri, unavailable: true }]
	});
});
