<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import { moreTiles } from '#lib/catalog.js';
	import type { Listed } from '#lib/tile.js';
	import type { Collection } from './store.js';

	let {
		collection,
		actor,
		search,
		listing
	}: { actor?: string; collection?: Collection; search?: string; listing: Snippet<[Listed]> } =
		$props();
	let tiles = $state.raw<Listed[]>([]);
	let cursor = $state<string>();
	let busy = $state(false);
	let failed = $state(false);
	// The parent keys results by search/collection, so late pages cannot replace another query.
	async function load() {
		if (busy) return;
		busy = true;
		failed = false;
		try {
			const next = await moreTiles({
				sort: collection?.sort ?? 'popular',
				cursor: cursor ?? '',
				search,
				actor,
				category: collection?.category
			});
			const seen = new Set(tiles.map((app) => app.uri));
			tiles = [...tiles, ...next.tiles.filter((app) => !seen.has(app.uri))];
			cursor = next.cursor;
		} catch {
			failed = true;
		} finally {
			busy = false;
		}
	}
	onMount(() => {
		void load();
	});
</script>

{#if collection}<h2 class="mb-4 text-xl font-semibold">{collection.title}</h2>{/if}
<div class="grid gap-x-6 gap-y-4 @min-[590px]:grid-cols-2 @min-[930px]:grid-cols-3">
	{#each tiles as app (app.uri)}{@render listing(app)}{/each}
</div>
{#if failed}
	<p role="alert" class="my-3">Could not load mini-apps.</p>
	<Button onclick={load}>Try again</Button>
{:else if busy}<p role="status" class="my-3">Loading…</p>
{:else if !tiles.length && !cursor}<p>
		{actor
			? 'No published apps listed yet.'
			: search
				? 'No matching mini-apps.'
				: 'No mini-apps here yet.'}
	</p>
{:else if cursor}<Button class="mt-5" variant="secondary" onclick={load}>Show more</Button>{/if}
