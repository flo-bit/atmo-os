import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import MonitorCloud from '@sketchyicons/svelte/icons/monitor-cloud';
import { chromium } from 'playwright';
const kit = createRequire(import.meta.resolve('@atmo-dev/kit'));
const font = await readFile(
	kit.resolve('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')
);
const wallpaper = await readFile('src/routes/blue-hour.css', 'utf8');
// Match the directory mark. The strokes fit inside the maskable 40% radius.
const paths = MonitorCloud.map(([, { d }]) => `<path d="${d}" />`).join('');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
	<rect width="128" height="128" rx="30" fill="#2563eb" />
	<svg x="24" y="24" width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>
</svg>`;
await writeFile('static/favicon.svg', icon);
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	const fullBleed = icon.replace(' rx="30"', '');
	for (const [size, name, svg] of [
		[180, 'apple-touch-icon', fullBleed],
		[192, 'icon-192', icon],
		[512, 'icon-512', icon],
		[512, 'icon-maskable-512', fullBleed]
	]) {
		await page.setViewportSize({ width: size, height: size });
		await page.setContent(
			`<style>body{margin:0}body>svg{display:block;width:100%;height:auto}</style>${svg}`
		);
		await page.screenshot({ path: `static/${name}.png`, omitBackground: true });
	}
	await page.setViewportSize({ width: 1200, height: 630 });
	await page.setContent(`<style>@font-face{font-family:Figtree;src:url(data:font/woff2;base64,${font.toString('base64')});font-weight:300 900}
 ${wallpaper}body{margin:0;height:100vh;display:grid;place-content:center;color:white;font:700 164px/1 Figtree;letter-spacing:-0.055em}main{padding-bottom:32px}</style><body class="blue-hour"><main>atmo os</main></body>`);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: 'static/og.png' });
} finally {
	await browser.close();
}
