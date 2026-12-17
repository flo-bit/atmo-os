<script lang="ts">
	import type { PageProps } from './$types';
	let { data }: PageProps = $props();
	let title = $derived(
		data.doc === 'privacy' ? 'Privacy' : data.doc === 'terms' ? 'Terms of service' : 'Imprint'
	);
</script>

<svelte:head><title>{title} · Atmo OS</title></svelte:head>
<main class="mx-auto max-w-2xl space-y-5 px-6 py-12 leading-relaxed">
	<a href="/" class="underline">Atmo OS</a>
	<h1 class="text-3xl font-semibold">{title}</h1>
	{#if data.doc === 'privacy'}
		<p>
			Signing in uses a signed session cookie and a server-side session stored with Cloudflare. Sign
			out in the dock to end your session. We store the desktop layout and wallpaper in this browser
			by account. Clearing site data removes those settings.
		</p>
		<p>
			Installs and published apps are public records on your account server. Uninstalling removes an
			install record, not published apps or their data. Selecting files doesn’t publish them.
			Publishing uploads files to your account provider and creates a public app record. Don’t
			include private files.
		</p>
		<p>
			Cloudflare hosts the site and processes request data such as IP addresses. Account suggestions
			use Bluesky’s public directory. The store sends searches, app identifiers and author lookups
			to apps.atmo.tools. Images load from cdn.bsky.app. Details may also load from
			slingshot.microcosm.blue.
		</p>
		<p>
			When you launch an app or run a preview, your browser connects to load.atmotiles.party and an
			isolated app origin. Published files load from the author’s provider or storage service after
			identity resolution through plc.directory or the author’s domain. We may request a public file
			address on your behalf. These providers see your IP address. Some browsers also allow
			mini-apps to contact other servers. We don’t give mini-apps your login credentials.
		</p>
	{:else if data.doc === 'terms'}
		<p>
			Use your own Atmosphere account. You’re responsible for what you publish. Only share files you
			have permission to publish. Do not upload malware, illegal material or content that violates
			other people’s rights.
		</p>
		<p>
			Mini-apps are third-party software. Only run apps you trust. Don’t enter passwords or
			sensitive information in them. We may restrict access or remove listings to prevent abuse.
			Removing a listing won’t delete public copies from other services.
		</p>
	{:else}<p>Atmo OS is operated by Florian Killius.</p>{/if}
	<p>
		For questions, privacy requests or reports, contact <a
			class="underline"
			href="mailto:reports@atmo.social"
		>
			reports@atmo.social
		</a>.
	</p>
</main>
