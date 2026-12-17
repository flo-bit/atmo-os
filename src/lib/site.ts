export const SITE_URL = 'https://os.atmo.tools';
export const CATALOG = 'https://apps.atmo.tools';
export const DEV_PORT = 5740;
export const TILE = 'ing.dasl.masl';
export const INSTALL = 'ing.dasl.install';
export const scopes = [
	'atproto',
	`repo:${INSTALL}?action=create&action=delete`,
	`repo:${TILE}?action=create`,
	'blob:application/octet-stream'
];
export const LOAD_DOMAIN = 'load.atmotiles.party';
export const MAX_FILES = 256;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TILE_BYTES = 25 * 1024 * 1024;
export const CID = /^b[a-z2-7]{50,120}$/;
export const tileUri = (did: string, rkey: string) => `at://${did}/${TILE}/${rkey}`;
export const imageUrl = (did: string, cid: string, preset: string, format = 'webp') =>
	`https://cdn.bsky.app/img/${preset}/plain/${did}/${cid}@${format}`;
