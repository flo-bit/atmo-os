<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import AppIcon from '#lib/components/AppIcon.svelte';
	import type { Listed } from '#lib/tile.js';
	import { getDetailFor } from './store.js';

	let { app, action }: { app: Listed; action: Snippet<[Listed, boolean?, boolean?]> } = $props();
	const detailFor = getDetailFor();
	let loaded = $state.raw(untrack(() => detailFor(app)));
	let shown = $state(false);
	let failed = $state<string[]>([]);
</script>

{#await loaded}
	<p role="status">Loading…</p>
{:then data}
	{@const tile = data.tile}
	{#if data.warning && !shown}
		<p class="mb-4">{data.warning}</p>
		{#if !data.locked}<Button onclick={() => (shown = true)}>Show</Button>{/if}
	{:else}
		<div class="space-y-5">
			<div
				class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 @min-[500px]:grid-cols-[auto_1fr_auto]"
			>
				<AppIcon name={tile.name} src={tile.icon} class="size-20 @min-[500px]:size-24" />
				<div class="min-w-0">
					<h2 class="text-xl font-semibold wrap-anywhere">{tile.name}</h2>
					<p class="text-sm wrap-anywhere text-base-600 dark:text-base-400">
						{data.author.handle ? `@${data.author.handle}` : data.author.did}
					</p>
				</div>
				<div class="col-span-full @min-[500px]:col-auto">
					{@render action(app, true, data.installed)}
				</div>
			</div>
			{#if tile.description}<p class="text-sm leading-relaxed wrap-anywhere">
					{tile.description}
				</p>{/if}
			{#if tile.screenshots.length}
				<div class="flex snap-x snap-mandatory gap-3 overflow-x-auto">
					{#each tile.screenshots as shot, i (i)}
						{#if !failed.includes(shot.url)}
							<img
								loading="lazy"
								src={shot.url}
								alt={shot.label ?? `${tile.name} screenshot ${i + 1}`}
								class="max-h-96 max-w-full shrink-0 snap-start rounded-2xl bg-base-100 object-contain dark:bg-base-900"
								onerror={() => failed.push(shot.url)}
							/>
						{/if}
					{/each}
				</div>
			{/if}
		</div>
	{/if}
{:catch}
	<p role="alert" class="mb-3">This mini-app isn’t available right now.</p>
	<Button onclick={() => (loaded = detailFor(app))}>Try again</Button>
{/await}
