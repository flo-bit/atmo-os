import { text } from '@sveltejs/kit';
import { anonymous, publicBlob } from '#lib/tile-fetch.js';
import type { RequestHandler } from './$types';

// Read only the redirect header. No server request to the signed URL, even on success.
export const GET: RequestHandler = async ({ url, request, locals }) => {
	if (!locals.did) return text('', { status: 401 });
	const blob = publicBlob(url.searchParams);
	const headers = { 'cache-control': 'private, no-store' };
	if (!blob || request.headers.get('X-Tile-Blob') !== '1')
		return text('', { status: 400, headers });
	try {
		const response = await fetch(blob.url, {
			...anonymous,
			redirect: 'manual',
			signal: AbortSignal.timeout(5000)
		});
		await response.body?.cancel();
		const location = response.headers.get('location');
		if (response.status === 307 && location && blob.accepts(location))
			return text(location, { headers });
	} catch {
		// Never forward or log provider errors containing signed addresses.
	}
	return text('', { status: 502, headers });
};
