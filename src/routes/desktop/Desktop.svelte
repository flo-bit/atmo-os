<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { onMount, tick } from 'svelte';
	import { Image, Info, Settings, UserRound, Volume2, type IconNode } from '@sketchyicons/svelte';
	import { version } from '../../../package.json';
	import MenuBar from './MenuBar.svelte';
	import { createChime, animateInstall, unlockMarker } from './effects.js';
	import { Button, Modal, Icon } from '@atmo-dev/kit';
	import { isUnavailable, type LibraryEntry, type Listed, type Sizing } from '#lib/tile.js';
	import { isInstalled, setInstall } from '#lib/installs.svelte.js';
	import Upload from './Upload.svelte';
	import { fromDrop, type Source } from '#lib/publish/folder.js';
	import Store from './Store.svelte';
	import { detail } from '#lib/catalog.js';
	import { createPreload } from '#lib/preload.js';
	import { setDetailFor } from './store.js';
	import Account from './Account.svelte';
	import Mini from './Mini.svelte';
	import Window from './Window.svelte';
	import { label, type Builtin } from './DesktopIcon.svelte';
	import Launchers from './Launchers.svelte';

	let { data }: { data: { viewer: { did: string }; apps: LibraryEntry[] } } = $props();
	let desktop: HTMLDivElement;
	let width = $state(0),
		height = $state(0);
	let sounds = $state(true);
	const chime = createChime();
	const preload = createPreload();
	setDetailFor((app) => detail(app.uri, preload.load));
	const soundKey = $derived(`minis:sounds:${data.viewer?.did}`);
	onMount(() => {
		try {
			sounds = localStorage.getItem(soundKey) !== 'off';
		} catch {
			/* Optional storage. */
		}
		if (unlockMarker() && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			desktop.animate(
				[
					{ opacity: 0.3, transform: 'scale(1.025)' },
					{ opacity: 1, transform: 'scale(1)' }
				],
				{ duration: 420, easing: 'cubic-bezier(.15,.7,.25,1)', id: 'unlock' }
			);
		}
		// Yield the first desktop paint before starting optional public record reads.
		let frame = requestAnimationFrame(() => {
			frame = requestAnimationFrame(() => preload.warm(apps));
		});
		return () => {
			cancelAnimationFrame(frame);
			preload.dispose();
			chime.close();
		};
	});
	function toggleSounds() {
		sounds = !sounds;
		if (sounds) chime.play(660);
		else chime.close();
		try {
			localStorage.setItem(soundKey, sounds ? 'on' : 'off');
		} catch {
			/* Keep in memory. */
		}
	}
	let upload = $state(false);
	let publishing = $state(false);
	let dropped = $state.raw<Promise<Source[]> | undefined>();
	function drop(event: DragEvent) {
		if (!event.dataTransfer?.types.includes('Files')) return;
		event.preventDefault();
		if (publishing) return;
		if (event.type === 'drop') {
			dropped = fromDrop(event.dataTransfer);
			upload = true;
		} else event.dataTransfer.dropEffect = 'copy';
	}
	const mobile = new MediaQuery('(max-width: 47.999rem), (max-height: 31rem)');
	let added = $state<Listed[]>([]);
	let launchers = $state<Launchers>();
	let target = $state<LibraryEntry>();
	let pending = $state(false);
	let problem = $state('');

	// The shared install state is optimistic. Keep the launcher and running app until confirmed.
	let apps = $derived([
		...data.apps.filter((app) => app.uri === target?.uri || isInstalled(app.uri, true)),
		...added.filter(
			(app) =>
				!data.apps.some((other) => other.uri === app.uri) &&
				(app.uri === target?.uri || isInstalled(app.uri))
		)
	]);
	function uninstall(app: LibraryEntry) {
		if (!data.viewer || target || !app.uri.startsWith('at://')) return;
		problem = '';
		target = app;
	}
	async function confirmUninstall() {
		if (!target || pending) return;
		const { uri } = target;
		pending = true;
		problem = (await setInstall(uri, false)) ?? '';
		pending = false;
		if (problem) return;
		if (isInstalled(uri)) {
			problem = 'Installation in progress. Try again.';
			return;
		}
		launchers?.unpin(uri);
		panels = panels.filter((panel) => panel.id !== uri);
		target = undefined;
	}
	async function installed(app: Listed, source: HTMLElement) {
		if (!added.some((other) => other.uri === app.uri)) added.push(app);
		await tick();
		if (!desktop?.isConnected) return;
		if (sounds) chime.play(784);
		animateInstall(app.uri, source, mobile.current, layer);
		preload.warm([app]);
	}

	// Keep the DOM order stable: moving a running iframe between siblings reloads it.
	type Panel = {
		id: string;
		app?: Listed;
		layer: number;
		offset: number;
		minimized: boolean;
		// Undefined while waiting for metadata; null for an error or moderation prompt.
		sizing?: Sizing | null;
	};
	let panels = $state<Panel[]>([]);
	let layer = $state(0);
	let front = $derived(
		panels.reduce<Panel | undefined>(
			(top, p) => (!p.minimized && (!top || p.layer > top.layer) ? p : top),
			undefined
		)
	);
	function raise(panel: Panel) {
		panel.minimized = false;
		if (front !== panel) panel.layer = ++layer;
	}
	function open(target: Listed | Builtin) {
		const app = typeof target === 'string' ? undefined : target;
		const id = typeof target === 'string' ? target : target.uri;
		const existing = panels.find((p) => p.id === id);
		if (existing) return raise(existing);

		if (sounds) chime.play(523);
		panels.push({
			id,
			app,
			layer: ++layer,
			offset: (panels.length % 5) * 32,
			minimized: false
		});
	}
	function close(panel: Panel) {
		if (sounds) chime.play(392);
		panels = panels.filter((other) => other !== panel);
		if (mobile.current) for (const other of panels) other.minimized = true;
	}
</script>

{#snippet row(icon: IconNode, text: string, click: () => void)}
	<button
		class="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left hover:bg-current/10"
		onclick={click}
	>
		<Icon img={icon} size={18} />{text}
	</button>
{/snippet}
{#snippet controls(dismiss?: () => void)}
	{#if dismiss}
		{@render row(Settings, 'Settings', () => {
			dismiss();
			open('settings');
		})}
	{:else}
		<button
			role="switch"
			aria-checked={sounds}
			class="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 hover:bg-current/10"
			onclick={toggleSounds}
		>
			<Icon img={Volume2} size={18} />System sounds
			<span
				aria-hidden="true"
				class={[
					'ml-auto flex h-5 w-8 shrink-0 rounded-full p-0.5',
					sounds ? 'justify-end bg-accent-500' : 'bg-zinc-500'
				]}
			>
				<span class="size-4 rounded-full bg-white shadow"></span>
			</span>
		</button>
		{@render row(UserRound, 'Account', () => open('account'))}
	{/if}
	{@render row(Info, 'About', () => {
		dismiss?.();
		open('about');
	})}
{/snippet}

<svelte:window ondrop={drop} ondragover={drop} />
{#if upload}
	<Modal
		bind:open={
			() => upload,
			(value) => {
				if (!publishing) {
					upload = value;
					if (!value) dropped = undefined;
				}
			}
		}
		dismissible={!publishing}
		title="Upload app"
		class="max-w-2xl"
	>
		{#key dropped}<Upload did={data.viewer.did} {dropped} bind:busy={publishing} />{/key}
	</Modal>
{/if}
<div bind:this={desktop} class="desktop relative isolate h-dvh overflow-hidden text-white">
	{#if !mobile.current}<MenuBar
			title={front ? label(front.app, front.id) : 'atmo os'}
			{layer}
			{controls}
			{sounds}
			{toggleSounds}
		/>{/if}
	<div
		class="relative h-full"
		bind:clientWidth={width}
		bind:clientHeight={height}
		inert={mobile.current && !!front}
	>
		<h1 class="sr-only">Desktop</h1>
		{#key data.viewer?.did}
			<Launchers
				bind:this={launchers}
				{apps}
				account={data.viewer?.did}
				mobile={mobile.current}
				{open}
				{uninstall}
				{panels}
				active={front?.id}
				{layer}
			/>
		{/key}
	</div>
	{#each panels as panel (panel.id)}
		{@const app = panel.app}
		{@const visible =
			!panel.minimized && (mobile.current ? panel === front : !app || panel.sizing !== undefined)}
		<Window
			{width}
			{height}
			tile={!!app}
			title={label(app, panel.id)}
			active={panel === front}
			{visible}
			mobile={mobile.current}
			layer={panel.layer}
			offset={panel.offset}
			sizing={panel.id === 'account'
				? { width: 400 }
				: panel.id === 'settings' || panel.id === 'about'
					? { width: 360, height: 300 }
					: (panel.sizing ?? undefined)}
			raise={() => raise(panel)}
			close={() => close(panel)}
			minimize={() => (panel.minimized = true)}
		>
			{#if app}
				<Mini {app} {visible} onsize={(sizing) => (panel.sizing ??= sizing ?? null)} />
			{:else if panel.id === 'settings'}
				<div class="mx-auto max-w-md p-5 text-sm" class:pt-16={mobile.current}>
					{#if mobile.current}<h2 class="mb-4 px-3 text-2xl font-semibold">Settings</h2>{/if}
					{@render row(Image, 'Wallpaper', () => launchers?.pickWallpaper())}
					{@render controls()}
				</div>
			{:else if panel.id === 'about'}
				<div class="flex min-h-full flex-col items-center justify-center-safe gap-2 p-8 text-sm">
					<img alt="" src="/favicon.svg" class="mb-2 size-20" />
					<h2 class="text-2xl font-semibold tracking-tight">atmo os</h2>
					<p class="opacity-75">Version {version}</p>
					<p>{apps.length} {apps.length === 1 ? 'app' : 'apps'} installed</p>
				</div>
			{:else if panel.id === 'account'}
				<Account did={data.viewer.did} />
			{:else}
				<Store
					storeEntry={(event, app) => launchers?.storeEntry(event, app)}
					upload={() => {
						dropped = undefined;
						upload = true;
					}}
					{open}
					{installed}
					{uninstall}
					{apps}
					mobile={mobile.current}
				/>
			{/if}
		</Window>
	{/each}
</div>

{#if target}
	<Modal
		bind:open={() => true, (value) => !value && !pending && (target = undefined)}
		dismissible={!pending}
		title={isUnavailable(target) ? 'Uninstall unavailable app?' : `Uninstall ${label(target)}?`}
		class="max-w-sm"
	>
		{#if isUnavailable(target)}
			<p class="mb-3 text-sm">This app may be temporarily unavailable. You can try again later.</p>
			<p class="mb-4 font-mono text-xs wrap-anywhere">{target.uri}</p>
		{/if}
		<p class="text-sm">
			This removes the mini-app from your library. Your data and publications won’t be deleted.
		</p>
		{#if problem}<p role="alert" class="mt-3 text-sm text-red-600 dark:text-red-400">
				{problem}
			</p>{/if}
		<div class="mt-5 flex justify-end gap-2">
			<Button
				variant="ghost"
				data-autofocus
				disabled={pending}
				onclick={() => (target = undefined)}
			>
				Cancel
			</Button>
			<Button loading={pending} onclick={confirmUninstall}>Uninstall</Button>
		</div>
	</Modal>
{/if}

<style>
	.desktop {
		padding: var(--safe-area);
		background: #040b22;
	}
</style>
