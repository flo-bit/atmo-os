<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { Button, Modal } from '@atmo-dev/kit';
	import { type LibraryEntry, type Listed, type Sizing } from '#lib/tile.js';
	import { isInstalled, setInstall } from '#lib/installs.svelte.js';
	import Upload from './Upload.svelte';
	import { fromDrop, type Source } from '#lib/publish/folder.js';
	import Store from './Store.svelte';
	import Mini from './Mini.svelte';
	import Window from './Window.svelte';
	import { label } from './DesktopIcon.svelte';
	import Launchers from './Launchers.svelte';

	let { data }: { data: { viewer: { did: string }; apps: LibraryEntry[] } } = $props();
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
	function installed(app: Listed) {
		if (!added.some((other) => other.uri === app.uri)) added.push(app);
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
	function open(app?: Listed) {
		const id = app?.uri ?? 'store';
		const existing = panels.find((p) => p.id === id);
		if (existing) return raise(existing);

		panels.push({
			id,
			app,
			layer: ++layer,
			offset: (panels.length % 5) * 32,
			minimized: false
		});
	}
	function close(panel: Panel) {
		panels = panels.filter((other) => other !== panel);
		if (mobile.current) for (const other of panels) other.minimized = true;
	}
</script>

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
<div class="desktop relative isolate h-dvh overflow-hidden text-white">
	<div class="h-full" inert={mobile.current && !!front}>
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
			title={label(app)}
			active={panel === front}
			{visible}
			mobile={mobile.current}
			layer={panel.layer}
			offset={panel.offset}
			sizing={panel.sizing ?? undefined}
			raise={() => raise(panel)}
			close={() => close(panel)}
			minimize={() => (panel.minimized = true)}
		>
			{#if app}
				<Mini {app} {visible} onsize={(sizing) => (panel.sizing ??= sizing ?? null)} />
			{:else}
				<Store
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
		title={`Uninstall ${label(target)}?`}
		class="max-w-sm"
	>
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
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
			env(safe-area-inset-left);
		background: #18181b;
	}
</style>
