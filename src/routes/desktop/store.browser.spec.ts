import '../layout.css';
import { afterEach, expect, it, vi } from 'vitest';
import { cdp, page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { nav, page as state } from '../../test/browser/app.svelte.js';
import type { Shown } from '#lib/tile.js';

const remote = vi.hoisted(() => ({
	moreTiles: vi.fn(),
	setInstalled: vi.fn(async () => ({ installed: true })),
	publishTile: vi.fn()
}));
vi.mock('#lib/apps.remote.js', () => remote);
vi.mock('#lib/catalog.js', () => ({
	moreTiles: remote.moreTiles,
	detail: async (uri: string) => ((await nav.preloadData(uri)) as { data: unknown }).data
}));
const player = vi.hoisted(() => vi.fn());
vi.mock('#lib/components/MiniPlayer.svelte', () => ({ default: player }));
import Desktop from './Desktop.svelte';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const app: Shown = {
	did,
	rkey: '3aaa',
	uri: `at://${did}/ing.dasl.masl/3aaa`,
	name: 'Sundial',
	author: { did, handle: 'sun.test' },
	description: 'Read the time.',
	categories: ['tools'],
	installs: 0,
	bytes: 0,
	cid: null
};
const button = (name: string) => page.getByRole('button', { name, exact: true });
function touch(type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) {
	const frame = window.frameElement?.getBoundingClientRect();
	return cdp().send('Input.dispatchTouchEvent', {
		type,
		touchPoints: type === 'touchEnd' ? [] : [{ x: x + (frame?.x ?? 0), y: y + (frame?.y ?? 0) }]
	});
}
const preload = nav.preloadData;
const layout = `minis:desktop:${did}`;
afterEach(() => {
	localStorage.removeItem(layout);
	remote.setInstalled.mockClear();
	state.data = {};
	nav.preloadData = preload;
});

it('installs from Discover, adds a desktop icon, and opens through the launch moderation check', async () => {
	state.data = { viewer: { did } };
	remote.moreTiles.mockImplementation(async ({ sort }) => ({
		tiles: sort === 'popular' ? [app] : []
	}));
	nav.preloadData = vi.fn(async () => ({
		type: 'loaded',
		status: 200,
		data: { tile: app, warning: 'This mini is covered.', locked: true }
	}));
	render(Desktop, { data: { apps: [], viewer: { did } }, params: {} } as never);
	await button('App Store').click();
	await button('Install Sundial').click();
	expect(remote.setInstalled).toHaveBeenCalledWith({ uri: app.uri, on: true, did });
	await expect.element(button('Sundial')).toBeVisible();
	await expect.element(button('Open Sundial')).toBeVisible();
	expect(nav.preloadData).not.toHaveBeenCalled();
	await button('Installed').click();
	await button('Open Sundial').click();
	await expect.element(page.getByText('This mini is covered.')).toBeVisible();
	expect(nav.preloadData).toHaveBeenCalledWith(app.uri);
	expect(player).not.toHaveBeenCalled();
});

it('keeps the window and launcher on cancel or failure, then removes both and allows reinstall', async () => {
	await page.viewport(1200, 800);
	state.data = { viewer: { did } };
	remote.moreTiles.mockImplementation(async ({ sort }) => ({
		tiles: sort === 'popular' ? [app] : []
	}));
	nav.preloadData = vi.fn(async () => ({
		type: 'loaded',
		status: 200,
		data: { tile: app, warning: 'Playback blocked.', locked: true }
	}));
	render(Desktop, { data: { apps: [app], viewer: { did } }, params: {} } as never);
	await button('Sundial').click({ button: 'right' });
	await button('Pin to dock').click();
	await button('Launch Sundial').click();
	await button('Minimize Sundial').click();
	await button('Sundial').click({ button: 'right' });
	await button('Uninstall…').click();
	await button('Cancel').click();
	expect(remote.setInstalled).not.toHaveBeenCalled();
	await button('App Store').click();
	await button('Installed').click();
	await button('Uninstall Sundial').click();
	remote.setInstalled.mockRejectedValueOnce(new Error('offline'));
	await button('Uninstall').click();
	await expect.element(page.getByText('Could not uninstall.')).toBeVisible();
	await userEvent.keyboard('{Escape}');
	await expect.element(button('Sundial')).toBeVisible();
	await expect.element(button('Restore Sundial')).toBeVisible();
	await button('Uninstall Sundial').click();
	await button('Uninstall').click();
	expect(remote.setInstalled).toHaveBeenLastCalledWith({ uri: app.uri, on: false, did });
	await expect.element(page.getByText('Nothing installed yet.')).toBeVisible();
	await expect.element(button('Restore Sundial')).not.toBeInTheDocument();
	expect(JSON.parse(localStorage.getItem(layout)!).pins).toEqual([]);
	await expect.element(button('Sundial')).not.toBeInTheDocument();
	await button('Discover').click();
	await button('Install Sundial').click();
	await expect.element(button('Sundial')).toBeVisible();
	await expect.element(button('Open Sundial')).toBeVisible();
});

it('keeps Trash separate from pinning and only ungroups a folder after confirmation', async () => {
	await page.viewport(1100, 750);
	const trashApp = { ...app, uri: app.uri + 'trash' };
	state.data = { viewer: { did } };
	const saved = JSON.stringify({
		positions: { store: 0, 'folder:1': 3 },
		folders: [{ id: 'folder:1', name: 'Tools', items: [trashApp.uri] }],
		pins: [trashApp.uri]
	});
	localStorage.setItem(layout, saved);
	render(Desktop, { data: { apps: [trashApp], viewer: { did } }, params: {} } as never);
	const trash = page.getByRole('img', { name: 'Trash' });
	await userEvent.dragAndDrop(button('App Store'), trash);
	await expect.element(button('Tools')).toBeVisible();
	await userEvent.dragAndDrop(button('Tools'), trash);
	await button('Cancel').click();
	expect(localStorage.getItem(layout)).toBe(saved);
	await userEvent.dragAndDrop(button('Tools'), trash);
	await button('Remove folder').click();
	await expect.element(button('Sundial')).toBeVisible();
	await expect.element(button('Launch Sundial')).toBeVisible();
	expect(remote.setInstalled).not.toHaveBeenCalled();
	const ungrouped = localStorage.getItem(layout);
	await userEvent.dragAndDrop(button('Sundial'), trash);
	await button('Cancel').click();
	await userEvent.dragAndDrop(button('Launch Sundial'), trash);
	remote.setInstalled.mockRejectedValueOnce(new Error('offline'));
	await button('Uninstall').click();
	await expect.element(page.getByText('Could not uninstall.')).toBeVisible();
	await button('Cancel').click();
	expect(localStorage.getItem(layout)).toBe(ungrouped);
	await expect.element(button('Launch Sundial')).toBeVisible();
	await userEvent.dragAndDrop(button('Sundial'), trash);
	await button('Uninstall').click();
	expect(remote.setInstalled).toHaveBeenLastCalledWith({ uri: trashApp.uri, on: false, did });
	await expect.element(button('Sundial')).not.toBeInTheDocument();
	await expect.element(button('Launch Sundial')).not.toBeInTheDocument();
	await expect.element(button('Launch App Store')).toBeVisible();
});

it('offers only confirmed removal for unavailable launchers, including keyboard and Trash', async () => {
	await page.viewport(1100, 750);
	state.data = { viewer: { did } };
	const missing = { uri: app.uri + 'missing', unavailable: true };
	const saved = JSON.stringify({
		positions: { [missing.uri]: 2 },
		folders: [],
		pins: [missing.uri]
	});
	localStorage.setItem(layout, saved);
	nav.preloadData = vi.fn();
	render(Desktop, { data: { apps: [missing], viewer: { did } }, params: {} } as never);
	const icon = button('Not available');
	await expect.element(button('Launch Not available')).not.toBeInTheDocument();
	await icon.click();
	await expect.element(page.getByText(missing.uri)).toBeVisible();
	await button('Cancel').click();
	await icon.click({ button: 'right' });
	await expect.element(button('Pin to dock')).not.toBeInTheDocument();
	await expect.element(button('Unpin from dock')).not.toBeInTheDocument();
	await button('Uninstall…').click();
	await button('Cancel').click();
	(icon.element() as HTMLButtonElement).focus();
	await userEvent.keyboard('{Delete}');
	await button('Cancel').click();
	expect(remote.setInstalled).not.toHaveBeenCalled();
	expect(nav.preloadData).not.toHaveBeenCalled();
	const trash = page.getByRole('img', { name: 'Trash' });
	remote.moreTiles.mockResolvedValue({ tiles: [] });
	await button('App Store').click();
	await button('Installed').click();
	const row = page
		.getByRole('region', { name: 'App Store' })
		.getByRole('button', { name: 'Not available', exact: true });
	await userEvent.dragAndDrop(row, trash);
	await button('Cancel').click();
	await button('Close App Store').click();
	await userEvent.dragAndDrop(icon, trash);
	remote.setInstalled.mockRejectedValueOnce(new Error('offline'));
	await button('Uninstall').click();
	await expect.element(page.getByText('Could not uninstall.')).toBeVisible();
	expect(localStorage.getItem(layout)).toBe(saved);
	await button('Uninstall').click();
	await expect.element(icon).not.toBeInTheDocument();
	expect(remote.setInstalled).toHaveBeenLastCalledWith({ uri: missing.uri, on: false, did });
	expect(JSON.parse(localStorage.getItem(layout)!).pins).toEqual([]);
});

it('removes unavailable apps by tapping a folder member or the Installed list on mobile', async () => {
	await page.viewport(390, 844);
	state.data = { viewer: { did } };
	const missing = { uri: app.uri + 'folder', unavailable: true };
	const other = { uri: app.uri + 'store', unavailable: true };
	localStorage.setItem(
		layout,
		JSON.stringify({ folders: [{ id: 'folder:1', name: 'Tools', items: [missing.uri] }] })
	);
	remote.moreTiles.mockResolvedValue({ tiles: [] });
	nav.preloadData = vi.fn();
	render(Desktop, { data: { apps: [missing, other], viewer: { did } }, params: {} } as never);
	await button('Tools').click();
	const member = page.getByRole('dialog').getByRole('button', { name: 'Not available' });
	const box = member.element().getBoundingClientRect();
	await touch('touchStart', box.x + box.width / 2, box.y + 30);
	await touch('touchEnd');
	await expect.element(page.getByText(missing.uri)).toBeVisible();
	await button('Uninstall').click();
	await expect.element(button('Tools')).not.toBeInTheDocument();
	await button('Not available').click();
	await button('Cancel').click();
	await button('App Store').click();
	await button('Installed').click();
	const store = page.getByRole('region', { name: 'App Store' });
	await store.getByRole('button', { name: 'Not available', exact: true }).click();
	await expect.element(page.getByRole('dialog').getByText(other.uri)).toBeVisible();
	await button('Cancel').click();
	await button('Uninstall Not available').click();
	await button('Uninstall').click();
	await expect.element(page.getByText('Nothing installed yet.')).toBeVisible();
	expect(remote.setInstalled.mock.calls).toEqual([
		[{ uri: missing.uri, on: false, did }],
		[{ uri: other.uri, on: false, did }]
	]);
	expect(nav.preloadData).not.toHaveBeenCalled();
});

it('uninstalls from a folder and reinstalls from details on mobile', async () => {
	await page.viewport(390, 844);
	state.data = { viewer: { did } };
	localStorage.setItem(
		layout,
		JSON.stringify({ folders: [{ id: 'folder:1', name: 'Tools', items: [app.uri] }] })
	);
	remote.moreTiles.mockImplementation(async ({ sort }) => ({
		tiles: sort === 'popular' ? [app] : []
	}));
	nav.preloadData = vi.fn(async () => ({
		type: 'loaded',
		status: 200,
		data: { tile: { ...app, screenshots: [] }, author: app.author, installed: true }
	}));
	render(Desktop, { data: { apps: [app], viewer: { did } }, params: {} } as never);
	await expect.element(page.getByRole('img', { name: 'Trash' })).not.toBeInTheDocument();
	await expect.element(button('Edit')).not.toBeInTheDocument();
	await expect.element(button('New folder')).not.toBeInTheDocument();
	await touch('touchStart', 210, 390);
	await expect.element(button('Done')).toBeVisible();
	await touch('touchEnd');
	await button('Tools').click();
	await button('Uninstall Sundial').click();
	await button('Uninstall').click();
	await expect.element(button('Tools')).not.toBeInTheDocument();
	await button('Done').click();
	await button('App Store').click();
	await button('View Sundial').click();
	await button('Install Sundial').click();
	await button('Uninstall Sundial').click();
	await button('Cancel').click();
	await button('Close App Store').click();
	await button('Tools').click();
	await expect.element(button('Sundial')).toBeVisible();
});

it.each(['before', 'after'])(
	'keeps the desktop menu open when contextmenu fires %s Control-click release',
	async (order) => {
		await page.viewport(900, 600);
		await render(Desktop, { data: { apps: [], viewer: null }, params: {} } as never);
		const frame = window.frameElement?.getBoundingClientRect();
		const click = (type: 'mousePressed' | 'mouseReleased') =>
			cdp().send('Input.dispatchMouseEvent', {
				type,
				x: 150 + (frame?.x ?? 0),
				y: 150 + (frame?.y ?? 0),
				button: 'left',
				buttons: type === 'mousePressed' ? 1 : 0,
				modifiers: 2,
				clickCount: 1
			});
		// Use a real down/up for native popover dismissal, varying only the platform-specific contextmenu timing.
		const surface = document.elementFromPoint(150, 150)!;
		const context = () =>
			surface.dispatchEvent(
				new MouseEvent('contextmenu', {
					bubbles: true,
					cancelable: true,
					clientX: 150,
					clientY: 150,
					ctrlKey: true
				})
			);
		await click('mousePressed');
		if (order === 'before') context();
		await click('mouseReleased');
		if (order === 'after') context();
		await page.getByRole('menuitem', { name: 'Change Wallpaper' }).click();
		await expect.element(button('Sunset')).toBeVisible();
	}
);

it('creates an empty folder on the clicked page and restores wallpaper in mobile edit mode', async () => {
	await page.viewport(900, 600);
	const apps = Array.from({ length: 30 }, (_, i) => ({
		...app,
		uri: app.uri + i,
		name: `App ${i}`
	}));
	const props = { data: { apps, viewer: { did } }, params: {} } as never;
	const desktop = await render(Desktop, props);
	const home = page.getByRole('group', { name: 'Home screen' });
	const menu = page.getByRole('menu', { name: 'Desktop' });
	await button('Page 2').click();
	await expect.poll(() => home.element().scrollLeft).toBe(home.element().clientWidth);
	const rightClick = () => home.click({ button: 'right', position: { x: 850, y: 350 } });
	await rightClick();
	await expect.element(menu).toBeVisible();
	expect(menu.element().getBoundingClientRect().right).toBeLessThanOrEqual(innerWidth);
	const popover = menu.element();
	await userEvent.keyboard('{Escape}');
	await expect.poll(() => popover.matches(':popover-open')).toBe(false);
	await rightClick();
	await home.click({ position: { x: 220, y: 280 } });
	await expect.poll(() => popover.matches(':popover-open')).toBe(false);
	await rightClick();
	await page.getByRole('menuitem', { name: 'New Folder' }).click();
	await page.getByRole('textbox', { name: 'Folder name' }).fill('Notes');
	await button('Create').click();
	await expect.element(button('Notes')).toBeVisible();
	const saved = JSON.parse(localStorage.getItem(layout)!);
	expect(saved.folders[0].items).toEqual([]);
	expect(saved.positions[saved.folders[0].id]).toBe(41);
	(button('Desktop menu').element() as HTMLElement).focus();
	await userEvent.keyboard('{Enter}{ArrowDown}{Enter}');
	await expect.element(button('Sunset')).toHaveAttribute('aria-pressed', 'true');
	await button('Twilight').click();
	await button('Close dialog').click();
	await desktop.unmount();
	await page.viewport(390, 844);
	render(Desktop, props);
	await expect.element(button('Wallpaper')).not.toBeInTheDocument();
	await touch('touchStart', 60, 50);
	await expect.element(button('Wallpaper')).toBeVisible();
	await touch('touchEnd');
	await button('Wallpaper').click();
	await expect.element(button('Twilight')).toHaveAttribute('aria-pressed', 'true');
	await button('Orbit').click();
	await button('Close dialog').click();
	await button('Done').click();
	expect(JSON.parse(localStorage.getItem(layout)!).wallpaper).toBe('Orbit');
	await expect.element(button('Wallpaper')).not.toBeInTheDocument();
});

it('pages a full desktop without moving windows, losing apps or turning multiple pages per wheel burst', async () => {
	await page.viewport(900, 600);
	const apps = Array.from({ length: 47 }, (_, i) => ({
		...app,
		uri: app.uri + i,
		name: `App ${i}`
	}));
	state.data = { viewer: { did } };
	remote.moreTiles.mockResolvedValue({ tiles: [] });
	render(Desktop, { data: { apps, viewer: { did } }, params: {} } as never);
	await expect.element(button('Page 3')).toBeVisible();
	await expect.element(button('New folder')).not.toBeInTheDocument();
	const home = page.getByRole('group', { name: 'Home screen' }).element();
	const dock = page.getByRole('navigation', { name: 'Dock' }).element();
	const left = dock.getBoundingClientRect().left;
	const frame = window.frameElement?.getBoundingClientRect();
	const wheel = (dx: number, dy: number, x = 65, y = 450) =>
		cdp().send('Input.dispatchMouseEvent', {
			type: 'mouseWheel',
			x: x + (frame?.x ?? 0),
			y: y + (frame?.y ?? 0),
			deltaX: dx,
			deltaY: dy
		});
	await button('Launch App Store').click();
	const store = page.getByRole('region', { name: 'App Store' }).element();
	await Promise.all(store.getAnimations().map((animation) => animation.finished));
	const start = store.getBoundingClientRect().left;
	await wheel(0, 100, 450, 250);
	await wheel(0, 100, 450, 557);
	await expect.element(button('Page 1')).toHaveAttribute('aria-current', 'page');
	for (let i = 0; i < 5; i++) await wheel(0, 120);
	await expect.poll(() => home.scrollLeft).toBe(home.clientWidth);
	await expect.element(button('Page 2')).toHaveAttribute('aria-current', 'page');
	expect(store.getBoundingClientRect().left).toBe(start);
	expect(dock.getBoundingClientRect().left).toBe(left);
	await button('Close App Store').click();
	await wheel(630, 0);
	await expect.poll(() => home.scrollLeft).toBe(2 * home.clientWidth);
	await button('Page 1').click();
	await expect.poll(() => home.scrollLeft).toBe(0);
	const mouse = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', x: number, y: number) =>
		cdp().send('Input.dispatchMouseEvent', {
			type,
			x: x + (frame?.x ?? 0),
			y: y + (frame?.y ?? 0),
			buttons: type === 'mouseReleased' ? 0 : 1,
			button: 'left',
			clickCount: 1
		});
	await mouse('mousePressed', 203, 63);
	await mouse('mouseMoved', 890, 70);
	await expect.element(button('Page 2')).toHaveAttribute('aria-current', 'page');
	await mouse('mouseMoved', 300, 230);
	await mouse('mouseReleased', 300, 230);
	const saved = localStorage.getItem(layout)!;
	expect(JSON.parse(saved).positions[apps[0].uri]).toBeGreaterThanOrEqual(21);
	await page.viewport(1490, 900);
	await expect.element(button('Page 1')).not.toBeInTheDocument();
	await expect.poll(() => home.scrollLeft).toBe(0);
	expect(home.scrollHeight).toBe(home.clientHeight);
	expect(home.querySelectorAll('button')).toHaveLength(50);
	expect(localStorage.getItem(layout)).toBe(saved);
});

it.each(['touch', 'mouse'] as const)(
	'tracks short %s swipes over icons and empty space before release',
	async (device) => {
		await page.viewport(390, 690);
		const apps = Array.from({ length: 25 }, (_, i) => ({
			...app,
			uri: app.uri + i,
			name: `App ${i}`
		}));
		render(Desktop, { data: { apps, viewer: null }, params: {} } as never);
		await expect.element(button('Page 2')).toBeVisible();
		const home = page.getByRole('group', { name: 'Home screen' }).element();
		const frame = window.frameElement?.getBoundingClientRect();
		const gesture = async (phase: 'start' | 'move' | 'end', left: number, top: number) => {
			const x = left + (frame?.x ?? 0),
				y = top + (frame?.y ?? 0);
			if (device === 'touch')
				return touch(
					phase === 'start' ? 'touchStart' : phase === 'move' ? 'touchMove' : 'touchEnd',
					left,
					top
				);
			return cdp().send('Input.dispatchMouseEvent', {
				type:
					phase === 'start' ? 'mousePressed' : phase === 'move' ? 'mouseMoved' : 'mouseReleased',
				button: 'left',
				buttons: phase === 'end' ? 0 : 1,
				clickCount: 1,
				x,
				y
			});
		};
		for (const [index, from, y, direction] of [
			[0, 330, 52, -1],
			[1, 60, 480, 1]
		]) {
			const icon = button(index ? 'App 24' : 'App 2').element();
			const initial = icon.getBoundingClientRect().left;
			const origin = home.scrollLeft;
			await gesture('start', from, y);
			for (const delta of [5, 12, 24, 40, 65]) {
				await gesture('move', from + direction * delta, y);
				await new Promise((resolve) => requestAnimationFrame(resolve));
			}
			await expect
				.poll(() => (origin - home.scrollLeft) * direction, { timeout: 1000 })
				.toBeGreaterThan(20);
			expect(Math.abs(home.scrollLeft - origin)).toBeLessThan(75);
			expect(icon.getBoundingClientRect().left - initial).toBeCloseTo(origin - home.scrollLeft, 0);
			if (device === 'mouse') {
				await gesture('end', from + direction * 65, y);
				await expect.poll(() => home.scrollLeft).toBe(origin);
				expect(getComputedStyle(home).scrollSnapType).toBe('x mandatory');
				await gesture('start', from, y);
			}
			await gesture('move', from + direction * 250, y);
			await gesture('end', from + direction * 250, y);
			await expect.poll(() => home.scrollLeft).toBe(index ? 0 : home.clientWidth);
			await expect.element(button(`Page ${index ? 1 : 2}`)).toHaveAttribute('aria-current', 'page');
		}
	}
);

it('swipes between mobile pages, edits with a long press, pins and unpins without uninstalling', async () => {
	await page.viewport(390, 690);
	state.data = { viewer: { did } };
	const apps = Array.from({ length: 25 }, (_, i) => ({
		...app,
		uri: app.uri + i,
		name: `App ${i}`
	}));
	render(Desktop, { data: { apps, viewer: { did } }, params: {} } as never);
	await expect.element(button('Page 2')).toBeVisible();
	const home = page.getByRole('group', { name: 'Home screen' }).element();
	const dock = page.getByRole('navigation', { name: 'Dock' }).element();
	const left = dock.getBoundingClientRect().left;
	await touch('touchStart', 310, 140);
	await touch('touchMove', 185, 140);
	await expect.poll(() => home.scrollLeft).toBeGreaterThan(0);
	expect(home.scrollLeft).toBeLessThan(home.clientWidth);
	expect(dock.getBoundingClientRect().left).toBe(left);
	await touch('touchMove', 70, 140);
	await touch('touchEnd');
	await expect.poll(() => home.scrollLeft).toBe(home.clientWidth);
	await expect.element(button('Page 2')).toHaveAttribute('aria-current', 'page');
	await touch('touchStart', 58, 55);
	await expect.element(button('Done')).toBeVisible();
	await touch('touchEnd');
	await expect.element(button('Uninstall App 24')).toBeVisible();
	await button('App 24').click();
	await button('Pin to dock').click();
	await button('Page 1').click();
	await expect.poll(() => home.scrollLeft).toBe(0);
	await expect.element(button('Page 1')).toHaveAttribute('aria-current', 'page');
	await expect.element(button('Launch App 24')).toBeVisible();
	// Drag another shortcut to the end of the dock, move it before App 24, then pull it out.
	await touch('touchStart', 149, 52);
	await touch('touchMove', 250, 650);
	await touch('touchEnd');
	await expect.element(button('Launch App 0')).toBeVisible();
	const shortcut = button('Launch App 0').element().getBoundingClientRect();
	await touch('touchStart', shortcut.x + shortcut.width / 2, shortcut.y + 35);
	await touch('touchMove', 160, 650);
	await touch('touchEnd');
	expect(JSON.parse(localStorage.getItem(layout)!).pins).toEqual([apps[0].uri, apps[24].uri]);
	await touch('touchStart', 195, 650);
	await touch('touchMove', 180, 350);
	await touch('touchEnd');
	await expect.element(button('Launch App 0')).not.toBeInTheDocument();
	await button('Unpin App 24').click();
	await expect.element(button('Launch App 24')).not.toBeInTheDocument();
	// Group the two icons, then drag one back outside the folder.
	await touch('touchStart', 149, 52);
	await touch('touchMove', 240, 52);
	await touch('touchEnd');
	await expect.element(page.getByRole('textbox', { name: 'Folder name' })).toBeVisible();
	await expect.element(button('Manage apps')).not.toBeInTheDocument();
	const member = button('App 0').element().getBoundingClientRect();
	await touch('touchStart', member.x + member.width / 2, member.y + 30);
	await touch('touchMove', 149, 52);
	await touch('touchEnd');
	await expect.element(button('Folder')).toBeVisible();
	await expect.element(button('App 0')).toBeVisible();
	await touch('touchStart', 149, 52);
	await touch('touchMove', 380, 140);
	await expect.element(button('Page 2')).toHaveAttribute('aria-current', 'page');
	await touch('touchMove', 232, 370);
	await touch('touchEnd');
	await expect.element(button('App 0')).toBeVisible();
	expect(JSON.parse(localStorage.getItem(layout)!).mobile[apps[0].uri]).toBeGreaterThanOrEqual(20);
	expect(remote.setInstalled).not.toHaveBeenCalled();
});

it('keeps live search and results behind the selected detail', async () => {
	remote.moreTiles.mockImplementation(async ({ search }) => ({
		tiles: search === 'sun' ? [app] : []
	}));
	nav.preloadData = vi.fn(async () => ({
		type: 'loaded',
		status: 200,
		data: { tile: { ...app, screenshots: [] }, author: app.author }
	}));
	render(Desktop, { data: { apps: [], viewer: null }, params: {} } as never);
	await button('App Store').click();
	const search = page.getByRole('searchbox');
	await search.fill('sun');
	await button('View Sundial').click();
	await expect.element(page.getByText('@sun.test')).toBeVisible();
	await button('Back').click();
	await expect.element(search).toHaveValue('sun');
	await expect.element(button('View Sundial')).toBeVisible();
});
