import { createContext } from 'svelte';
import { type detail, moreTiles } from '#lib/catalog.js';
import { isCovered, type Listed, type Shown } from '#lib/tile.js';

// Always use the moderated detail load, not a list card, for screenshots and playback pins.
export const [getDetailFor, setDetailFor] =
	createContext<(app: Listed) => ReturnType<typeof detail>>();

export type Collection = { title: string; category?: string; sort: 'popular' | 'new' };
export type Section = Collection & { tiles: Listed[] };

// Use two existing pages for Discover. Category previews are drawn from those same cards;
// only opening a collection fetches its own results.
export async function discover() {
	const [top, recent] = await Promise.all([
		moreTiles({ sort: 'popular', cursor: '' }),
		moreTiles({ sort: 'new', cursor: '' })
	]);
	const all = [...new Map([...top.tiles, ...recent.tiles].map((app) => [app.uri, app])).values()];
	const shown = all.filter((app): app is Shown => !isCovered(app));
	const featured = shown.find((app) => app.screenshot);
	const preview = (tiles: Listed[]) =>
		tiles.length > 1 ? tiles.filter((app) => app.uri !== featured?.uri) : tiles;
	const groups = new Map<string, Shown[]>();
	for (const app of shown) {
		for (const category of app.categories) {
			const members = groups.get(category) ?? [];
			members.push(app);
			groups.set(category, members);
		}
	}
	const categories = [...groups]
		.filter(([, members]) => members.length >= 3 && new Set(members.map((app) => app.did)).size > 1)
		.sort((a, b) => b[1].length - a[1].length);
	const sections: Section[] = [
		{ title: 'Popular', sort: 'popular', tiles: preview(top.tiles) },
		{ title: 'Recently added', sort: 'new', tiles: preview(recent.tiles) },
		...categories.slice(0, 3).map(([category, tiles]) => ({
			title: capitalize(category),
			category,
			sort: 'popular' as const,
			tiles
		}))
	];
	return { featured, sections: sections.filter((section) => section.tiles.length) };
}

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export async function categories() {
	const { sections, featured } = await discover();
	const apps = sections.flatMap((section) => section.tiles);
	if (featured) apps.push(featured);
	return [...new Set(apps.flatMap((app) => (isCovered(app) ? [] : app.categories)))].sort();
}
