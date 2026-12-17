import { parseTilePointer } from '@atmo-dev/kit/tiles-data';
import { CATALOG, CID } from './site.js';
import { verdict } from './moderation.js';
import {
	tileDetail,
	isCovered,
	type TileDetail,
	type LibraryEntry,
	type Listed,
	type Shown
} from './tile.js';
import { anonymous } from './tile-fetch.js';

type Card = Omit<Shown, 'did' | 'rkey' | 'bytes'> & { labels?: string[]; covered?: boolean };

// Both list stubs and full getApp responses can carry labels. Never spread a covered
// response into a launcher: even the name, screenshot and avatar are private until reveal.
export function card(app: Card): Listed | null {
	const pointer = parseTilePointer(app.uri);
	if (
		!pointer ||
		pointer.uri !== app.uri ||
		pointer.did !== app.author?.did ||
		!app.cid ||
		!CID.test(app.cid)
	)
		return null;
	const { uri, did, rkey } = pointer;
	const { cid, installs, author, labels = [] } = app;
	if (
		!Array.isArray(labels) ||
		!labels.every((x) => typeof x === 'string') ||
		(app.covered && !labels.length)
	)
		return null;
	const result = verdict({ did, state: 'known', labels });
	if (result.action === 'warn')
		return {
			uri,
			did,
			rkey,
			cid,
			installs,
			author: { did, handle: author.handle },
			covered: { reason: result.warning, labels }
		};
	if (result.action !== 'allow' || app.covered || !app.name || !Array.isArray(app.categories))
		return null;
	return {
		uri,
		did,
		rkey,
		cid,
		installs,
		author,
		name: app.name,
		description: app.description,
		categories: app.categories,
		icon: app.icon,
		screenshot: app.screenshot,
		bytes: 0
	};
}

async function request(method: string, params: Record<string, string>) {
	const response = await fetch(
		`${CATALOG}/xrpc/tools.atmo.apps.${method}?${new URLSearchParams(params)}`,
		// workerd supports only manual or follow. Never follow: 3xx (or a browser's
		// opaque redirect) fails the response.ok check below.
		{
			...anonymous,
			redirect: 'manual',
			...(method === 'getApp' && { cache: 'no-store' as const }),
			signal: AbortSignal.timeout(10000)
		}
	);
	if (!response.ok && response.status !== 404) throw new Error('Catalog unavailable');
	return response;
}
export async function getApp(uri: string) {
	const response = await request('getApp', { uri });
	if (!response.ok) return null;
	const { app } = (await response.json()) as { app: Card };
	return app?.uri === uri ? app : null;
}
export async function moreTiles({
	sort,
	category,
	search,
	cursor,
	actor
}: {
	sort: 'new' | 'popular';
	category?: string;
	search?: string;
	cursor?: string;
	actor?: string;
}) {
	const method = actor
		? 'listByAuthor'
		: search
			? 'search'
			: sort === 'new'
				? 'listNew'
				: 'listPopular';
	const response = await request(method, {
		limit: '50',
		...(cursor && { cursor }),
		...(category && { category }),
		...(actor && { actor }),
		...(search && { q: search })
	});
	const page = (await response.json()) as { apps: Card[]; cursor?: string };
	return {
		tiles: page.apps.flatMap((app) =>
			actor && app.author?.did !== actor ? [] : (card(app) ?? [])
		),
		cursor: page.cursor
	};
}

// Run in the browser so independent readers don't share the catalog's IP quota.
// Popular pages amortize lookups for large libraries. Keep even unavailable entries
// in layout order so a temporary failure can never remove a folder or dock pin.
export async function library(uris: string[]) {
	const known = new Map<string, Listed>();
	if (uris.length >= 8) {
		let cursor: string | undefined;
		for (let page = 0; page < Math.min(10, Math.ceil(uris.length / 10)); page++) {
			const result = await moreTiles({ sort: 'popular', cursor }).catch(() => undefined);
			if (!result) break;
			for (const tile of result.tiles) known.set(tile.uri, tile);
			cursor = result.cursor;
			if (!cursor || uris.every((uri) => known.has(uri))) break;
		}
	}
	let partial = false;
	const missing = uris.filter((uri) => !known.has(uri));
	let next = 0;
	await Promise.all(
		Array.from({ length: 4 }, async () => {
			while (next < missing.length) {
				const uri = missing[next++];
				try {
					const app = await getApp(uri);
					const tile = app && card(app);
					if (tile) known.set(uri, tile);
				} catch {
					partial = true;
					return;
				}
			}
		})
	);
	const apps: LibraryEntry[] = uris.map((uri) => known.get(uri) ?? { uri, unavailable: true });
	return { apps, partial };
}

export async function detail(
	uri: string,
	load: (tile: Shown) => Promise<TileDetail | null> = enrichment
) {
	const app = await getApp(uri);
	const listed = app && card(app);
	if (!app || !listed || !app.name || app.covered) throw new Error('Unavailable');
	const { did, rkey } = listed;
	const fallback: TileDetail = {
		...app,
		did,
		rkey,
		bytes: 0,
		files: 0,
		sizing: undefined,
		screenshots: app.screenshot ? [{ url: app.screenshot }] : []
	};
	// The public catalog omits window geometry and extra screenshots. Only enrich
	// from a public record that hashes to the exact moderated CID.
	const extra = isCovered(listed) ? null : await load(listed).catch(() => null);
	return {
		tile: extra ?? fallback,
		author: listed.author,
		warning: isCovered(listed) ? listed.covered.reason : undefined,
		locked: false,
		installed: false
	};
}
export async function enrichment({ uri, did, rkey, cid }: Shown, background?: AbortSignal) {
	if (!cid) return null;
	const timeout = AbortSignal.timeout(3500);
	const params = new URLSearchParams({ at_uri: uri, cid });
	const response = await fetch(
		`https://slingshot.microcosm.blue/xrpc/blue.microcosm.repo.getRecordByUri?${params}`,
		{
			...anonymous,
			signal: background ? AbortSignal.any([background, timeout]) : timeout,
			priority: background ? 'low' : 'auto'
		}
	);
	if (!response.ok) return null;
	// Bound speculative reads even for chunked or compressed responses. A larger
	// record can still be requested normally when the user explicitly opens it.
	let body = response;
	if (background && response.body) {
		let remaining = 128 * 1024;
		body = new Response(
			response.body.pipeThrough(
				new TransformStream<Uint8Array, Uint8Array>({
					transform(chunk, controller) {
						remaining -= chunk.byteLength;
						if (remaining < 0) throw new Error('Preload budget exceeded');
						controller.enqueue(chunk);
					}
				})
			)
		);
	}
	const { value } = (await body.json()) as { value: unknown };
	const { recordCid } = await import('@dasl/tile-loader/at');
	if ((await recordCid(value)) !== cid) return null;
	return tileDetail({ uri, did, rkey, cid, value });
}
