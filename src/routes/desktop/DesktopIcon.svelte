<script lang="ts" module>
	import { isCovered, isUnavailable, type LibraryEntry } from '#lib/tile.js';
	const titles = { account: 'Account', settings: 'Settings', about: 'About', store: 'App Store' };
	export type Builtin = keyof typeof titles;
	export function label(app?: LibraryEntry, id = 'store') {
		if (!app) return titles[id as Builtin];
		if (isUnavailable(app)) return 'Not available';
		return isCovered(app) ? app.covered.reason : (app.shortName ?? app.name);
	}
</script>

<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Ban, EyeOff, ShoppingBag, UserRound, Settings } from '@sketchyicons/svelte';
	import AppIcon from '#lib/components/AppIcon.svelte';
	let {
		app,
		id,
		small = false,
		tiny = false
	}: { id?: string; app?: LibraryEntry; small?: boolean; tiny?: boolean } = $props();
	const size = $derived(tiny ? 'size-5 sm:size-6' : small ? 'size-10' : 'size-15 sm:size-18');
</script>

{#if id === 'about'}
	<img src="/favicon.svg" alt="" class={size} />
{:else if app && !isUnavailable(app) && !isCovered(app)}
	<AppIcon name={app.name} src={app.icon} class="{size} shadow-md" />
{:else}
	<span
		class={[
			'grid shrink-0 place-items-center rounded-[22%] text-white shadow-md ring-1 ring-white/20 ring-inset',
			size,
			id === 'settings'
				? 'bg-linear-to-b from-zinc-500 to-zinc-800'
				: id === 'account'
					? 'bg-linear-to-b from-zinc-400 to-zinc-600'
					: app
						? 'bg-base-800'
						: 'bg-linear-to-b from-accent-400 to-accent-600'
		]}
	>
		<Icon
			img={id === 'settings'
				? Settings
				: id === 'account'
					? UserRound
					: !app
						? ShoppingBag
						: isUnavailable(app)
							? Ban
							: EyeOff}
			size={tiny ? 13 : small ? 21 : 34}
		/>
	</span>
{/if}
