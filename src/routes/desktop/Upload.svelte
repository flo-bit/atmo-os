<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, Input } from '@atmo-dev/kit';
	import Preview from '#lib/components/Preview.svelte';
	import { fromInput, type Source } from '#lib/publish/folder.js';
	import { selectFiles } from '#lib/publish/files.js';
	import { parseManifest, MANIFEST_NAMES, type Prefill } from '#lib/publish/manifest.js';
	import { uploadAll, sendToAccount } from '#lib/publish/upload.js';
	import { buildManifest, PublishError, type BlobRef, type Resource } from '#lib/publish/record.js';
	import { publishTile } from '#lib/apps.remote.js';
	import { bytesLabel } from '#lib/tile.js';
	let {
		did,
		dropped,
		busy = $bindable(false)
	}: { did: string; dropped?: Promise<Source[]>; busy: boolean } = $props();
	let folder = $state<HTMLInputElement>(),
		files = $state<HTMLInputElement>();
	let sources = $state.raw<Source[]>([]);
	let selected = $derived(selectFiles(sources));
	let entries = $derived(
		selected.files.map((file) => ({
			...file,
			read: sources.find((s) => s.path === file.path)!.read
		}))
	);
	let meta = $state.raw<Prefill>({});
	let name = $state('');
	let description = $state('');
	let problem = $state('');
	let reading = $state(false);
	let progress = $state(0);
	let confirmed = $state(false);
	let published = $state('');
	const images = $derived(
		entries.filter((file) => /^image\/(png|jpeg|webp|gif)$/.test(file.contentType))
	);
	let icon = $state('');
	let cover = $state('');
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- upload retry bookkeeping only
	const done = new Map<string, BlobRef>();
	async function take(input: Promise<Source[]>) {
		reading = true;
		problem = '';
		sources = [];
		done.clear();
		confirmed = false;
		try {
			const raw = await input;
			const choice = selectFiles(raw);
			if (choice.problems.length) throw Error(choice.problems[0]);
			if (new Set(raw.map((f) => f.path)).size !== raw.length)
				throw Error('Choose a folder with unique file paths.');
			const manifest = MANIFEST_NAMES.map((path) => raw.find((f) => f.path === path)).find(Boolean);
			if (manifest && manifest.size >= 1000000) throw Error('Use a manifest smaller than 1 MB.');
			meta = parseManifest(
				manifest
					? new TextDecoder('utf-8', { fatal: true }).decode(await manifest.read())
					: undefined,
				new Set(choice.files.map((f) => f.resource))
			);
			if (meta.protocols?.atproto) throw Error('Connected apps are not supported.');
			name = meta.name ?? '';
			description = meta.description ?? '';
			sources = raw;
			icon = meta.icons?.[0]?.src ?? '';
			cover = meta.screenshots?.[0]?.src ?? '';
		} catch (cause) {
			problem = cause instanceof Error ? cause.message : 'Could not read the folder.';
		} finally {
			reading = false;
		}
	}
	onMount(() => {
		if (dropped) void take(dropped);
	});
	function pick(event: Event & { currentTarget: HTMLInputElement }) {
		const target = event.currentTarget;
		if (target.files?.length) void take(fromInput(target.files));
		target.value = '';
	}
	async function publish() {
		if (!confirmed || busy || reading || !name.trim() || !sources.length || published) return;
		busy = true;
		problem = '';
		try {
			// Run the same validation as the server before sending any bytes. Only
			// verified PDS blob references replace these size-only stand-ins below.
			const resources: Record<string, Resource> = {};
			for (const entry of entries)
				resources[entry.resource] = {
					src: {
						$type: 'blob',
						mimeType: 'application/octet-stream',
						size: entry.size,
						ref: { $link: `bafkrei${'a'.repeat(52)}` }
					},
					'content-type': entry.contentType
				};
			const icons = icon === meta.icons?.[0]?.src ? meta.icons : icon ? [{ src: icon }] : undefined;
			const screenshots =
				cover === meta.screenshots?.[0]?.src
					? meta.screenshots
					: cover
						? [{ src: cover }]
						: undefined;
			const manifest = buildManifest({ ...meta, name, description, icons, screenshots, resources });
			await uploadAll(entries, done, {
				send: (bytes) => sendToAccount(bytes, did),
				onprogress: (p) => (progress = p.files)
			});
			for (const [path, file] of Object.entries(manifest.resources)) {
				const blob = done.get(path);
				if (!blob) throw new PublishError(`Missing upload: ${path}`);
				file.src = blob;
			}
			published = await publishTile({ did, manifest });
		} catch (cause) {
			problem =
				cause instanceof PublishError
					? cause.message
					: ((cause as { body?: { message?: string } })?.body?.message ??
						'Could not confirm publication. Check My Apps before retrying.');
			confirmed = false;
		} finally {
			busy = false;
		}
	}
</script>

<div class="space-y-4 text-sm">
	{#if published}
		<p role="status">{name} was published. It may take a few minutes to appear in My Apps.</p>
		<p class="break-all text-base-500">{published}</p>
	{:else}
		<input class="hidden" type="file" webkitdirectory multiple bind:this={folder} onchange={pick} />
		<input class="hidden" type="file" multiple bind:this={files} onchange={pick} />
		<p>Drop a WebTile folder with an index.html file, or choose files from this device.</p>
		<div class="flex flex-wrap gap-2">
			<Button variant="secondary" disabled={reading || busy} onclick={() => folder?.click()}>
				Choose folder
			</Button><Button
				variant="secondary"
				disabled={reading || busy}
				onclick={() => files?.click()}
			>
				Choose files
			</Button>
		</div>
		{#if reading}<p role="status">Reading files…</p>{/if}
		{#if sources.length}
			<details>
				<summary class="cursor-pointer">
					{entries.length} files · {bytesLabel(selected.total)} · {selected.leftOut.length} skipped
				</summary>
				<ul class="max-h-40 overflow-auto break-all">
					{#each entries as file (file.resource)}<li>
							{file.path}
						</li>{/each}{#each selected.leftOut as file, i (i)}<li>
							Skipped {file.path}: {file.why}
						</li>{/each}
				</ul>
			</details>
			<Preview files={entries} name={name || 'Preview'} sizing={meta.sizing} />
			<label class="block">Name<Input maxlength={100} bind:value={name} disabled={busy} /></label>
			<label class="block">
				Description<Input maxlength={300} bind:value={description} disabled={busy} />
			</label>
			{#if images.length}
				<div class="grid gap-3 sm:grid-cols-2">
					<label>
						Icon<select
							class="block w-full rounded-lg border border-base-400 p-2"
							bind:value={icon}
							disabled={busy}
						>
							<option value="">None</option>{#each images as image (image.resource)}<option
									value={image.resource}
								>
									{image.path}
								</option>{/each}
						</select>
					</label>
					<label>
						Screenshot<select
							class="block w-full rounded-lg border border-base-400 p-2"
							bind:value={cover}
							disabled={busy}
						>
							<option value="">None</option>{#each images as image (image.resource)}<option
									value={image.resource}
								>
									{image.path}
								</option>{/each}
						</select>
					</label>
				</div>
			{/if}
			<label class="flex items-start gap-2">
				<input class="mt-1" type="checkbox" bind:checked={confirmed} disabled={busy} />Make these
				files public on my account. I’ve checked them for private data.
			</label>
			<Button disabled={!name.trim() || !confirmed || busy} loading={busy} onclick={publish}>
				{busy ? `Uploading ${progress}/${entries.length}` : 'Publish app'}
			</Button>
		{/if}
		{#if problem}<p role="alert">{problem}</p>{/if}
	{/if}
</div>
