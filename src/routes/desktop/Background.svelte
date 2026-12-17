<script lang="ts">
	import { Button, Icon, Input, Modal } from '@atmo-dev/kit';
	import { Check, FolderPlus, Image } from '@sketchyicons/svelte';
	import { clamp, type Point } from './geometry.js';

	let {
		wallpaper,
		choose,
		create,
		mobile,
		editing
	}: {
		wallpaper?: string;
		choose: (value: string) => void;
		create: (name: string, point: Point) => void;
		mobile: boolean;
		editing: boolean;
	} = $props();
	const names = ['Blue Hour', 'Sunset', 'Twilight', 'Petal', 'Orbit', 'Dunes', 'Graphite'];
	let current = $derived(wallpaper && names.includes(wallpaper) ? wallpaper : names[0]);
	let menu: HTMLDivElement;
	let first: HTMLButtonElement;
	let last: HTMLButtonElement;
	let point: Point;
	let picking = $state(false);
	let naming = $state(false);
	let name = $state('');

	export function pick() {
		picking = true;
	}
	export function show(x: number, y: number) {
		point = { x, y };
		menu.showPopover();
		menu.style.left = `${clamp(x, innerWidth - menu.offsetWidth - 8, 8)}px`;
		menu.style.top = `${clamp(y, innerHeight - menu.offsetHeight - 8, 8)}px`;
		first.focus({ preventScroll: true });
	}
	// On macOS contextmenu can precede pointerup. Auto popovers can treat that
	// release as an outside click, so dismiss only on a new press outside.
	function dismiss() {
		if (menu?.matches(':popover-open')) menu.hidePopover();
	}
	function navigate(event: KeyboardEvent) {
		if (event.key === 'Tab') return menu.hidePopover();
		if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
		event.preventDefault();
		if (event.key === 'Home' || (event.key !== 'End' && event.target === last)) first.focus();
		else last.focus();
	}
</script>

<svelte:window
	onresize={dismiss}
	onblur={dismiss}
	onpointerdown={(event) => {
		if (!event.composedPath().includes(menu)) dismiss();
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape') dismiss();
	}}
/>
<div class="fixed inset-0 -z-10" data-wallpaper={current} aria-hidden="true"></div>
{#if !mobile}
	<button
		class="sr-only fixed top-3 left-4 z-50 rounded-lg bg-base-950 px-3 py-2 text-sm text-white focus:not-sr-only"
		aria-haspopup="menu"
		onclick={() => show(innerWidth / 2, innerHeight / 2)}
		oncontextmenu={(event) => {
			event.preventDefault();
			show(innerWidth / 2, innerHeight / 2);
		}}
	>
		Desktop menu
	</button>
{/if}
<div
	bind:this={menu}
	popover="manual"
	role="menu"
	tabindex="-1"
	aria-label="Desktop"
	onkeydown={navigate}
	class="fixed inset-auto m-0 w-52 rounded-xl border border-base-200 bg-base-50 p-1 text-sm text-base-950 shadow-xl dark:border-base-700 dark:bg-base-900 dark:text-base-50"
>
	<button
		bind:this={first}
		role="menuitem"
		tabindex="-1"
		onclick={() => {
			menu.hidePopover();
			name = '';
			naming = true;
		}}
	>
		<Icon img={FolderPlus} size={17} />New Folder
	</button>
	<button
		bind:this={last}
		role="menuitem"
		tabindex="-1"
		onclick={() => {
			menu.hidePopover();
			pick();
		}}
	>
		<Icon img={Image} size={17} />Change Wallpaper
	</button>
</div>
{#if mobile && editing}
	<button
		class="absolute right-4 bottom-20 z-10 min-h-11 cursor-pointer rounded-full px-3 text-sm font-medium hover:bg-white/10"
		onclick={pick}
	>
		Wallpaper
	</button>
{/if}
{#if naming}
	<Modal title="New Folder" bind:open={naming} class="max-w-sm">
		<form
			class="space-y-4 text-right"
			onsubmit={(event) => {
				event.preventDefault();
				if (name.trim()) {
					create(name.trim(), point);
					naming = false;
				}
			}}
		>
			<Input
				data-autofocus
				aria-label="Folder name"
				placeholder="Folder name"
				maxlength={40}
				bind:value={name}
			/>
			<Button type="submit" disabled={!name.trim()}>Create</Button>
		</form>
	</Modal>
{/if}
{#if picking}
	<Modal title="Wallpaper" bind:open={picking} class="max-w-md">
		<div class="grid grid-cols-2 gap-3">
			{#each names as option (option)}
				<button
					class="relative aspect-video cursor-pointer rounded-xl ring-accent-500 ring-offset-2 ring-offset-base-50 first:col-span-2 first:aspect-[4/1] aria-pressed:ring-2 dark:ring-offset-base-925"
					data-wallpaper={option}
					aria-label={option}
					aria-pressed={option === current}
					onclick={() => choose(option)}
				>
					{#if option === current}<span
							class="absolute right-2 bottom-2 grid size-6 place-items-center rounded-full bg-white text-black shadow"
						>
							<Icon img={Check} size={16} />
						</span>{/if}
				</button>
			{/each}
		</div>
	</Modal>
{/if}

<style>
	[role='menuitem'] {
		display: flex;
		align-items: center;
		gap: 0.625rem;
		width: 100%;
		padding: 0.625rem 0.75rem;
		border-radius: 0.5rem;
		cursor: pointer;
	}
	[role='menuitem']:hover,
	[role='menuitem']:focus-visible {
		background: color-mix(in srgb, currentColor 10%, transparent);
		outline: none;
	}
	[data-wallpaper='Sunset'] {
		background:
			radial-gradient(ellipse 110% 88% at 90% 145%, #18181b 69%, transparent 69.3%),
			radial-gradient(ellipse 100% 80% at 0% 130%, #27272a 70%, transparent 70.3%),
			radial-gradient(ellipse 75% 65% at 74% 101%, #ffad69 2%, #ea6a29 34%, transparent 75%),
			linear-gradient(150deg, #18181b, #3f3f46 55%, #a34a24);
	}
	[data-wallpaper='Twilight'] {
		background:
			radial-gradient(ellipse 90% 66% at 15% 120%, #101630 70%, transparent 70.3%),
			radial-gradient(ellipse 105% 90% at 100% 125%, #242961 68%, transparent 68.3%),
			linear-gradient(175deg, #0b102b, #384fa2 55%, #c090db 80%);
	}
	[data-wallpaper='Petal'] {
		background:
			radial-gradient(ellipse 60% 85% at 98% 20%, #c35179, transparent 74%),
			radial-gradient(ellipse 80% 75% at 15% 95%, #a14ca4, transparent 75%),
			linear-gradient(125deg, #2c1336, #541644 65%, #260f31);
	}
	[data-wallpaper='Orbit'] {
		background:
			radial-gradient(
				circle at 68% 69%,
				#060819 8%,
				#191339 25%,
				#8564e5 27%,
				#44288b 28%,
				transparent 45%
			),
			linear-gradient(120deg, #090818, #25194c);
	}
	[data-wallpaper='Dunes'] {
		background:
			radial-gradient(ellipse 110% 85% at 0% 135%, #392033 66%, transparent 66.4%),
			radial-gradient(ellipse 105% 100% at 100% 135%, #783849 70%, transparent 70.4%),
			linear-gradient(152deg, #532c40, #b96c45 65%, #f0ab69);
	}
	[data-wallpaper='Graphite'] {
		background: linear-gradient(
			128deg,
			#101014 12%,
			#3f3f46 42%,
			#1b1b20 42.2%,
			#35353d 72%,
			#151518 72.2%
		);
	}
</style>
