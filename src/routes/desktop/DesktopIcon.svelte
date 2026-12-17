<script lang="ts" module>
	import { isCovered, isUnavailable, type LibraryEntry } from '#lib/tile.js';
	export const label = (app?: LibraryEntry) =>
		!app
			? 'App Store'
			: isUnavailable(app)
				? 'Not available'
				: isCovered(app)
					? app.covered.reason
					: (app.shortName ?? app.name);
</script>

<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Ban, EyeOff, ShoppingBag } from '@sketchyicons/svelte';
	import AppIcon from '#lib/components/AppIcon.svelte';
	let {
		app,
		small = false,
		tiny = false
	}: { app?: LibraryEntry; small?: boolean; tiny?: boolean } = $props();
	const size = $derived(tiny ? 'size-5 sm:size-6' : small ? 'size-10' : 'size-15 sm:size-18');
</script>

{#if app && !isUnavailable(app) && !isCovered(app)}
	<AppIcon name={app.name} src={app.icon} class="{size} shadow-md" />
{:else}
	<span
		class={[
			'grid shrink-0 place-items-center rounded-[22%] text-white shadow-md ring-1 ring-white/20 ring-inset',
			size,
			app ? 'bg-base-800' : 'bg-linear-to-b from-accent-400 to-accent-600'
		]}
	>
		<Icon
			img={!app ? ShoppingBag : isUnavailable(app) ? Ban : EyeOff}
			size={tiny ? 13 : small ? 21 : 34}
		/>
	</span>
{/if}
