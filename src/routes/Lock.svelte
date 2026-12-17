<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { Icon } from '@atmo-dev/kit';
	import { isDid, isHandle } from '@atcute/lexicons/syntax';
	import ArrowRight from '@sketchyicons/svelte/icons/arrow-right';
	import LoaderCircle from '@sketchyicons/svelte/icons/loader-circle';
	import { login } from '@svelte-atproto/oauth/client';
	import { scopes } from '#lib/site.js';

	let handle = $state('');
	let field: HTMLInputElement;
	let busy = $state(false);
	let problem = $state('');
	let edited = $state(false);
	let message = $derived(
		problem ||
			(!edited && page.url.searchParams.has('error') ? 'Sign-in didn’t finish. Try again.' : '')
	);
	let now = $state.raw<Date>();
	onMount(() => {
		now = new Date();
		const timer = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(timer);
	});

	async function signIn(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		edited = true;
		const identifier = handle.trim().replace(/^@/, '').trim();
		if (!isHandle(identifier) && !isDid(identifier)) {
			problem = 'Enter a handle like name.example.com.';
			field.focus();
			return;
		}
		problem = '';
		busy = true;
		try {
			await login(identifier, { scope: scopes.join(' '), returnTo: '/' });
		} catch {
			problem = 'Couldn’t sign in. Check your handle and try again.';
		} finally {
			busy = false;
		}
		await tick();
		field.focus();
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
	<div class="relative flex w-full max-w-80 flex-col items-center">
		<h1 class="mb-5 text-4xl font-bold tracking-tight">atmo os</h1>
		<form
			onsubmit={signIn}
			aria-busy={busy}
			class="flex w-full items-center rounded-full bg-white/95 p-1.5 pl-5 text-zinc-900 shadow-lg backdrop-blur-md focus-within:ring-2 focus-within:ring-white focus-within:ring-offset-2 focus-within:ring-offset-zinc-700"
		>
			<input
				bind:this={field}
				bind:value={handle}
				readonly={busy}
				aria-label="Atmosphere handle"
				aria-describedby={message ? 'login-error' : undefined}
				aria-invalid={!!problem}
				placeholder="Atmosphere handle"
				autocomplete="username"
				autocapitalize="none"
				autocorrect="off"
				spellcheck="false"
				inputmode="url"
				enterkeyhint="go"
				oninput={() => {
					edited = true;
					problem = '';
				}}
				class="min-w-0 flex-1 bg-transparent py-2 pr-2 text-base outline-none placeholder:text-zinc-600"
			/>
			<button
				type="submit"
				disabled={busy}
				aria-label={busy ? 'Signing in' : 'Sign in'}
				class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-zinc-900 text-white transition hover:bg-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 disabled:cursor-wait"
			>
				<span class:animate-spin={busy}>
					<Icon img={busy ? LoaderCircle : ArrowRight} size={22} />
				</span>
			</button>
		</form>
		{#if message}<p
				id="login-error"
				class="mt-3 rounded-xl bg-zinc-950/65 px-3 py-1.5 text-sm [@media(min-height:32rem)]:absolute [@media(min-height:32rem)]:top-full"
				role="alert"
			>
				{message}
			</p>{/if}
	</div>
	<nav
		class="flex gap-5 self-end pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-white/80"
	>
		<a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/imprint">Imprint</a>
	</nav>
</main>
