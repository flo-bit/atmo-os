<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { SlidersHorizontal, Volume2, VolumeX } from '@sketchyicons/svelte';
	import { menuHeight } from './geometry.js';
	let {
		title,
		layer,
		controls,
		sounds,
		toggleSounds
	}: {
		sounds: boolean;
		toggleSounds: () => void;
		title: string;
		layer: number;
		controls: Snippet<[() => void]>;
	} = $props();
	let clock = $state('');
	let panel: HTMLDivElement;
	onMount(() => {
		const time = new Intl.DateTimeFormat(undefined, {
			hour: '2-digit',
			minute: '2-digit',
			hour12: false
		});
		const update = () => (clock = time.format(new Date()));
		update();
		const timer = setInterval(update, 1000);
		return () => clearInterval(timer);
	});
</script>

<header
	style:height="{menuHeight}px"
	style:z-index={layer + 1}
	class="absolute top-(--safe-top) right-(--safe-right) left-(--safe-left) flex items-center gap-2 bg-zinc-950/30 pr-2 pl-4 text-[13px] backdrop-blur-xl"
>
	<strong class="min-w-0 flex-1 truncate font-semibold">{title}</strong>
	<time class="tabular-nums">{clock}</time>
	<button
		aria-label="System sounds"
		aria-pressed={sounds}
		title={sounds ? 'Mute system sounds' : 'Enable system sounds'}
		onclick={toggleSounds}
		class="grid h-full w-8 cursor-pointer place-items-center rounded-lg hover:bg-white/15"
	>
		<Icon img={sounds ? Volume2 : VolumeX} size={17} />
	</button>
	<button
		aria-label="Control Center"
		popovertarget="controls"
		class="grid h-full w-9 cursor-pointer place-items-center rounded-lg hover:bg-white/15"
	>
		<Icon img={SlidersHorizontal} size={17} />
	</button>
	<div
		id="controls"
		bind:this={panel}
		popover="auto"
		role="group"
		aria-label="Control Center"
		class="fixed inset-auto top-[calc(2.5rem+var(--safe-top))] right-[calc(.5rem+var(--safe-right))] m-0 w-56 rounded-2xl border border-white/15 bg-zinc-950/85 p-2 text-sm text-white shadow-xl backdrop-blur-xl"
	>
		{@render controls(() => panel.hidePopover())}
	</div>
</header>
