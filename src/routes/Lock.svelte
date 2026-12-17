<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { ActorSearchField, createActorSearch, Icon } from '@atmo-dev/kit';
	import { isDid, isHandle } from '@atcute/lexicons/syntax';
	import ArrowRight from '@sketchyicons/svelte/icons/arrow-right';
	import LoaderCircle from '@sketchyicons/svelte/icons/loader-circle';
	import { login } from '@svelte-atproto/oauth/client';
	import { unlockMarker } from './desktop/effects.js';
	import { scopes } from '#lib/site.js';

	let handle = $state('');
	const searchActors = createActorSearch({ host: 'https://typeahead.cove.town', limit: 4 });
	let field = $state<HTMLInputElement | null>(null);
	$effect(() => {
		if (!field) return;
		field.inputMode = 'url';
		field.enterKeyHint = 'go';
		field.setAttribute('autocorrect', 'off');
	});
	let submit: HTMLButtonElement;
	let navigated = false;
	let identifier = $derived(handle.trim().replace(/^@/, '').trim());
	// Kit highlights the first result automatically. A complete typed handle wins
	// unless the user deliberately navigated the suggestions.
	function keydown(event: KeyboardEvent) {
		if (event.target !== field || event.isComposing) return;
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') navigated = true;
		if (event.key === 'Escape') navigated = false;
		if (event.key === 'Enter' && !navigated && (isHandle(identifier) || isDid(identifier))) {
			event.preventDefault();
			event.stopPropagation();
			field?.form?.requestSubmit();
		}
	}
	let busy = $state(false);
	let problem = $state('');
	let edited = $state(false);
	let message = $derived(
		problem ||
			(!edited && page.url.searchParams.has('error') ? 'Sign-in didn’t finish. Try again.' : '')
	);
	let now = $state.raw<Date>();
	onMount(() => {
		unlockMarker();
		now = new Date();
		const timer = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(timer);
	});

	async function signIn(event: SubmitEvent) {
		event.preventDefault();
		if (busy) return;
		edited = true;
		navigated = false;
		if (!isHandle(identifier) && !isDid(identifier)) {
			problem = 'Enter a handle like name.example.com.';
			if (field?.getAttribute('aria-expanded') === 'true') submit.focus();
			else field?.focus();
			return;
		}
		problem = '';
		busy = true;
		unlockMarker(true);
		try {
			await login(identifier, { scope: scopes.join(' '), returnTo: '/' });
		} catch {
			problem = 'Couldn’t sign in. Check your handle and try again.';
		} finally {
			unlockMarker();
			busy = false;
		}
		await tick();
		// Reopening typeahead would cover the error. Keep retry one key away.
		submit.focus();
	}
</script>

<main
	class="blue-hour grid min-h-dvh grid-rows-[1fr_auto_1fr] justify-items-center gap-8 text-center text-white"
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
			onkeydowncapture={keydown}
			class:error={!!problem}
			class:prefixed={handle.trimStart().startsWith('@')}
			aria-busy={busy}
			class="flex w-full items-center border-b border-white/65 text-white text-shadow-sm focus-within:border-white focus-within:shadow-[0_1px_white]"
			oninput={() => {
				navigated = false;
				edited = true;
				problem = '';
			}}
		>
			<ActorSearchField
				bind:ref={field}
				bind:value={handle}
				{searchActors}
				debounce={120}
				onSelect={() => field?.form?.requestSubmit()}
				disabled={busy}
				label="Atmosphere handle"
				describedby={message ? 'login-error' : undefined}
				invalid={!!problem}
				placeholder="Atmosphere handle"
				class="flex-1 [&_input]:border-0! [&_input]:bg-transparent! [&_input]:text-base! [&_input]:text-white! [&_input]:shadow-none! [&_input]:outline-none! [&_input]:placeholder:text-white/85! [&_p]:absolute [&_p]:top-full [&_p]:left-0 [&_p]:text-white! [&_svg]:text-white/85!"
			/>
			<button
				bind:this={submit}
				type="submit"
				disabled={busy}
				aria-label={busy ? 'Signing in' : 'Sign in'}
				class="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white disabled:cursor-wait"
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
	<nav class="flex gap-5 self-end text-sm text-white/80">
		<a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/imprint">Imprint</a>
	</nav>
</main>

<style>
	main {
		padding: var(--safe-top) max(1rem, var(--safe-right)) max(1.5rem, var(--safe-bottom))
			max(1rem, var(--safe-left));
	}
	@media (max-height: 30rem) {
		main {
			gap: 0.75rem;
			grid-template-rows: auto auto auto;
		}
		main > div:first-child {
			padding-top: 0.5rem;
		}
		time {
			font-size: 3rem;
		}
		h1 {
			margin-bottom: 0.25rem;
			font-size: 1.75rem;
		}
	}
	form.error :global([data-slot='actor-search'] p),
	form.prefixed :global([data-slot='actor-search'] > :first-child) {
		display: none;
	}
</style>
