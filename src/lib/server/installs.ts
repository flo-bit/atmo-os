import { parseTilePointer } from '@atmo-dev/kit/tiles-data';
import { INSTALL } from '../site.js';
import type { Repo } from './repo.js';

export class NotAvailable extends Error {}
export const MAX_INSTALL_RECORDS = 10_000;
type Lookup = (did: string, rkey: string) => Promise<{ cid: string | null } | null>;
const writing = new Map<string, Promise<{ installed: boolean }>>();

/** Collapse double clicks. On uninstall remove duplicates from other devices too. */
export async function setInstall(repo: Repo, uri: string, on: boolean, lookup: Lookup) {
	const pointer = parseTilePointer(uri);
	if (!pointer || pointer.uri !== uri) throw new NotAvailable();
	const key = `${repo.did}\n${uri}\n${on}`;
	const current = writing.get(key);
	if (current) return current;
	const started = (async () => {
		const mine = (await repo.list(INSTALL, MAX_INSTALL_RECORDS)).filter(
			(record) => (record.value.subject as { uri?: unknown } | undefined)?.uri === uri
		);
		if (!on) {
			for (const record of mine) await repo.remove(INSTALL, record.uri.split('/').pop()!);
		} else if (!mine.length) {
			const app = await lookup(pointer.did, pointer.rkey);
			if (!app?.cid) throw new NotAvailable();
			await repo.create(INSTALL, {
				$type: INSTALL,
				subject: { uri, cid: app.cid },
				createdAt: new Date().toISOString()
			});
		}
		return { installed: on };
	})().finally(() => writing.delete(key));
	writing.set(key, started);
	return started;
}
