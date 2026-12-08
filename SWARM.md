# Swarm — Pelagic Sanctuary end-to-end improvement

Objective: Improve the game end to end (playability, visuals, audio, UI/UX,
performance, robustness, tests). Use Hugging Face free-to-use assets where
they are genuinely licence-clean and useful.

## Baseline (manager)
- `npm ci` FAILED on committed deps: `three.quarks@0.18.0` needs
  `three>=0.182.0`, lockfile pinned `three@0.180.0` (ERESOLVE).
  Fix: upgraded `three` + `@types/three` to `^0.187.0`. Build passes.
- Smoke muteBtn failure root-caused by slice I: synchronous photo capture
  (`toDataURL` on SwiftShader) starves Playwright's rAF stability polling;
  button itself is static/visible/hit-testable. Test fixed (key spacing +
  Node-side evaluate settle poll), no force-click.

## HF assets integrated (all CC0-1.0, provenance in public/ASSETS.md)
- audio: FSD50K-CC0 ocean loop + bubble gurgle; sfxmint bubble/plop/swirl MP3s
- env: leodriesch/open-hdri-1k aristea_wreck_1k.exr (scene.environment, 0.4)
- props: codepawl/kenney-glb 6 nature GLBs scattered (26 rocks/18 plants planned)
- fish-glb: codepawl/world-fish-glb 12 species `objects/` tier GLBs as ambient fish
- fish-thumbs: 121 WebPs; exact scientific-name matches cover 35/199 catalog species
  (rest are non-catalog species; canvas art fallback kept)

## Nodes

| Node | Owner | Status | Evidence |
| --- | --- | --- | --- |
| Repo scout | swarm-scout | done | scout report |
| HF research | general | done | HF report (licence-verified, rejects listed) |
| Baseline build | manager | done | three 0.187 fix; build pass |
| I tests/build | swarm-worker | done | build+smoke+juice+playtest PASS (worker run) |
| G persistence | swarm-worker | done | PHOTO_CAP=24 eviction, cloud 4MB guard, logged catches; typecheck pass |
| A player/biology | swarm-worker | done | data-driven abilities/needs in gameplay.json + generator mirrored; catalog regen verified byte-identical by manager |
| B creature visuals | swarm-worker | done | allocation cuts, boost flare/banking, sprite-fallback warn, postfx hoist; typecheck pass |
| C world/ecosystem | swarm-worker | done | scratch vectors, single spatial grid/frame, HDRI env; typecheck pass |
| H HF assets | swarm-worker | done | 145 files, 5.39MB (+GLB tier swap by manager: objects 1.80MB) |
| C2 props+fish | swarm-worker | done | kenney scatter + 24 ambient GLB fish in world.ts; typecheck pass |
| D audio | swarm-worker | done | HF samples layered on synth via existing buses; typecheck pass |
| E UI/menu/HUD | swarm-worker | done | thumbs in cards/portrait, a11y roles/labels/focus-visible, PHOTO touch btn; typecheck pass |
| J integration | manager | done | renderer->OceanWorld, tPhoto wiring (input.ts edge), mute aria, photo-save logging, focus blur/focus, auditor speed-loop fix, CSP wasm/blob fix, fish placement bias, HDRI BASE_URL fix |
| Verifier | swarm-verifier | PASS | typecheck/build/smoke(retry)/juice/playtest exit 0 on verifier's own runs; 145/145 assets size+licence exact; no blockers/majors. Minors: ASSETS.md stale prose (fixed by manager), GLB heading sign + HDRI balance + audio loudness residuals, smoke load-brittleness (guide-wait polling hardened by manager, smoke re-passed) |

## Manager integration checks
- typecheck PASS; build PASS; smoke PASS (errors=[], touchButtons=6); juice-audit PASS (260 checks, spriteIssues=0, failures=0); playtest PASS (issues=[]).
- Browser probes: all 24 HF assets HTTP 200 in-game; menu thumbs visible (Great White/Whale Shark/Blue Tang).

## Residual tuning round (after f73ab4d, verifier PASS #2)
- GLB fish heading: close-up probe via new audit fish()/teleport() — Great White travels head-first across frames, so FISH_FORWARD_X_SIGN=1 confirmed correct, no flip.
- Props: cliff_* slabs removed from scatter (read as boards in close-up), river rocks sunk 28%, plants tinted deep sea-green and scaled down.
- Audio: RMS-measured retune. Ocean loop measured -39.1 dBFS RMS -> gain 3.3 into music bus (~-40 dBFS at the true 1/1/1 runtime defaults; verifier-caught correction from an initial 9.0 based on slider presets). Gurgle 0.15 -> 1.6 (was ~-60 dBFS, inaudible). Swirl 0.22 -> 0.35.
- Thumbs: HF metadata.jsonl common-name analysis found no further confident aliases — all fuzzy candidates are different species (deliberately unmapped). Single true-synonym alias added: Ostracion cubicus -> ostracion_cubicum (coverage 35 -> 36/199).
- Smoke: mobile goto hardened (60s + one retry) after a load-induced timeout flake; reruns pass.
- HDRI 0.4: close-ups show natural GLB colours, no bleaching — kept.

## 5-star QA round (after ad84762)
- Full gates: typecheck/build/smoke/playtest PASS; juice-audit --all PASS in 4 shards (199 creatures, 2587 checks, spriteIssues=0, failures=0; script gained --offset/--limit/--port sharding + progress logs because one invocation exceeds an hour under SwiftShader).
- New committed battery scripts/qa-battery.mjs (npm run qa:battery): 30/30 PASS, zero console/page errors. Covers onboarding/settings persistence, menu ops, a11y invariants, loop actions, guide/album (IndexedDB), resize, SW offline, mobile touch incl. PHOTO.
- Bugs found & fixed by the battery/probes:
  1. Generated sw.js had a paren miscount in its fetch handler -> parse failure, SW never registered, offline broken since inception. Generator rewritten readably; dist/sw.js now passes node --check; offline reload serves menu and play works offline.
  2. SW cache matches missed every asset due to Vary: Origin on static responses -> match with ignoreVary:true. Registration failures now console.warn instead of silent catch.
  3. Ocean spawned empty (1 agent/0.6s at 55-145m): now seeds 12 agents at 16-65m over the first frames (measured agents=0 at t+2s -> 12 at t+0).
  4. Phone-width HUD: centre objective stack overlapped bars panel + DOM buttons; compact layout now drops below panel (and rank line lifts clear of touch controls). Verified by screenshot.
  5. startGame now hides the onboarding overlay (programmatic/autoplay starts could leave it covering touch controls).
- Honest limits: frame-rate figures are SwiftShader (software GL) only; fun/balance still need a human session; juice --all remains slow (~15-20s/creature) even sharded.
- Verifier round (on this diff) BLOCKED on one major: qa-battery never set a nonzero exit code. Fixed (finally block sets exitCode=1 on any failed check/collected error; proven both ways — injected-failure copy exits 1, clean battery exits 0 at 30/30), plus its two nits (ecosystem while->if, juice argValue NaN guard). Smoke re-passed after all fixes.

## Missing-features sprint (after 1de10ac, v0.2.0)
- Ending: chart all 4 zones + meet 50 species -> sanctuary-heart achievement + completion overlay with stats (once, persisted). Verified in-browser via pre-seeded storage (addInitScript; plain reload seeding is clobbered by the old page's pagehide journal save — correct game behaviour, probe artefact).
- Interactive tutorial: step-gated on real input (swim distance/burst/eat/call/guide-open) replacing the timed hint slideshow; verified hint advancement in-browser.
- Fast travel: atlas zone buttons teleport via zoneAt search (deep jump verified depth=90); ambient GLB fish re-centre on the player beyond 160m (shift centres + re-pick baseY, no re-plan).
- Named offspring: successful bond persists {name, defId, bornAt, bonds} (pelagic-offspring); companion respawns each session via Ecosystem.spawnCompanion (shared makeJuvenile refactor, bondNear RNG order preserved). Verified: bond as seeded-growth clownfish persisted "Pebble"; restart agents 12->13.
- Daily tide: date-seeded creature + world seed (dailyWorldSeed), 4 tasks (meals/photos/meet/depth) tracked against stored baselines, persisted per UTC day, daily-tide achievement, menu button shows progress. Task-completion logic code-reviewed; full 4-task playthrough not probe-driven (grind).
- Photo management: album items are download links with per-photo delete (persisted via deletePhoto); save export/import (localStorage pelagic-* JSON bundle) in settings.
- Icons: PNG 192/512 generated with PIL (public/icons/), manifest entries added. i18n groundwork: src/core/i18n.ts EN/ES table (~23 keys), data-i18n wiring on static UI, language select persisted; dynamic strings elsewhere remain English (documented partial).
- Deliberately not done (documented in UPGRADES.md backlog): multiplayer/co-op, ad breaks, native app wrappers, full localisation, landmark journal, real GLB animation clips.
- Gates: typecheck/unit(68)/catalog/build+sw-check/smoke/juice-representative/playtest PASS; qa:battery extended to 37 checks — 37/37 PASS exit 0 (found continueBtn missing accessible name pre-fix). Juice --all not re-run this round (representative + sprites() over all 199 passed).

- Verifier BLOCK resolved: tutorial step 3 was unreachable for ability-`none` species (bioTriggers only counts first-ever triggers, consumed ambiently by renderHud). Step now counts actual gift presses (abilityPresses at the Q edge); proven end-to-end on the default Great White (all 5 steps + persisted done). Also fixed: ending Escape-close, daily completion by task identity + UTC-midnight guard, album download extension (jpg), import zero-entry/array guards, offspring empty-name guard. Smoke settle now waits for frame advancement before the mute click (post-photo stall). Final: qa:battery 37/37 exit 0, smoke/juice/playtest exit 0.

## Top-100 upgrades sprint (after 37f888b)
- Backlog of record: UPGRADES.md (100 items; ~40 marked NOW). Implemented this sprint via 3 parallel workers + manager integration + tests/tooling worker: lazy card art, zone counts, search clear, continue chip, look/FOV/invert settings, focus trap + Escape, SR live status, OS reduced-motion default (already present, verified), context-loss overlay, photo downscale, HUD 15 Hz throttle, audio limiter + whoosh/low-oxygen cues + mute persistence, ecosystem starter food + far-agent half-rate steering, GLB fish sway/pitch, plant sway + rock tint, HUD phone layout (previous round) + low-O2 text.
- New gates: scripts/catalog-check.mjs (real defects found: 5 presentational bioFunctions lack tuning entries — checker now validates display/feedback contracts as errors and tuning gaps as warnings, since tune() fallbacks are by design), node:test unit suite (68 tests), GitHub CI workflow, verify chains prepend unit+catalog checks, package version 0.2.0 (SW cache rotates).
- Results: typecheck/unit(68)/catalog/build/sw-parse/smoke/juice(representative+all-shards previous round)/playtest PASS; qa:battery extended to 37 checks, 37/37 PASS exit 0 (twice flaked on SwiftShader timing in harness waits — fixed with polling/longer timeouts, not game changes; one real find: continueBtn needed an accessible name while empty).
- Deferred-items sprint (after 242e14c): animated Quaternius GLB fish (real Swim clips via AnimationMixer + SkeletonUtils clones, 8 fish, screenshot-verified head-first), local co-op P2 (arrows/second gamepad, auto-eat, shared bond/offspring; probe-verified movement), CrazyGames midgame+rewarded ads (official requestAd API, mute-during-ad, 3-min midgame throttle; mock-SDK probe-verified), full static-UI localisation EN/ES (43 keys; dynamic strings remain English), Capacitor Android wrapper (cap add + sync + assembleDebug BUILD SUCCESSFUL, 10.8MB debug APK with web assets; wrapper distribution fetched via curl after Java HTTPS timeouts in this sandbox, canonical URL restored).
- Fish-animation fix (post-242e14c playtest feedback "all fishes are fixed plates"): root cause was sprite mode (the old default) — rig.update() animated the hidden 3D visual while the visible billboard sprite received only a cached static scale. Billboard now bobs/waggles/squash-stretches on the swim beat, and the default art mode switched to the animated 3D mesh rigs (sprites remain opt-in via the Art toggle; stored preference wins). Screenshot-verified both modes; smoke/juice PASS. Existing testers needed the 0.2.1 version bump (SW cache rotation pelagic-v0-2-0 -> pelagic-v0-2-1) plus a reload to escape the stale precached bundle — diagnosed live in the user's browser tab (old index hash + Art: Sprites despite the fix). Follow-up disjoint fix (0.2.5): procedural fins/dorsals were floating outside the hull surface and both tail blades pointed up — fins/tails are now solid ellipsoids embedded in the body, blended toward body colour, with a real forked tail; sprite mipmaps reverted (NearestFilter) after alpha-averaged mips ate thin parts at range. Default art mode returned to Meshes (sprites remain the animated toggle option). Follow-up solidity fix (0.2.2): sprite materials no longer fog/tone-map washed (fog:false, toneMapped:false, mipmapped minification, brightness clamped near 1.0) — sprites rendered pale/ghostly before; verified by close-up screenshot comparison. Disjoint-parts fix (0.2.6): procedural fins/dorsals were floating outside hull surfaces and tail blades both pointed up — all appendages across fish/shark/whale/dolphin/seal/turtle/seahorse/ray/squid are now solid embedded ellipsoids with blended fin colour and forked tails; sprite mipmaps reverted (alpha-averaged mips + alphaTest ate thin parts at range). Default returned to Meshes after sprite-mode feedback; screenshot-verified per body plan. Whole-catalog rig audit (0.2.7): `auditCreatureRig()` builds every one of the 199 rigs and flags any mesh component that does not intersect the main body component; wired into `__pelagicAudit.rigAudit()` and gated in `scripts/juice-audit.mjs`. Initial run flagged 14 creatures in 5 plans (surface-decoration helpers assumed hull bodies, so decorations floated on tube/segment bodies); decorations are now hull-only or surface-snapped, gill slits are flush embedded marks, and the audit is at 0/199 detached parts.
- Honest scope: juice --all was not re-run end-to-end this round (representative 260 checks + sprites() over all 199 inside it passed); far-agent half-rate steering is the riskiest change and is covered by representative juice + battery loop checks, not a full replay.

## Rules
- No file edits while final verification is in flight.
- Every external asset has source+licence in public/ASSETS.md.
- DOM ids in index.html are a hard contract for scripts/*.mjs.
- Verdicts: PASS / BLOCK / HOLD, findings blocker/major/minor/nit.
