<script lang="ts">
	import { Avatar, Button } from '@atmo-dev/kit';
	import { isDid, isHandle } from '@atcute/lexicons/syntax';
	import { getDetailedProfile } from '@svelte-atproto/oauth/bsky';
	import { logout } from '@svelte-atproto/oauth/client';

	let { did }: { did: string } = $props();
	let leaving = $state(false);
	let logoutError = $state(false);
	async function leave() {
		if (leaving) return;
		leaving = true;
		logoutError = false;
		try {
			await logout();
		} catch {
			logoutError = true;
			leaving = false;
		}
	}

	async function load(id: string, signal: AbortSignal) {
		if (!isDid(id)) return;
		const data = await getDetailedProfile({
			did: id,
			fetch: (input, init) =>
				fetch(input, { ...init, signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
		});
		if (data?.did !== id) return;
		return {
			name: typeof data.displayName === 'string' ? data.displayName.trim() : '',
			handle:
				typeof data.handle === 'string' && data.handle !== 'handle.invalid' && isHandle(data.handle)
					? `@${data.handle}`
					: id,
			avatar:
				typeof data.avatar === 'string' && data.avatar.startsWith('https://cdn.bsky.app/')
					? data.avatar
					: undefined,
			bio: typeof data.description === 'string' ? data.description.trim() : ''
		};
	}
	let profile = $state.raw<Awaited<ReturnType<typeof load>> | null>(null);
	$effect(() => {
		const controller = new AbortController();
		profile = null;
		load(did, AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]))
			.catch(() => undefined)
			.then((value) => {
				if (!controller.signal.aborted) profile = value;
			});
		return () => controller.abort();
	});
</script>

<div
	class="mx-auto flex min-h-full max-w-sm flex-col items-center justify-center-safe px-6 py-14 text-center wrap-anywhere"
>
	<Avatar name={profile?.name || profile?.handle || 'Account'} src={profile?.avatar} size={88} />
	<div class="mt-4" role="status">
		{#if profile?.name}<h2 class="text-xl font-semibold">{profile.name}</h2>{/if}
		<p class="text-sm text-base-600 dark:text-base-400">{profile?.handle ?? did}</p>
		{#if profile?.bio}<p class="mt-4 text-sm whitespace-pre-wrap">{profile.bio}</p>
		{:else if !profile}<p class="mt-4 text-sm">
				{profile === null ? 'Loading profile…' : 'Profile unavailable.'}
			</p>{/if}
	</div>
	<div class="mt-8">
		<Button onclick={leave} disabled={leaving}>{leaving ? 'Signing out…' : 'Sign out'}</Button>
		{#if logoutError}<p class="mt-2 text-sm" role="alert">Could not sign out. Try again.</p>{/if}
	</div>
</div>
