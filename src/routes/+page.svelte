<script lang="ts">
	import { logout } from '@svelte-atproto/oauth/client';
	import { Button } from '@atmo-dev/kit';
	import { library } from '#lib/catalog.js';
	import Lock from './Lock.svelte';
	import Desktop from './desktop/Desktop.svelte';
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	let result = $state.raw<Awaited<ReturnType<typeof library>>>();
	$effect(() => {
		const did = data.viewer?.did;
		result = undefined;
		if (!did || !data.uris) return;
		let current = true;
		void library(data.uris).then((value) => {
			if (current && data.viewer?.did === did) result = value;
		});
		return () => {
			current = false;
		};
	});
</script>

{#if !data.viewer}<Lock />
{:else if !data.uris}
	<main class="blue-hour safe-content grid min-h-dvh place-content-center gap-4 text-white">
		<p role="alert">Could not load your installed apps.</p>
		<Button onclick={() => location.reload()}>Retry</Button><Button
			variant="ghost"
			onclick={() => logout()}
		>
			Sign out
		</Button>
	</main>
{:else if result}
	{#key data.viewer.did}<Desktop data={{ viewer: data.viewer, apps: result.apps }} />{/key}
	{#if result.partial}<button
			class="fixed top-[calc(2.5rem+var(--safe-top))] left-1/2 z-50 -translate-x-1/2 rounded-full bg-base-950 px-4 py-2 text-sm text-white"
			onclick={() => location.reload()}
		>
			Some apps didn’t load. Retry
		</button>{/if}
{:else}
	<main
		class="blue-hour safe-content grid min-h-dvh place-content-center justify-items-center gap-6 text-white"
	>
		<div class="text-4xl font-bold tracking-tight">atmo os</div>
		<div role="status" class="h-1 w-40 overflow-hidden rounded-full bg-white/25">
			<span class="sr-only">Loading desktop…</span>
			<div class="boot mx-auto h-full w-1/2 rounded-full bg-white"></div>
		</div>
	</main>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.boot {
			animation: sweep 1.4s ease-in-out infinite;
		}
	}
	@keyframes sweep {
		from {
			transform: translateX(-150%);
		}
		to {
			transform: translateX(150%);
		}
	}
</style>
