<script lang="ts">
	import { onMount } from 'svelte';
	import { logout } from '@svelte-atproto/oauth/client';
	import { Button } from '@atmo-dev/kit';
	import { library } from '#lib/catalog.js';
	import Lock from './Lock.svelte';
	import Desktop from './desktop/Desktop.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	let result = $state.raw<Awaited<ReturnType<typeof library>>>();
	onMount(() => {
		if (data.viewer && data.uris) void library(data.uris).then((value) => (result = value));
	});
</script>

{#if !data.viewer}<Lock />
{:else if !data.uris}
	<main class="sunset grid min-h-dvh place-content-center gap-4 text-white">
		<p role="alert">Could not load your installed apps.</p>
		<Button onclick={() => location.reload()}>Retry</Button><Button
			variant="ghost"
			onclick={() => logout()}
		>
			Sign out
		</Button>
	</main>
{:else if result}
	<Desktop data={{ viewer: data.viewer, apps: result.apps }} />
	{#if result.partial}<button
			class="fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-full bg-base-950 px-4 py-2 text-sm text-white"
			onclick={() => location.reload()}
		>
			Some apps didn’t load. Retry
		</button>{/if}
{:else}<main class="sunset grid min-h-dvh place-content-center text-white">
		<p role="status">Loading apps…</p>
	</main>{/if}
