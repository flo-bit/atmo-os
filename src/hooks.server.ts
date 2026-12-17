import { dev } from '$app/env';
import { json } from '@sveltejs/kit';
import type { AtprotoAuth } from '@svelte-atproto/oauth/server';
type Handle = AtprotoAuth['handle'];
import { getAuth } from '#lib/atproto/index.js';
import { CONTENT_SECURITY_POLICY } from '#lib/server/headers.js';
import { fixture } from '#lib/server/fixture.js';
import { SITE_URL } from '#lib/site.js';

export const handle: Handle = async ({ event, resolve }) => {
	const path = event.url.pathname;
	const mock = dev && fixture(event);
	let response: Response;
	if (mock) {
		if (path === '/oauth/logout' && event.request.method === 'POST')
			response = json(
				{ ok: true },
				{ headers: { 'set-cookie': 'os_fixture=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0' } }
			);
		else {
			Object.assign(event.locals, { did: mock.did, client: null, session: null });
			response = await resolve(event);
		}
	} else response = await getAuth().handle({ event, resolve });
	if (path === '/oauth-client-metadata.json' && response.ok) {
		response = json({
			...((await response.json()) as object),
			client_name: 'atmo os',
			client_uri: SITE_URL,
			logo_uri: `${SITE_URL}/icon-512.png`,
			policy_uri: `${SITE_URL}/privacy`,
			tos_uri: `${SITE_URL}/terms`
		});
	}
	const headers = new Headers(response.headers);
	headers.set('x-content-type-options', 'nosniff');
	headers.set('referrer-policy', 'no-referrer');
	headers.set('x-frame-options', 'DENY');
	if (headers.get('content-type')?.includes('text/html'))
		headers.set('content-security-policy', CONTENT_SECURITY_POLICY);
	headers.set('cache-control', 'private, no-store');
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};
