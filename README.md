# Pelagic Sanctuary

An open-ocean browser game: choose from 199 creatures, slip into the water, eat, grow, bond, and chart the sea.

## Quick start

```sh
npm install
npm run dev      # start the Vite dev server
npm run build    # generate sprites, typecheck, and build for production
npm run preview  # preview the production build locally
```

## Scripts

| Script | Description |
| --- | --- |
| `npm run verify` | Full gate: unit tests, catalog check, `build`, then `smoke`, `juice-audit`, and `playtest`. |
| `npm run verify:full` | Like `verify`, but runs `juice-audit -- --all`. The juice audit supports sharding with `--offset`, `--limit`, and `--port` so the full run can be split across sequential shards, e.g. `npm run juice-audit -- --offset 0 --limit 25 --port 4176`. |
| `npm run typecheck` | TypeScript typecheck only (`tsc --noEmit`). |
| `npm run test:unit` | Node:test unit suite for RNG/math/validation/keymap (`scripts/unit-test.mjs`, `tests/`). |
| `npm run check:catalog` | Catalog integrity check over all 199 creatures (`scripts/catalog-check.mjs`). |
| `npm run smoke` | Playwright smoke test driving the creature menu and core flows (`scripts/smoke.mjs`). |
| `npm run juice-audit` | Visual/juice audit of creature presentation (`scripts/juice-audit.mjs`); accepts `--all`, `--offset`, `--limit`, and `--port`. |
| `npm run playtest` | Automated playtest (`scripts/playtest.mjs`). |
| `npm run qa:battery` | QA battery covering menu, search, art modes, and gameplay entry (`scripts/qa-battery.mjs`). |
| `npm run catalog` | Regenerate catalog data (`python3 tools/generate_catalog.py`). |
| `npm run steam:dev` | Build, then launch the Electron Steam shell for local development (`electron steam`). |
| `npm run steam:package` | Build, then package the Steam build (`tools/package-steam.mjs`). |

## Controls

From the in-game onboarding screen (the pause screen adds `T` to calm and mouse-wheel zoom):

| Action | Keyboard / mouse | Touch | Gamepad |
| --- | --- | --- | --- |
| Move | WASD / arrow keys | Touch joystick | Left stick |
| Look | Drag the water · IJKL | Drag | Right stick |
| Burst | Shift · A | SWIM button | A button |
| Eat | E | EAT button | X button |
| Species gift | Q | CALL button | RB |
| Bond | R | BOND button | D-pad |
| Photograph | F | PHOTO button | — |
| Guide / pause | M / P, or the top-right buttons | Top-right buttons | — |

## Assets and licences

Creature art assets include 145 CC0 files sourced from Hugging Face; see
[`public/ASSETS.md`](public/ASSETS.md) for the full asset index and provenance.
CC0 assets require no attribution, though the index is kept for traceability.

## Repository layout

| Path | Contents |
| --- | --- |
| `src/game/` | Gameplay systems and creature behaviour. |
| `src/core/` | Shared core utilities (RNG, validation, persistence helpers). |
| `src/ui/` | Menu, HUD-facing UI, and overlays (`menu.ts`). |
| `scripts/` | Verification and QA drivers: `smoke.mjs`, `juice-audit.mjs`, `playtest.mjs`, `qa-battery.mjs`, `catalog-check.mjs`, `unit-test.mjs`. |
| `tests/` | Node:test unit suites for core pure logic. |
| `UPGRADES.md` | Ranked 100-item upgrade backlog with sprint statuses. |
| `tools/` | Generators and packaging: catalog and sprite generation, Steam packaging. |
| `public/assets/` | Static public assets, including creature thumbnails and the asset index. |

## Steam notes

- `tools/package-steam.mjs` reads the Steam App ID from the
  `PELAGIC_STEAM_APPID` environment variable, falling back to the test
  App ID `480` when it is not set. Set `PELAGIC_STEAM_APPID` to your real
  App ID before packaging a release build.
- `npm run steam:dev` launches the Electron shell and needs a display;
  verify it manually in a desktop session rather than headlessly.

## Release checklist

1. Bump the `version` in `package.json` — the service-worker cache name derives from it.
2. Run `npm run verify` and `npm run qa:battery`.
3. Set the real Steam App ID via `PELAGIC_STEAM_APPID` (do not ship test App ID `480`).
4. Write release notes describing the changes in this release.
