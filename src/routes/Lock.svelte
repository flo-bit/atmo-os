<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { LoginDialog, createActorSearch } from '@atmo-dev/kit';
	import MonitorCloud from '@sketchyicons/svelte/icons/monitor-cloud';
	import { login } from '@svelte-atproto/oauth/client';
	import { scopes } from '#lib/site.js';
	const searchActors = createActorSearch();
	let open = $state(false);
	let now = $state.raw<Date>();
	onMount(() => {
		now = new Date();
		const timer = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(timer);
	});
	async function signIn(handle: string) {
		await login(handle, { scope: scopes.join(' '), returnTo: '/' });
		return true;
	}
</script>

<main
	class="sunset grid min-h-dvh grid-rows-[1fr_auto_1fr] justify-items-center gap-8 px-4 text-center text-white"
>
	<div class="self-center pt-10 font-medium tabular-nums drop-shadow-sm">
		{#if now}<p class="text-xl">
				{now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
			</p>
			<time class="text-[clamp(4rem,14vw,7.5rem)] leading-none font-semibold tracking-tighter">
				{now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}
			</time>{/if}
	</div>
	<div class="flex flex-col items-center">
		<img src="/favicon.svg" alt="" class="size-20 rounded-[23%] shadow-lg" />
		<h1 class="mt-3 mb-5 text-3xl font-semibold tracking-tight">Atmo OS</h1>
		<button
			class="cursor-pointer rounded-full bg-white px-6 py-3 font-semibold text-zinc-900 shadow-lg transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
			onclick={() => (open = true)}
		>
			Sign in with Atmosphere
		</button>
		{#if page.url.searchParams.has('error')}<p class="mt-3" role="alert">
				Sign-in didn’t finish. Try again.
			</p>{/if}
	</div>
	<nav
		class="flex gap-5 self-end pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-white/80"
	>
		<a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/imprint">Imprint</a>
	</nav>
</main>
<LoginDialog
	bind:open
	{searchActors}
	login={signIn}
	permissions={[
		{
			id: 'apps',
			icon: MonitorCloud,
			label: 'Mini-apps',
			description: 'Install, uninstall and publish mini-apps and their files.',
			scopes: scopes.slice(1),
			required: true
		}
	]}
/>
