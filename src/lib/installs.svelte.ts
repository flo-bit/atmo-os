import { page } from '$app/state';
import { SvelteMap } from 'svelte/reactivity';
import { setInstalled } from './apps.remote.js';

// Only browser interactions write these maps. Account changes reload the document.
const known = new SvelteMap<string, boolean>();
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- not rendered
const writing = new Set<string>();
export const isInstalled = (uri: string, loaded = false) => known.get(uri) ?? loaded;
export async function setInstall(uri: string, on: boolean): Promise<string | undefined> {
	const did = page.data.viewer?.did;
	if (!did) return 'Sign in to continue.';
	if (writing.has(uri)) return 'Installation in progress. Try again.';
	const before = known.get(uri);
	writing.add(uri);
	known.set(uri, on);
	try {
		await setInstalled({ uri, on, did });
	} catch (error) {
		known.set(uri, before ?? !on);
		return (
			(error as { body?: { message?: string } })?.body?.message ??
			(on ? 'Could not install.' : 'Could not uninstall.')
		);
	} finally {
		writing.delete(uri);
	}
}
