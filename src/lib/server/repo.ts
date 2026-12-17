import { error } from '@sveltejs/kit';
import { getRequestEvent } from '$app/server';
import { dev } from '$app/env';
import { getAuth } from '../atproto/index.js';
import { INSTALL } from '../site.js';
import { fixture } from './fixture.js';

export type Listed = { uri: string; cid: string; value: Record<string, unknown> };
export type Repo = {
	did: string;
	list(collection: typeof INSTALL, most: number): Promise<Listed[]>;
	create(collection: typeof INSTALL, record: Record<string, unknown>): Promise<void>;
	remove(collection: typeof INSTALL, rkey: string): Promise<void>;
};
export async function viewer(action?: 'create' | 'delete'): Promise<Repo> {
	const event = getRequestEvent();
	if (dev) {
		const mock = fixture(event);
		if (mock) return mock;
	}
	const { did, client } = event.locals;
	if (!did || !client) error(401, 'Sign in to continue.');
	if (
		action &&
		!(await getAuth()
			.api.can({ type: 'repo', collection: INSTALL, action })
			.catch(() => false))
	)
		error(403, 'Sign out and sign in again to manage apps.');
	return {
		did,
		async list(collection, most) {
			const records: Listed[] = [];
			let cursor: string | undefined;
			do {
				const response = await client.get('com.atproto.repo.listRecords', {
					params: { repo: did, collection, limit: 100, cursor },
					signal: AbortSignal.timeout(15000)
				});
				if (!response.ok) error(502, 'Could not load installed apps.');
				records.push(...(response.data.records as unknown as Listed[]));
				cursor = response.data.records.length ? response.data.cursor : undefined;
			} while (cursor && records.length < most);
			if (cursor) error(413, 'Too many installs to manage here.');
			return records;
		},
		async create(collection, record) {
			const response = await client.post('com.atproto.repo.createRecord', {
				input: { repo: did, collection, record },
				signal: AbortSignal.timeout(20000)
			});
			if (!response.ok) error(502, 'Could not install this app.');
		},
		async remove(collection, rkey) {
			const response = await client.post('com.atproto.repo.deleteRecord', {
				input: { repo: did, collection, rkey },
				signal: AbortSignal.timeout(20000)
			});
			if (!response.ok) error(502, 'Could not uninstall this app.');
		}
	};
}
