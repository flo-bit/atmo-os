// Only the public getBlob route on hosted Bluesky PDSes is eligible. Never accept a
// destination URL from a caller: the resolver reconstructs the request from these fields.
const path = '/xrpc/com.atproto.sync.getBlob';
const resolver = '/api/tile-blob';
export const anonymous = {
	credentials: 'omit',
	referrerPolicy: 'no-referrer',
	redirect: 'error'
} as const;

export function publicBlob(params: URLSearchParams) {
	const shard = params.get('shard');
	const did = params.get('did');
	const cid = params.get('cid');
	if (
		!shard ||
		!/^[a-z0-9]{1,40}\.us-(east|west)$/.test(shard) ||
		!did ||
		!/^did:plc:[a-z2-7]{24}$/.test(did) ||
		!cid ||
		!/^bafkrei[a-z2-7]{52}$/.test(cid)
	)
		return;
	const host = `${shard}.host.bsky.network`;
	const bucket = `${host.replaceAll('.', '-')}-public.8443bac20f1f475b04c034a0d98c7ed9.r2.cloudflarestorage.com`;
	const prefix = `https://${bucket}/blocks/${encodeURIComponent(did)}/${cid}?`;
	return {
		url: `https://${host}${path}?${new URLSearchParams({ did, cid })}`,
		accepts: (location: string) =>
			location.length <= 4096 && location.startsWith(prefix) && !location.includes('#')
	};
}

export const tileFetch: typeof fetch = async (input, init) => {
	const options = { ...anonymous, signal: init?.signal, headers: init?.headers };
	const url = new URL(input instanceof Request ? input.url : input);
	if (url.pathname !== path || !url.hostname.endsWith('.host.bsky.network'))
		return fetch(input, options);
	const params = new URLSearchParams(url.search);
	params.set('shard', url.hostname.slice(0, -'.host.bsky.network'.length));
	const blob = publicBlob(params);
	if (!blob || url.href !== blob.url) return fetch(input, options);

	const direct = await fetch(blob.url, { ...anonymous, signal: init?.signal, redirect: 'manual' });
	if (direct.type !== 'opaqueredirect') return direct;
	// Browser manual redirects conceal Location. Resolve just this public pointer on
	// the server, then stream the bytes directly to the loader under its original signal.
	const answer = await fetch(`${resolver}?${params}`, {
		...options,
		credentials: 'same-origin',
		headers: { 'X-Tile-Blob': '1' },
		cache: 'no-store'
	});
	if (!answer.ok) return answer;
	const location = await answer.text();
	if (!blob.accepts(location)) throw new Error('Unsupported blob location');
	try {
		return await fetch(location, { ...anonymous, signal: options.signal });
	} catch {
		throw new Error('Could not fetch public blob');
	}
};
