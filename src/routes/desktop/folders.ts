import type { LibraryEntry } from '#lib/tile.js';

export type Folder = { id: string; name: string; items: string[] };
export type Layout = {
	positions: Record<string, number>;
	mobile?: Record<string, number>;
	folders: Folder[];
	pins?: string[];
	wallpaper?: string;
};
export type Launcher = {
	id: string;
	app?: LibraryEntry;
	folder?: Folder;
	members?: LibraryEntry[];
};

// The original account-scoped value was just a map of icon positions.
export function readLayout(raw: string | null): Layout {
	const empty: Layout = { positions: {}, folders: [] };
	if (!raw) return empty;
	try {
		const value = JSON.parse(raw);
		if (!value || typeof value !== 'object') return empty;
		if (!Array.isArray(value.folders)) return { positions: value, folders: [] };
		const used = new Set<string>();
		for (const folder of value.folders) {
			if (
				typeof folder?.id !== 'string' ||
				!folder.id.startsWith('folder:') ||
				used.has(folder.id) ||
				typeof folder.name !== 'string' ||
				!Array.isArray(folder.items)
			)
				continue;
			const items = folder.items.filter((uri: unknown) => {
				if (typeof uri !== 'string' || !uri.startsWith('at://') || used.has(uri)) return false;
				used.add(uri);
				return true;
			});
			if (items.length || !folder.items.length) {
				used.add(folder.id);
				empty.folders.push({ id: folder.id, name: folder.name, items });
			}
		}
		const pins = Array.isArray(value.pins)
			? [
					...new Set<string>(
						value.pins.filter((id: unknown) => typeof id === 'string' && id.startsWith('at://'))
					)
				]
			: undefined;
		return {
			positions: value.positions ?? {},
			folders: empty.folders,
			pins,
			mobile: value.mobile,
			wallpaper: typeof value.wallpaper === 'string' ? value.wallpaper : undefined
		};
	} catch {
		return empty;
	}
}

// Membership never grants access. Only show current, moderated library entries. A partial
// library response or uninstall hides absent icons without losing their saved arrangement.
export function launchers(apps: LibraryEntry[], folders: Folder[]): Launcher[] {
	const remaining = new Map(apps.map((app) => [app.uri, app]));
	const icons: Launcher[] = [{ id: 'store' }];
	for (const folder of folders) {
		const members: LibraryEntry[] = [];
		for (const id of folder.items) {
			const app = remaining.get(id);
			if (app) members.push(app);
			remaining.delete(id);
		}
		if (members.length || !folder.items.length) icons.push({ id: folder.id, folder, members });
	}
	for (const app of remaining.values()) icons.push({ id: app.uri, app });
	return icons;
}

export function updateFolder(
	layout: Layout,
	folder: Folder,
	positions: Layout['positions']
): Layout {
	const folders = [...layout.folders];
	const index = folders.findIndex((other) => other.id === folder.id);
	if (index < 0) folders.push(folder);
	else folders[index] = folder;
	const slots = { ...layout.positions, ...positions };
	const first = slots[folder.items[0]];
	if (first !== undefined) slots[folder.id] ??= first;
	return { ...layout, positions: slots, folders };
}

export function removeFolder(layout: Layout, id: string): Layout {
	const positions = { ...layout.positions };
	delete positions[id];
	const mobile = layout.mobile && { ...layout.mobile };
	if (mobile) delete mobile[id];
	return {
		...layout,
		mobile,
		positions,
		folders: layout.folders.filter((folder) => folder.id !== id)
	};
}
