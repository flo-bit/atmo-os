import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import MonitorCloud from '@sketchyicons/svelte/icons/monitor-cloud';
import { chromium } from 'playwright';
const kit = createRequire(import.meta.resolve('@atmo-dev/kit'));
const font = await readFile(
	kit.resolve('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')
);
const wallpaper = await readFile('src/routes/sunset.css', 'utf8');
const paths = MonitorCloud.map(
	([tag, attrs]) =>
		`<${tag} ${Object.entries(attrs)
			.map(([k, v]) => `${k}="${v}"`)
			.join(' ')}/>`
).join('');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<defs><linearGradient id="sky" x2="0.25" y2="1"><stop stop-color="#ffab55"/><stop offset="1" stop-color="#eb530f"/></linearGradient></defs>
<rect width="32" height="32" rx="7.5" fill="url(#sky)"/>
<g transform="translate(4 4)" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${paths}</g></svg>`;
await writeFile('static/favicon.svg', icon);
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	for (const size of [180, 192, 512]) {
		await page.setViewportSize({ width: size, height: size });
		await page.setContent(
			`<style>body{margin:0}svg{display:block;width:100%}</style>${size === 180 ? icon.replace('rx="7.5"', '') : icon}`
		);
		await page.screenshot({
			path: `static/${size === 180 ? 'apple-touch-icon' : `icon-${size}`}.png`,
			omitBackground: true
		});
	}
	await page.setViewportSize({ width: 1200, height: 630 });
	await page.setContent(`<style>@font-face{font-family:Figtree;src:url(data:font/woff2;base64,${font.toString('base64')});font-weight:300 900}
 ${wallpaper}body{margin:0;height:100vh;display:grid;place-content:center;color:white;font:650 118px Figtree;letter-spacing:-6px}main{display:flex;align-items:center;gap:36px;margin-bottom:62px}svg{width:152px;filter:drop-shadow(0 10px 24px #170e0938)}</style><body class="sunset"><main>${icon}Atmo OS</main></body>`);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: 'static/og.png' });
} finally {
	await browser.close();
}
