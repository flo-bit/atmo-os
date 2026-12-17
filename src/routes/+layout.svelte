<script lang="ts">
	import './layout.css';
	import { SITE_URL } from '#lib/site.js';
	import type { LayoutProps } from './$types';
	let { children }: LayoutProps = $props();
	const description =
		'A desktop for your Atmosphere mini-apps. Discover, install and publish apps from your browser.';
</script>

<svelte:head>
	<title>atmo os</title>
	<meta name="description" content={description} />
	<link rel="icon" href="/favicon.svg" type="image/svg+xml" />
	<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-title" content="atmo os" />
	<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content="#2563eb" />
	<meta property="og:type" content="website" /><meta property="og:site_name" content="atmo os" />
	<meta property="og:title" content="atmo os" /><meta
		property="og:description"
		content={description}
	/>
	<meta property="og:url" content="{SITE_URL}/" /><meta
		property="og:image"
		content="{SITE_URL}/og.png"
	/>
	<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content="atmo os on the Blue Hour wallpaper" />
	<meta name="twitter:card" content="summary_large_image" /><meta
		name="twitter:image"
		content="{SITE_URL}/og.png"
	/>
</svelte:head>
{@render children()}
