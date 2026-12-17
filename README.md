# atmo os

A standalone desktop for Atmosphere mini-apps at [os.atmo.tools](https://os.atmo.tools). SvelteKit 3, Svelte 5, Tailwind 4, Atmo Kit and server-side `@svelte-atproto/oauth`, on Cloudflare Workers.

## Local setup

Use Node 24 and pnpm 12.18.0. In this directory:

```sh
pnpm install --frozen-lockfile
cp .env.example .env
pnpm atproto:setup
pnpm exec wrangler d1 migrations apply atmo-os-oauth --local
pnpm dev
```

Open `http://127.0.0.1:5740/`, not `localhost`. Leave `ORIGIN` blank locally. Local D1 and KV live under `.wrangler/`. **Normal sign-in uses real accounts and changes real public records.** No indexing, cron, backfill, or catalog write credentials are needed.

- `pnpm check` regenerates ignored Wrangler types and checks TypeScript and Svelte. `pnpm lint`, `pnpm test`, `pnpm build` run formatting/lint, unit and Chromium component specs, and the production build. Install Chromium with `pnpm exec playwright install chromium` if needed.
- To test without an account, add `OS_FIXTURE=1` to the ignored `.env` before starting `pnpm dev` and run `pnpm smoke` in a second terminal. Remove the flag and restart after testing. The script uses a new browser, intercepts account search, public profile, login and catalog traffic, and explicitly sets a loopback-only test cookie. Only `vite dev` recognizes it. It checks both viewports, keyboard and touch suggestions, manual sign-in, login scope and metadata, store, install/uninstall, publishing, native directory drop and sign-out from Account even when the profile fails to load. Screenshots go to the system temporary directory. Mock uploads never reach a PDS or become playable listings.
- `pnpm test:catalog` runs `getApp` in local workerd with a stub catalog and verifies that a 307 is never followed. `pnpm test:catalog --live` additionally uses a read-only public catalog GET for the success case. Neither command makes account requests.
- After building, `pnpm preview` runs the built Worker locally at `http://127.0.0.1:5741` with production client URLs for discovery checks. Do not use preview to log in. Use `pnpm dev` for loopback sign-in.
- `pnpm og:generate` renders the Sketchyicons MonitorCloud icons, including the full-bleed maskable icon, and the 1200×630 Blue Hour wordmark preview locally. Blue Hour is the default wallpaper. Saved choices, including Sunset, take precedence on the desktop. Installed browsers can use fullscreen with standalone fallback. iOS uses home-screen metadata and safe-area insets. There is no offline service worker.

## Boundaries

- `/` loads installed URIs from the session's account server, or serves only the lock screen. OAuth, legal pages and static files remain public. Authenticated requests and session responses are private and uncached. Window layout, dock, folders, wallpaper and system sound preferences stay in browser storage by DID, separate from other origins. Settings and the desktop speaker button control quiet synthesized OS sounds (on by default after interaction), not mini-app audio. Control Center and Settings both open About. A timestamp in session storage enables a one-time unlock animation after sign-in. Unlock and install effects respect reduced motion.
- The lock screen uses Kit’s debounced public handle search. Account loads the signed-in DID’s public profile from `public.api.bsky.app` only when opened. Neither uses OAuth credentials or adds grants. Sign out from Account.
- The first login asks for `atproto`, `repo:ing.dasl.install?action=create&action=delete`, `repo:ing.dasl.masl?action=create` and `blob:application/octet-stream`. No post, edit or delete-published-app grant. Writes check the current session, expected account and capabilities on the server. No account tokens go to the browser or mini-apps.
- `src/lib/catalog.ts` reads the public `apps.atmo.tools` XRPC API. My Apps lists public catalog entries by the signed-in DID, separate from Installed. Catalog omissions apply, including authors who disallow unauthenticated reads. New records appear after normal ingestion. Categories come from popular and recent pages. Public API limits (60 requests/minute per address) can affect very large libraries. Missing, filtered or temporarily unreachable entries stay in place as “Not available”. Select one on the desktop, inside a folder or in Installed to review its URI before confirming removal. Uninstall deletes matching install records without asking the catalog. Installation independently rechecks the catalog on the server.
- After desktop paint, `src/lib/preload.ts` warms verified public record details for up to 12 allowed installed entries, two at a time, with a 128 KiB decoded response limit per speculative request. Data Saver and slow 2G connections skip this work. The mounted desktop keeps at most 24 URI/CID entries in memory, not catalog decisions. A click bypasses the queue or shares a pending read, always rechecking moderation and version. The sandbox still verifies and fetches app files at launch. No speculative app frames, code execution or PDS blob downloads.
- Lists cover warnings and omit blocked content. Opening a mini rechecks the moderated detail and pins playback to its record CID. Optional extra screenshots and sizing come from a public Slingshot record only after verifying its CID. No connected public-read bridge is exposed. Keep the Kit `surface` and loader-fetch patch in `patches/` until upstream supports them. `/api/tile-blob` authenticates the reader but only repeats a narrow anonymous public blob lookup; both sides validate the redirect destination and the browser loader checks the bytes. Do not log signed addresses.
- Drop a folder or open **Upload app** in Discover or My Apps. A root `index.html` is required. File selection, manifest parsing and preview use local bytes; Run uses an isolated Web Tiles frame. Review included files, check the public sharing box and choose **Publish app** to upload files and create a new record. Limits: 256 files, 10 MiB each, 25 MiB total. Connected manifests are rejected. There is no update or deletion UI. If publication status is uncertain, check the account before retrying.

## First deployment (requires explicit approval)

The `flo-bit` Cloudflare account has a dedicated `atmo-os-oauth` D1 database (initial migration applied) and `atmo-os-oauth-states` KV namespace. Both are bound in `wrangler.jsonc`. Upload rate-limit namespace `7401` was unused across the account's 32 Workers at provisioning. Keep `ORIGIN=https://os.atmo.tools` in Worker vars. Generate fresh secrets for `atmo-os` only once, not on subsequent deploys.

```sh
pnpm exec wrangler d1 migrations apply atmo-os-oauth --remote
pnpm exec atproto-oauth secret | pnpm exec wrangler secret put COOKIE_SECRET
pnpm exec atproto-oauth keygen | pnpm exec wrangler secret put CLIENT_ASSERTION_KEY
pnpm check && pnpm lint && pnpm test && pnpm build
pnpm exec wrangler deploy
```

D1 holds OAuth sessions and shared refresh leases. KV holds callback state for ten minutes. No automatic purge of abandoned sessions is configured. Review retention and the draft legal copy, including operator details, before launch. Verify `/oauth-client-metadata.json`, `/oauth/jwks.json`, `/oauth/callback`, `/og.png`, public legal pages and signed-out `/`. Real consent and record/blob compatibility, especially MIME detection by different account servers, require a separately authorized test account. Avoid enabling request tracing that captures sensitive callback data.
