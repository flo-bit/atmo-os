import { describe, expect, it } from 'vitest';
import { launchers, readLayout, removeFolder, updateFolder } from './folders.js';

const a = { uri: 'at://a', unavailable: true } as const;
const b = { uri: 'at://b', unavailable: true } as const;
const folder = { id: 'folder:1', name: 'Games', items: [a.uri, b.uri] };

describe('Desktop folders', () => {
	it('preserves old icon positions, keeps Store separate, and releases apps on removal', () => {
		const original = readLayout(JSON.stringify({ store: 1, [a.uri]: 5, [b.uri]: 6 }));
		const saved = updateFolder(original, folder, {});
		expect(saved.positions[folder.id]).toBe(5);
		expect(launchers([a, b], saved.folders).map((i) => i.id)).toEqual(['store', folder.id]);
		const emptied = updateFolder(saved, { ...folder, items: [] }, {});
		const restored = readLayout(JSON.stringify(emptied));
		expect(launchers([a, b], restored.folders).map((i) => i.id)).toEqual([
			'store',
			folder.id,
			a.uri,
			b.uri
		]);
		expect(removeFolder(restored, folder.id)).toEqual(original);
	});
	it('keeps separate phone positions and unique dock pins when editing or ungrouping', () => {
		const saved = readLayout(
			JSON.stringify({
				positions: { store: 4 },
				mobile: { store: 0, [folder.id]: 2 },
				folders: [folder],
				pins: [b.uri, a.uri, b.uri, 'store', folder.id]
			})
		);
		const renamed = updateFolder(saved, { ...folder, name: 'Tools' }, {});
		expect(renamed.mobile).toEqual({ store: 0, [folder.id]: 2 });
		const released = removeFolder(renamed, folder.id);
		expect(released.mobile).toEqual({ store: 0 });
		expect(released.positions).toEqual({ store: 4 });
		expect(released.pins).toEqual([b.uri, a.uri]);
	});
	it('keeps missing members without showing stale metadata or empty folders', () => {
		const saved = readLayout(JSON.stringify({ folders: [folder] }));
		expect(launchers([], saved.folders)).toEqual([{ id: 'store' }]);
		expect(launchers([a], saved.folders)[1].members).toEqual([a]);
		expect(launchers([b, a], saved.folders)[1].members).toEqual([a, b]);
	});
	it('ignores malformed storage, duplicates, nesting and attempts to group the store', () => {
		expect(readLayout('{')).toEqual({ positions: {}, folders: [] });
		const saved = readLayout(
			JSON.stringify({
				folders: [{ ...folder, items: ['store', 'folder:1', a.uri, a.uri] }, folder]
			})
		);
		expect(saved.folders).toEqual([{ ...folder, items: [a.uri] }]);
	});
});
