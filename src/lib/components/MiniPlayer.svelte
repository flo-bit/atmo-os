<script lang="ts" module>
	import { createTileHost } from '@atmo-dev/kit/tiles';
	import { LOAD_DOMAIN } from '../site.js';
	import { tileFetch } from '../tile-fetch.js';
	const host = createTileHost({ loadDomain: LOAD_DOMAIN, maxRunning: 3, tileFetch });
</script>

<script lang="ts">
	import { TilePlayer, parseTilePointer } from '@atmo-dev/kit/tiles';
	import type { detail } from '../catalog.js';
	let { data, surface }: { data: Awaited<ReturnType<typeof detail>>; surface: boolean } = $props();
	let tile = $derived(data.tile);
	let pointer = $derived(parseTilePointer({ uri: tile.uri, cid: tile.cid }));
</script>

{#if pointer?.cid}
	<TilePlayer
		{pointer}
		{host}
		pin
		title={tile.name}
		image={tile.screenshot ?? tile.icon}
		author={data.author}
		allowFullscreen={false}
		{surface}
	/>
{:else}<p role="alert">This mini-app isn’t available.</p>{/if}
