# Pelagic Sanctuary — Top 100 Upgrades

Ranked backlog generated 2026-12-07 from the shipped build (`37f888b`).
Status: **NOW** = implemented this sprint · **BACKLOG** = worthwhile, deferred with reason · Tags: effort S/M/L.

Sprint outcome (same day): all NOW items implemented except #16 (verified already-correct,
no change needed) — see SWARM.md for the verification record. Items below keep their
original NOW/BACKLOG tags as the plan of record; BACKLOG items remain open work.

Missing-features sprint (same day, after v0.2.0): ending sequence, interactive tutorial,
atlas fast travel + GLB fish recentring, persistent named offspring, daily tide challenges,
photo management (delete/download), save export/import, PNG manifest icons, EN/ES i18n
groundwork — implemented and probe-verified (see SWARM.md). Still deferred by design:
multiplayer/co-op, ad breaks, native wrappers, full localisation, landmark journal,
real GLB animation clips (sway is procedural), gamepad remapping.

Deferred-items sprint (same day, after 242e14c): real animated GLB fish (Quaternius Swim
clips via AnimationMixer), local co-op player 2 (arrows/second gamepad), CrazyGames
midgame/rewarded ads (official SDK API, mute-during-ad, throttled), full static-UI
localisation EN/ES (43 keys; canvas/dynamic strings remain English), Capacitor Android
wrapper (debug APK built successfully; release signing is a store step). Still open:
online multiplayer (needs backend), landmark journal, gamepad remapping, native iOS
wrapper (needs macOS/Xcode), photo thirds overlay shipped in CSS only.

## Gameplay (1–18)
1. Seed initial nearby creature population (12 at 16–65 m) — DONE pre-sprint (QA round).
2. Guarantee edible food near spawn (activate starter foods within 25 m on first update) [S] — NOW
3. Far-agent steering at half rate (distance LOD beyond 120 m) [M] — NOW
4. Eat-chain bonus XP (consecutive eats <5 s build a multiplier, toast on chain milestones) [S] — BACKLOG (needs balance pass with human playtest)
5. Growth-level celebration (toast + burst + sting on level-up, if missing) [S] — NOW
6. Low-oxygen audio cue for air-breathers with 4 s cooldown [S] — NOW
7. Surface beacon hint when air-breather oxygen <30% (objective text override) [S] — BACKLOG (objective system interplay)
8. Minimal-mode HUD bond/ability readiness pips under bars panel [S] — BACKLOG (canvas HUD polish pass together)
9. First-entry zone discovery toast + journal habitat credit hardening [S] — NOW (verify + fix if absent)
10. Landmark discovery journal entries (named floes/glow wells charted in guide) [M] — BACKLOG (world+main feature)
11. Undiscovered-creature proximity ping in minimal HUD [S] — BACKLOG (with #8)
12. Duel outcome summary line in guide journal (already counted) [S] — BACKLOG
13. Sessile-species playtest pass (tube worm/anemone/coral pacing) [M] — BACKLOG (needs human session)
14. New-tide seed also re-rolls ambient GLB fish centres (determinism check) [S] — BACKLOG (verify first)
15. Photo-mode composition: thirds-grid overlay while photo frame shows [S] — BACKLOG (CSS overlay, cheap later)
16. Calm-mode world slowdown also calms ambient GLB orbits [S] — NOW (motionScale already freezes; verify)
17. Predator proximity vignette pulse in minimal mode [S] — BACKLOG (with #8)
18. Species mastery unlock parade in guide (rank thresholds list) [S] — BACKLOG

## Visuals (19–32)
19. GLB ambient fish tail-sway yaw oscillation (speed/length-scaled) [S] — NOW
20. GLB fish pitch tied to bob phase [S] — NOW
21. Kenney plant sway in currents (per-holder phase) [S] — NOW
22. Ambient plankton motes (recycled Points cloud around camera) [M] — BACKLOG (perf risk on low-end)
23. Boot overlay staged progress text (terrain/creatures/world) [S] — BACKLOG (boot is fast on GPU)
24. Menu backdrop: live ocean behind menu sheet [L] — BACKLOG (state-machine change)
25. Respawn fade + “carried back” polish already present — verify timing [S] — BACKLOG
26. Photo frame rule-of-thirds (#15) [S] — BACKLOG
27. God-ray/caustic intensity by depth audit [S] — BACKLOG (shader tuning needs GPU screenshots)
28. Night bioluminescence bloom strength audit [S] — BACKLOG
29. Kenney rocks: tint to match seabed palette [S] — NOW (with plant tint approach in previous round; apply mild grey-teal multiply)
30. Pixel-sprite mode: generate urchin sprite (only missing body) [M] — BACKLOG (art generation pipeline)
31. Card art: painted canvas fallback gains thumb-like gradient depth [S] — BACKLOG
32. Transition fade when entering deep/polar zones [S] — BACKLOG

## Audio (33–42)
33. Master-bus DynamicsCompressor limiter (prevents sum clipping at max volumes/intensity) [S] — NOW
34. Boost whoosh (filtered noise burst on boost press) [S] — NOW
35. Low-oxygen warning tone (#6 audio half) [S] — NOW
36. Persist mute preference across reloads [S] — NOW
37. Spatialised discovery chime (StereoPanner by relative direction) [M] — BACKLOG
38. Zone music intensity smoothing on zone change [S] — BACKLOG (current setZone steps)
39. Foot/bubble trail sounds while bursting (throttled soft bubbles) [S] — BACKLOG (noise fatigue risk)
40. Motif jingles volume tied to music slider (verify) [S] — NOW (verify + fix if absent)
41. AudioContext interruption resume on visibility return [S] — BACKLOG
42. Sample-rate/device guard for decode failures (already warned) [S] — BACKLOG

## UI/UX (43–58)
43. Lazy menu card art via IntersectionObserver (199 canvases currently drawn upfront) [M] — NOW
44. `content-visibility:auto` on menu cards [S] — NOW
45. Zone chips show creature counts [S] — NOW
46. Search clear (×) button [S] — NOW
47. “Continue as …” quick-pick from last played creature [S] — NOW
48. Camera sensitivity setting (persisted) [M] — NOW
49. FOV setting (persisted, 50–80°) [S] — NOW
50. Invert-Y look setting (persisted) [S] — NOW
51. Escape closes topmost overlay (settings→pause, atlas/guide→close) [S] — NOW
52. Focus trap inside open dialogs [M] — NOW
53. Pause sheet creature/depth/zone summary line [S] — NOW
54. Touch-specific onboarding wording on coarse pointers [S] — NOW
55. Canvas grab/grabbing cursors + `touch-action: manipulation` on buttons [S] — NOW
56. Menu grid virtualisation beyond lazy art [L] — BACKLOG
57. Settings reset-to-defaults button [S] — BACKLOG (with #48–50 follow-up)
58. HUD scale setting for small screens [M] — BACKLOG

## Accessibility (59–68)
59. Screen-reader live status (zone/objective/health-band, throttled, change-only) [M] — NOW
60. Dialog focus trap (#52) [M] — NOW
61. Default reduced-motion from OS `prefers-reduced-motion` [S] — NOW
62. Canvas elements labelled (`#game` desc, `#hud` aria-hidden) [S] — NOW
63. Low-oxygen/red-threat cues not colour-only (text lines) [S] — NOW (HUD text)
64. Full keyboard menu completion audit (cards are buttons; Enter flows) [S] — BACKLOG (battery verifies Tab + arrows; add Enter-flow check)
65. `prefers-contrast` support [M] — BACKLOG
66. Larger HUD bar labels (10→11 px) [S] — NOW
67. Colour-independent danger shape (edge pulse exists via vignette) [S] — BACKLOG
68. Screen-reader-only game summary in pause (creature/zone/depth/xp) [S] — NOW (with #53, same element)

## Performance (69–78)
69. HUD render throttle to ~15 Hz in playing state [S] — NOW
70. Photo storage downscale (max 640 px JPEG for IndexedDB/cloud; download stays full PNG) [M] — NOW
71. Far-agent half-rate steering (#3) [M] — NOW
72. Menu lazy art (#43) [M] — NOW
73. Cards content-visibility (#44) [S] — NOW
74. Split three/addons (GLTF/EXR loaders) out of main chunk [M] — BACKLOG (chunk audit first)
75. Menu portrait canvas reuse (single canvas already) [S] — BACKLOG
76. Ecosystem spatial-grid rebuild already once/frame — audit duels path [S] — BACKLOG
77. Terrain chunk counts by GPU tier [L] — BACKLOG
78. Asset preload hints for HDRI/first GLBs [S] — BACKLOG (may compete with boot)

## Robustness & Data (79–90)
79. Catalog integrity script (all 199 defs: fields, zones, bodies, biology ids, ranges) wired into verify [M] — NOW
80. Unit tests (node:test) for rng/math/validation/keymap pure logic [M] — NOW
81. WebGL context-loss overlay with reload action [M] — NOW
82. Journal/profile save failures warn once (not silent) [S] — NOW
83. Cloud save legacy-version warning (migration stub) [S] — NOW
84. Look-sensitivity/invert/FOV settings input guards (clamp finite) [S] — NOW (with #48–50)
85. Deterministic-seed unit checks (Rng streams) [S] — NOW (with #80)
86. Save-data schema fuzz spot-checks (corrupt localStorage boot) [M] — BACKLOG (battery extension)
87. Photo IndexedDB quota behaviour (eviction already; verify under pressure) [M] — BACKLOG
88. Creature stat outlier report (speed/size/rarity distributions) [S] — NOW (via #79 report output)
89. `prefers-reduced-motion` boot default (#61) [S] — NOW
90. Long-press context menu suppression on canvas/touch controls [S] — NOW

## Platform & Release (91–100)
91. CI workflow (typecheck + unit + catalog-check + build + smoke on push/PR) [M] — NOW
92. Repo README (run, controls, scripts, asset licences, structure) [S] — NOW
93. Version bump 0.1.0 → 0.2.0 (features shipped; SW cache rotates by design) [S] — NOW
94. Steam packaging guard: loud warning when test AppID 480 is used [S] — BACKLOG (steam tooling owners; note in README)
95. PNG app icons 192/512 for manifest/installability [M] — BACKLOG (needs rasteriser; SVG icon exists)
96. `verify` chain includes unit + catalog gates [S] — NOW
97. Evidence directory per QA run under os.tmpdir (already) + battery summary file [S] — BACKLOG
98. Electron/Steam smoke (`steam:dev` headless invalid — document manual check) [S] — BACKLOG (note in README)
99. CrazyGames SDK error surfacing (init failure already warns) [S] — BACKLOG
100. Release checklist doc (version bump, SW cache, steam appid, notes) [S] — NOW (in README)
