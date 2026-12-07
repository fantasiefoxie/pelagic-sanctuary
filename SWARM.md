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
- Browser probes: all 24 HF assets HTTP 200 in-game; menu thumbs visible (Great White/Whale Shark/Blue Tang); smooth GLB fish glimpsed at fog distance (heading sign not close-up confirmed — FISH_FORWARD_X_SIGN in world.ts is the one-constant flip point).
- Not committed: changes are in the working tree for review (25 modified files + SWARM.md + public/ASSETS.md + 145 asset files).

## Rules
- No file edits while final verification is in flight.
- Every external asset has source+licence in public/ASSETS.md.
- DOM ids in index.html are a hard contract for scripts/*.mjs.
- Verdicts: PASS / BLOCK / HOLD, findings blocker/major/minor/nit.
