import { describe, expect, it, vi } from 'vitest';
const did = (name: string) => `did:plc:${name.padEnd(24, 'a')}`;
const tileAt = (name: string, rkey: string) => `at://${did(name)}/ing.dasl.masl/${rkey}`;
import { NotAvailable, setInstall } from './installs.js';
import type { Listed } from './repo.js';

const CID = 'bafyreifyrb6vrumqrerspo6jq2cukizpfs2n6poivxjv7tkjlcxtpcyceu';
const uri = tileAt('alice', '3aaa');

/** An account with install records, as its server would keep them. */
function account(existing: Listed[] = []) {
	const records = [...existing];
	let n = 0;
	const repo = {
		did: did('bob'),
		// As the server pages them: at most `most`, oldest last.
		list: vi.fn(async (_collection: string, most = 500) => records.slice(0, most)),
		create: vi.fn(async (collection: string, value: Record<string, unknown>) => {
			await new Promise((resolve) => setTimeout(resolve, 5));
			const written = { uri: `at://${did('bob')}/${collection}/3new${n++}`, cid: 'c', value };
			records.push(written);
		}),
		remove: vi.fn(async (collection: string, rkey: string) => {
			const at = records.findIndex((r) => r.uri.endsWith(`/${rkey}`));
			if (at >= 0) records.splice(at, 1);
		})
	};
	return { repo, records };
}
const record = (rkey: string, subject = uri): Listed => ({
	uri: `at://${did('bob')}/ing.dasl.install/${rkey}`,
	cid: 'c',
	value: { $type: 'ing.dasl.install', subject: { uri: subject, cid: CID }, createdAt: 'x' }
});
const shown = vi.fn(async () => ({ cid: CID }));

describe('an account with many install records', () => {
	it('uninstalls a mini-app whose record comes after the first 500', async () => {
		const many = Array.from({ length: 700 }, (_, i) =>
			record(`3o${String(i).padStart(4, '0')}`, tileAt('carol', `3c${i}`))
		);
		const { repo, records } = account([...many, record('3late')]);
		expect(await setInstall(repo, uri, false, shown)).toEqual({ installed: false });
		expect(records.some((r) => r.uri.endsWith('/3late'))).toBe(false);
		expect(records).toHaveLength(700);
	});
});

describe('installing', () => {
	it('writes the record mu writes, with the mini-app’s current CID', async () => {
		const { repo } = account();
		expect(await setInstall(repo, uri, true, shown)).toEqual({ installed: true });
		expect(repo.create).toHaveBeenCalledTimes(1);
		const [collection, value] = repo.create.mock.calls[0];
		expect(collection).toBe('ing.dasl.install');
		expect(Object.keys(value).sort()).toEqual(['$type', 'createdAt', 'subject']);
		expect(value).toMatchObject({ $type: 'ing.dasl.install', subject: { uri, cid: CID } });
		expect(Date.parse(value.createdAt as string)).toBeGreaterThan(0);
	});

	it('a double click writes one record', async () => {
		const { repo, records } = account();
		const [a, b] = await Promise.all([
			setInstall(repo, uri, true, shown),
			setInstall(repo, uri, true, shown)
		]);
		expect([a, b]).toEqual([{ installed: true }, { installed: true }]);
		expect(repo.create).toHaveBeenCalledTimes(1);
		expect(records).toHaveLength(1);
		// And a later click, when it is installed already, writes nothing.
		await setInstall(repo, uri, true, shown);
		expect(repo.create).toHaveBeenCalledTimes(1);
	});

	it('does not install what is hidden, covered or gone', async () => {
		const { repo } = account();
		await expect(setInstall(repo, uri, true, async () => null)).rejects.toBeInstanceOf(
			NotAvailable
		);
		await expect(setInstall(repo, uri, true, async () => ({ cid: null }))).rejects.toBeInstanceOf(
			NotAvailable
		);
		expect(repo.create).not.toHaveBeenCalled();
	});

	it.each([
		'at://alice.test/ing.dasl.masl/3aaa',
		`at://${did('alice')}/app.bsky.feed.post/3aaa`,
		''
	])('refuses %s', async (bad) => {
		const { repo } = account();
		await expect(setInstall(repo, bad, true, shown)).rejects.toBeInstanceOf(NotAvailable);
		expect(repo.list).not.toHaveBeenCalled();
	});
});

describe('uninstalling', () => {
	it('removes an unavailable install without consulting the catalog', async () => {
		const { repo, records } = account([record('3missing')]);
		const lookup = vi.fn(async () => {
			throw new Error('Catalog offline');
		});
		expect(await setInstall(repo, uri, false, lookup)).toEqual({ installed: false });
		expect(lookup).not.toHaveBeenCalled();
		expect(repo.remove).toHaveBeenCalledWith('ing.dasl.install', '3missing');
		expect(records).toHaveLength(0);
	});
	it('deletes every record for the mini-app, and only those', async () => {
		const other = record('3other', tileAt('alice', '3bbb'));
		const { repo, records } = account([record('3one'), other, record('3two')]);
		expect(await setInstall(repo, uri, false, shown)).toEqual({ installed: false });
		expect(repo.remove.mock.calls.map(([, rkey]) => rkey)).toEqual(['3one', '3two']);
		expect(records).toEqual([other]);
	});

	it('reports a partial failure', async () => {
		const { repo } = account([record('3one'), record('3two')]);
		repo.remove
			.mockImplementationOnce(async () => {})
			.mockImplementationOnce(async () => {
				throw new Error('502');
			});
		await expect(setInstall(repo, uri, false, shown)).rejects.toThrow('502');
	});

	it('does nothing when it is not installed', async () => {
		const { repo } = account();
		expect(await setInstall(repo, uri, false, shown)).toEqual({ installed: false });
		expect(repo.remove).not.toHaveBeenCalled();
	});
});
