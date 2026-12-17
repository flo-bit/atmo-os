<script lang="ts">
	import './layout.css';
	import { SITE_URL } from '#lib/site.js';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
	const description =
		'A desktop for your Atmosphere mini-apps. Discover, install and publish apps from your browser.';
</script>

<svelte:head>
	<title>Atmo OS</title>
	<meta name="description" content={description} />
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content="#18181b" />
	<meta property="og:type" content="website" /><meta property="og:site_name" content="Atmo OS" />
	<meta property="og:title" content="Atmo OS" /><meta
		property="og:description"
		content={description}
	/>
	<meta property="og:url" content="{SITE_URL}/" /><meta
		property="og:image"
		content="{SITE_URL}/og.png"
	/>
	<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="Atmo OS on the Sunset wallpaper" />
	<meta name="twitter:card" content="summary_large_image" /><meta
		name="twitter:image"
		content="{SITE_URL}/og.png"
	/>
</svelte:head>
{@render children()}
