import { afterEach, expect, it, vi } from 'vitest';
import { GET } from '../routes/api/tile-blob/+server.js';
import { tileFetch } from './tile-fetch.js';

const did = 'did:plc:uyqnubfj3qlho6psy6uvvt6u';
const cid = 'bafkreigm2idcjfgzsdhbnlvbgagn2qjkj5xchnzkec7s4ml5rxwtyxg7sa';
const query = new URLSearchParams({ did, cid });
const source = `https://shiitake.us-east.host.bsky.network/xrpc/com.atproto.sync.getBlob?${query}`;
const target = `https://shiitake-us-east-host-bsky-network-public.8443bac20f1f475b04c034a0d98c7ed9.r2.cloudflarestorage.com/blocks/${encodeURIComponent(did)}/${cid}?example`;
const lookup = `/api/tile-blob?${query}&shard=shiitake.us-east`;
const anonymous = { credentials: 'omit', referrerPolicy: 'no-referrer' };
const network = vi.fn();
function resolve(path = lookup) {
	const url = new URL(path, 'https://test.invalid');
	return GET({
		locals: { did },
		url,
		request: new Request(url, { headers: { 'X-Tile-Blob': '1' } })
	} as unknown as Parameters<typeof GET>[0]);
}
afterEach(() => {
	vi.unstubAllGlobals();
	network.mockReset();
});

it('only resolves a 307 to the matching public bucket and object, without fetching the bytes', async () => {
	vi.stubGlobal('fetch', network);
	network.mockResolvedValueOnce(Response.redirect(target, 307));
	const response = await resolve();
	expect(response.headers.get('cache-control')).toContain('no-store');
	expect(await response.text()).toBe(target);
	expect(network).toHaveBeenCalledExactlyOnceWith(
		source,
		expect.objectContaining({ ...anonymous, redirect: 'manual', signal: expect.any(AbortSignal) })
	);
});

it('rejects invalid shards, identities and blob IDs before any request', async () => {
	vi.stubGlobal('fetch', network);
	for (const bad of [
		lookup.replace('shiitake', 'example.org/'),
		lookup.replace('shiitake', 'user@host'),
		lookup.replace('us-east', 'us-east.evil'),
		lookup.replace(cid, 'invalid'),
		lookup.replace('plc', 'web')
	]) {
		expect((await resolve(bad)).status).toBe(400);
	}
	expect(network).not.toHaveBeenCalled();
});

it('does not forward other locations, redirects or provider errors', async () => {
	vi.stubGlobal('fetch', network);
	for (const location of [
		target.replace('shiitake', 'other'),
		target.replace('8443', '8442'),
		target.replace('https:', 'http:'),
		target.replace('.com/', '.com.example/'),
		target.replace(cid, 'other'),
		target.replace('uyqn', 'zxxx')
	]) {
		network.mockResolvedValueOnce(Response.redirect(location, 307));
		expect((await resolve()).status).toBe(502);
	}
	network.mockResolvedValueOnce(Response.redirect(target, 302));
	expect((await resolve()).status).toBe(502);
	network.mockRejectedValueOnce(new Error(target));
	expect(await (await resolve()).text()).toBe('');
});

it('keeps ordinary reads anonymous, rejects redirects and passes through direct blobs', async () => {
	vi.stubGlobal('fetch', network);
	const result = new Response('bytes');
	network.mockResolvedValue(result);
	for (const url of [
		source.replace('.network/', '.network.example/'),
		source.replace('getBlob', 'getRecord'),
		source + '&other=1'
	]) {
		expect(await tileFetch(url)).toBe(result);
		expect(network).toHaveBeenLastCalledWith(
			url,
			expect.objectContaining({ ...anonymous, redirect: 'error' })
		);
	}
	expect(await tileFetch(source)).toBe(result);
	expect(network).toHaveBeenCalledTimes(4);
});

it('preserves the loader signal and hands the original stream to its size and CID checks', async () => {
	vi.stubGlobal('fetch', network);
	const signal = new AbortController().signal;
	const result = new Response('bytes');
	network
		.mockResolvedValueOnce({ type: 'opaqueredirect' })
		.mockResolvedValueOnce(new Response(target))
		.mockResolvedValueOnce(result);
	expect(await tileFetch(source, { signal })).toBe(result);
	expect(network).toHaveBeenNthCalledWith(1, source, { ...anonymous, signal, redirect: 'manual' });
	expect(network).toHaveBeenNthCalledWith(
		2,
		lookup,
		expect.objectContaining({ ...anonymous, credentials: 'same-origin', signal, redirect: 'error' })
	);
	expect(network).toHaveBeenNthCalledWith(3, target, { ...anonymous, signal, redirect: 'error' });
});

it('checks the resolver answer again before sending any browser request', async () => {
	vi.stubGlobal('fetch', network);
	network
		.mockResolvedValueOnce({ type: 'opaqueredirect' })
		.mockResolvedValueOnce(new Response('https://example.org/'));
	await expect(tileFetch(source)).rejects.toThrow('Unsupported blob location');
	expect(network).toHaveBeenCalledTimes(2);
});
