// Run only against vite dev with OS_FIXTURE=1 in .env. No external traffic or real sign-in.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
const origin = 'http://127.0.0.1:5740';
const expected =
	'atproto repo:ing.dasl.install?action=create&action=delete repo:ing.dasl.masl?action=create blob:application/octet-stream';
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const app = {
	uri: `at://${did}/ing.dasl.masl/3aaa`,
	cid: 'bafyreifyrb6vrumqrerspo6jq2cukizpfs2n6poivxjv7tkjlcxtpcyceu',
	author: { did, handle: 'test.example' },
	name: 'Sundial',
	categories: ['tools'],
	installs: 1
};
const browser = await chromium.launch();
try {
	for (const width of [1280, 390]) {
		const page = await browser.newPage({
			reducedMotion: width === 390 ? 'reduce' : 'no-preference',
			hasTouch: width === 390,
			viewport: { width, height: width === 390 ? 844 : 800 }
		});
		const device = width === 390 ? await page.context().newCDPSession(page) : null;
		const portrait = { top: 54, bottom: 34, left: 0, right: 0 };
		await device?.send('Emulation.setSafeAreaInsetsOverride', { insets: portrait });
		await page.addInitScript(() => {
			window.effects = [];
			const animate = Element.prototype.animate;
			Element.prototype.animate = function (frames, options) {
				if (options?.id) window.effects.push(options.id);
				return animate.call(this, frames, options);
			};
			const oscillator = AudioContext.prototype.createOscillator;
			AudioContext.prototype.createOscillator = function () {
				window.effects.push('tone');
				return oscillator.call(this);
			};
		});
		const effects = () => page.evaluate(() => window.effects);
		const errors = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		page.setDefaultTimeout(9000);
		const button = (name) => page.getByRole('button', { name, exact: true });
		const logins = [];
		const releaseLogin = Promise.withResolvers();
		const person = {
			did,
			handle: 'sun.example',
			displayName: 'Sunny',
			description: 'Chasing sunsets.',
			avatar: 'https://cdn.bsky.app/avatar.jpg'
		};
		const releaseProfile = Promise.withResolvers();
		const stale = Promise.withResolvers();
		let profiles = 0;
		let uploads = 0;
		let actor;
		await page.route('**/*', async (route) => {
			const req = route.request(),
				url = new URL(req.url());
			if (url.origin === origin) {
				if (url.pathname === '/oauth/login') {
					logins.push(req.postDataJSON());
					if (logins.length <= 2) {
						if (logins.length === 1) await releaseLogin.promise;
						return route.fulfill({ status: 400, json: { error: 'Mock' } });
					}
					return route.fulfill({
						json: { url: logins.length === 3 ? '/?error=auth_denied' : '/' }
					});
				}
				if (url.pathname === '/api/upload') uploads++;
				return route.continue();
			}
			if (url.hostname === 'cdn.bsky.app') return route.fulfill({ path: 'static/icon-192.png' });
			if (url.hostname === 'typeahead.cove.town' || url.hostname === 'public.api.bsky.app') {
				const headers = { 'access-control-allow-origin': '*' };
				if (
					url.hostname === 'typeahead.cove.town' &&
					url.pathname.endsWith('searchActorsTypeahead')
				) {
					const q = url.searchParams.get('q');
					if (q === 'stale') {
						await stale.promise;
						return route.fulfill({
							headers,
							json: { actors: [{ ...person, displayName: 'Old result' }] }
						});
					}
					return route.fulfill({ headers, json: { actors: q?.startsWith('su') ? [person] : [] } });
				}
				if (url.pathname.endsWith('getProfile') && url.searchParams.get('actor') === did) {
					profiles++;
					await releaseProfile.promise;
					return profiles === 1
						? route.fulfill({ headers, json: person })
						: route.fulfill({ headers, status: 503 });
				}
			}
			if (url.hostname === 'apps.atmo.tools') {
				if (url.pathname.endsWith('listByAuthor')) actor = url.searchParams.get('actor');
				return route.fulfill({
					headers: { 'access-control-allow-origin': '*' },
					json: url.pathname.endsWith('getApp')
						? { app }
						: { apps: url.pathname.endsWith('listNew') ? [] : [app] }
				});
			}
			return route.abort();
		});
		try {
			const metadata = await (
				await page.request.get(origin + '/oauth-client-metadata.json')
			).json();
			assert.equal(metadata.scope, expected);
			assert.equal(metadata.client_name, 'atmo os');
			assert.equal((await page.request.get(origin + '/api/tile-blob')).status(), 401);
			assert.equal(
				(
					await page.request.post(origin + '/api/upload', {
						headers: { origin, 'content-type': 'application/octet-stream' },
						data: Buffer.from('fixture')
					})
				).status(),
				401
			);
			for (const path of ['/privacy', '/terms', '/imprint', '/favicon.svg', '/og.png'])
				assert((await page.request.get(origin + path)).ok(), path);
			const manifest = await (await page.request.get(origin + '/manifest.webmanifest')).json();
			assert.deepEqual(manifest.display_override, ['fullscreen', 'standalone']);
			assert.equal(manifest.display, 'standalone');
			assert.equal(manifest.theme_color, '#2563eb');
			assert.equal(manifest.background_color, '#040b22');
			const maskable = manifest.icons.find((icon) => icon.purpose === 'maskable');
			assert.equal(maskable.sizes, '512x512');
			assert((await page.request.get(origin + maskable.src)).ok());
			const response = await page.goto(origin);
			assert.equal(
				await page.locator('meta[name="theme-color"]').getAttribute('content'),
				manifest.theme_color
			);
			await page.locator('main.blue-hour').waitFor();
			assert.match(response.headers()['cache-control'], /no-store/);
			assert.equal(
				await page.locator('meta[property="og:image"]').getAttribute('content'),
				'https://os.atmo.tools/og.png'
			);
			await page.locator('time').waitFor();
			await page.screenshot({ path: join(tmpdir(), `os-lock-${width}.png`) });
			assert.equal(await button('App Store').count(), 0);
			assert.equal(await page.title(), 'atmo os');
			assert.equal(
				await page.locator('meta[property="og:title"]').getAttribute('content'),
				'atmo os'
			);
			const field = page.getByRole('combobox', { name: 'Atmosphere handle' });
			await field.fill('  @  ');
			await field.press('Enter');
			await page.getByText(/Enter a handle/).waitFor();
			assert.equal(logins.length, 0);
			const option = page.getByRole('option', { name: /Sunny.*@sun\.example/ });
			await Promise.all([
				page.waitForRequest((req) => new URL(req.url()).searchParams.get('q') === 'stale'),
				field.fill('stale')
			]);
			await field.fill('@su');
			await option.waitFor();
			stale.resolve();
			await option.locator('img').waitFor();
			await page.screenshot({ path: join(tmpdir(), `os-search-${width}.png`) });
			assert.equal(await page.getByText('Old result').count(), 0);
			await field.press('Escape');
			await option.waitFor({ state: 'hidden' });
			await field.fill('  @test.example  ');
			await page.getByRole('status').filter({ hasText: 'No suggestions' }).waitFor();
			await Promise.all([
				page.waitForRequest((r) => r.url().endsWith('/oauth/login')),
				button('Sign in').click()
			]);
			assert(await button('Signing in').isDisabled());
			await page.locator('form').evaluate((form) => form.requestSubmit());
			releaseLogin.resolve();
			await page.getByText(/Couldn’t sign in/).waitFor();
			assert.equal(await page.getByRole('dialog').count(), 0);
			assert.deepEqual(logins, [{ handle: 'test.example', scope: expected, returnTo: '/' }]);
			await field.fill('  @sunny.example  ');
			await option.waitFor();
			await field.press('Enter');
			await page.getByText(/Couldn’t sign in/).waitFor();
			assert.deepEqual(logins[1], { handle: 'sunny.example', scope: expected, returnTo: '/' });
			await field.fill('sun');
			await option.waitFor();
			if (width === 390) await option.tap();
			else {
				await field.press('ArrowDown');
				await field.press('Enter');
			}
			await page.getByText(/Sign-in didn’t finish/).waitFor();
			assert.equal(logins.length, 3);
			assert.deepEqual(logins[2], { handle: 'sun.example', scope: expected, returnTo: '/' });
			await page.context().addCookies([{ name: 'os_fixture', value: '1', url: origin }]);
			await field.fill('test.example');
			await field.press('Enter');
			await button('Settings').waitFor();
			assert.deepEqual(await effects(), width === 390 ? [] : ['unlock']);
			const header = page.getByRole('banner');
			const center = page.getByRole('group', { name: 'Control Center' });
			const speaker = button('System sounds');
			const preference = page.getByRole('switch', { name: 'System sounds' });
			const settings = page.getByRole('region', { name: 'Settings' });
			if (width === 1280) {
				await header.getByText('atmo os').waitFor();
				assert.match(await header.locator('time').innerText(), /\d\d:\d\d/);
				assert.equal(await speaker.getAttribute('aria-pressed'), 'true');
				await button('Control Center').click();
				await page.screenshot({ animations: 'disabled', path: join(tmpdir(), 'os-controls.png') });
				await center.getByRole('button', { name: 'Settings' }).click();
				await header.locator('strong').filter({ hasText: 'Settings' }).waitFor();
				await button('Maximize Settings').click();
				const bounds = await settings.boundingBox();
				assert.equal(bounds.y, 32);
				assert.equal(bounds.y + bounds.height, 720);
				await button('Restore Settings').click();
			} else {
				assert.equal(await header.count(), 0);
				const dock = await page.getByRole('navigation', { name: 'Dock' }).boundingBox();
				assert(dock.y + dock.height <= 844 - portrait.bottom);
				assert.equal(
					await button('Settings').evaluate((el) => getComputedStyle(el).userSelect),
					'none'
				);
				await button('Settings').tap();
				await settings.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
				assert.equal((await button('Close Settings').boundingBox()).y, portrait.top + 10);
				await page.setViewportSize({ width: 844, height: 390 });
				await device.send('Emulation.setSafeAreaInsetsOverride', {
					insets: { top: 0, right: 59, bottom: 21, left: 59 }
				});
				await page.waitForFunction(
					() =>
						getComputedStyle(document.documentElement).getPropertyValue('--safe-right').trim() ===
						'59px'
				);
				assert.equal((await button('Close Settings').boundingBox()).x, 844 - 59 - 50);
				assert((await preference.boundingBox()).x >= 59);
				assert.equal(await header.count(), 0);
				await device.send('Emulation.setSafeAreaInsetsOverride', { insets: portrait });
				await page.setViewportSize({ width: 390, height: 844 });
			}
			await preference.waitFor();
			assert.deepEqual(
				(await effects()).filter((x) => x === 'tone'),
				['tone']
			);
			assert.equal(await preference.getAttribute('aria-checked'), 'true');
			await preference.click();
			if (width === 1280) assert.equal(await speaker.getAttribute('aria-pressed'), 'false');
			await settings.getByRole('button', { name: 'Wallpaper' }).click();
			assert.equal(await button('Blue Hour').getAttribute('aria-pressed'), 'true');
			await button('Sunset').click();
			await page.keyboard.press('Escape');
			await page.reload();
			await page.locator('[aria-hidden=true][data-wallpaper=Sunset]').waitFor();
			await button('Settings').click();
			assert.deepEqual(await effects(), []);
			assert.equal(await preference.getAttribute('aria-checked'), 'false');
			if (width === 1280) await speaker.click();
			else await preference.click();
			assert.equal(await preference.getAttribute('aria-checked'), 'true');
			await page.screenshot({
				animations: 'disabled',
				path: join(tmpdir(), `os-settings-${width}.png`)
			});
			await settings.getByRole('button', { name: 'About' }).click();
			await page.getByText('0 apps installed').waitFor();
			await page.getByText(/^Version \d+\./).waitFor();
			await page.screenshot({
				animations: 'disabled',
				path: join(tmpdir(), `os-about-${width}.png`)
			});
			await button('Close About').click();
			if (width === 1280) await button('Close Settings').click();
			await button('App Store').click();
			await button('My Apps').click();
			await button('View Sundial').click();
			assert.equal(actor, did);
			await button('Install Sundial').click();
			await button('Open Sundial').waitFor();
			assert.deepEqual(
				(await effects()).filter((x) => x === 'install'),
				width === 1280 ? ['install'] : []
			);
			if (width === 1280) {
				await button('Control Center').click();
				await center.getByRole('button', { name: 'About' }).click();
				await page.getByText('1 app installed').waitFor();
				await button('Close About').click();
			}
			await button('Back').click();
			await button('Installed').click();
			await button('Uninstall Sundial').click();
			await button('Uninstall').click();
			await page.getByText('Nothing installed yet.').waitFor();
			await button('My Apps').click();
			await button('View Sundial').waitFor();
			await page.screenshot({ path: join(tmpdir(), `os-store-${width}.png`) });
			await button('Upload app').click();
			const picker = page.locator('input[type=file]:not([webkitdirectory])');
			const choose = async (metadata) =>
				picker.setInputFiles([
					{ name: 'index.html', mimeType: 'text/html', buffer: Buffer.from('<p>test</p>') },
					{
						name: 'manifest.json',
						mimeType: 'application/json',
						buffer: Buffer.from(JSON.stringify({ name: 'Clock', ...metadata }))
					}
				]);
			for (const [field, limit] of [
				['name', 100],
				['short_name', 40],
				['description', 300]
			]) {
				await choose({ [field]: 'x'.repeat(limit + 1) });
				await page.getByText(new RegExp(`${limit} characters or fewer`)).waitFor();
			}
			await choose({ screenshots: [{ src: 'index.html', label: 'x'.repeat(201) }] });
			await page.getByText(/200 characters or fewer/).waitFor();
			await choose({ sizing: { minWidth: 900, maxWidth: 400 } });
			await page.getByRole('checkbox').check();
			await button('Publish app').click();
			await page.getByText('A minimum size is larger than its maximum.').waitFor();
			assert.equal(uploads, 0);
			await choose({});
			await button('Run').waitFor();
			assert.equal(uploads, 0);
			assert(await button('Publish app').isDisabled());
			await page.getByRole('checkbox').check();
			await button('Publish app').click();
			await page.getByText(/Clock was published/).waitFor();
			assert.equal(uploads, 1);
			await page.keyboard.press('Escape');
			await button('Close App Store').click();
			await page.screenshot({
				animations: 'disabled',
				path: join(tmpdir(), `os-desktop-${width}.png`)
			});
			if (width === 1280) {
				const directory = await mkdtemp(join(tmpdir(), 'os-drop-'));
				try {
					await writeFile(join(directory, 'index.html'), '<p>local</p>');
					const cdp = await page.context().newCDPSession(page);
					for (const type of ['dragEnter', 'dragOver', 'drop'])
						await cdp.send('Input.dispatchDragEvent', {
							type,
							x: 44,
							y: 130,
							data: { items: [], files: [directory], dragOperationsMask: 1 }
						});
					await button('Run').waitFor();
					assert.equal(uploads, 1);
					assert(await button('Publish app').isDisabled());
					await page.keyboard.press('Escape');
				} finally {
					await rm(directory, { force: true, recursive: true });
				}
			}
			assert.equal(await button('Sign out').count(), 0);
			assert.equal(profiles, 0);
			await button('Account').press('Delete');
			await button('Account').press('F2');
			assert.equal(await page.getByRole('dialog').count(), 0);
			await button('Settings').click();
			await settings.getByRole('button', { name: 'Account' }).click();
			await page.getByText('Loading profile…').waitFor();
			assert(await button('Sign out').isEnabled());
			releaseProfile.resolve();
			await page.getByText('Sunny', { exact: true }).waitFor();
			await page.getByText('@sun.example').waitFor();
			await page.getByText(person.description).waitFor();
			const panel = page.getByRole('region', { name: 'Account' });
			await panel.locator('img').waitFor();
			await page.screenshot({
				animations: 'disabled',
				path: join(tmpdir(), `os-account-${width}.png`)
			});
			if (width === 1280) {
				await button('Focus Account').waitFor();
				await button('Minimize Account').click();
				await button('Restore Account').click();
			} else assert.equal((await panel.boundingBox()).width, width);
			await button('Close Account').click();
			if (width === 1280) await button('Close Settings').click();
			assert.equal(await button('Focus Account').count(), 0);
			await button('Account').click();
			await page.getByText('Profile unavailable.').waitFor();
			await button('Sign out').click();
			await field.waitFor();
			assert.equal(await field.inputValue(), '');
			assert.equal(await page.getByRole('alert').count(), 0);
			assert.deepEqual(errors, []);
			console.log('Passed', width);
		} catch (cause) {
			console.error(errors, await page.locator('body').innerText());
			throw cause;
		} finally {
			await page.close();
		}
	}
} finally {
	await browser.close();
}
