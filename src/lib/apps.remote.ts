import { publisher } from './server/publisher.js';
import { manifestInput } from './server/manifest.js';
import { buildRecord, buildManifest, PublishError } from './publish/record.js';
import { command, getRequestEvent } from '$app/server';
import { dev } from '$app/env';
import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { viewer } from './server/repo.js';
import { fixture } from './server/fixture.js';
import { setInstall, NotAvailable } from './server/installs.js';
import { tileUri } from './site.js';
import { card, getApp } from './catalog.js';

export const publishTile = command(
	v.object({ did: v.string(), manifest: manifestInput }),
	async ({ did, manifest }) => {
		const repo = await publisher(did);
		try {
			const checked = buildManifest(manifest);
			if (checked.protocols?.atproto) error(400, 'Connected apps are not supported.');
			return await repo.publish(await buildRecord(checked));
		} catch (cause) {
			if (cause instanceof PublishError) error(400, cause.message);
			throw cause;
		}
	}
);

export const setInstalled = command(
	v.object({ uri: v.pipe(v.string(), v.maxLength(1024)), on: v.boolean(), did: v.string() }),
	async ({ uri, on, did }) => {
		const repo = await viewer(on ? 'create' : 'delete');
		if (did !== repo.did) error(409, 'Account changed. Reload before managing apps.');
		const mock = dev && fixture(getRequestEvent());
		try {
			return await setInstall(repo, uri, on, async (did, rkey) => {
				if (mock) return { cid: 'fixture' };
				const app = await getApp(tileUri(did, rkey));
				return app && card(app);
			});
		} catch (cause) {
			if (cause instanceof NotAvailable) error(400, 'This app is not available.');
			throw cause;
		}
	}
);
