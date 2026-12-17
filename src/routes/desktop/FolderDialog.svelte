<script lang="ts">
	import { untrack } from 'svelte';
	import { Icon, Modal } from '@atmo-dev/kit';
	import { Minus } from '@sketchyicons/svelte';
	import { isUnavailable, type LibraryEntry } from '#lib/tile.js';
	import DesktopIcon, { label } from './DesktopIcon.svelte';
	import type { Folder } from './folders.js';

	let {
		folder,
		members,
		save,
		close,
		uninstall,
		activate,
		start,
		context,
		editing
	}: {
		folder: Folder;
		members: LibraryEntry[];
		save: (folder: Folder) => void;
		close: () => void;
		uninstall: (app: LibraryEntry) => void;
		activate: (event: MouseEvent, app: LibraryEntry) => void;
		start: (event: PointerEvent, app: LibraryEntry) => void;
		context: (event: MouseEvent | KeyboardEvent, app: LibraryEntry) => void;
		editing: boolean;
	} = $props();
	let name = $state(untrack(() => folder.name));
	function rename() {
		name = name.trim() || folder.name;
		if (name !== folder.name) save({ ...folder, name });
	}
</script>

<Modal
	bind:open={() => true, (value) => !value && close()}
	title={folder.name}
	class="max-w-md [&_h2]:sr-only [&>header]:mb-0"
>
	<div class="absolute top-5 right-16 left-5 flex items-center gap-1 sm:top-6 sm:left-6">
		<input
			aria-label="Folder name"
			maxlength={40}
			class="min-w-0 flex-1 rounded-lg bg-transparent px-1 text-xl font-medium focus:outline-accent-500"
			bind:value={name}
			onfocus={(e) => e.currentTarget.select()}
			onblur={rename}
			onkeydown={(e) => {
				if (e.key === 'Escape') {
					e.stopPropagation();
					name = folder.name;
				}
				if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
			}}
		/>
	</div>
	{#if members.length}
		<div class="mt-4 grid max-h-[50dvh] grid-cols-3 gap-1 overflow-y-auto sm:grid-cols-4">
			{#each members as app, i (app.uri)}
				<div class="relative min-w-0">
					<button
						class="flex h-full w-full cursor-pointer flex-col items-center gap-2 rounded-xl p-2 text-xs font-medium select-none hover:bg-base-100 dark:hover:bg-base-800"
						style:touch-action={editing ? 'none' : 'pan-y pinch-zoom'}
						aria-haspopup={isUnavailable(app) ? 'dialog' : undefined}
						title={isUnavailable(app) ? `Uninstall ${app.uri}` : undefined}
						ondragstart={(e) => e.preventDefault()}
						onpointerdown={(e) => start(e, app)}
						oncontextmenu={(e) => context(e, app)}
						aria-keyshortcuts="F2 Delete"
						onkeydown={(e) => {
							if (e.key === 'F2') context(e, app);
							if (e.key === 'Delete') uninstall(app);
						}}
						onclick={(e) => activate(e, app)}
					>
						<span class:wiggle={editing} style:animation-delay="-{i * 47}ms">
							<DesktopIcon {app} small />
						</span><span class="line-clamp-2 w-full wrap-anywhere">
							{label(app)}
						</span>
					</button>
					{#if editing}<button
							class="absolute top-0 left-0 grid size-8 cursor-pointer place-items-center"
							aria-label="Uninstall {label(app)}"
							onclick={() => uninstall(app)}
						>
							<span
								class="grid size-5 place-items-center rounded-full bg-base-200 text-base-950 shadow"
							>
								<Icon img={Minus} size={15} />
							</span>
						</button>{/if}
				</div>
			{/each}
		</div>
	{:else}<p class="mt-5 text-sm text-base-500">Empty folder</p>{/if}
</Modal>

<style>
	@media (prefers-reduced-motion: no-preference) {
		.wiggle {
			animation: wiggle 160ms ease-in-out infinite alternate;
		}
	}
	@keyframes wiggle {
		from {
			transform: rotate(-1.3deg);
		}
		to {
			transform: rotate(1.3deg);
		}
	}
</style>
