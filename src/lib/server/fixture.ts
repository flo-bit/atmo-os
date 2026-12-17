import { dev } from '$app/env';
import { env } from 'cloudflare:workers';
import type { RequestEvent } from '@sveltejs/kit';
import type { Listed, Repo } from './repo.js';

// Only the local smoke test sets this cookie and environment flag. Never use a PDS here.
const records: Listed[] = [];
export function fixture({ cookies, url }: RequestEvent): Repo | undefined {
	if (
		!dev ||
		(env as { OS_FIXTURE?: string }).OS_FIXTURE !== '1' ||
		url.hostname !== '127.0.0.1' ||
		cookies.get('os_fixture') !== '1'
	)
		return;
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	return {
		did,
		list: async () => records.slice(),
		async create(collection, value) {
			records.push({ uri: `at://${did}/${collection}/${crypto.randomUUID()}`, cid: 'test', value });
		},
		async remove(_, rkey) {
			const i = records.findIndex((r) => r.uri.endsWith('/' + rkey));
			if (i >= 0) records.splice(i, 1);
		}
	};
}
