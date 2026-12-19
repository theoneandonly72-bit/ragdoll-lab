# Ragdoll Lab

Physics sandbox game: ragdolls, guns, and tools. Built with Vite, TypeScript, Matter.js and Three.js. The site is static: the build makes one JS bundle and one CSS file, served by a Cloudflare Worker.

- Live site: https://ragdoll-lab-ns00vs.freebuff.site/
- Preview site: https://ragdoll-lab-ns00vs-preview.freebuff.site/
- Custom domain: www.doingmymath.com (pending DNS)

## Release state (December 19, 2026)

- **Production serves v5.002 right now.** The production Worker is `worker.release.js`. It holds two builds: v5.002 in `/v5/` and v6.000 in `/v6/`. It serves v5.002 until **2026-12-20 12:01:00 UTC**, then serves v6.000. That is one minute after the LIVE event timer hits zero (12:00:00 UTC); the live show lasts 58 seconds. The switch uses the server clock, so no key or click is needed.
- **Preview serves v6.000.** That build starts the 10 second countdown by itself on page load and plays the LIVE event at zero.
- The v5.002 and v6.000 builds were made before this repository state. `dist-live/` is build output and is not committed. The source in this repo is the v6.000 source.
- The page response has a header `x-ragdoll-build` (`v5.002` or `v6.000`) and `cache-control: no-store`, so a reload never keeps the old build.

## Run locally

Needs Node 20 or newer.

```sh
npm ci
npm run dev        # dev server on http://localhost:3000
npm run typecheck  # tsc --noEmit
npm run build      # typecheck + vite build, output in dist/
```

## Source layout

| Path | What it does |
| --- | --- |
| `src/main.ts` | App boot, live event start/stop, auto-update popup, input wiring |
| `src/ui/templates.ts` | Page markup, event target date (`EVENT_TARGET_MS`), patch notes |
| `src/game/game.ts` | Core game loop and tools |
| `src/game/scene.ts`, `draw.ts`, `three-d.ts`, `view3d.ts` | 2D and 3D rendering |
| `src/game/live-event.ts` | LIVE event show (`duration = 58`) and 10 second countdown show |
| `src/game/maps.ts`, `tools.ts`, `particles.ts`, `trials.ts`, `badges.ts`, `raid.ts`, `lockdown.ts`, `audio.ts`, `geometry.ts`, `types.ts` | Game systems |
| `src/game/versions.ts` | `CURRENT_VERSION` (currently `6.000`) |
| `src/style.css` | All styles |
| `index.html`, `vite.config.ts`, `tsconfig.json` | Build setup |
| `worker.js` | Plain Worker: serves `dist/` (used for preview and normal deploys) |
| `worker.release.js` | Live release Worker: serves `/v5/` before the release time, `/v6/` after it |
| `site.manifest.json`, `site.live.manifest.json` | Freebuff Sites deploy manifests |
| `site-id.txt` | Freebuff Sites site ID |
| `server/freebuff-chat.mjs` | Small helper for the Freebuff API (optional, needs `FREEBUFF_API_KEY`) |

`EVENT_TARGET_MS` is in `src/ui/templates.ts`. The release time is `RELEASE_AT` in `worker.release.js`.

## Deploy

### 1. Freebuff Sites (current method)

Deploy the manifest with the Freebuff Sites tool:

1. `npm run build` (except for the release Worker, which uses `dist-live/`).
2. Deploy `site.manifest.json` to the `preview` environment first and check it.
3. Deploy to `production` only with the owner's OK. Use a new `requestId` for each deploy.

The release Worker is deployed from `site.live.manifest.json`. `dist-live/` must contain `v5/` (v5.002 build) and `v6/` (v6.000 build). Freebuff Sites has no rollback, so keep a copy of every build you deploy.

### 2. CI deploy with Cloudflare (GitHub Actions or GitLab CI)

The repo has:

- `.github/workflows/ci.yml`: typecheck and build on every push and pull request.
- `.github/workflows/deploy.yml`: manual production deploy with Wrangler.
- `.gitlab-ci.yml`: `check` stage on every pipeline, manual `deploy` job on the default branch.
- `wrangler.jsonc`: Worker name `site-4dbc81c20eeb44d790962f1bedcfc967`, entry `worker.js`, assets from `dist/`.
- `scripts/check-release.mjs`: blocks a deploy before the v6 release time. Manual dispatches can skip it only with the explicit `force_before_release` input (GitHub).

To turn this on, the repo owner adds these secrets (never put them in a file):

| Secret | Where | Value |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | GitHub: Settings → Secrets and variables → Actions. GitLab: Settings → CI/CD → Variables (masked). | A Cloudflare API token for account `6e5a40dd9362fb315de7ecbaad2ca12b` with Workers Scripts edit permission |
| `CLOUDFLARE_ACCOUNT_ID` | Same place | `6e5a40dd9362fb315de7ecbaad2ca12b` |

The CI deploy path was written without a Cloudflare token, so it is **not tested yet**. Test it on preview first, or use it after the release time. After 2026-12-20 12:01:00 UTC, a CI deploy replaces the release Worker with `worker.js`, which serves `dist/` (v6.000 and later) directly.

## Notes for reviewers

- `npm run typecheck` and `npm run build` are the two checks. Both pass on this commit.
- The JS bundle is about 1.3 MB minified. Source maps are off.
- Do not deploy v6 to production before 2026-12-20 12:01:00 UTC. Use the preview environment for tests.
- Known gaps: audio output, touch input, and some visual states were not verified in a real browser by a person. Check them when you change them.
- No license file is included yet. The owner can add one.
