import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { chromium } from 'playwright';
const kit = createRequire(import.meta.resolve('@atmo-dev/kit'));
const font = await readFile(
	kit.resolve('@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2')
);
const wallpaper = await readFile('src/routes/sunset.css', 'utf8');
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
<defs>
  <clipPath id="frame"><rect width="32" height="32" rx="7.5"/></clipPath>
  <linearGradient id="sky" x2="0.6" y2="1">
    <stop stop-color="#18181b"/><stop offset=".48" stop-color="#3f3f46"/><stop offset="1" stop-color="#a34a24"/>
  </linearGradient>
  <radialGradient id="glow" cx=".68" cy=".81" r=".69">
    <stop stop-color="#ffcf88"/><stop offset=".4" stop-color="#f57932"/><stop offset="1" stop-color="#ea6a29" stop-opacity="0"/>
  </radialGradient>
</defs>
<g clip-path="url(#frame)">
  <path fill="url(#sky)" d="M0 0h32v32H0z"/>
  <path fill="url(#glow)" d="M0 0h32v32H0z"/>
  <ellipse cx="0" cy="36" rx="26" ry="17" fill="#27272a"/>
  <ellipse cx="30" cy="37" rx="24" ry="15" fill="#18181b"/>
</g></svg>`;
await writeFile('static/favicon.svg', icon);
const browser = await chromium.launch();
try {
	const page = await browser.newPage();
	// Let the platform mask the full-bleed sunset, never a pre-rounded square.
	const fullBleed = icon.replace('rx="7.5"', '');
	for (const [size, name, svg] of [
		[180, 'apple-touch-icon', fullBleed],
		[192, 'icon-192', icon],
		[512, 'icon-512', icon],
		[512, 'icon-maskable-512', fullBleed]
	]) {
		await page.setViewportSize({ width: size, height: size });
		await page.setContent(`<style>body{margin:0}svg{display:block;width:100%}</style>${svg}`);
		await page.screenshot({
			path: `static/${name}.png`,
			omitBackground: true
		});
	}
	await page.setViewportSize({ width: 1200, height: 630 });
	await page.setContent(`<style>@font-face{font-family:Figtree;src:url(data:font/woff2;base64,${font.toString('base64')});font-weight:300 900}
 ${wallpaper}body{margin:0;height:100vh;display:grid;place-content:center;color:white;font:700 164px/1 Figtree;letter-spacing:-0.055em}main{padding-bottom:32px}</style><body class="sunset"><main>atmo os</main></body>`);
	await page.evaluate(() => document.fonts.ready);
	await page.screenshot({ path: 'static/og.png' });
} finally {
	await browser.close();
}
