<script lang="ts">
	import { page } from '$app/state';
	import { tick } from 'svelte';
	import { Button, Icon } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight, Search, Trash2 } from '@sketchyicons/svelte';
	import { isCovered, isUnavailable, type LibraryEntry, type Listed } from '#lib/tile.js';
	import DesktopIcon, { label } from './DesktopIcon.svelte';
	import StoreAction from './StoreAction.svelte';
	import StoreDetail from './StoreDetail.svelte';
	import StoreResults from './StoreResults.svelte';
	import { capitalize, categories, discover, type Collection, type Section } from './store.js';

	let {
		open,
		upload,
		installed,
		storeEntry,
		uninstall,
		apps,
		mobile
	}: {
		mobile: boolean;
		upload: () => void;
		apps: LibraryEntry[];
		open: (app: Listed) => void;
		installed: (app: Listed, source: HTMLElement) => void;
		storeEntry: (event: MouseEvent, app: LibraryEntry) => void;
		uninstall: (app: LibraryEntry) => void;
	} = $props();
	const tabs = ['Discover', 'Categories', 'Installed', 'My Apps'];
	let tab = $state('Discover');
	let query = $state('');
	let search = $state('');
	let collection = $state<Collection>();
	let selected = $state<Listed>();
	let origin: HTMLElement | null;
	let backButton = $state<HTMLButtonElement>();
	let home = $state.raw(discover());
	let groups = $state.raw<ReturnType<typeof categories>>();
	let artworkFailed = $state(false);
	let results = $derived(!!query.trim() || !!collection);
	const pane = 'min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 @min-[520px]:p-5';

	$effect(() => {
		const value = query.trim();
		if (!value) {
			search = '';
			return;
		}
		const timer = setTimeout(() => (search = value), 250);
		return () => clearTimeout(timer);
	});
	function change(next: string) {
		tab = next;
		if (tab === 'Categories') groups ??= categories();
	}
	function details(app: Listed) {
		origin = document.activeElement as HTMLElement | null;
		selected = app;
		void tick().then(() => backButton?.focus({ preventScroll: true }));
	}
	function back() {
		if (selected) {
			selected = undefined;
			void tick().then(() => origin?.focus({ preventScroll: true }));
		} else if (query) query = '';
		else collection = undefined;
	}
</script>

{#snippet action(app: Listed, detail = false, loaded = false)}
	<StoreAction
		{app}
		{uninstall}
		{open}
		{installed}
		{detail}
		loaded={loaded || apps.some((entry) => entry.uri === app.uri)}
	/>
{/snippet}

{#snippet listing(app: Listed)}
	<div class="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1">
		<button
			class="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl text-left hover:opacity-75"
			aria-label="View {label(app)}"
			onclick={() => details(app)}
		>
			<DesktopIcon {app} small />
			<span class="min-w-0">
				<span class="block truncate text-sm font-medium">{label(app)}</span>
				<span class="line-clamp-2 text-xs leading-4 wrap-anywhere text-base-600 dark:text-base-400">
					{isCovered(app)
						? 'View warning'
						: app.description || (app.author.handle ? `@${app.author.handle}` : app.did)}
				</span>
			</span>
		</button>
		{#if !isCovered(app)}{@render action(app)}{/if}
	</div>
{/snippet}

{#snippet shelf(section: Section)}
	<section>
		<button
			class="mb-3 flex cursor-pointer items-center gap-1 text-lg font-semibold hover:text-accent-600"
			onclick={() => (collection = section)}
		>
			{section.title}<Icon img={ChevronRight} size={16} />
		</button>
		<div
			class="shelf grid snap-x grid-flow-col gap-x-6 gap-y-4 overflow-x-auto pb-2"
			class:rows={section.tiles.length > 2}
		>
			{#each section.tiles.slice(0, 12) as app (app.uri)}<div class="snap-start">
					{@render listing(app)}
				</div>{/each}
		</div>
	</section>
{/snippet}

<div class="@container flex h-full flex-col text-sm">
	<div
		class="flex shrink-0 flex-col-reverse gap-3 border-b border-base-200 px-4 py-3 @min-[540px]:flex-row @min-[540px]:items-center @min-[540px]:justify-between dark:border-base-800"
	>
		{#if selected || results}
			<button
				bind:this={backButton}
				class="flex min-h-8 cursor-pointer items-center gap-1 self-start rounded-lg pr-3 font-medium hover:text-accent-600"
				onclick={back}
			>
				<Icon img={ChevronLeft} size={16} /> Back
			</button>
		{:else}
			<nav
				aria-label="App Store"
				class="flex overflow-x-auto rounded-xl bg-base-200/60 p-0.5 dark:bg-base-800"
			>
				{#each tabs as item (item)}
					<button
						aria-pressed={tab === item}
						class="min-h-8 flex-1 cursor-pointer rounded-[10px] px-2 text-[13px] font-medium whitespace-nowrap transition-colors aria-pressed:bg-white aria-pressed:shadow-sm dark:aria-pressed:bg-base-700"
						onclick={() => change(item)}
					>
						{item}
					</button>
				{/each}
			</nav>
		{/if}
		<label
			class="flex min-h-9 min-w-0 items-center gap-2 rounded-xl bg-base-200/60 px-3 text-base-500 focus-within:ring-2 focus-within:ring-accent-500 @min-[540px]:w-52 dark:bg-base-800"
			class:mr-11={mobile}
		>
			<Icon img={Search} size={16} />
			<input
				type="search"
				aria-label="Search mini-apps"
				maxlength="100"
				placeholder="Search"
				bind:value={query}
				oninput={() => {
					selected = undefined;
					collection = undefined;
				}}
				class="min-w-0 flex-1 text-base text-base-950 outline-none @min-[540px]:text-sm dark:text-base-50"
			/>
		</label>
	</div>
	<!-- Keep the actual list mounted behind details, including horizontal scroll positions. -->
	<div class={pane} hidden={!!selected || results}>
		{#key tab}
			<div class="enter space-y-5">
				{#if tab === 'My Apps' || tab === 'Discover'}
					<div class="flex items-center justify-between gap-3">
						<h2 class="text-xl font-semibold">{tab}</h2>
						<Button size="sm" variant="secondary" onclick={upload}>Upload app</Button>
					</div>
				{/if}
				{#if tab === 'Discover'}
					{#await home}
						<p role="status">Loading…</p>
					{:then data}
						{@const app = data.featured}
						{#if app}
							<div
								class="relative flex flex-col overflow-hidden rounded-2xl bg-base-100 @min-[480px]:flex-row dark:bg-base-900"
							>
								<button
									class="group grid aspect-video w-full cursor-pointer place-items-center overflow-hidden bg-base-200 @min-[480px]:aspect-auto @min-[480px]:h-44 @min-[480px]:w-[52%] @min-[900px]:h-60 dark:bg-base-800"
									aria-label="View {app.name}"
									onclick={() => details(app)}
								>
									{#if app.screenshot && !artworkFailed}
										<img
											alt=""
											src={app.screenshot}
											class="size-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
											onerror={() => (artworkFailed = true)}
										/>
									{:else}<DesktopIcon {app} />{/if}
								</button>
								<div
									class="flex min-w-0 flex-1 items-center justify-between gap-3 p-4 @min-[480px]:flex-col @min-[480px]:items-start @min-[480px]:justify-center"
								>
									<button
										class="flex min-w-0 cursor-pointer items-center gap-3 text-left @min-[480px]:block"
										onclick={() => details(app)}
									>
										<span class="@min-[480px]:hidden"><DesktopIcon {app} small /></span>
										<span class="min-w-0">
											<span
												class="line-clamp-2 text-lg leading-tight font-semibold wrap-anywhere @min-[480px]:text-xl"
											>
												{app.name}
											</span>
											{#if app.description}<span
													class="mt-1 hidden text-[13px] leading-4 wrap-anywhere text-base-600 @min-[480px]:line-clamp-3 dark:text-base-400"
												>
													{app.description}
												</span>{/if}
										</span>
									</button>
									{@render action(app)}
								</div>
							</div>
						{/if}
						{#each data.sections as section (section)}{@render shelf(section)}{:else}<p>
								No mini-apps available.
							</p>{/each}
					{:catch}
						<p role="alert">Could not load mini-apps.</p>
						<Button onclick={() => (home = discover())}>Try again</Button>
					{/await}
				{:else if tab === 'Categories'}
					{#await groups}
						<p role="status">Loading…</p>
					{:then names}
						<div class="grid gap-2 @min-[480px]:grid-cols-2">
							{#each names ?? [] as category (category)}
								<button
									class="flex min-h-12 cursor-pointer items-center justify-between rounded-xl bg-base-100 px-4 text-left font-medium hover:bg-base-200 dark:bg-base-900 dark:hover:bg-base-800"
									onclick={() =>
										(collection = { title: capitalize(category), category, sort: 'popular' })}
								>
									{capitalize(category)}<Icon img={ChevronRight} size={16} />
								</button>
							{:else}<p>No categories yet.</p>{/each}
						</div>
					{:catch}<Button onclick={() => (groups = categories())}>Try again</Button>{/await}
				{:else if tab === 'My Apps' && page.data.viewer}
					<StoreResults actor={page.data.viewer.did} {listing} />
				{:else}
					<div class="grid gap-x-6 gap-y-4 @min-[590px]:grid-cols-2 @min-[930px]:grid-cols-3">
						{#each apps as app (app.uri)}
							<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1">
								{#if isUnavailable(app)}
									<button
										class="flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl text-left hover:opacity-75"
										aria-haspopup="dialog"
										aria-label={label(app)}
										title={`Uninstall ${app.uri}`}
										aria-keyshortcuts="Delete"
										onpointerdown={(event) => storeEntry(event, app)}
										onclick={(event) => storeEntry(event, app)}
										onkeydown={(event) => {
											if (event.key === 'Delete') uninstall(app);
										}}
										oncontextmenu={(event) => {
											event.preventDefault();
											uninstall(app);
										}}
									>
										<DesktopIcon {app} small />
										<span class="min-w-0">
											<span class="block font-medium">{label(app)}</span><span
												class="block truncate text-xs text-base-600 dark:text-base-400"
											>
												{app.uri}
											</span>
										</span>
									</button>
								{:else}{@render listing(app)}{/if}
								<button
									class="grid size-10 cursor-pointer place-items-center rounded-full text-base-500 hover:bg-base-100 dark:hover:bg-base-800"
									title={isUnavailable(app) ? `Uninstall ${app.uri}` : 'Uninstall'}
									aria-label="Uninstall {label(app)}"
									onclick={() => uninstall(app)}
								>
									<Icon img={Trash2} size={17} />
								</button>
							</div>
						{:else}<p>Nothing installed yet.</p>{/each}
					</div>
				{/if}
			</div>
		{/key}
	</div>
	{#if results}
		<div class={pane} hidden={!!selected}>
			{#if query.trim() !== search}<p role="status">Searching…</p>
			{:else}
				{#key search || collection}<StoreResults
						{collection}
						search={search || undefined}
						{listing}
					/>{/key}
			{/if}
		</div>
	{/if}
	{#if selected}
		<div class="{pane} enter"><StoreDetail app={selected} {action} /></div>
	{/if}
</div>

<style>
	.shelf {
		grid-auto-columns: min(100%, max(17rem, 50% - 0.75rem));
		scrollbar-width: thin;
	}
	.shelf.rows {
		grid-template-rows: repeat(2, auto);
	}
	@container (max-width: 479px) {
		.shelf {
			grid-auto-columns: max(15rem, 100% - 3.75rem);
		}
	}
	@container (min-width: 930px) {
		.shelf {
			grid-auto-columns: calc((100% - 3rem) / 3);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.enter {
			animation: enter 150ms ease-out;
		}
		@keyframes enter {
			from {
				opacity: 0;
				transform: translateY(4px);
			}
		}
	}
</style>
