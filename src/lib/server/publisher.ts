import { getRequestEvent } from '$app/server';
import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import { getAuth } from '../atproto/index.js';
import { fileCid, type BlobRef, type buildRecord } from '../publish/record.js';
import { TILE } from '../site.js';
import { fixture } from './fixture.js';

type RecordInput = Awaited<ReturnType<typeof buildRecord>>;
export async function publisher(expectedDid: string | null) {
	const event = getRequestEvent();
	const { client, did } = event.locals;
	if (!did) error(401, 'Sign in to continue.');
	if (did !== expectedDid) error(409, 'Account changed. Reload before publishing.');
	if (dev && fixture(event))
		return {
			did,
			async upload(bytes: Uint8Array) {
				return {
					$type: 'blob',
					mimeType: 'application/octet-stream',
					size: bytes.length,
					ref: { $link: await fileCid(bytes) }
				};
			},
			async publish(record: RecordInput) {
				return `at://${did}/${TILE}/${Date.parse(record.createdAt)}`;
			}
		};
	if (!client) error(401, 'Sign in to continue.');
	const api = getAuth().api;
	if (
		!(await api.can({ type: 'repo', collection: TILE, action: 'create' }).catch(() => false)) ||
		!(await api.can({ type: 'blob', mimeType: 'application/octet-stream' }).catch(() => false))
	)
		error(403, 'Sign out and sign in again to publish.');
	return {
		did,
		async upload(bytes: Uint8Array) {
			const response = await client.post('com.atproto.repo.uploadBlob', {
				input: bytes,
				headers: { 'content-type': 'application/octet-stream' },
				signal: AbortSignal.timeout(60000)
			});
			if (!response.ok) error(502, 'Your account server refused the file.');
			const blob = response.data.blob as unknown as BlobRef;
			return {
				$type: 'blob',
				ref: { $link: blob.ref?.$link ?? String(blob.ref) },
				mimeType: blob.mimeType,
				size: blob.size
			};
		},
		async publish(record: RecordInput) {
			const response = await client.post('com.atproto.repo.createRecord', {
				input: { repo: did, collection: TILE, record },
				signal: AbortSignal.timeout(20000)
			});
			if (!response.ok) error(502, 'Your account server refused the app.');
			return response.data.uri;
		}
	};
}
