<script lang="ts">
	import { getDetailFor } from './store.js';
	import { Button } from '@atmo-dev/kit';
	import MiniPlayer from '#lib/components/MiniPlayer.svelte';
	import type { Listed, Sizing } from '#lib/tile.js';

	let { app, visible, onsize }: { app: Listed; visible: boolean; onsize: (size?: Sizing) => void } =
		$props();
	const detailFor = getDetailFor();
	let revealed = $state(false);

	// Use the mini's own page load for moderation, author and playback pins, not the list card.
	async function detail() {
		let sizing: Sizing | undefined;
		try {
			const data = await detailFor(app);
			if (!data.warning) sizing = data.tile.sizing ?? {};
			return data;
		} finally {
			// Also reveal a warning or failed load, without disclosing covered sizing.
			onsize(sizing);
		}
	}
	let loaded = $state.raw(detail());
</script>

{#await loaded}
	<div class="grid h-full place-items-center text-sm text-base-500" role="status">Loading…</div>
{:then data}
	{#if data.warning && !revealed}
		<div class="tile-notice space-y-4 p-5 pt-16">
			<p>{data.warning}</p>
			{#if !data.locked}<Button
					onclick={() => {
						onsize(data.tile.sizing);
						revealed = true;
					}}
				>
					Show
				</Button>{/if}
		</div>
	{:else}
		<MiniPlayer {data} surface={visible} />
	{/if}
{:catch}
	<div class="tile-notice space-y-4 p-5 pt-16">
		<p role="alert">This mini-app isn’t available right now.</p>
		<Button onclick={() => (loaded = detail())}>Try again</Button>
	</div>
{/await}
