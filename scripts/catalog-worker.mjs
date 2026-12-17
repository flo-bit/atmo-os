// Exercise the real catalog lookup in workerd without a session or any writes.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { Miniflare, Response } from 'miniflare';

const uri = 'at://did:plc:fivmz34azxgjafrk6ogns7k5/ing.dasl.masl/3n3mp4jg26k2v';
const { outputFiles } = await build({
	stdin: {
		contents: `
 import { getApp,card } from './src/lib/catalog.ts';
 export default { async fetch(){
 try{const app=await getApp(${JSON.stringify(uri)});return Response.json(app&&card(app)?.uri);}
 catch(e){return new Response(e.message,{status:502});}
 }};`,
		resolveDir: process.cwd()
	},
	bundle: true,
	format: 'esm',
	target: 'es2023',
	write: false
});
const requests = [];
let redirect = false;
const worker = new Miniflare({
	cf: false,
	workers: [
		{
			config: {
				name: 'catalog-test',
				compatibilityDate: '2026-11-14',
				manifest: {
					mainModule: 'worker.js',
					modules: { 'worker.js': { type: 'esm', contents: outputFiles[0].text } }
				}
			},
			dev: {
				outboundService: {
					type: 'fetcher',
					async handler(request) {
						requests.push(request.url);
						if (
							request.url !==
								`https://apps.atmo.tools/xrpc/tools.atmo.apps.getApp?uri=${encodeURIComponent(uri)}` ||
							request.method !== 'GET'
						)
							return new Response(null, { status: 403 });
						if (redirect) return Response.redirect('https://example.invalid/blocked', 307);
						if (process.argv.includes('--live')) {
							const result = await fetch(request.url, {
								redirect: 'manual',
								signal: AbortSignal.timeout(6000)
							});
							return new Response(await result.text(), { status: result.status });
						}
						return Response.json({
							app: {
								uri,
								author: { did: uri.split('/')[2] },
								categories: [],
								name: 'Clock',
								cid: 'bafyreifyrb6vrumqrerspo6jq2cukizpfs2n6poivxjv7tkjlcxtpcyceu'
							}
						});
					}
				}
			}
		}
	]
});
try {
	const response = await worker.dispatchFetch('https://local.test/');
	assert.equal(await response.text(), JSON.stringify(uri));
	redirect = true;
	const refused = await worker.dispatchFetch('https://local.test/');
	assert.equal(refused.status, 502);
	assert.equal(await refused.text(), 'Catalog unavailable');
	assert.equal(requests.length, 2);
	console.log('workerd: getApp passed; 307 rejected without following');
} finally {
	await worker.dispose();
}
