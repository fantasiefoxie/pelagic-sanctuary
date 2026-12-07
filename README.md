# Pelagic Sanctuary

An open-ocean browser game: choose from 199 creatures, slip into the water, eat, grow, bond, and chart the sea.

## New in 0.2.0

- **An ending to chart:** a "sanctuary is charted" overlay once all four waters have been visited and fifty neighbours met — then keep swimming.
- **Daily tides:** a "Today's tide" daily challenge in the creature menu, tracking today's tasks (with a done state when complete).
- **Atlas fast travel:** swim directly to the reef, open blue, the deep, or polar seas from the world atlas (or return to the shallows).
- **Named offspring:** young raised by bonding can be given names.
- **Photo management:** kept moments in the field guide link to a downloadable PNG, and stored photos can be deleted from the album.
- **Language groundwork (partial):** English/Español language selection in Settings, with `data-i18n` hooks on the main menu, pause, guide, atlas, onboarding, and settings strings (coverage is partial for now).
- **PNG app icons:** `public/icons/icon-512.png` (512×512) and `public/icons/icon-192.png` (192×192) for the web app manifest / install icons.
- **Animated ambient fish:** ambient fish swim through the scene to bring the water to life.
- **Local co-op:** when enabled from the pause screen, a second player (P2) can join using the arrow keys or a second gamepad; P2 eats automatically on contact, and bonds with Enter.
- **CrazyGames ads:** midgame and rewarded ads are shown only when the CrazyGames SDK is present, with audio muted during ads.
- **Full static-UI localisation (EN/ES):** static UI strings are localised in English and Español; dynamic strings remain English.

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

## Native Android (Capacitor)

The production web build can be packaged as a native Android app with [Capacitor](https://capacitorjs.com/); see `capacitor.config.json` at the repository root. The Electron shell in `steam/` already covers desktop.

Prerequisites:

- Node.js (and npm)
- JDK 21
- Android SDK

Steps:

```sh
npm install
npm i @capacitor/core @capacitor/android
npm i -D @capacitor/cli
npm run build
npx cap add android   # once, to create the android/ project
npx cap sync android
cd android && ./gradlew assembleDebug
```

The debug APK is produced at `android/app/build/outputs/apk/debug/`. The Capacitor `webDir` is `dist` (the production web build output), and app icons live in `public/icons`.

A debug APK is for development/testing and is not signed for release; configure signing via Android Studio / a keystore for store builds.

## Release checklist

1. Bump the `version` in `package.json` — the service-worker cache name derives from it.
2. Run `npm run verify` and `npm run qa:battery`.
3. Set the real Steam App ID via `PELAGIC_STEAM_APPID` (do not ship test App ID `480`).
4. Write release notes describing the changes in this release.
