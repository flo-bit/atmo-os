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
			reducedMotion: 'reduce',
			viewport: { width, height: width === 390 ? 844 : 800 }
		});
		const errors = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		page.setDefaultTimeout(9000);
		const button = (name) => page.getByRole('button', { name, exact: true });
		const logins = [];
		const releaseLogin = Promise.withResolvers();
		let uploads = 0;
		let actor;
		await page.route('**/*', async (route) => {
			const req = route.request(),
				url = new URL(req.url());
			if (url.origin === origin) {
				if (url.pathname === '/oauth/login') {
					logins.push(req.postDataJSON());
					if (logins.length === 1) {
						await releaseLogin.promise;
						return route.fulfill({ status: 400, json: { error: 'Mock' } });
					}
					return route.fulfill({ json: { url: '/?error=auth_denied' } });
				}
				if (url.pathname === '/api/upload') uploads++;
				return route.continue();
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
			const response = await page.goto(origin);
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
			const field = page.getByRole('textbox', { name: 'Atmosphere handle' });
			await field.fill('  @  ');
			await field.press('Enter');
			await page.getByText(/Enter a handle/).waitFor();
			assert.equal(logins.length, 0);
			await field.fill('  @test.example  ');
			await Promise.all([
				page.waitForRequest((r) => r.url().endsWith('/oauth/login')),
				field.press('Enter')
			]);
			assert(await button('Signing in').isDisabled());
			await page.locator('form').evaluate((form) => form.requestSubmit());
			releaseLogin.resolve();
			await page.getByText(/Couldn’t sign in/).waitFor();
			assert.equal(await page.getByRole('dialog').count(), 0);
			assert.deepEqual(logins, [{ handle: 'test.example', scope: expected, returnTo: '/' }]);
			await field.fill(' retry.example ');
			await button('Sign in').click();
			await page.getByText(/Sign-in didn’t finish/).waitFor();
			assert.equal(logins.length, 2);
			assert.deepEqual(logins[1], { handle: 'retry.example', scope: expected, returnTo: '/' });
			await page.context().addCookies([{ name: 'os_fixture', value: '1', url: origin }]);
			await page.reload();
			await button('App Store').click();
			await button('My Apps').click();
			await button('View Sundial').click();
			assert.equal(actor, did);
			await button('Install Sundial').click();
			await button('Open Sundial').waitFor();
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
			await page.screenshot({ path: join(tmpdir(), `os-desktop-${width}.png`) });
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
