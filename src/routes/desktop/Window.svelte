<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { Maximize2, Minimize2, Minus, X } from '@sketchyicons/svelte';
	import type { Sizing } from '#lib/tile.js';
	import { bar, clamp, dock, fit, menuHeight, type Point, type Size } from './geometry.js';

	let {
		title,
		width,
		height,
		tile,
		active,
		mobile,
		visible,
		layer,
		offset,
		sizing,
		raise,
		close,
		minimize,
		children
	}: {
		title: string;
		width: number;
		height: number;
		tile: boolean;
		active: boolean;
		mobile: boolean;
		visible: boolean;
		layer: number;
		offset: number;
		sizing?: Sizing;
		raise: () => void;
		close: () => void;
		minimize: () => void;
		children: Snippet;
	} = $props();
	let panel: HTMLElement;
	let room = $derived({ width, height: height - dock - menuHeight });
	let maximized = $state(false);
	let position = $state<Point>();
	let requested = $state<Size>();
	let size = $derived(maximized ? room : fit(room, sizing, requested));
	let left = $derived(
		clamp(position?.x ?? (room.width - size.width) / 2 + offset, room.width - size.width)
	);
	let top = $derived(
		clamp(position?.y ?? (room.height - size.height) / 2 + offset, room.height - size.height)
	);
	let drag: { id: number; start: Point; resize: boolean; size: Size; origin: Point } | undefined;
	let swipe: Touch | undefined;

	$effect(() => {
		if (visible && untrack(() => active)) panel.focus({ preventScroll: true });
	});
	function start(event: PointerEvent & { currentTarget: HTMLElement }, resize = false) {
		if (mobile || maximized || event.button !== 0 || !event.isPrimary) return;
		event.currentTarget.setPointerCapture(event.pointerId);
		drag = {
			id: event.pointerId,
			start: { x: event.clientX, y: event.clientY },
			resize,
			size,
			origin: { x: left, y: top }
		};
	}
	function move(event: PointerEvent) {
		if (!drag || drag.id !== event.pointerId) return;
		const dx = event.clientX - drag.start.x,
			dy = event.clientY - drag.start.y;
		if (drag.resize) {
			position = drag.origin;
			const ratio = sizing?.width && sizing.height ? sizing.width / sizing.height : undefined;
			const delta = ratio && Math.abs(dy) > Math.abs(dx) ? dy * ratio : dx;
			requested = {
				width: Math.min(
					drag.size.width + delta,
					width - position.x,
					ratio ? (room.height - position.y - bar) * ratio : Infinity
				),
				height: Math.min(drag.size.height + dy, room.height - position.y) - bar
			};
		} else position = { x: drag.origin.x + dx, y: drag.origin.y + dy };
	}
	function toggle() {
		maximized = !maximized;
	}
	// Never intercept browser Back or events inside the sandboxed app.
	function beginSwipe(event: TouchEvent) {
		const touch = event.touches[0];
		swipe =
			mobile && event.touches.length === 1 && touch.clientX > innerWidth - 32 ? touch : undefined;
	}
	function endSwipe(event: TouchEvent) {
		const end = event.changedTouches[0];
		if (
			swipe &&
			swipe.identifier === end.identifier &&
			swipe.clientX - end.clientX > 80 &&
			Math.abs(swipe.clientY - end.clientY) < 48
		)
			close();
		swipe = undefined;
	}
</script>

<section
	bind:this={panel}
	tabindex="-1"
	aria-label={title}
	onpointerdowncapture={raise}
	onfocusin={raise}
	onpointermove={move}
	onlostpointercapture={() => (drag = undefined)}
	ontouchstart={beginSwipe}
	ontouchend={endSwipe}
	ontouchcancel={() => (swipe = undefined)}
	class="panel absolute flex flex-col overflow-hidden bg-base-50 text-base-950 outline-none dark:bg-base-925 dark:text-base-50"
	class:active
	class:mobile
	class:safe-content={mobile && !tile}
	class:maximized
	class:minimized={!visible}
	inert={!visible}
	style:z-index={layer}
	style:left={mobile ? '0' : `calc(var(--safe-left) + ${left}px)`}
	style:top={mobile ? '0' : `calc(var(--safe-top) + ${menuHeight + top}px)`}
	style:width={mobile ? '100%' : `${size.width}px`}
	style:height={mobile ? '100%' : `${size.height}px`}
>
	{#if mobile}
		<button
			class="dismiss absolute z-10 grid size-10 place-items-center rounded-full bg-base-950/75 text-white shadow-md backdrop-blur-md"
			aria-label="Close {title}"
			onclick={close}
		>
			<Icon img={X} size={20} />
		</button>
	{:else}
		<header
			class="relative flex shrink-0 items-center bg-base-100 px-2 shadow-xs dark:bg-base-900"
			style:height="{bar}px"
		>
			<div class="lights absolute z-10 flex">
				<button aria-label="Close {title}" onclick={close}>
					<span class="bg-[#ff605c]"><Icon img={X} size={10} /></span>
				</button>
				<button aria-label="Minimize {title}" onclick={minimize}>
					<span class="bg-[#ffbd44]"><Icon img={Minus} size={10} /></span>
				</button>
				<button aria-label="{maximized ? 'Restore' : 'Maximize'} {title}" onclick={toggle}>
					<span class="bg-[#28c840]">
						<Icon img={maximized ? Minimize2 : Maximize2} size={9} />
					</span>
				</button>
			</div>
			<div
				role="presentation"
				class="flex h-full w-full min-w-0 cursor-grab touch-none items-center justify-center px-16 text-[13px] font-medium select-none active:cursor-grabbing"
				onpointerdown={(e) => start(e)}
				ondblclick={toggle}
			>
				<span class="truncate">{title}</span>
			</div>
		</header>
	{/if}
	<div class="min-h-0 flex-1 overflow-auto overscroll-contain">{@render children()}</div>
	{#if !mobile && !maximized}
		<div
			role="presentation"
			class="grip absolute right-0 bottom-0 z-10 size-5 cursor-nwse-resize touch-none"
			onpointerdown={(e) => start(e, true)}
		></div>
	{/if}
</section>

<style>
	.panel {
		transform-origin: bottom center;
		transition:
			transform 160ms ease,
			opacity 140ms,
			display 160ms allow-discrete;
	}
	@starting-style {
		.panel {
			opacity: 0;
			transform: translateY(12px) scale(0.96);
		}
	}
	.minimized {
		display: none;
		opacity: 0;
		transform: translateY(24px) scale(0.9);
		pointer-events: none;
	}
	.panel:not(.mobile) {
		border-radius: 14px;
		box-shadow: 0 10px 32px #18181b40;
	}
	.panel.active:not(.mobile) {
		box-shadow: 0 16px 54px #09090b52;
	}
	.panel.maximized {
		border-radius: 0;
	}
	.lights button {
		width: 21px;
		height: 30px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.lights span {
		display: grid;
		place-items: center;
		width: 13px;
		height: 13px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px #0001;
		color: transparent;
	}
	.lights:hover span,
	.lights:focus-within span {
		color: #000b;
	}
	.grip::after {
		content: '';
		position: absolute;
		inset: 4px;
		border: solid #9999;
		border-width: 0 2px 2px 0;
		border-radius: 0 0 10px;
	}
	.mobile :global(.tile-notice) {
		margin: var(--safe-area);
	}
	.dismiss {
		right: calc(10px + var(--safe-right));
		top: calc(10px + var(--safe-top));
	}
</style>
