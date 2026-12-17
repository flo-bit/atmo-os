<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '@atmo-dev/kit';
	import { isInstalled, setInstall } from '#lib/installs.svelte.js';
	import type { Listed } from '#lib/tile.js';
	import { label } from './DesktopIcon.svelte';

	let {
		app,
		open,
		installed,
		uninstall,
		loaded,
		detail = false
	}: {
		app: Listed;
		loaded: boolean;
		open: (app: Listed) => void;
		installed: (app: Listed, source: HTMLElement) => void;
		uninstall: (app: Listed) => void;
		detail?: boolean;
	} = $props();
	let on = $derived(!!page.data.viewer && isInstalled(app.uri, loaded));
	let source: HTMLDivElement;
	let pending = $state(false);
	let error = $state('');
	async function install() {
		if (!page.data.viewer) return;
		pending = true;
		error = (await setInstall(app.uri, true)) ?? '';
		pending = false;
		if (!error) installed(app, source);
	}
</script>

<div bind:this={source} class="flex shrink-0 flex-wrap items-center gap-2">
	{#if !on || pending}
		<Button
			size="sm"
			variant={detail ? 'primary' : 'secondary'}
			class={['min-w-17 rounded-full', !detail && 'text-accent-700 dark:text-accent-300']}
			aria-label="Install {label(app)}"
			loading={pending}
			onclick={install}
		>
			Install
		</Button>
	{/if}
	{#if (on || detail) && !pending}
		<Button
			size="sm"
			variant={detail && on ? 'primary' : 'secondary'}
			class="min-w-17 rounded-full"
			aria-label="Open {label(app)}"
			onclick={() => open(app)}
		>
			Open
		</Button>
		{#if detail && on}
			<Button
				size="sm"
				variant="ghost"
				aria-label="Uninstall {label(app)}"
				onclick={() => uninstall(app)}
			>
				Uninstall
			</Button>
		{/if}
	{/if}
</div>
{#if error}<p role="alert" class="col-span-full max-w-full text-xs text-red-600 dark:text-red-400">
		{error}
	</p>{/if}
