<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Icon, Modal } from '@atmo-dev/kit';
	import { Folder, Minus, Trash2 } from '@sketchyicons/svelte';
	import FolderDialog from './FolderDialog.svelte';
	import Background from './Background.svelte';
	import {
		launchers,
		readLayout,
		removeFolder,
		updateFolder,
		type Folder as DesktopFolder,
		type Layout,
		type Launcher
	} from './folders.js';
	import { isUnavailable, type LibraryEntry, type Listed } from '#lib/tile.js';
	import DesktopIcon, { label, type Builtin } from './DesktopIcon.svelte';
	import { clamp, dock, menuHeight, place, type Point } from './geometry.js';

	let {
		apps,
		account,
		mobile,
		open,
		uninstall,
		panels,
		active,
		layer
	}: {
		apps: LibraryEntry[];
		account?: string;
		mobile: boolean;
		open: (app: Listed | Builtin) => void;
		uninstall: (app: LibraryEntry) => void;
		panels: { id: string; app?: Listed; minimized: boolean; sizing?: unknown }[];
		active?: string;
		layer: number;
	} = $props();
	let grid: HTMLDivElement;
	let background: Background;
	let shelf = $state<HTMLElement>();
	let trash = $state<HTMLElement>();
	let removing = $state<DesktopFolder>();
	let width = $state(0),
		height = $state(0);
	let layout = $state<Layout>({ positions: {}, folders: [] });
	// Append the built-in so existing unsaved icon positions don't shift.
	let icons = $derived<Launcher[]>([
		...launchers(apps, layout.folders),
		{ id: 'account' },
		{ id: 'settings' }
	]);
	export function pickWallpaper() {
		background.pick();
	}
	let ids = $derived(icons.map((icon) => icon.id));
	let dialog = $state<string>();
	let current = $derived(icons.find((icon) => icon.id === dialog));
	let actions = $state<Launcher>();
	let editing = $state(false);
	let page = $state(0);
	let columns = $derived(Math.max(1, Math.floor(width / (mobile ? 80 : 108))));
	// Keep the full desktop grid until a second screen actually needs the dots.
	function rowCount(count: number) {
		if (mobile) return Math.max(1, Math.floor(height / 108));
		const reserve = count > Math.floor(height / 124) * columns ? 40 : 0;
		return Math.max(1, Math.floor((height - reserve) / 124));
	}
	let rows = $derived(rowCount(ids.length));
	let capacity = $derived(rows * columns);
	let pages = $derived(Math.max(1, Math.ceil(ids.length / capacity)));
	let row = $derived(mobile ? height / rows : 124);
	let positions = $derived(
		place(ids, mobile ? (layout.mobile ?? {}) : layout.positions, capacity * pages)
	);
	let screens = $derived.by(() => {
		const groups = Array.from({ length: pages }, () => [] as Launcher[]);
		for (const icon of icons) groups[Math.floor(positions[icon.id] / capacity)].push(icon);
		return groups;
	});
	function goTo(index: number, immediate = false) {
		const next = clamp(index, pages - 1);
		grid.scrollTo({ left: next * width, behavior: immediate ? 'instant' : 'auto' });
		if (immediate) page = next;
	}
	// A vertical wheel burst turns one page. Leave horizontal trackpad momentum to the browser.
	let lastWheel = -Infinity;
	function wheel(event: WheelEvent) {
		if (
			mobile ||
			pages < 2 ||
			drag ||
			event.ctrlKey ||
			event.shiftKey ||
			event.metaKey ||
			Math.abs(event.deltaX) >= Math.abs(event.deltaY)
		)
			return;
		event.preventDefault();
		const elapsed = event.timeStamp - lastWheel;
		lastWheel = event.timeStamp;
		if (elapsed > 350) goTo(page + Math.sign(event.deltaY));
	}
	let centered = $derived(
		icons.length === 3 &&
			columns >= 3 &&
			height >= 148 &&
			ids.every((id) => (mobile ? layout.mobile : layout.positions)?.[id] === undefined)
	);
	let key = $derived(`minis:desktop:${account ?? 'guest'}`);
	let pins = $derived(layout.pins ?? []);
	let installed = $derived(
		new Map(apps.filter((a): a is Listed => !isUnavailable(a)).map((a) => [a.uri, a]))
	);
	// Keep pinned shortcuts in place when their windows open or close.
	let shortcuts = $derived([
		...new Set([
			'store',
			...pins.filter((id) => installed.has(id)),
			...panels.map((panel) => panel.id)
		])
	]);
	$effect(() => {
		if (dialog && !current) dialog = undefined;
		if (page >= pages) page = pages - 1;
		if (!mobile) editing = false;
	});
	onMount(() => {
		try {
			layout = readLayout(localStorage.getItem(key));
		} catch {
			/* Storage is optional. */
		}
		// A modal can consume the release when dragging a member out of a folder.
		window.addEventListener('pointerup', drop, true);
		// A long press can become a drag during the same touch. The browser has already
		// sampled touch-action by then; cancel panning only for that active icon drag.
		function keepDrag(event: TouchEvent) {
			if (drag?.canDrag && drag.icon && event.cancelable) event.preventDefault();
		}
		const surface = grid;
		surface.addEventListener('touchmove', keepDrag, { passive: false });
		return () => {
			surface.removeEventListener('touchmove', keepDrag);
			window.removeEventListener('pointerup', drop, true);
			reset();
		};
	});
	function persist(next: Layout) {
		layout = next;
		try {
			localStorage.setItem(key, JSON.stringify(next));
		} catch {
			/* Storage is optional. */
		}
	}
	function save(folder: DesktopFolder) {
		const next = updateFolder(layout, folder, mobile ? {} : positions);
		if (mobile) {
			const slots = { ...layout.mobile, ...positions };
			if (positions[folder.items[0]] !== undefined) slots[folder.id] ??= positions[folder.items[0]];
			next.mobile = slots;
		}
		persist(next);
	}
	function create(items: string[]) {
		let name = 'Folder';
		let i = 1;
		while (layout.folders.some((folder) => folder.name === name)) name = `Folder ${++i}`;
		dialog = `folder:${crypto.randomUUID()}`;
		save({ id: dialog, name, items });
	}
	function createEmpty(name: string, point: Point) {
		const folder = { id: `folder:${crypto.randomUUID()}`, name, items: [] };
		const next = updateFolder(layout, folder, positions);
		const bounds = grid.getBoundingClientRect();
		const count = columns * rowCount(ids.length + 1);
		const cell = width / columns;
		// Prefer the nearest open cell on this page. On a full page only the displaced
		// icon needs a new slot; place() will give it the next free one.
		const occupied = new Map(ids.map((id) => [positions[id], id]));
		let best = Infinity;
		let slot = 0;
		for (let i = 0; i < count; i++) {
			const candidate = page * count + i;
			const distance = Math.hypot(
				((i % columns) + 0.5) * cell + bounds.left - point.x,
				Math.floor(i / columns) * row + 44 + bounds.top - point.y
			);
			const score = distance + (occupied.has(candidate) ? innerWidth + innerHeight : 0);
			if (score < best) {
				best = score;
				slot = candidate;
			}
		}
		const displaced = occupied.get(slot);
		if (displaced) delete next.positions[displaced];
		next.positions[folder.id] = slot;
		persist(next);
	}
	function moveOut(folder: DesktopFolder, id: string) {
		save({ ...folder, items: folder.items.filter((item) => item !== id) });
		dialog = undefined;
	}
	export function unpin(id: string) {
		if (pins.includes(id)) persist({ ...layout, pins: pins.filter((item) => item !== id) });
	}
	function pin(id: string, before?: string) {
		if (!installed.has(id) || before === id) return;
		const next = pins.filter((item) => item !== id);
		const index = before ? next.indexOf(before) : -1;
		next.splice(index < 0 ? next.length : index, 0, id);
		persist({ ...layout, pins: next });
	}
	// The dock's generous pin hit area must not overlap Trash. Near misses do nothing.
	function dockTarget(x: number, y: number, icon: Launcher) {
		if (!shelf) return;
		const box = shelf.getBoundingClientRect();
		if (!mobile && trash) {
			const bin = trash.getBoundingClientRect();
			if (x >= bin.left - 6 && x <= bin.right + 16 && y >= bin.top - 12) {
				const inside = x >= bin.left && x < bin.right && y >= bin.top && y < bin.bottom;
				return inside && (icon.folder || (account && icon.app)) ? 'trash' : 'ignore';
			}
		}
		if (y >= box.top - 8 && y <= box.bottom + 8 && x >= box.left - 30 && x <= box.right + 30) {
			if (installed.has(icon.id)) return 'dock';
			if (!mobile) return 'ignore';
		}
	}
	function destination(x: number, y: number, id: string) {
		const bounds = grid.getBoundingClientRect();
		x -= bounds.left;
		y += grid.scrollTop - bounds.top;
		const cell = width / columns;
		const col = clamp(Math.floor(x / cell), columns - 1);
		const line = clamp(Math.floor(y / row), rows - 1);
		const slot = page * capacity + line * columns + col;
		const other = icons.find((icon) => positions[icon.id] === slot && icon.id !== id);
		const group =
			installed.has(id) &&
			other &&
			(other.folder || (other.app && !isUnavailable(other.app))) &&
			Math.abs(x - (col + 0.5) * cell) <= (mobile ? 20 : 27) &&
			Math.abs(y - line * row - (mobile ? 38 : 44)) <= (mobile ? 22 : 27);
		return { slot, other, group };
	}

	type Drag = {
		pointer: number;
		x: number;
		y: number;
		startX: number;
		startY: number;
		panOrigin?: number;
		icon?: Launcher;
		source?: 'dock' | 'store';
		from?: DesktopFolder;
		bounds?: DOMRect;
		moved: boolean;
		canDrag: boolean;
	};
	let drag = $state<Drag>();
	let target = $state<string>();
	let hold: ReturnType<typeof setTimeout> | undefined;
	let edge: ReturnType<typeof setTimeout> | undefined;
	let suppress = false;
	function reset() {
		clearTimeout(hold);
		clearTimeout(edge);
		edge = undefined;
		if (drag?.panOrigin !== undefined) grid?.style.removeProperty('scroll-snap-type');
		drag = undefined;
		target = undefined;
	}
	export function storeEntry(event: MouseEvent, app: LibraryEntry) {
		const icon = { id: app.uri, app };
		if (event.type === 'pointerdown' && event instanceof PointerEvent) {
			if (!mobile) start(event, icon, 'store');
		} else if (mobile) uninstall(app);
		else activate(event, icon);
	}
	function start(
		event: PointerEvent,
		icon?: Launcher,
		source?: Drag['source'],
		from?: DesktopFolder
	) {
		if (!event.isPrimary || event.button !== 0) return;
		reset();
		suppress = false;
		const element = event.currentTarget as HTMLElement;
		const { clientX: x, clientY: y, pointerId: pointer } = event;
		element.setPointerCapture(pointer);
		drag = {
			pointer,
			startX: x,
			startY: y,
			panOrigin:
				mobile && event.pointerType === 'mouse' && !source && !from && (!editing || !icon)
					? grid.scrollLeft
					: undefined,
			x,
			y,
			icon,
			source,
			from,
			bounds: element.closest('[role=dialog]')?.getBoundingClientRect(),
			moved: false,
			canDrag: !mobile || editing
		};
		if (mobile && !editing)
			hold = setTimeout(() => {
				if (!drag) return;
				editing = true;
				suppress = true;
				drag.canDrag = true;
				if (drag.icon) drag.panOrigin = undefined;
			}, 450);
	}
	function move(event: PointerEvent) {
		if (!drag || drag.pointer !== event.pointerId) return;
		const { clientX: x, clientY: y } = event;
		const threshold = drag.panOrigin === undefined ? 8 : 3;
		if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < threshold) return;
		clearTimeout(hold);
		suppress = true;
		drag.moved = true;
		drag.x = x;
		drag.y = y;
		// Touch pans natively. In a narrow desktop preview a held mouse doesn't scroll,
		// and mandatory snapping would round each intermediate position to a whole page.
		if (drag.panOrigin !== undefined) {
			grid.style.scrollSnapType = 'none';
			grid.scrollTo({ left: drag.panOrigin + drag.startX - x, behavior: 'instant' });
			return;
		}
		if (!drag.canDrag || !drag.icon) return;
		const box = drag.bounds;
		if (box && dialog) {
			if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return;
			grid.setPointerCapture(event.pointerId);
			dialog = undefined;
		}
		const { id } = drag.icon;
		const zone = dockTarget(x, y, drag.icon);
		if (zone) {
			target = zone;
			if (zone === 'dock' && shelf) {
				const rect = shelf.getBoundingClientRect();
				if (x < rect.left + 22) shelf.scrollLeft -= 12;
				if (x > rect.right - 22) shelf.scrollLeft += 12;
			}
		} else {
			const { other, group } = destination(x, y, id);
			target = !drag.source && group ? other?.id : undefined;
		}
		const bounds = grid.getBoundingClientRect();
		const direction = x < bounds.left + 10 ? -1 : x > bounds.right - 10 ? 1 : 0;
		if (pages === 1 || !direction || drag.source || zone) {
			clearTimeout(edge);
			edge = undefined;
		} else if (!edge)
			edge = setTimeout(() => {
				if (drag) grid.setPointerCapture(drag.pointer);
				goTo(page + direction, true);
				target = undefined;
				edge = undefined;
			}, 420);
	}
	function drop(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.pointer) return;
		const { icon, from, source, canDrag, moved, startX, startY, panOrigin } = drag;
		const overTrash = target === 'trash';
		reset();
		if (!moved) return;
		const { clientX: x, clientY: y } = event;
		if (panOrigin !== undefined) {
			const dx = startX - x;
			const turn = Math.abs(dx) > Math.max(width / 3, Math.abs(y - startY));
			goTo(Math.round(panOrigin / width) + (turn ? Math.sign(dx) : 0));
			return;
		}
		if (!canDrag || !icon) return;
		const { id } = icon;
		if (from && dialog) return;
		const zone = dockTarget(x, y, icon);
		if (zone === 'trash' || zone === 'ignore') {
			if (zone === 'trash' && overTrash) {
				if (icon.folder) removing = icon.folder;
				else if (icon.app) uninstall(icon.app);
			}
			return;
		}
		// Dragging from Installed can only target Trash, never rearrange home icons or pins.
		if (source === 'store') return;
		if (shelf && zone === 'dock') {
			const before = Array.from(shelf.querySelectorAll<HTMLElement>('[data-pin]')).find((el) => {
				const box = el.getBoundingClientRect();
				return el.dataset.pin !== id && x < box.left + box.width / 2;
			});
			pin(id, before?.dataset.pin);
			return;
		}
		if (source === 'dock') {
			unpin(id);
			return;
		}
		const { slot, other, group } = destination(x, y, id);
		if (from) {
			if (other?.id === from.id) return;
			moveOut(from, id);
		}
		if (group && other && (!from || other.folder)) {
			if (other.folder) save({ ...other.folder, items: [...other.folder.items, id] });
			else create([other.id, id]);
			return;
		}
		const field = mobile ? 'mobile' : 'positions';
		persist({
			...layout,
			[field]: {
				...layout[field],
				...positions,
				...(other && { [other.id]: positions[id] }),
				[id]: slot
			}
		});
	}
	function context(event: MouseEvent | KeyboardEvent, icon: Launcher) {
		if (!icon.app && !icon.folder) return;
		event.preventDefault();
		if ((!mobile || event instanceof KeyboardEvent) && !drag?.moved) actions = icon;
	}
	function activate(event: MouseEvent, icon: Launcher) {
		if (suppress && event.detail) {
			suppress = false;
			return;
		}
		if (icon.folder) dialog = icon.id;
		else if (icon.app && isUnavailable(icon.app)) uninstall(icon.app);
		else if (editing && icon.app && installed.has(icon.id)) actions = icon;
		else if (!editing) open(icon.app ?? (icon.id as Builtin));
	}
</script>

<svelte:window
	onpointermove={move}
	onpointercancel={reset}
	onblur={reset}
	onkeydown={(e) => {
		if (e.key === 'Escape' && !dialog && !actions) editing = false;
	}}
/>

{#snippet badge(name: string, press: () => void)}
	<button
		class="absolute -top-1 left-0 z-10 grid size-8 cursor-pointer place-items-center rounded-full"
		aria-label={name}
		onclick={press}
	>
		<span class="grid size-5 place-items-center rounded-full bg-base-200 text-base-950 shadow">
			<Icon img={Minus} size={15} />
		</span>
	</button>
{/snippet}
{#snippet image(icon: Launcher)}
	{#if icon.members}
		<span
			class="grid size-15 shrink-0 grid-cols-2 grid-rows-2 place-items-center gap-1 rounded-[22%] bg-white/20 p-2 shadow-lg ring-1 ring-white/25 backdrop-blur-md ring-inset sm:size-18"
			aria-hidden="true"
		>
			{#each icon.members.slice(0, 4) as member (member.uri)}<DesktopIcon
					app={member}
					tiny
				/>{:else}<span class="col-span-2 row-span-2"><Icon img={Folder} size={32} /></span>{/each}
		</span>
	{:else}<DesktopIcon id={icon.id} app={icon.app} />{/if}
{/snippet}

<Background
	bind:this={background}
	wallpaper={layout.wallpaper}
	choose={(wallpaper) => persist({ ...layout, wallpaper })}
	create={createEmpty}
	{mobile}
	{editing}
/>
<div
	class="relative h-full p-3 sm:p-5"
	style:padding-top={mobile ? undefined : `${menuHeight + 12}px`}
	style:padding-bottom={`${dock + (mobile ? 40 : 0)}px`}
	role="presentation"
	oncontextmenu={(event) => {
		if (mobile || event.defaultPrevented || (event.target as Element).closest('button,nav')) return;
		event.preventDefault();
		background.show(event.clientX, event.clientY);
	}}
>
	<div
		bind:this={grid}
		role="group"
		aria-label="Home screen"
		class="pages relative flex h-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain motion-safe:scroll-smooth"
		onwheel={wheel}
		bind:clientWidth={width}
		bind:clientHeight={height}
		onscroll={(event) => {
			if (width) page = clamp(Math.round(event.currentTarget.scrollLeft / width), pages - 1);
		}}
		onpointerdown={(e) => {
			if (mobile && !(e.target as Element).closest('button')) start(e);
		}}
		oncontextmenu={(e) => {
			if (mobile) e.preventDefault();
		}}
	>
		{#each screens as items, screen (screen)}
			<div
				class="grid h-full w-full shrink-0 snap-start snap-always content-start"
				class:centered
				style:grid-template-columns={`repeat(${columns},1fr)`}
				style:grid-auto-rows="{row}px"
				inert={screen !== page}
			>
				{#each items as icon, i (icon.id)}
					{@const { id, app, folder } = icon}
					{@const name = folder?.name ?? label(app, id)}
					<div
						class="relative h-full w-full max-w-28 justify-self-center"
						style:grid-column={centered ? undefined : (positions[id] % columns) + 1}
						style:grid-row={centered
							? undefined
							: Math.floor((positions[id] - screen * capacity) / columns) + 1}
					>
						<button
							class="flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-2xl p-2 text-center text-xs leading-tight font-medium select-none text-shadow-md hover:bg-white/10 active:bg-white/20"
							style:touch-action={!mobile || editing ? 'none' : undefined}
							class:target={target === id}
							class:opacity-40={drag?.moved &&
								drag?.canDrag &&
								!drag.source &&
								drag.icon?.id === id}
							data-launcher={id}
							title={app && isUnavailable(app) ? `Uninstall ${app.uri}` : name}
							aria-label={name}
							aria-haspopup={folder || (app && isUnavailable(app)) ? 'dialog' : undefined}
							aria-keyshortcuts={app || (folder && !mobile)
								? 'F2 Delete'
								: folder
									? 'F2'
									: undefined}
							ondragstart={(e) => e.preventDefault()}
							onpointerdown={(e) => start(e, icon)}
							oncontextmenu={(e) => context(e, icon)}
							onkeydown={(e) => {
								if (e.key === 'Delete' && app) uninstall(app);
								if (e.key === 'Delete' && folder && !mobile) removing = folder;
								if (e.key === 'F2' && (app || folder)) actions = icon;
							}}
							onclick={(e) => activate(e, icon)}
						>
							<span class:wiggle={editing && !!(app || folder)} style:animation-delay="-{i * 47}ms">
								{@render image(icon)}
							</span><span class="line-clamp-2 w-full wrap-anywhere">{name}</span>
						</button>
						{#if editing && app}{@render badge(`Uninstall ${name}`, () =>
								uninstall(app)
							)}{:else if editing && folder}{@render badge(`Remove folder ${name}`, () =>
								persist(removeFolder(layout, id))
							)}{/if}
					</div>
				{/each}
				{#if centered}<p class="pointer-events-none col-span-3 text-center text-sm text-white/85">
						Install mini-apps to add them here.
					</p>{/if}
			</div>
		{/each}
	</div>
	{#if pages > 1}<nav
			aria-label="Home pages"
			class="absolute inset-x-20 bottom-20 flex justify-center-safe overflow-x-auto"
		>
			{#each Array(pages) as _, i (i)}<button
					class="grid h-10 w-5 shrink-0 cursor-pointer place-items-center"
					aria-label="Page {i + 1}"
					aria-current={page === i ? 'page' : undefined}
					onclick={() => goTo(i)}
				>
					<span class="size-1.5 rounded-full bg-white" class:opacity-40={page !== i}></span>
				</button>{/each}
		</nav>{/if}
	{#if mobile && editing}<button
			class="absolute bottom-20 left-4 min-h-11 cursor-pointer rounded-full px-3 text-sm font-medium hover:bg-white/10"
			onclick={() => (editing = false)}
		>
			Done
		</button>{/if}
	{#if !mobile || !active}
		<nav
			aria-label="Dock"
			style:z-index={layer + 1}
			class="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center rounded-2xl bg-base-950/50 shadow-xl ring-1 ring-white/20 backdrop-blur-xl"
			style:max-width={mobile ? '95%' : 'calc(100% - 9rem)'}
		>
			<div
				bind:this={shelf}
				class="dock flex min-w-0 gap-1 overflow-x-auto rounded-2xl px-2 py-1"
				class:target={target === 'dock'}
			>
				{#each shortcuts as id, i (id)}
					{@const panel = panels.find((p) => p.id === id)}
					{@const app = installed.get(id) ?? panel?.app}
					{@const name = label(app, id)}
					<div class="relative shrink-0" data-pin={pins.includes(id) ? id : undefined}>
						<button
							class="shortcut relative cursor-pointer rounded-xl p-1.5 pb-2.5 select-none"
							style:touch-action={mobile && !editing ? 'pan-x pinch-zoom' : 'none'}
							class:running={!!panel}
							class:active={active === id}
							aria-busy={!!panel?.app && panel.sizing === undefined}
							title={name}
							aria-label="{panel ? (panel.minimized ? 'Restore' : 'Focus') : 'Launch'} {name}"
							ondragstart={(e) => e.preventDefault()}
							onpointerdown={(e) => start(e, { id, app }, 'dock')}
							aria-keyshortcuts={installed.has(id) ? 'F2' : undefined}
							onkeydown={(e) => {
								if (e.key === 'F2' && installed.has(id)) actions = { id, app };
							}}
							oncontextmenu={(e) => {
								if (installed.has(id)) context(e, { id, app });
								else if (mobile) e.preventDefault();
							}}
							onclick={(e) => activate(e, { id, app })}
						>
							<span
								class="block"
								class:wiggle={editing && pins.includes(id)}
								style:animation-delay="-{i * 47}ms"
							>
								<DesktopIcon {id} {app} small />
							</span>
						</button>
						{#if editing && pins.includes(id)}{@render badge(`Unpin ${name}`, () => unpin(id))}{/if}
					</div>
				{/each}
			</div>
			{#if !mobile}
				<span class="h-9 w-px shrink-0 bg-white/25"></span>
				<span
					bind:this={trash}
					role="img"
					aria-label="Trash"
					title="Drag an app here to uninstall it or a folder to ungroup it"
					class="trash mx-1 grid size-14 shrink-0 place-items-center rounded-xl text-white/85"
					class:highlight={target === 'trash'}
				>
					<Icon img={Trash2} size={26} />
					{#if target === 'trash'}<span
							class="absolute right-0 bottom-full mb-2 rounded-lg bg-base-950/90 px-3 py-1.5 text-sm whitespace-nowrap text-white"
						>
							{drag?.icon?.folder ? 'Remove folder' : 'Uninstall'}
						</span>{/if}
				</span>
			{/if}
		</nav>
	{/if}
</div>
{#if drag?.moved && drag.canDrag && drag.icon && !dialog && target !== 'trash'}
	<div
		class="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 opacity-90"
		style:z-index={layer + 2}
		style:left="{drag.x}px"
		style:top="{drag.y}px"
	>
		{@render image(drag.icon)}
	</div>
{/if}
{#if current?.folder && current.members}
	<FolderDialog
		folder={current.folder}
		members={current.members}
		{save}
		close={() => (dialog = undefined)}
		{editing}
		{uninstall}
		start={(e, app) => start(e, { id: app.uri, app }, undefined, current?.folder)}
		context={(e, app) => context(e, { id: app.uri, app })}
		activate={(e, app) => {
			if (!editing && !isUnavailable(app) && (!suppress || !e.detail)) dialog = undefined;
			activate(e, { id: app.uri, app });
		}}
	/>
{/if}
{#if removing}
	<Modal
		bind:open={() => true, (value) => !value && (removing = undefined)}
		title={`Remove ${removing.name}?`}
		class="max-w-sm"
	>
		<p class="text-sm">
			Only the folder will be removed. Its apps will return to the desktop and stay installed.
		</p>
		<div class="mt-5 flex justify-end gap-2">
			<Button variant="ghost" data-autofocus onclick={() => (removing = undefined)}>Cancel</Button>
			<Button
				onclick={() => {
					if (removing) persist(removeFolder(layout, removing.id));
					removing = undefined;
				}}
			>
				Remove folder
			</Button>
		</div>
	</Modal>
{/if}
{#if actions}
	{@const { id, folder, app } = actions}
	<Modal
		bind:open={() => true, (value) => !value && (actions = undefined)}
		title={folder?.name ?? label(app)}
		class="max-w-xs"
	>
		<div class="flex flex-col gap-1">
			{#if app}
				{#if !isUnavailable(app)}<Button
						variant="ghost"
						onclick={() => {
							if (pins.includes(id)) unpin(id);
							else pin(id);
							actions = undefined;
						}}
					>
						{pins.includes(id) ? 'Unpin from dock' : 'Pin to dock'}
					</Button>{/if}
				{#if current?.folder}{@const owner = current.folder}<Button
						variant="ghost"
						onclick={() => {
							moveOut(owner, id);
							actions = undefined;
						}}
					>
						Move to desktop
					</Button>{/if}
				{#if account}<Button
						variant="ghost"
						onclick={() => {
							uninstall(app);
							actions = undefined;
						}}
					>
						Uninstall…
					</Button>{/if}
			{:else if folder}
				<Button
					variant="ghost"
					onclick={() => {
						persist(removeFolder(layout, id));
						actions = undefined;
					}}
				>
					{folder.items.length ? 'Ungroup' : 'Delete folder'}
				</Button>
			{/if}
		</div>
	</Modal>
{/if}

<style>
	.pages {
		scrollbar-width: none;
		touch-action: pan-x pinch-zoom;
	}
	.target {
		background: #ffffff30;
		outline: 2px solid #ffffffaa;
	}
	.centered {
		grid-template-columns: repeat(3, minmax(0, 7rem)) !important;
		justify-content: center;
		align-content: center;
		grid-template-rows: 118px auto;
	}
	.trash.highlight {
		background: var(--color-red-600);
		color: white;
		outline: 2px solid #fff9;
	}
	.dock {
		scrollbar-width: thin;
	}
	[data-launcher]:focus-visible,
	.shortcut:focus-visible {
		outline: 2px solid white;
		outline-offset: 1px;
		box-shadow: 0 0 0 4px #18181b99;
		background: #ffffff1a;
	}
	.shortcut:hover {
		transform: translateY(-2px) scale(1.05);
	}
	.shortcut.running::after {
		content: '';
		position: absolute;
		bottom: 2px;
		left: calc(50% - 2px);
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: #ffffff80;
	}
	.shortcut.active::after {
		background: white;
	}
	@media (prefers-reduced-motion: no-preference) {
		.shortcut {
			transition: transform 160ms ease;
		}
		.shortcut[aria-busy='true']::after {
			animation: pulse 800ms ease-in-out infinite alternate;
		}
		.wiggle {
			animation: wiggle 160ms ease-in-out infinite alternate;
		}
	}
	@keyframes pulse {
		to {
			opacity: 0.25;
		}
	}
	@keyframes wiggle {
		from {
			transform: rotate(-1.3deg);
		}
		to {
			transform: rotate(1.3deg);
		}
	}
</style>
