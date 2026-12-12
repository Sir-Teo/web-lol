# Reference validation specification

Design review: September 13, 2026. Read with [the complete design](DESIGN.md), [research sources](RESEARCH.md), and [milestones](ROADMAP.md). This specifies future measurements; it does not claim that native reference captures exist.

## Design decision

Build a desktop 3D game with one human and nine local bots, a complete three-lane match, and reference pacing. TypeScript owns a fixed-step planar simulation; Three.js presents terrain, animation and effects; HTML/CSS presents the match HUD; Web Audio presents simulation events. Ship versioned static files and keep all match decisions local. Practice, pause, saves and replay are first-class tools for both players and fidelity testing.

This architecture can reproduce a rich solo match without an application backend. It cannot provide trusted competitive rankings or dependable internet matchmaking on its own. Peer transport still has connection establishment and relay considerations. [MDN WebRTC connectivity](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Connectivity)

The highest quality route is to measure one complete champion and lane interaction, then extend the same verified systems to the full match. Completing increasingly small particles without validating camera, combat and a playable match would leave major fidelity questions unanswered. Finish isolated effects through bounded acceptance cases, then return to the larger milestone.

## Evidence inventory and boundaries

| Evidence available in this workspace | Useful for | Still missing |
|---|---|---|
| Versioned champion records and normalized parameters | Stats, authored timelines, source identifiers | Complete executable spell semantics and server-side overrides |
| Source terrain, placements and navigation grid | Geometry, landmark alignment, height, blockers | Matched camera fit and native path comparisons |
| Skinned models and atomic animation clips | Silhouette, rigs, individual poses | Full transition/event graphs and measured playback behavior |
| Particle records, textures and local adapters | Authored dimensions, colors, curves, source provenance | Native defaults, orientation, phase, color-space and blend calibration |
| Local simulation and browser regression tests | Reproducibility and implementation consistency | Independent evidence that the implementation agrees with League |
| Practice performance reports | Identifying present costs | Nine-bot, complete-objective, final-effects device certification |

Use [map provenance](MAP-ASSETS.md), [asset pipeline](ASSETS.md), [Ashe E evidence](ASHE-E.md), and [current progress](PROGRESS.md) as entry points. Do not treat uncommitted runtime work as a completed milestone.

Freeze standard PC Summoner's Rift 26.18 for this design, with an explicit client build and hotfix cutoff for every capture. The official patch was published September 9, 2026. Its changes do not define every inherited rule, and other modes on the page must be excluded. [Official patch notes](https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-18-notes/)

Data Dragon supplies versioned static data, with documented update and regional-version caveats. Use it as an input to a specification, not as an executable game engine. [Riot Data Dragon documentation](https://developer.riotgames.com/docs/lol#data-dragon)

### Optional REA analysis

Use [REA](https://github.com/morluto/rea) locally when a question about a
compiled artifact is not answered by source or existing captures. Start with
one question, such as which built chunk contains an effect adapter. Pin the
tool version and limit its inputs to the relevant artifacts you have permission
to inspect. For a static JavaScript pass, run the pinned CLI in a network-disabled
environment with read-only access to the staged bundle:

```sh
rea analyze-javascript-application /absolute/path/to/staged-js --json > rea-evidence.json
```

Keep the raw evidence local. In the capture packet, record the REA version,
artifact hash, observed code path and what the analysis did not establish.
Confirm behavior with gameplay captures or a regression test before using a
finding to change the game. A static graph does not show which chunks actually
load during a match or establish native timing, server rules, or visual parity.
REA is a research tool, not a gameplay dependency or background scheduler.

## Capture packet

Each experiment must retain the original capture plus a small machine-readable sidecar containing:

```text
experiment_id, question, game_mode, patch, client_build, hotfix_cutoff
champion, skin, level, ranks, items, runes, buffs, team
world_location, target_location, relevant_unit_radii
viewport_pixels, device_scale, HUD_scale, camera_zoom, graphics_settings
capture_rate, frame_timestamps, input_observation_method
setup_steps, ordered_actions, repetitions, observed_events
source_files_and_hashes, local_build, local_scenario_id
measurement_uncertainty, result, known_deviations
```

Record unavailable fields as unknown. Record video frame timestamps rather than assuming constant frame rate. An input overlay or synchronized input trace is required to measure input-to-feedback delay; ordinary gameplay footage cannot reveal the exact physical keypress time. Reference network conditions can affect observed action timing and belong in the record when known.

Use at least five repeats for the first timing experiment as a proposed screening minimum. Increase repetitions when results vary or lie near a decision boundary. At 60 fps, a visible transition is bounded by adjacent frames about 16.7 ms apart; comparing two uncertain endpoints can have larger uncertainty. Do not present a sub-frame result without a supporting measurement method.

Keep raw observations, normalized values and implementation choices in separate fields. Unknown probability distributions remain unknown even when a source supplies a minimum and maximum.

### Compare registered stills locally

Use the [still comparator](../tools/qa/compare-visual.mjs) on one matched pair at
a time. Start CAM-01 with blue base, red base, mid lane, and river as separate
scenarios. For HUD, scoreboard, shop, and other surfaces with native
counterparts, register the open panel, interaction state, text/scale settings,
and viewport separately. The map inspector and browser-only menus and dialogs
use browser baselines; they do not have a native visual gate.

```sh
node tools/qa/compare-visual.mjs artifacts/visual/packet.json \
  --diff artifacts/visual/heatmap.png > artifacts/visual/report.json
```

In the comparison JSON (`format: 1`), set `scenario` to a stable identifier and
`route` to `/` or `/map.html`. The `reference` and `candidate` objects each have
an `image` path relative to the packet (absolute paths also work), that
file's lowercase `sha256` (for example, from `shasum -a 256`), a `provenance`
note identifying the capture and its detailed sidecar, and a `setup` record.
Record these keys independently for both captures:

| `setup` key | Record |
|---|---|
| `viewport` | `{ "width": 1920, "height": 1080 }` in actual image pixels, not browser CSS pixels |
| `deviceScale`, `hudScale` | Numeric factors, where `1` means 100%; record how platform settings map to them |
| `colorSpace` | `"srgb"`; confirm both captures use sRGB |
| `camera` | Comparable pose/target, orientation, lock mode and zoom; use a named setup for repeated captures |
| `graphics` | Comparable graphics, post-processing, and capture settings |
| `state` | Team, location, units, panel state and animation time relevant to the shot |

Use agreed descriptions for matched conditions and preserve each platform's
original settings in its sidecar. Actual projected positions are measured,
not part of setup equality. Keep originals intact. Inputs are opaque,
non-interlaced, 8-bit RGB or RGBA still PNGs (up to 32 Mi pixels). The
comparator uses raw samples without profile conversion, cropping, registration
transforms, resampling, or masks. If a capture needs color normalization or
extraction from video, retain the original and use the derived still as
`image`. Record the original's hash, the transform, and any source frame
timestamp in the capture sidecar.

For browser captures, use `"source": "browser"` and record `build` (commit,
pack ID, or equivalent unique local build identifier). Generated fixtures use
`"source": "synthetic"`. Native references instead require `"source": "native"`,
`"authorized": true`, `"patch": "26.18"`, `"clientBuild": "16.18.8175716"`,
and `"hotfixCutoff": "2026-09-09"`. The native mode requires an independently
captured still, a browser candidate, and landmarks for a scenario on `/`.
`authorized` and the setup entries are the operator's attestations, not
facts the tool can independently verify. Keep authorized captures local and
do not include them in the offline pack or repository.

Add `limits: { "channelDeltaThreshold": 0, "maxOutlierFraction": 0, "basis": "..." }`.
Choose limits from repeat captures and record the calibration in `basis`.
Setting both limits to zero requires exact equality, which is appropriate for
deterministic local fixtures but not a default native tolerance.
An outlier has at least one absolute RGB channel
delta **greater than** `channelDeltaThreshold` (0–255). `maxOutlierFraction`
is a fraction of all viewport pixels (0–1). Optionally add
`landmarks: { "maxErrorPx": 1.5, "points": [{ "id": "tower-base", "reference": [840.5, 310], "candidate": [841, 310.5] }] }`.
Mark corresponding positions independently in image pixels from the top left.
CAM-01 should include several landmarks spread across each view to reveal
scale and orientation errors.

The JSON report gives counts, the maximum channel delta, an outlier bounding
box, and signed offsets and Euclidean errors for any landmarks. The optional
heatmap uses black for identical pixels, amber for changed pixels within the
channel threshold, and red above it. The heatmap path is relative to the
working directory, and existing files are not overwritten. Exit `0` means both configured
limits passed, `1` means a measured limit failed (the report is still emitted),
and `2` means invalid input or an I/O failure. `local-only` never satisfies a
native gate. `native-reference` describes the registered inputs; even a
passing pair is not parity certification. Keep timing and input comparisons
separate.

### Capture and compare the browser matrix

The [capture runner](../tools/qa/capture-visual.mjs) starts a loopback Vite
development server and headless Chrome. Run it from the repository root with
the locked dependencies installed and Chrome available:

```sh
node tools/qa/capture-visual.mjs --out artifacts/visual/baseline --build baseline-revision
node tools/qa/capture-visual.mjs --out artifacts/visual/candidate --build candidate-revision \
  --against artifacts/visual/baseline
```

For a local Chrome installation outside the standard channel, pass its
executable to `--chrome`. On a GPU-less host, `--swiftshader` allows
software WebGL fallback for the trusted local build and extends the Playwright timeout
to 120 seconds. Chrome labels this fallback unsafe, so the runner only enables
it when requested. Use the same options for both captures. Forcing
`--use-angle=swiftshader` separately can change how Chrome composites the
page even when the reported WebGL renderer is identical.

To check an existing browser baseline, extract its `baseline/` directory
under `artifacts/visual/` and point `--against` at that directory. For example,
with the workspace's bundled Chrome, run this from the project root.

```sh
node tools/qa/capture-visual.mjs --chrome .tools/chrome/opt/google/chrome/chrome \
  --swiftshader --against artifacts/visual/baseline \
  --out artifacts/visual/recheck --build local-recheck
```

By default it captures desktop (1440×900, default scale) and compact (360×350,
125% HUD, text, and shop scale). Use `--profile desktop` or `--profile compact`
for a focused run. Each profile covers the practice HUD, tooltip, scoreboard,
pause menu and its panels, item-set editor, practice tools, shop catalog,
recommendations and recipe, paused replay, graphics recovery and victory
dialogs. Map captures cover all five presets, the navigation overlay and
legend, and the development-only Jungle sources panel. The graphics recovery
and victory stills are controlled UI fixtures; the offline panel shows its
development-build state, not an installed pack.

The output directory must be new. It receives original PNGs and a
`manifest.json` naming the scenario and route, render setup, and SHA-256 for
each capture. Each profile uses a fresh browser context, captures the HUD at
fixed ticks, and records the browser and WebGL renderer. Keep the same host,
browser version, fonts, and renderer for repeat captures. With `--against`,
the runner writes a comparator packet per pair, `comparison.json` with the
pixel counts and per-scenario status, and a heatmap for each measured
mismatch. A missing or unmatched capture is an error, not a pass. Differences
exit `1`; invalid inputs or missing evidence exit `2`. Baselines are never
rewritten automatically.

On the initial Chrome 158 / Linux SwiftShader matrix repeat, 57 of the 58
stills matched exactly. The desktop Jungle sources still differed in 29 of
1,296,000 pixels, with a maximum RGB channel delta of 2. That case remains a
reported mismatch; no tolerance or mask was applied.

The browser matrix catches regressions on both shipped routes; it does not
close a native visual gap. For native tuning, take an independent authorized
Patch 26.18 still for the same in-game scenario and compare it with a browser
still under matched conditions using the single-pair workflow above. Start
with stationary landmarks at both bases, mid lane, and river. Then use
native HUD, scoreboard, shop, and settings views where a counterpart exists.
Record a measurable before/after delta against the **same** native still
before marking a gap closed. Do not treat the standalone map presets as
native game cameras or substitute a browser baseline, a static asset, or
footage from an unverified patch for the reference.

## First comparison set

These are proposed experiments, not claims about native outcomes.

| ID | Controlled experiment | What it resolves |
|---|---|---|
| CAM-01 | Same viewport and zoom, stationary champion at both bases, lane and river; several landmarks per view | Projection, global scale, camera height/pitch, terrain alignment |
| MOVE-01 | Straight unobstructed travel at a fixed speed, then repeated corners and narrow gaps | Speed integration, stopping, route shape and radius clearance |
| INPUT-01 | Right-click, attack move, stop, hold/release targeting, cancel, minimap and camera lock | Command interpretation, focus boundaries and feedback latency |
| ATK-01 | Ashe stationary attacks at several attack speeds; move just before and after release | Windup scaling, missile origin/travel, cancellation, recovery |
| Q-01 | Acquire stacks, activate during an attack cycle, change targets, let the buff expire | Eligibility, reset timing, per-hit behavior and animation transitions |
| W-01 | Targets at center, cone edge and behind a blocker; cast while moving | Arrow geometry, collision ordering, damage/slow and release timing |
| E-01 | Short and long flights over walls and brush; endpoint and tail recorded | Flight/reveal semantics and complete travel/arrival/linger presentation |
| R-01 | Short/long hits, eligible/ineligible blockers and nearby secondary targets | Collision, distance effects, area consequences and impact presentation |
| FOG-01 | Brush entry/exit, vision expiry, target acquired then hidden, relevant reveal effects | Rules shared by selection, minimap, audio and bot knowledge |
| LANE-01 | Unopposed waves followed by last hits, nearby shared XP and champion aggression | Initialization, growth, meeting point, economy and aggro |
| BASE-01 | Turret retaliation, dependency protection, inhibitor destruction/regrowth | Structure state machines and future wave changes |
| MATCH-01 | Two complete compositions through lane, purchase, jungle, objectives and base conversion | Whether the isolated mechanics form a credible match |

Expand spell cases across ranks, levels, haste, attack speed, CC and target state only where those variables affect the question. Use targeted boundary cases and pairwise interaction selection before attempting a large Cartesian test matrix. Every discovered exception becomes a named regression scenario.

### INPUT-01: Attack-move targeting and cast cancellation

The public [attack-move guide](https://riftbrain.gg/attack-move-click-lol/) distinguishes attack-move from direct targeting: Target Champions Only does not filter attack-move targets. The [controls reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys) also describes attack inputs canceling a pending normal cast. In the web build, instant and click-confirmed attack-move now share the same target filter; ordinary right-click and unit-targeted spells retain champion-only filtering. Arming click attack-move clears pending cast targeting so the confirmation click issues an attack order instead of casting.

The [browser regressions](../e2e/champion-targeting.spec.ts) distinguish a lone minion, a champion overlapping a minion, and a pending normal cast by asserting the actual queued commands. Offline REA 6.10.1 analysis of the baseline and corrected production game chunks retained the filtered `pick` and the corrected `pointerOrder` source ranges, respectively. Both sealed bundles passed REA's evidence import; macOS isolation prevented REA from confirming worker cleanup, so this is scoped static evidence, not release certification.

The analyzed game chunk SHA-256 values were `d31e6d164278249063632d02becf2c3659f87d466e3031a75ddde50875f3785a` (baseline) and `e78097e10aab9f00c75e88e0bf3eeafe83dbeae3ecf096fa4cb36096b3b5ef6c` (corrected).

Neither the browser regressions nor the static analysis establishes Patch 26.18 native timing or the cursor-based attack-move search radius and fallback. Keep those comparisons open pending native captures.

### INPUT-01: Attack move on cursor

The [basic attack reference](https://wiki.leagueoflegends.com/en-us/Basic_attack#Attack-move) distinguishes direct clicks from an optional cursor-centered search, with champion-centered acquisition as the fallback. The web option defaults off to preserve existing controls. When enabled on the battlefield, a ground attack-move selects the closest visible, valid enemy within 200 world units of the cursor and within attack reach. Direct clicks, ordinary right-click, minimap orders, and the champion-centered fallback are unchanged. The 200-unit limit and the strict attack-reach cutoff are local policies, not Patch 26.18 measurements.

The [input regression](../e2e/champion-targeting.spec.ts) checks click-confirmed, quick, and Shift + right-click attack-move, including a closer but out-of-range minion, an exact direct click, and fallback with the option on and off. REA 6.10.1 imported static record `ev_40c76d032d794858561d9eec1162f927b9392321cd9bf2026cce89305a56823c`, retaining `pointerOrder` and `cursorAttackTarget` on line 380 of `game-B9rA9JVX.js` (SHA-256 `bbe50cb51c07e7c3af94595da79f27887ea2cb8f2bfbb1f537a188b534c414bd`). Production browser record `ev_364676e880223ca1e4724a7b3970e42bde2c6d685e0323e67db2aa411bd646cf` observed the cursor setting and quick input enabled together after reopening Controls. Current pack `0849606d1b40eaa7996d08e3cb09138cb3392ed5fbe2e7e206808f79be6f39a6` preserves the schema-191 fingerprint.

### INPUT-01: Minimap movement

The [settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Game) documents **Allow Minimap Movement**. The browser setting defaults on to preserve existing controls. Turning it off blocks movement and attack-move orders from the minimap without disabling camera navigation, supported spell casts, or battlefield movement. Keeping a held cast on an ignored right-click and gating quick attack-move are explicit web input rules; their native details are not measured.

The [browser regressions](../e2e/minimap-movement.spec.ts) verify persistence, queued orders, Hawkshot targeting, and unchanged camera navigation. REA 6.10.1 imported static record `ev_8e3eb0547e4b924f36392cceddf340f39a63ee3bb4b228fc9a8b6699b2e29d12` for `game-B8eSs8hI.js` (SHA-256 `a906de265afd0386f9dde3a5481a6adbbb8c3a508cc397f9a0ea7e31f32fd598`), retaining the shared `minimapMovementPoint` gate and both pointer and keyboard callers. Production browser record `ev_b5308c41fd9296551ba53238b3b71d36b0d2ae20e81abc223be79a48bcda3f95` observed that the same minimap click interrupted Recall with movement enabled but not disabled, while a battlefield right-click still interrupted it. Pack `48e54dd84f8bfd2986e4f24999b4eae8c0d61aedb4cf07d3d9ad0219cfcaeaf2` passed the current integrity audit and preserved the schema-191 fingerprint.

The historical camera/cast specs were left unchanged. On the untouched `1956c502` baseline, WebKit reproduced three fractional-coordinate assertion failures and the capture-release exception; Chrome also reproduced intermittent capture-loss failures in isolation. Those legacy cases do not count as passing. The new two-engine preference tests use whole CSS pixels and check both camera drag and cast coordinates against the minimap rectangle.

### INPUT-01: Disable HUD spell click

The [interface settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) documents blocking spell and item activations from the HUD while still allowing ability upgrades. The web option applies to champion spells, summoner spells, inventory actives and the trinket. It is global and defaults off to preserve existing controls. The [browser regressions](../e2e/hud-spell-click.spec.ts) check persistence, instant and aimed activations, keyboard casting, tooltips, and clickable upgrades.

REA 6.10.1 retained the shared HUD cast gate on line 329 of `game-BDKmjZg-.js` (SHA-256 `e7187ea586fcb26007c4d1105546c96d53bc00078d914b84daed0f30e4b0a5e4`, static record `ev_0d6a8b68d2cc82309f5f0459d0a13f738b7ef10298bebfdeff6209ee131be6df`). Production browser record `ev_f4319e3c0d47aa1168550811db8680d57687f9aadcb0bd8b5288ef5cba3394e1` observed that clicking Heal left it ready, clicking Upgrade Volley still learned it, and pressing F put Heal on cooldown. The served chunk and manifest matched the audited pack `1ec5897ccbcb12222abdd7718b6b8cac5d3191a0668a31162a7b7e5b956b6c61` byte for byte. The schema-191 fingerprint is unchanged; this is web evidence, not a native Patch 26.18 measurement.

### HUD: Show spell costs

The [interface settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) documents displaying spell resource costs on the HUD. The web option defaults on to preserve the existing display. Turning it off hides the icon numbers, not ability tooltips or cooldowns, and does not change resource requirements. The [live browser regression](../e2e/hud-spell-costs.spec.ts) confirmed the same 75-mana Volley in the tooltip while its cost was hidden, persistence after reload, and a real cast while hidden.

REA 6.10.1 retained `applySettingsToHud` on line 329 of `game-DIb_1mzf.js` (SHA-256 `18e4fd9a7c0a64d8fdc7ddb94140a8ee726aedc4f388c22dd0e1401e6c3b37d0`, static record `ev_df2525dabc92677349b9c79ba25aff5e4d5b135a24636ce25e65112397ce6602`). Its companion `game-CzASX_W6.css` (SHA-256 `293e86643467f9370cce7a04eb01ed78cf2ecc9b4607e3c2a9fb945729b04c05`) applies the visibility rule. Production browser record `ev_669d565bb130d20ce889485485c768ddbd71e0ef7fbf1f03298a3511397cbe9a` observed the cost visible, hidden while the tooltip still displayed 75 mana, and visible again after restoring the setting. The served manifest and both files matched audited pack `d849bb1eb75a9c49f23743e983cb10bc4ef697796a2a9bbd11f3ba2836c639eb` byte for byte. This preserves the schema-191 fingerprint and does not establish a native default.

### HUD: Ability Cooldown Display

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists None (radial only), Seconds, Minutes + Seconds, and Minutes for spell icons. The web default stays Seconds. The web build rounds whole minutes up and shows a tick-based radial sweep even when numbers are off. When a normal cast's original duration is not stored, the radial scale uses the current spell duration; the ready tick still comes from simulation. The native rounding, sweep direction, and behavior after a mid-cooldown haste change have not been measured.

The [production browser regression](../e2e/hud-cooldown-display.spec.ts) saw Heal enter cooldown on the baseline, but the selector was missing. Chrome and WebKit verified all four modes after casting Heal, including a sweep advance of about 12.5 percentage points for 30 seconds of its 240-second cooldown. They also verified reset and reload, Lux's ready recast cue in None mode, and that depleted Hawkshot tracks charge recharge without dimming a ready cast.

REA 6.10.1 parsed `game-b5VuLSai.js` (SHA-256 `5783b084d4bc491dc718e9fdd051fcb5f5258fef79de26bb62c59c6a5afa153f`, static record `ev_db64bd4d217051ac68d72d1550b6cf711c22a883126b3f3f520c5b856f9bd105`). In browser record `ev_24da152ed16fa158a0d62403a9b75d6b5debf703ce027a106bafcbed25bf71be`, REA cast Heal, observed all four HUD formats before resuming the paused match, and verified None persisted in a new practice match. All 18 rows completed with no page errors. The served manifest, game chunk, and sweep stylesheet `game-BQTIy1lh.css` matched audited pack `bda2517d24faae55424df096c3dad565577313f623f2184836aec349c5d2d883` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Target Frame on attack

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) describes an opt-in to show the target frame when issuing a unit attack, in addition to manual inspection. The web option defaults off and reuses the already resolved attack target. It does not change order selection or simulation state. Ground and minimap orders do not change the inspected unit; the existing alive and visibility checks still apply. The exact native handling of held retargeting and attack-move was not measured.

The [production browser regression](../e2e/hud-target-frame-on-attack.spec.ts) confirmed the baseline could damage and manually inspect the dummy but lacked the setting. Chrome and WebKit verified direct attacks, held right-click retargeting, click-confirmed and quick attack-move, ordinary ground movement, and persistence after reload. The [development targeting fixture](../e2e/champion-targeting.spec.ts) distinguished an explicit cursor-assist target from an enemy acquired automatically by a ground attack-move.

REA 6.10.1 parsed `game-GTZeCc5d.js` (SHA-256 `0a564e69386aec628318ad000b3b806f16630b57dd09e8cae2dde6f7bb8d64f7`, static record `ev_1811decf74feb348575db4f616015ed37839a49e1db02b5c73809e4fa0489df8`). Browser record `ev_10e39a32175ababe4f070d896704052bdc7a81006920a366e6e814f07fca1c63` observed the default off, toggling on without opening a frame, and persistence in a new practice match. All 13 rows completed with no page errors. Playwright supplied the combat input. The served manifest and chunk matched audited pack `f71da31c789891d96d5d5defa870120ed4ecfb74ce648f703b496d2709e9812c` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Health Bars

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists a toggle for overhead unit health bars. The web option defaults on and hides the entire overhead label when off, without changing the model, bottom HUD, target frame, or picking. The native default, exact label composition, and any current hotkey were not measured.

The [browser regressions](../e2e/hud-health-bars.spec.ts) confirmed the baseline drew the bars but lacked the toggle. In production Chrome and WebKit, players could inspect and damage the practice dummy with all overhead bars hidden, see the current health when restoring its bar, and reload with bars still disabled. A development fixture verified that re-enabling did not reveal the cached enemy nexus bar through fog and that restoring vision made it visible again.

REA 6.10.1 parsed `game-CoDX17Bh.js` (SHA-256 `c67010bd424b57ddef6bf4a30e224e620f3ab159c7a38dbabfc6041ec6e9e9c8`, static record `ev_5e6590a3db5beb199835299e0e8ac3217540b175b9e19d856c39f1d2cd4667fd`). Browser record `ev_71a4883f023215c70b81b075b5418e3caed1902eb9356e5d600c89bb0b22df42` verified the default, toggle, bottom HUD visibility, and persistence through a new practice match. All 17 rows completed with no page errors. The served manifest and chunk matched audited pack `ee1b66362a2f460c1202f3504f7be18b348a9545b93608d420c099de0df34f7b` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Loss of Control UI

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists a toggle for crowd-control labels above champion health bars. The web option defaults on and changes only the presentation. With the option off, applicable ordinary labels can still appear, and the bars and non-champion labels remain. The native status list, priority, and layout were not measured.

The [browser regression](../e2e/hud-loss-of-control.spec.ts) confirmed the baseline showed the roots but lacked the toggle. Chrome and WebKit loaded a schema-191 checkpoint saved just after Lux's Light Binding hit a champion and a practice dummy. Disabling the option replaced the champion's `ROOTED` label with the still-active `ILLUMINATED` mark, while the dummy's `ROOTED` label and the champion's health bar stayed visible. Re-enabling restored the active root label while the match stayed paused. The opt-out also survived reload.

REA 6.10.1 parsed `game-DJVMVUKt.js` (SHA-256 `ff2e4e8152d86a57c41934f5b152fd2a3edd23f058006c2cf3d68d5dd775d611`, static record `ev_c89d4e62d8e44b1e7ca66aafb1ac833b37ec49ca9eb61ada61716299d8b29027`). Browser record `ev_3c2e71988403f73f6cc760af58d4f1738a59661639c8b84d5b0fa086adf31908` verified the option, health-bar visibility, and new-match persistence. All 16 rows completed with no page errors. The served manifest and game chunk matched audited pack `fea6331935f85cd52ec1f22cdaabe65d5c90085222aa895aa713471433e1d9ce` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Enable HUD Animations

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists a separate setting for animating health and mana in the HUD. The web option defaults on and retains the 80 ms width transition. Turning it off updates the bottom fills immediately without affecting the values or overhead bars. Reduced-motion settings still take precedence. Native animation timing and styling have not been measured.

The [browser regression](../e2e/hud-resource-animation.spec.ts) confirmed the baseline animated mana restoration but lacked the option. Chrome and WebKit cast Volley, then observed an actual width transition when restoring mana with animations on and none with animations off. The resource meter reported full mana in both cases. Both engines also verified the computed duration for both fills, reload persistence, and precedence of game and system reduced-motion settings.

REA 6.10.1 parsed `game-C1jc-VKm.js` (SHA-256 `d9d5398faefd2b9a2de43564cf81be2b8893c55341cdf07688083d849610253f`, static record `ev_b907c0a762b955c6985a59e03c57e83ecf09b83b7827c7346dfb45953b1f7ad9`). Browser record `ev_a680be0b24ed9c53ad52321d0719c5c7311f9c9d53f8bd7cacf26b02e575c913` verified the default, keyboard toggle, the continued presence of the meters, and persistence through a new practice match. All 15 rows completed with no page errors. The served manifest, game chunk, and stylesheet `game-BR74BAlA.css` (SHA-256 `ce80f6b5e344c536de1305769a440ffc49e34bca8f765a40710290e19013667d`) matched audited pack `8ac3078589e649337f62a1cef83336a42821def6df102d8a5a847be96c497fd5` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Enable Line Missile display

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) describes a maximum-radius circle in place of a line missile guide. The web option defaults on. When off, it affects Lux Q/W/R, Ahri Q/E, Leona E, Ezreal Q/W, Morgana Q, and the original lineup's line spells. The radius follows the modeled reach rather than tooltip rounding or generic preview lengths. The [indicator reference](https://wiki.leagueoflegends.com/en-us/Spell_indicator) distinguishes global lines and multiple missiles from standard and long finite lines; the web implementation leaves global, cone, ground-area, ward, and other guides alone. Native defaults, exact per-spell classification and styling, and how the native setting handles those global and multiple-missile guides remain unmeasured.

The [browser regression](../e2e/line-missile-display.spec.ts) confirmed the baseline drew Lux Q's corridor but offered no toggle. On the production build, Chrome and WebKit observed the five-vertex corridor change to a 33-vertex outline, a normal cast confirm on click, and the corridor return after reload and re-enabling the option. Development runs in both engines measured every ring vertex at Lux Q's 1,300-unit radius around the caster, verified that the ring stayed put as the cursor moved, checked that the quick-indicator release recorded the real pointer point, and confirmed that Lux E's area still followed the cursor.

REA 6.10.1 parsed `game-BdcOVtGm.js` (SHA-256 `501f3c2fe7aabbe698b7f8608ac68658aafe78c7a076520ef19734ea48a285be`, static record `ev_e03218603f10800d6111acb7b419c5bcb46e1b9e4b516239e1c3af42a98f454d`; semantic coverage is partial). Browser record `ev_afee46aa7992fcde87952ff209b8786fd102dd858a25762c8daa02ec88088ada` verified the default, keyboard toggle, persistence across a new practice match, and re-enabling, with all 14 rows complete and zero page errors. The served manifest and chunk matched audited pack `b595aaa6a0462d15ead5a3c2470948e6fea118dcf84ed5cf9e872af7ba0e28e4` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Spell Recommendation

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists an option to flash a suggested skill upgrade, and [Riot's introduction](https://www.leagueoflegends.com/en-sg/news/game-updates/patch-12-22-notes/) describes it as a visual guide. The web option defaults on and highlights one legal upgrade using the [pinned map-11 records](SPELL-RANKS.md#player-upgrade-recommendations) for the ten reference champions. The highlight is static with reduced motion. Neither toggling it nor choosing a different spell changes learning rules or bot behavior. The native pulse, default setting, treatment of banked and out-of-order points, and the omitted default priorities for Ahri and Morgana remain unmeasured.

REA baseline record `ev_d8009975861b476a50e5941cd8d23f3504054cb870b38a54e6a9d910b310d2b8` found three legal starting upgrades and no setting. On the [production browser regressions](../e2e/spell-recommendation.spec.ts), Chrome and WebKit verified Ashe's Volley highlight, learning Q instead by hotkey, the legal fallback at level two, reload persistence, and game/system reduced motion retaining a static highlight. Both also verified that Ahri's opening recommendation is Fox-Fire, not the bot's Orb of Deception. A source comparison matched all 800 early/priority choices across the ten pinned exports and all legal-slot combinations.

REA 6.10.1 parsed `game-CdZFyOap.js` (SHA-256 `a62b8ab54077b46245add40ef8fafb8c0be61e19940ba45ff5d1f43a75e456f5`, static record `ev_8f76eed3dd88f17bd67390bcfa4fb4feff240b326df3d5a2295ba020d298b0fa`; semantic coverage is partial). Browser record `ev_503edc5a5d7c002aba4a2479d7e900bea0a6d518cc9c74b7c2ead8e7c3b3344b` confirmed that the setting removes the highlight while paused, persists in a fresh practice match, and restores the hint without preventing a click on Q. All 21 rows completed with zero page errors. The served manifest, script, and stylesheet `game-CyADfuZD.css` (SHA-256 `59929efa31caef5efce79d8452a5e5975b231691f3f9c9abe1b08d481668d1d4`) matched audited pack `2f3dd8d604382c1207768a04b3ca2a76a6ff2b4dfc12a9f7b672450a98e6a479` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Attack Range

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) shows the range during attack-move and while showing advanced player stats. The [hotkey reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys) distinguishes holding Ctrl+C from toggling basic stats with C. The web option defaults on, keeps the existing Shift preview, and draws effective attack reach without adding an individual target's radius. Disabling it leaves attack orders and the compact Ctrl+C readout intact. The readout covers range, haste, critical strike chance, life steal, lethality, and magic penetration; the full native panel, basic-stat toggle, exact indicator styling, and native chord behavior remain unmeasured or unimplemented.

REA baseline `ev_68b745be86d72965611b1c6cd0a64e7c2d72306fc42739591973c5768c58e2f8` found attack-move aiming and no preference. The [production browser cases](../e2e/attack-range-display.spec.ts) in Chrome and WebKit verified the actual 96-vertex draw, independent Shift/aim/stats lifetimes, either-key release, blur and pause, Ctrl+Q learning, confirmed orders with the guide disabled, reload/reset, and the compact panel with the minimap on the left. Both engines read Leona's live range as 125, 175 while Q was active, then 125 again. The [development geometry cases](../e2e/range-geometry.spec.ts) verified those radii at every vertex, one rebuild per effective range transition, and the existing position, caching, and frame checks. An unrelated Alt+F browser-shortcut expectation still fails; it conflicts with the pre-existing default Alt self-cast behavior.

REA 6.10.1 parsed `game-BwqESQhc.js` (SHA-256 `07c7794061633ff032cbb0c4bac01431b8e165836d747c8bff5d3510e981947b`, static record `ev_84efea0592754010935b85305a9c65c0bc44226d0b82ed8a3df08131dba38265`; semantic coverage is partial). Browser record `ev_f5f290dbf9f3f2365372893e9a2e138a2145ca11df04338eb4ab83d33812a078` observed keyboard toggling, persistence across a new practice match, unchanged aim entry/exit, and restoration by resetting defaults. All 23 rows completed with zero page errors. The served manifest, script, and `game-DAyzfWCy.css` (SHA-256 `2f31ebb5761fb7ee8dddff9aea1f987d8507654e7dda6c469dcbd102db73e8d4`) matched audited pack `09e3d41ac3e6f28a9ae8da08156922ca31370177ee3ef18e8c0c944fe1fcab6a` byte for byte. The schema-191 fingerprint is unchanged.

### Interface: Independent minimap and shop sizes

The [interface settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) lists separate HUD, Minimap, and Shop Scale sliders. The older web layout changed minimap size with HUD scale and did not expose a shop size control. The new sliders use 75–125% of the existing browser baselines in five-point steps; these percentages are not a measured mapping of the native sliders. Legacy settings retain their previous minimap size. Changing HUD scale afterward leaves the minimap preference alone, and scale changes do not enter match saves or replays.

The [browser regressions](../e2e/interface-scale.spec.ts) compare the camera footprint from a click with a drag to the same relative point after scaling and mirroring, within one logical minimap pixel. Chrome and WebKit verify keyboard slider input and settings restoration. At 360 × 350 and 125% shop scale, the first card is in view before scrolling, changing the category resets the catalog to the top, and a purchase and Undo work without leaving the dialog. At 360 × 300, the four 5v5 portraits stay clear of the minimap, champion HUD, score strip, and role quest.

The [archived drag fixture](../e2e/minimap-camera-drag.spec.ts) remains unchanged. Its subpixel world-coordinate assertion passes in Chrome but fails in this WebKit environment because trusted pointer events truncate fractional CSS coordinates. The new scaled drag case passes in both engines.

The [display-density regression](../e2e/display-density.spec.ts) also measures the minimap backing store. At 125% on a 2× display, Chrome uses 540 × 540 and WebKit uses 538 × 538 backing pixels, versus the previous fixed 256 × 256 raster. Both retain the same CSS size and camera targeting when density changes. The 512 × 512 source terrain and existing fog data are unchanged; higher-density drawing sharpens indicators but cannot add detail to those sources. Before clearing the canvas between renders, a stationary Chrome frame's corner alpha rose from 153 to 214 on a repeat paint. The regression now checks that the pixel stays unchanged.

Offline pack `fa0a4c8d3380fd202f75451f4aa2266f9a8262340de7d860e4a3848a0bc932ba` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged. These are browser measurements, not comparisons against native Patch 26.18 captures.

### Item shop: Search and stat filters

[Riot's shop update](https://www.leagueoflegends.com/en-us/news/dev/preseason-item-shop-update/) establishes stat filtering, and the [shop reference](https://wiki.leagueoflegends.com/en-us/Shop#All_Items_tab) describes combining and clearing those filters. The web catalog searches implemented items by name, description, or stat abbreviation. Selected stat filters require actual bonuses: searching can find an effect that mentions armor, but the Armor filter excludes it unless it grants armor. Categories, text search, and selected bonuses intersect without changing the existing card order or replacing the buttons during a transaction.

The [catalog browser cases](../e2e/shop-catalog.spec.ts) in Chrome and WebKit cover partial names and apostrophes, descriptions, abbreviations, keyboard navigation, empty-state recovery, and a live recipe quote changing from 900 to 500 gold after buying its component through the filtered catalog. At 360 × 350 and 125% shop scale, the first card stays in view on open, offscreen stat filters remain reachable, and the Close and Undo hit areas stay separate. Boots purchase and Undo leave the current filters intact.

Search matching, filter placement, and control dimensions are web choices, not calibrated native behavior. The schema-193 ruleset fingerprint is unchanged.

Production pack `6277671aedf6f2a7e37b96374251374d204a7a74166b26c64bd7fb9bba74ad12` passed the 1,554-file byte audit. The same browser cases passed against the packed game, and both engines displayed all seven navigation legend entries on the packed `/map.html` at 360 × 350.

### Item shop: Recipe inspection and Builds Into

The [native shop reference](https://wiki.leagueoflegends.com/en-us/Shop#Item_details) documents three separate areas: direct upgrades, a tiered recipe tree, and the details of the selected component. The web inspector uses the existing item catalog and recipe graph. Selecting a component changes the detail and purchase price without changing the displayed tree. Following **Builds Into** moves to the new recipe, with role-recommended upgrades first. Closing and reopening the shop within the same match restores the recipe selection.

The inspector uses the live purchase quote and validation, not a second accounting system. For example, Serrated Dirk's two Long Sword nodes are credited separately: the live price falls from 1,000 to 650 to 300 as copies are acquired. Undo restores those same copies and their check marks. Nested components remain browsable but are not credited toward a root unless its transaction would consume them.

Recipe icons support single-click inspection and double-click or right-click purchase. The explicit purchase button names the selected item, even when its description has scrolled out of view. Switching to the compact inspector hides the catalog temporarily and restores filters on return. This pass originally used a separate branching button; the catalog interaction now follows the behavior below. No layout or color measurements were taken from a matched native Patch 26.18 capture.

The [recipe browser cases](../e2e/shop-recipe-view.spec.ts) in Chrome and WebKit cover nested selection, upgrade links, duplicate credits, undo, and keyboard focus at 360 × 350 with 125% shop scale. The [availability case](../e2e/shop-availability.spec.ts) verifies that an affordable upgrade becomes unavailable on leaving the fountain and is re-enabled on return. The schema-193 ruleset fingerprint is unchanged.

Production pack `7a2c48c6a1353dd33f49ec45975804aa4f5e16993cab7fce35d014985fba6984` passed the 1,554-file byte audit. The recipe and catalog cases passed on the packed game, and both engines kept the seven-entry navigation legend and practice link reachable on the packed map at 360 × 350.

### Item shop: Queue and component purchasing

The [native purchase button and item queue reference](https://wiki.leagueoflegends.com/en-us/Shop#Purchase_button) documents queueing when a recipe cannot be purchased, spending on affordable components in descending total-price order, and a blue-to-yellow HUD progress ring. The web queue adds or replaces a reminder without spending. The explicit **Purchase Components** button and enabled recipe shortcuts can also buy components. Returning to the shop, gaining gold, and passing time never trigger a purchase by themselves. A direct purchase of the queued item clears it; buying a different item leaves the queue in place.

The HUD click opens the queued recipe, and right-click or keyboard Delete clears it. Progress includes nested components, but readiness uses the actual combination quote and can still require a trip back to the fountain. Visual calibration against a matched Patch 26.18 capture remains open.

The [queue browser cases](../e2e/shop-queue.spec.ts) in Chrome and WebKit cover the 50% blue and 100% gold ring states at 360 × 350 with 125% shop scale, reopening the queued recipe, replacing and clearing it, duplicate component purchases, and Undo. The [queue planning cases](../tests/shop-queue.test.ts) cover total-price priority even when a cheaper item has a higher remaining quote, shared component copies, and locked unique items. The schema-193 ruleset fingerprint is unchanged. Production pack `bc57259ae6862971cf2aad3278bd86c248b6c50abb03c6205db2cd2a41c0404b` passed the 1,554-file byte audit. The packed game cases and the compact map Overview and legend smoke passed in both engines.

### Item shop: Catalog gestures and quick access

The [native shop reference](https://wiki.leagueoflegends.com/en-us/Shop) separates selection from buying and places inventory and trinkets in left-side Quickbuy panels. A single catalog click or Enter selects an item, even if it is not purchasable. The purchase action, double-click, and right-click use the same live quote and transaction. On narrow dialogs, a selection tray keeps the catalog accessible and lets the player expand the recipe without clearing filters. This pass first introduced the inventory and trinket rail; the next pass extends it below.

Selecting a slot opens its recipe and enables Sell without spending or activating the item. Right-click sells directly. Item hotkeys inspect their matching slot, and both sale paths verify slot identity before selling. Shop transactions, pricing, and snapshot schema are unchanged. The original Milestone 5 and 6 capture specs and digests remain historical evidence; the default browser runner uses the current interaction tests rather than regenerating those captures on today's build.

The [gesture](../e2e/shop-gestures.spec.ts), [compact catalog](../e2e/shop-catalog.spec.ts), and [inventory sync](../e2e/shop-inventory-sync.spec.ts) cases cover exactly-once spending, keyboard selection, slot identity, and Undo. At 360 × 350 with both shop and text scales at 125%, an entire result remained visible and the purchase reason cleared the footer controls. Production pack `d59b91d966681c5ed51705f489f41f3262ff54b18c25cdb1857edd7fe1d95140` passed the 1,554-file byte audit. The packed shop and compact map Overview, seven-entry legend, and Practice link passed in Chrome and WebKit.

### Item shop: Quickbuy previews and pins

The [Quickbuy reference](https://wiki.leagueoflegends.com/en-us/Shop#Quickbuy_panels) documents three left-side panels: Consumables (including trinkets), Boots, and Inventory. Each desktop trade panel previews three icons by default, with basic Boots closest to the catalog. Hover shows the rest, and the heading provides a keyboard and touch disclosure. Independently pinned panels stay expanded across matches and page reloads. The compact layout opens both trade shelves with **Quickbuy**, leaves **Inventory** directly accessible, and preserves search and filters when returning to the catalog.

Quickbuy shows live remaining prices and uses the same item selection, purchase, and queue rules as the catalog. It exposes only implemented items and retains the current generated tier-two boot icons. HUD-slot selling and visual comparison against a matched native capture remain open.

The [Quickbuy browser cases](../e2e/shop-quickbuy.spec.ts) in Chrome and WebKit cover stable catalog geometry on hover, keyboard disclosure, independent pin persistence, discounted upgrade prices, and compact recipe navigation. At 360 × 350 with shop and text scales both at 125%, both shelves, the full **Buy Health Potion** label and price, and the Inventory action fit. The [paused trade](../e2e/critical-attacks.spec.ts) and [delayed completion](../e2e/shop-async-lifetime.spec.ts) cases check that the HUD refreshes without further input and that a replacement modal does not inherit stale transaction feedback.

Production pack `613c569b089a82b6dadd0a3700f973b932eef84916b0d367ea3dcc8769c52dc0` passed the 1,554-file byte audit. Quickbuy, catalog search and filters, and the compact map Overview, seven-entry legend, and Practice link passed against that pack in both engines. The nested-host run verified map navigation, companion purchases and restore, and Oracle Lens equip, activation, and restore. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Tier grids and catalog tabs

The [Shop tabs](https://wiki.leagueoflegends.com/en-us/Shop#Tabs) and [item tiers](https://wiki.leagueoflegends.com/en-us/Item#Quality_tiers) document a grid ordered by increasing quality, an order toggle, a Recommended tab, and a Popular filter that includes components. The web catalog now shows all 57 implemented items in Starter, Basic, Epic, and Legendary grids. The desktop shop puts the title, wallet, Undo, and Close on one row so more tiers are visible before scrolling. Prices under icons and in hover and focus tooltips use the same live quote as Quickbuy and the recipe panel.

The web build still opens All Items on first use and remembers later tab choices. Its recommendations use local role data rather than Riot's per-champion, patch, and matchup data. The existing category and stat filters remain available in All Items. Matched visual calibration is not implemented.

The [catalog](../e2e/shop-catalog.spec.ts) and [viewport](../e2e/viewport-layout.spec.ts) regressions cover the complete supported item ID set, reversible tier order, keyboard tab selection, and a live quote changing from 900 to 500 gold after buying a component. At 360 × 350 with shop and text scales both at 125%, an entire result remains visible after filtering and selection, and the tooltip does not block purchase or Undo. At 360 × 500, the category strip scrolls horizontally instead of wrapping over the first row.

Production pack `ebd95a4cf0420e7e219b65a47695e615fe428b255639a6eb3144deaece29811a` passed the 1,554-file byte audit. The 16 packed Chrome and WebKit cases covered the catalog, Quickbuy, and the compact map's Overview, seven-category legend, and Practice link. The nested-host run verified map navigation, companion purchases and restore, and Oracle Lens equip, activation, and restore. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Champion-class views

[Riot's shop design notes](https://www.leagueoflegends.com/en-us/news/dev/preseason-item-shop-update/) describe browsing gear by the classes that typically build it. The [shop reference](https://wiki.leagueoflegends.com/en-us/Shop#All_Items_tab) lists Fighter, Marksman, Assassin, Mage, Tank, and Support in that order. The web catalog now offers those six views alongside All, Popular, and item-type filters. Class views show locally curated equipment, its complete recipe components, and shared consumables. Search and granted-stat filters apply within the chosen view.

These are not Riot's exact item assignments. The web shop keeps the unfiltered **All** view on reopen instead of choosing the champion's native default class. Choosing a class changes browsing only, not purchase eligibility or match state.

The [catalog browser cases](../e2e/shop-catalog.spec.ts) verify that all six classes fit beside All and Popular on one row at 1440 × 900. At 360 × 350 with shop and text scales both at 125%, the picker groups classes and item types in one control, leaving the search field, Stats, and a full item tile visible. Switching tabs preserves the selected class and query; clearing stats does not clear either.

Production pack `15783cfb409cd7d11948ab8c96dd7356fad5612673aa4380066992b967e1a424` passed the 1,554-file byte audit. The 18 packed Chrome and WebKit cases covered class views, catalog purchases, Quickbuy, and the compact map's Overview, navigation legend, and Practice link. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Imported Item Sets

[Riot's Item Sets guide](https://support.riotgames.com/en-us/league-of-legends/gameplay/item-sets/) describes champion- and map-scoped builds arranged in named purchase blocks. The [shop reference](https://wiki.leagueoflegends.com/en-us/Shop#Item_Sets_tab) describes a conditional third tab and a title dropdown when multiple sets apply. The web importer accepts [modern associations](https://wiki.leagueoflegends.com/en-us/Item_set#JSON_Data) and [legacy map and mode restrictions](https://github.com/CommunityDragon/HexDocs/blob/master/lol/misc/itemsets.md). It maps supported IDs using [Data Dragon 16.18.1](https://ddragon.leagueoflegends.com/cdn/16.18.1/data/en_US/item.json), including item `6655` (native Luden's Echo, local Luden's Companion).

Imported sets are browser-local and read-only; unsupported entries stay in place and cannot be purchased. Suggested quantities are static. Native preferred slots, count tracking, legacy block conditions and special formatting, and account sync are not implemented. The visual treatment is not calibrated against a matched native capture.

The [Item Sets browser cases](../e2e/shop-item-sets.spec.ts) cover both import paths, persistence across reloads, scope filtering, named blocks with repeated items, keyboard tabs, live recipe prices, purchase, and Undo. At 360 × 350 with shop and text scales both at 125%, all three tabs share one row without overlapping the sort control, and the set picker and a full tile remain visible after selection.

Production pack `16e18f4b367529a89d884d32d883ec394580580a1f9b721f93292b0ded29eaef` passed the 1,554-file byte audit. The 28 packed Chrome and WebKit cases covered Item Sets, catalog views, recipes, Quickbuy, and the compact map's Overview and legend. The schema-193 ruleset fingerprint is unchanged.

### Item Sets: Authoring

[Riot's editor screenshot and guide](https://support.riotgames.com/en-us/league-of-legends/gameplay/item-sets/) show a searchable catalog beside named build blocks, with champion/map scope and an empty drop target for a new block. **Pause → Item Sets** now offers the same workflow for the local shop catalog: sort by gold or name; drag to a block or select an item and use the explicit add control; rename and reorder blocks and items; set suggested quantities; and edit or download sets created here. The editor stacks its panes on narrow screens. [The editor browser cases](../e2e/item-set-editor.spec.ts) cover scoped creation, cancellation, JSON export, use in the shop after reload, and keyboard entry on a compact viewport.

This recreates the workflow inside the game's existing pause menu, not the native Collection shell. Classic champion associations use Riot IDs, while original browser-only champions can use sets scoped to all champions. Dedicated preferred-slot metadata, native charge-count gestures, and account sync are not implemented. The published screenshot is a layout reference, not a matched Patch 26.18 pixel baseline.

At 360 × 350 with text at 125%, the name field, Save, search, and a full catalog tile remain in view after adding an item. Chrome and WebKit passed 16 production cases spanning the editor, imported sets, catalog search and filters, compact recommendations, and the map's Overview and legend. Pack `7c96a78d5bfc22685c290dfb5f3f9750112096c2e4a74425b882696bf9e4e9f0` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged.

The editor's desktop filter rail follows the six groups in Riot's guide: Starting Items, Tools, Defense, Attack, Magic, and Movement. On smaller screens the rail collapses behind a **Filters** button that shows how many are active. Filters intersect with one another and the search query, like this build's in-game shop; **Clear filters** leaves sorting, search, and the draft intact. Filter membership reflects the local item catalog and effects, including on-hit and recovery effects. Native tags without local items, such as Gold Income, are not offered.

The desktop case checks that all six groups and Clear fit beside the item grid at 1440 × 900. At 360 × 350 with text at 125%, the disclosure can be operated with the keyboard, and collapsing it leaves the active count, search, and a full item tile visible without horizontal scrolling. Pack `e08a1375d987d6cd4c044998a85de0598c7725aa478c79c73aaedea32195801c` passed the 1,554-file byte audit and 18 Chrome and WebKit production cases across the editor, shop, and compact map inspector. The schema-193 ruleset fingerprint is unchanged.

The [Item Set Creator reference](https://wiki.leagueoflegends.com/en-us/Item_set#Item_Set_Creator) describes clicking an item to see its build path. The editor uses the same recipe diagram as the in-game shop, preserving individual branches for duplicate components. Inspecting a component shows its effects and base price without replacing the tree, updating the draft, or spending gold. **Add item** adds only that component to the chosen block. The compact view scrolls the tree and effects independently of the add controls. **Back to catalog** or Escape returns to the previous search and focuses the build-path trigger. This is a local layout, not a measured native-client match.

The [editor browser cases](../e2e/item-set-editor.spec.ts) verify both Long Swords in Serrated Dirk's recipe and the nested Ruby Crystal in Trinity Force. At 360 × 350 with text at 125%, the Ruby Crystal icon, price, effect, Add controls, and confirmation fit together. Pack `1cb2689a4c1f0301506944b28a7c2673175808634bfdb800db84fc576dbfe8fa` passed the 1,554-file byte audit and 26 Chrome and WebKit production cases covering the editor, shop recipes, imported sets, and compact map inspector. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Purchase availability

The [Shop reference](https://wiki.leagueoflegends.com/en-us/Shop#Availability) distinguishes dimmed prices from a lock that replaces the price, prevents queueing, and still allows inspection. All Items, Recommended, Item Sets, and Quickbuy share those states. The [purchase button](https://wiki.leagueoflegends.com/en-us/Shop#Purchase_button) now distinguishes **Item Unavailable**, **Not Enough Gold**, and **Too Far From Shop**; recipes still offer queueing or component purchases where valid. The HUD shop control highlights when the player can trade. The lock glyph and range highlight are local approximations, not measured visual matches.

The [availability cases](../e2e/shop-availability.spec.ts) verify the live HUD border, keyboard inspection of locked items, a full inventory that still permits a component-consuming upgrade, and the distance and gold captions at 360 × 350 with shop and text scales both at 125%. The [queue cases](../tests/shop-queue.test.ts) verify that range or gold cannot hide ownership, stack, or Smite restrictions. The 20 development browser cases in Chrome and WebKit also covered delayed trades and inventory focus.

Production pack `6cec6a88dbaac43244503ddd64b3ef5ceb907a775117da484863716e67ecec59` passed the 1,554-file byte audit. The 36 packed Chrome and WebKit cases covered the catalog, imported sets, purchase and sale gestures, queuing, recipes, Quickbuy, and the compact map's Overview and legend. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Direct HUD inventory access

The [Shop selling reference](https://wiki.leagueoflegends.com/en-us/Shop#Selling) documents selection and sale from either the HUD or Quickbuy inventory. On the web, at 860 × 621 CSS pixels and above, the shop reserves space above the live champion HUD. Clicking an owned HUD slot opens the corresponding shop inventory selection and recipe; right-clicking sells the displayed item directly. The battlefield, minimap, trinket, and abilities stay blocked behind the modal. At smaller sizes, use the in-dialog **Inventory** control instead. The desktop placement is measured against the web HUD, not a native-client capture.

The [HUD inventory cases](../e2e/shop-hud-inventory.spec.ts) exercise actual pointer hit testing, inspection without consumption, sale and Undo, inventory slot identity, and keyboard focus. They cover a 960 × 640 layout with HUD, minimap, shop, and text at 125%, including a left-side minimap, then resize to 360 × 350 and sell through the compact Inventory panel. A [paused fixture](../e2e/shop-inventory-sync.spec.ts) checks out-of-range and stale-slot rejection through the HUD path itself.

Production pack `87b8d83fe35b330900b5395234c9f6a126ce08220ecc06a9b44e455fb2b71d93` passed the 1,554-file byte audit. In Chrome and WebKit, 40 packed cases covered shop surfaces and the compact map, and 42 development cases covered slot identity, shop geometry, delayed trades, inventory drag, and HUD spell clicks. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Allied shopkeeper

The [Shop reference](https://wiki.leagueoflegends.com/en-us/Shop) documents clicking an allied stall as an alternative to the HUD gold counter and shop key. The web game projects the authored `OrderShopHitboxCenter` and `ChaosShopHitboxCenter` from the [16.18 Base_SRX source](https://raw.communitydragon.org/16.18/game/data/maps/mapgeometry/map11/base_srx.materials.bin.json) pinned in the [Rift layout ledger](reference/rift-layout-source.json). Only the player's side has a marker. Hover lights the marker and changes the cursor; clicking or tapping opens the shop, independent of the champion's purchase range. Aiming, attack-move, unit selection, and right-click keep their existing behavior. The marker is absent during pause, other dialogs, replay, and on the read-only map page.

The [shopkeeper cases](../e2e/shopkeeper.spec.ts) exercise actual pointer and touch input, the camera and team switch, out-of-range browsing, and the compact layout at 125% scale. The 220-unit vertical lift, 44 CSS-pixel hit diameter, and coin artwork are browser substitutes for the native animated stall and model hitbox. The shipped terrain does not contain the separate shopkeeper characters; native silhouettes, highlighting, and hitbox bounds are not reproduced.

Chrome and WebKit passed 20 development cases covering shopkeeper input, purchase availability, queuing, and direct HUD inventory access. They passed another 10 packed cases covering desktop and touch shop entry, the HUD inventory, and the map's Overview and legend. Pack `3895a2f62e174a0792cab0759a1d814877faaccd312c88c529d4cd0044d8e3e1` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Compact catalog height and upgrade overflow

The [Shop item details reference](https://wiki.leagueoflegends.com/en-us/Shop#Item_details) documents up to seven direct upgrade slots, with the final slot revealing the remaining choices when there are more. The web inspector shows six upgrade icons and `+2` for Pickaxe's eight upgrades, with recommendations first and marked by a gold star. The list overlays the recipe without shifting the purchase controls. Tab reaches the extra choices; Escape closes the list and returns focus to the count button. Selecting an upgrade opens its recipe without buying it.

The compact catalog now reserves space for the selection tray only when an item is selected. At 360 × 350 with shop and text at 125%, the second Starter row is reachable before selection, and the tray fits above the footer after selection. The [catalog](../e2e/shop-catalog.spec.ts) and [recipe](../e2e/shop-recipe-view.spec.ts) regressions measure those gaps and check that all seven slots remain square and visible, in addition to exercising navigation and focus. Dropdown styling and exact native pixel dimensions remain uncalibrated.

Across Chrome and WebKit, 60 development cases and 38 packed cases passed, including the compact `/map.html` Overview and seven-entry legend. Cases interrupted by host disk exhaustion completed on rerun in smaller batches. Production pack `f3f4992b935da72aacb9fa376fe2cd8c70d86f6c7ebefa8603a0acdceb92fc8a` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Item and queue pings

The [Shop queue reference](https://wiki.leagueoflegends.com/en-us/Shop#Item_queuing) describes pinging the HUD queue icon just like an item in the shop. The [UI ping reference](https://wiki.leagueoflegends.com/en-us/Ping#UI_Pings) documents Alt/Ctrl with primary click. In the web shop, the catalog, Quickbuy items, imported set items, recipe nodes, and upgrade icons use the same ping gesture. Alt+Enter and Ctrl+Enter are keyboard alternatives. Pinging never selects, buys, or queues an item. On the HUD, a normal click still opens the recipe and a normal right-click still clears it. With an empty queue, pinging the HUD shop button reports the current gold balance.

The ping uses the live combination price and wallet to report the shortfall, affordability, or an eligibility lock. Having enough gold doesn't remove the fountain requirement. The web game echoes the message in the shop footer or in a brief HUD line; it doesn't send network or bot messages. The native chat's appearance, exact wording, timings, and rate limits are not reproduced.

The [browser cases](../e2e/shop-queue.spec.ts) verify mouse and keyboard shortcuts, no accidental purchase from modified double-click, the transition from a 500-gold shortfall to affordable, and a fully visible footer at 360 × 350 with shop and text at 125%. The [quote case](../tests/shop-queue.test.ts) verifies component credit, fractional gold, and eligibility outside the fountain. Chrome and WebKit passed 30 development and 22 packed cases, including the compact map smoke. Pack `287d3dd97c0115bd8b5d43b8d8b6a1d2e01873f1ca9422b1de76bcb9dbfbc37a` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged.

### Item shop: Recommended presentation

The [historical native Recommended capture](https://blogoflegends.com/2020/11/11/league-of-legends-new-item-shop/) shows three large suggestions above a separate item strip. The [current shop reference](https://wiki.leagueoflegends.com/en-us/Shop#Recommended_tab) and [Riot's design notes](https://www.leagueoflegends.com/en-us/news/dev/preseason-item-shop-update/) describe suggestions that adapt as the build progresses. The web tab now separates **Suggested Items** from **Role Items**, with the same search, live purchase quotes, recipe navigation, tooltips, pings, and Undo as the other tabs. The shop still opens All Items on first use and remembers later tab choices.

The local cards start with role-appropriate opening items, or eligible companions when Smite requires one. While you own non-consumable gear or a companion, they show up to three unowned, eligible Legendary items for the role. Builds that use owned components rank first by the gold those components save; ties follow the catalog's price and name order. Search shows matching recommendations in the icon grid, and the All Items Popular filter still includes recipe components. The choices use the implemented catalog and do not use Riot's private recommendations, build frequencies, or enemy team data. The older screenshot establishes the layout pattern, not Patch 26.18 pixel measurements or artwork.

The [Recommended browser cases](../e2e/shop-recommended.spec.ts) exercise a Pickaxe purchase promoting Blade of the Ruined King at 2,325 remaining gold, starter and Smite companion purchases, shared pings and inspection, and Undo restoring the earlier suggestions. At 360 × 350 with shop and text scales both at 125%, secondary labels move out of the card face so all three starters and the footer fit; the focus and hover tooltip still gives the recommendation reason.

Chrome and WebKit passed 30 production cases covering the catalog, recommendations, Item Sets, Quickbuy, and the compact `/map.html` Overview and legend. Pack `b43f4e392c6024f3d1d577c8db698f974994e851ff8a22b5f46493d460f3d791` passed the 1,554-file byte audit. The schema-193 ruleset fingerprint is unchanged.

### HUD: Show Minimap on left

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists a switch between the right and left corners. The web option defaults right and moves the minimap and its controls together. Teammate portraits follow it when the separate team-frame setting is off. At compact widths, the bottom HUD mirrors its horizontal placement to make room. The map orientation, projection, and input rules do not change. Native layout metrics and the exact native interaction with team-frame placement remain unmeasured.

The [browser regression](../e2e/minimap-side.spec.ts) confirmed the baseline was anchored to the right and lacked the toggle. Chrome and WebKit observed identical camera footprints from the same minimap-relative click on either side, a left-side right-click interrupting Recall, no overlap with the champion HUD at 800 and 640 CSS pixels at the default HUD scale, persistence after reload, and reset to the right.

REA 6.10.1 parsed `game-BbFcM9fz.js` (SHA-256 `032ea21b113d654d15494aaab2bcfc2735e7c9af72f601c83acdbfea4aa8ccf8`, static record `ev_88a3e17d631b7eff444a7bebfe4ee041935f948dbc0b5460bd5f24001d8e44f4`). Browser record `ev_a6b2eca2045d0ff570625ba259cd2a5330bc704f7b7a9c51b54b4f1a65de9050` verified the default, camera navigation from the left map, persistence in a new practice match, and reset. All 22 rows completed with no page errors. The served manifest, game chunk, and layout stylesheet `game-D87xxta_.css` (SHA-256 `8608a7e420df9ed0bf13632e426249da489ac6a1f031093fd315b300b1f8161d`) matched audited pack `2ce7fd72c763f698774ff6a62340a33bad664a5b3df01abb8830543e079622e2` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Team Frames on Left

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) and [Patch 5.19 notes](https://wiki.leagueoflegends.com/en-us/V5.19) describe an optional vertical placement on the left instead of above the minimap. The web toggle defaults off and moves the same four frames in 5v5 play, without losing their existing health, respawn, or camera behavior. Practice still has no team frames. Native placement measurements and the full native resource and ultimate indicators are outside this layout checkpoint.

REA baseline `ev_7d0fa5182a7cd85b72b5e2a565f153c27b1866616eeb9b5c68ce54c51e88ce1c` found the attached frames and the missing option. The [production browser cases](../e2e/team-frames-placement.spec.ts) in Chrome and WebKit verified horizontal and vertical placement, all four identities, camera focus and unlock by click, held F3, reload/reset, and that both the frames and a left-side minimap fit without overlap at 680 × 480 with 125% HUD scale. The existing camera-team suite passed in both engines, as did the adjacent production minimap-side and attack-range cases.

REA 6.10.1 parsed `game-DIiQLAGT.js` (SHA-256 `3b5f84f13fbe86a1af5b9ec15cb4eb772eafbcc1cca54a389fcf830920636eed`, static record `ev_380700ba8150f21a60b287c919eaa45c83b6ed5950a6c2137b6dc2d0785c59f4`; semantic coverage is partial). Browser record `ev_305c05ffdabdc1c55a82fec4a495ed46989b3f42f0d9ea5bde98aca90614c53f` verified keyboard toggling, click-to-view, persistence across a new practice match, and reattachment. All 23 rows completed with zero page errors. The served manifest, script, and `game-CvAk9Odb.css` (SHA-256 `d5f15418da9826f77693810d2df3a5eb710fc85bc33c4276f38484e23356eb04`) matched audited pack `7dd1648f314d06f24421d7fc0887f955325e928e7523dcd490b2680b7cf7d059` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Mirror Scoreboard Layout

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Interface) lists an optional mirrored layout. The [Patch 5.19 notes](https://wiki.leagueoflegends.com/en-us/V5.19) specify reversing the left half, placing both teams' portraits near the middle. The web option defaults off. When enabled, it mirrors the blue column and its item slot positions without changing team membership, row order, text direction, or available information. Exact native spacing and behavior at comparable small resolutions remain unmeasured.

REA baseline `ev_57b34d7deca3d4bd1751a48d93896c4d07c33edd38122a5f6764a2eba53befa2` found both scoreboard columns and no mirror setting. The [production browser cases](../e2e/scoreboard-mirror.spec.ts) in Chrome and WebKit measured the reversed blue columns, badge and item slots, unchanged red geometry and ten-player order, working hover and keyboard inspection for Boots, the compact stacked view, reload persistence, and default restoration.

REA 6.10.1 parsed `game-BIx98Pu-.js` (SHA-256 `a6c871979a28a4ae2d7ca467d47a728f840649c09631744bf61ace77e2f3825f`, static record `ev_fe946eadaf1cb520a4199744be5d42941c477896d672bcfe123128dc57d63688`; semantic coverage is partial). Browser record `ev_b4e4be7b791feb2c47c99a311ca05dfd2f5cd98bdfbd111f238059177c29cf96` verified keyboard toggling, persistence across a new 5v5 match, both scoreboard teams rendering under mirror mode, and reset. All 20 rows completed with zero page errors. The served manifest, script, and `game-CNFSoPk3.css` (SHA-256 `2329e61f00349e9144bda5ae0734a6bc83dda49a6dd7ba1371804b104a2445ad`) matched audited pack `035ef2c67a3e858955ca6c4c33867388c34d26cefc263bfa52c47bc9d6820c4d` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Screen flash on damage

The [settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) describes a red edge vignette on damage to the player. The web option defaults on and draws a single fading vignette for positive, visible damage feedback to the player champion. Repeated hits do not restart an active fade, and either reduced-motion preference suppresses it. The 420 ms envelope, gradient, and treatment of shielded hits are local policies; native timing, intensity, and trigger filtering have not been measured.

REA baseline `ev_72c900f707074ffcef3d983b775d219aa1c78f350dec772c8113dc6a922f92ac` found the health meter and HUD settings but no damage vignette or option. The [browser cases](../e2e/hud-damage-flash.spec.ts) in Chrome and WebKit issued a minimap move toward the red mid turret and measured incoming health loss and actual vignette opacity. The disabled, in-app reduced-motion, and browser reduced-motion cases still lost health without flashing. Development fixtures additionally checked other recipients, zero damage, consecutive hits, pause and replay transitions.

REA 6.10.1 parsed `game-Bw2VSSgf.js` (SHA-256 `55686880c61db44aa883f6b1ab183c1cda0435e78e4ee92f69860b48cc765641`, static record `ev_2d186bb15f1f279534ee6ce182a5774d8b56a095cba3a042a3b3e8a688abe86a`; semantic coverage is partial). Browser record `ev_8a0cbff3f9b8ee84218b87966a009932c2460f6ae8b0908153be81589d13b91d` verified the decorative overlay, keyboard toggle, independence from resource animations, persistence across a new practice match, and reset. All 18 rows completed with zero page errors. The served manifest, script, and `game-BrUyH8QV.css` (SHA-256 `feeadb3f06efbce39cad5c6afba0834cbdf5b759a35edfc6a61000c78d409df9`) matched audited pack `774ca273caaed193d5e8af1667ec5a96f73a5c2bf6469d1cb6ffdbc47f34cb60` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Screen flash on loss of control

The [settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) describes a white edge vignette on immobilization. The web option defaults on and triggers when the player enters a continuous root, stun, or charm. It shares the damage vignette's reduced-motion and pause behavior. A simultaneous new immobilization takes precedence over damage, while a running fade is never restarted. Exact native prioritization, triggers, and visuals remain unmeasured.

REA baseline `ev_c526db04ce8c5604c95b32519e155180dca005bb560d12578205c98a0f73b450` found the damage option and overhead control labels, but not the immobilization flash. The [browser cases](../e2e/hud-control-flash.spec.ts) in Chrome and WebKit restored a valid public Rift checkpoint immediately before a real Light Binding impact. They observed a white fade on impact even with overhead labels off, the red fallback when the new option was off, and no new fade on resuming a checkpoint whose root was already active. Development fixtures also verified that another unit's root and the player's silence did not trigger it, and overlapping immobilization did not retrigger it.

REA 6.10.1 parsed `game-BOtrKlqk.js` (SHA-256 `825a13b7f40d8a0d0b48da7225d4c293ee2b13a53883b2408383d761b4f77e22`, static record `ev_749ce485e9f9f7ccf81cc0a59ebad0029c949ac9148d70012eb55bdd251ed642`; semantic coverage is partial). Browser record `ev_a7d6438e361d61d25cdf24ec96fc334a594458e8cefceac35ee2f8ae542339e5` verified the keyboard toggle, independence of the settings, persistence across a new practice match, and reset. All 19 rows completed with zero page errors. The served manifest, script, and `game-DstxSK6p.css` (SHA-256 `4907c78f0b4636660a7e8782035d6a3f4297e28eafa769e2152dbb8e7b85d341`) matched audited pack `93fdf41344b6cd36a9c706317df60e216176c5f739de970780d8f1b7a0ecf1ad` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show Names Above Health Bar

The [settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Interface) lists None, Summoner Name, and Champion Name. The web default is Champion Name; Summoner Name uses local player and bot identities rather than Riot account names. None hides only the names attached to champion health bars. No simulation identity, visibility rule, or scoreboard data changes.

REA baseline `ev_2d2657bb72cd164f57024281c98d168d1767547091f8939dc6c8686d435171bd` found the old nameplate and health-bar control but not the three-mode selector. The [nameplate browser case](../e2e/hud-nameplate.spec.ts) in Chrome and WebKit verified a paused 5v5 match: Ashe switched to `You`, an ally displayed its local role, and None kept the health bar visible. The tests also verified persistence, reset, and [retention of a live root label and the dummy's name](../e2e/hud-loss-of-control.spec.ts).

REA 6.10.1 parsed `game-CY-7_OER.js` (SHA-256 `bcbf187dcc5a43e27fb3d54ea77c16a87804510314927f365184ae133b01eaf1`, static record `ev_6a43c96ce954642d0e7db1229b25bfdb397c97f939183bb307b6738dbe798a45`; semantic coverage is partial). Browser record `ev_dc2052b5f741f790bf90fd10f20eb5e6bdb25dcaa62c1782f536d4b33eed9a9a` verified mode selection, health-bar independence, persistence across a new practice match, and reset. All 18 rows completed with zero page errors. The served manifest, script, and `game-C6hPhbrt.css` (SHA-256 `e8cea4e94e796a8fcb64afca06ec9af258ee501a90113b4fdf15c6aa9e971d94`) matched audited pack `2805e85823de6dc6ca5d9321bca0bc7adf3d32ed6b85fda0275181f36096488c` byte for byte. The schema-191 fingerprint is unchanged.

### HUD: Show FPS and Latency

[Riot Support](https://support.riotgames.com/en-us/league-of-legends/gameplay/smart-ping/) documents Ctrl+F for the in-game readout. The web build measures presented frames in wall time and displays FPS beneath the score strip. The local game has no server round trip to report. Ctrl+F is a fixed chord on the focused battlefield, yields to a conflicting spell-learning binding, and shares the menu preference. It does not replace browser shortcuts in dialogs or text fields.

REA baseline `ev_41616b72e041814dbf7d8723d4b2143a6f17cd6dceccff6eb57e30edcf1be1e6` found the previous always-on minimap counter and no menu or shortcut response. The [browser cases](../e2e/frame-rate.spec.ts) in Chrome and WebKit verified a measured readout, top-right placement, shared preference, reload, and reset. The development cases also verified 4 FPS at 250 ms presented intervals and that [a repeated Ctrl+F](../e2e/input-modifier-shortcuts.spec.ts) does not toggle a second time or cast a spell.

REA 6.10.1 parsed `game-DdANOGpm.js` (SHA-256 `1b2d8503bffdbcc9f6fe1842e810ad72341224445067393bf375b961c517d46e`, static record `ev_59200681bf3c032b1ea4111de5f9355543de2003386073f4a5237ceafc066d93`; semantic coverage is partial). Browser record `ev_cc080233c60187e132a4140402e008c7f2c586a7258cae8a7f384e0622d540c5` verified the shortcut, menu, persistence across a new match, and reset. All 18 rows completed with zero page errors. The served manifest, script, and `game-DyVyvWHE.css` (SHA-256 `57666824fbf0c01ff419082544d5850a539fa91199912df240c9b4997e4a8749`) matched audited pack `43ab5b598f235b1af17f8227e625d67ed92d5831ce8d151d5d5f8aa9a1742eeb` byte for byte. The schema-191 fingerprint is unchanged.

### Minimap: Ordinary camp status and timers

Riot's [25.17 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-17-notes/) distinguish basic hourglasses, held-scoreboard text, and always-on text. The [25.18 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-18-notes/) and [camp reference](https://wiki.leagueoflegends.com/en-us/Jungling#Respawn_timers) distinguish delayed vision of a previously unseen clear from witnessing the clear itself. This increment uses the public first spawns and the late-scout rule for twelve ordinary camps. Seeing the location grants its current countdown only within 60 seconds for buffs or 10 for ordinary camps. The countdown is retained through lost sight, but not saved. A hidden clear alone cannot change an assumed-available marker. Basic mode uses the 30/10-second cue from Riot's introduction; the wiki describes a 60/10-second cue, which remains unresolved against the frozen native client. Witnessed-clear timers, epic and river minimap timers, exact shipped visuals, and native timing calibration remain open. No camp calendar changed.

REA baseline `ev_487c2c8fa014c52294dc497f71aff4785326ff898b14935154b9a9e0bbaf82f8` found neither setting. The [browser regression](../e2e/minimap-camp-timers.spec.ts) saw zero countdowns during Tab on the baseline. Chrome and WebKit on the audited build drew all twelve opening timers during Tab and in always-on mode, hid them on release or with the master option off, and restored preferences on reload and reset. [Simulation-backed tests](../tests/rift-gromp-camps.test.ts) verified the scouting boundaries one tick early and at the threshold, no reveal in fog, retention after leaving sight, and correct expiration through emergence.

REA 6.10.1 parsed `game-CmZqzgvw.js` (SHA-256 `6ed4f4f4b7368e36436e7cb7ddef64a139e42771a3334b8a1a6be5999aa28bd2`, static record `ev_96b0acf1a65c073a466620ab9996641d64145d9661ce96b074eae520049c8454`; semantic coverage is partial). Browser record `ev_44cf0b11aa4185d807bf7257d138bf66fb34123914d5b0e3c7d76af5d3c7d8db` verified keyboard access, independent preference values, persistence in a new match, and reset. All 20 rows completed with zero page errors. The served manifest, script, and `game-DyVyvWHE.css` (SHA-256 `57666824fbf0c01ff419082544d5850a539fa91199912df240c9b4997e4a8749`) matched audited pack `0fc2be6497f357663e276ef31d2cabc8c42f0dc64e96f91b2535a88452637256` byte for byte. The schema-191 fingerprint is unchanged.

### Minimap: Witnessed camp clears

The [25.18 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-18-notes/) and [camp reference](https://wiki.leagueoflegends.com/en-us/Jungling#Respawn_timers) distinguish seeing a camp clear from scouting it later. The web simulation grants the immediate countdown to teams that can see the final monster's death, not automatically to the killer's team. Pending Krug splits do not start a timer. The late-scout windows are unchanged; sight is now sampled each simulation tick, independent of HUD rendering and preferences. Knowledge persists through lost sight, saves, and current replay seeks and expires when the camp becomes available. The spawn calendar is unchanged.

The [production regression](../e2e/minimap-camp-timers.spec.ts) used the same schema-191-shaped compatibility fixture in both packs (SHA-256 `38082f1fb1b3ac26cd2a112b66d6c07eaffda293c78386b4e2020bb1005c3b45`): a validated checkpoint before Smite, adapted to the old schema rather than exported from the old build. The prior pack imported it and credited four CS but drew no countdown. Chrome and WebKit on the new pack drew `2m+` immediately and restored it after saving and reloading. [Simulation tests](../tests/rift-gromp-camps.test.ts) verified opposite-team sight, fog isolation, deadline validation, and replay seeking across the clear. Schema 192 (`4eb97df72af49f24bab70c831c683b74499a331155093d44fce6e37a4bd459e1`) migrates supported schema 185–191 match saves without inventing historical observations; it does not migrate old replay logs.

REA 6.10.1 parsed `game-CsZSsKal.js` (SHA-256 `8915b44a03673678078937ee19d3139181afcfbdba94506a11740baef76d75c7`, static record `ev_edb7aebaf37aa27e819863fb0bcb33b88a6856038c26b37da83c914639f16036`; semantic coverage is partial). REA browser record `ev_553856c9e7c6fcbd7aba0c047a2cd3a011195ec7ca5b87cda7aca87b46e02300` verified settings and reset with 20 complete rows and zero page errors. Playwright drove the Smite and reload case separately; the REA offline inspector does not support its v9 trace format. The served manifest, script, and stylesheet matched audited pack `2d118ce2f0eb39d457a05f917f1583aae69a18666e0c2ed8253a8511a5c8633a` byte for byte. Exact native visuals, cleanup-death cues, and epic and river minimap timers remain open.

### Minimap: Dragon pit countdown

Riot's [25.17 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-17-notes/#game-info-tracking-improvements) specify epic text timers even in basic mode. The [camp reference](https://wiki.leagueoflegends.com/en-us/Jungling#Respawn_timers) describes the `2m+` cap and public epic clears. The bottom-pit label uses the existing scoreboard deadline for Elemental Drakes and Elder Dragon. It respects **Show Neutral Camps** but does not require **Enable All Camp Timers** or Tab. It does not expose a live dragon through fog or change objective schedules.

The [browser regression](../e2e/minimap-camp-timers.spec.ts) saw no bottom-pit countdown in the prior pack. Chrome and WebKit on the new pack drew `2m+` without Tab, kept it alongside the twelve opening camp timers while Tab was held, and hid and restored it with the master option. The [simulation-backed test](../tests/minimap-dragon-timer.test.ts) verified expiry at spawn and new deadlines after enemy clears through Elder Dragon, all without player-team sight.

REA 6.10.1 recorded the live 5v5 minimap before (`ev_a556c2b7288ff78cdfdbf9d489b386d027aaac350fa58373de2304de730007e7`) and after (`ev_40fb6a561b71b4e11ca09dd0cb91ed26414fe201d17b6880ac3cd6bb983eb992`), each with nine complete rows and zero page errors. Its 44×30 pit crop comparison (`ev_4c92e1f560c45c155643f483eca759621b13e97d17192af6a8e480b72cb91ac1`) found 178 changed pixels; Playwright identified the rendered text. The served manifest, stylesheet, and `game-BDouaYEg.js` (SHA-256 `27b418357a3fe913377c0bd5ecd4b840cef940fe2ccc7267f00029394a7471b2`, partial static record `ev_26ae584995e259eb77e7a0ea53ea5777e8b48b059e1dc13e726bc4bb446e39fe`) matched audited pack `c3b31d0c17dae6f95636a52fc9d4fb08e633b7b150af66a42c52b86a4b78928d` byte for byte. The schema-192 fingerprint is unchanged. Top-pit rotation, river timers, and native visual calibration remain open.

### Minimap: Champion portraits

The [25.17 patch reference](https://wiki.leagueoflegends.com/en-us/V25.17) documents champion portraits below countdown text. The web minimap now uses the existing champion artwork with team-color rings, keeps the player's portrait above other champions, and draws text over portraits. The [browser case](../e2e/minimap-portraits.spec.ts) checks placement, paint order, and that an enemy portrait disappears when allied vision is lost. Native portrait crop, size, and spacing are not yet measured.

### Minimap: Structure silhouettes

The web minimap uses distinct silhouettes for turrets, inhibitors, and Nexuses. Their shapes are browser artwork, not traced reference icons. They use the existing team palette and last-known structure state, draw above lane-unit dots, and remain below champion portraits and epic countdown text. The renderer reuses three vector paths and saves and restores canvas state once per structure pass. The [browser cases](../e2e/rift-map-readability.spec.ts) check the actual marker pixels, remembered destruction in fog, and keyboard navigation in the map inspector. Native marker art and calibration remain open.

### Minimap: Top-pit rotation

Riot's [25.09 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-09-notes/) moved Voidgrubs from 6:00 to 8:00 and removed the second encounter. The [camp reference](https://wiki.leagueoflegends.com/en-us/Voidgrub_camp) and [Herald reference](https://wiki.leagueoflegends.com/en-us/Rift_Herald) document the 14:45 and 19:45 despawns, with up to ten seconds of combat grace. The web minimap uses those public handoff times for the next objective, not unseen early kills. The Voidgrub countdown stays up through emergence and clears at readiness. The Baron respawn label remains limited to allied clears. These rules do not certify the native label's exact position, timing, or visibility.

The simulation keeps the [pinned 16.18 pit and monster data](reference/epic-character-source.json) and uses the [26.11 siege reward](https://www.leagueoflegends.com/en-us/news/game-updates/league-of-legends-patch-26-11-notes/): half-second burn ticks for melee and ranged champions and one [Voidmite at three stacks](https://wiki.leagueoflegends.com/en-us/Hunger_of_the_Void). Voidmite AI, emergence, and art remain approximations. Schema 193 moves any unspawned first group onto the corrected schedule and cancels any queued second group on migration. It preserves live groups, earned stacks, ongoing burns, and known ordinary-camp deadlines from schema 192. Earned stacks above three retain their previous siege effects; old replays remain incompatible.

The [simulation cases](../tests/rift-top-pit.test.ts) cover exact readiness and grace cutoffs, unseen clears, the burn and siege reward, checkpoint migration, and replay seeking. The [browser case](../e2e/minimap-camp-timers.spec.ts) passed on Chrome and WebKit: both pits draw in basic mode, and only one top-pit label can appear during the rotation. Firefox could not start its test profile in this environment.

### Minimap and scoreboard: Scuttler advance cue

The [Scuttler camp reference](https://wiki.leagueoflegends.com/en-us/Rift_Scuttler_camp) describes two opening crabs and a public advance cue for the single selected respawn. Riot's [26.1 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-26-1-notes/) give the 2:55 opener, and the [25.17 notes](https://www.leagueoflegends.com/en-us/news/game-updates/patch-25-17-notes/#game-info-tracking-improvements) describe basic camp hourglasses and advanced text. The web build reuses those 30/10-second cue thresholds at the pinned river locators. The exact native Scuttler reveal window and icon art remain unverified. The selected side stays private until the web cue begins; the scoreboard and minimap then retain it through emergence without exposing live units or shrines in fog.

The [simulation-backed cases](../tests/minimap-scuttler-timers.test.ts) cover one and two hidden clears, the reveal boundary, emergence, save restoration, and replay seeking. The [browser cases](../e2e/minimap-camp-timers.spec.ts) ran in Chrome and WebKit and observed both opening hourglasses, then only the selected respawn in both the basic and text modes. This change uses existing match state and does not change the Scuttler calendar, RNG, or save schema. The offline integrity audit passed for build `5f2f78b00d15661e1a948cae00ff364dcf8eb8e3754a574796a4f96d383aaa19`, which preserves the schema-193 ruleset fingerprint `ff37d6765af2161771162ed8675c8d0a28b7b3f3ade30de7ca485c03740206aa`.

### Browser presentation: compact viewports

The [viewport cases](../e2e/viewport-layout.spec.ts) cover both document entry points, the live HUD and scoreboard, and the pause, new-match, shop, practice, controls, sound, replay, file, reference, graphics-recovery, and result surfaces. The browser build previously crossed the right edge with the champion HUD at 390 CSS pixels; at 360×500 the Controls box was 480 pixels wide and the reference entry area collapsed to zero height. The compact shop could leave only four pixels for the owned-item list, and a wrapped map toolbar overlapped the Jungle Sources panel.

The web layout now measures the usable HUD width and preserves a gap on either minimap side, wrapping replay controls and keeping the score strip unobstructed. Long dialogs open at their title and keep their close control reachable. User text enlargement applies to the dialog headings, core buttons, help, settings labels, reference entries, and replay transport without changing stored gameplay preferences. Small-window map layout follows the real toolbar and footer dimensions. These are browser geometry improvements, not native layout measurements. A pixel comparison against Patch 26.18 still requires authorized captures with matched viewport, HUD scale, game state, and render settings.

Chrome and WebKit exercised the same geometry cases, including a real shop purchase at 360×500. A local Chrome 158 capture on final pack `67a077b3536180fa311dea60cd424b56d503c4608c059db701b38f2c3f274ea6` showed both entry points, decoded all 15 chooser portraits, and measured a 67 CSS-pixel first item card. Schema 192 and its ruleset fingerprint are unchanged.

### Browser presentation: contextual descriptions and map framing

Ability, attack stat, and scoreboard item text previously stayed at 14 CSS pixels with text scale set to 125%. Their placement clamped to the viewport without reserving space for the source control. The descriptions now use the selected text size, place above the control when possible, and use the space below when it fits better. At 360×300, the [viewport cases](../e2e/viewport-layout.spec.ts) change the setting from the real dialog and check 17.5 CSS-pixel body text, complete descriptions, and clearance from the source controls, including when a scoreboard item has scrolled near the top.

The former map overview placed a source navigation corner roughly 44 CSS pixels past the usable frame at 1440×900 and 89 pixels past it at 360×500. The same browser cases project all eight corners of the source extent and height range and check a 12-pixel gutter, allowing for fractional rounding, at desktop, narrow, short and wide sizes. They also verify that manual zoom survives resizing and Overview restores the framing. These measurements cover the browser inspector, not the native match camera or asset color.

Chrome and WebKit exercised the viewport cases. Chrome's production capture at 360×300 measured 17.5 CSS-pixel Heal description text, a 14-pixel gap to its button, and no clipped text. Production pack `26f12f17b1fb19bde485ff3de3a77fb4dc60f868b5134fb86c380ed8b5f40129` passed the offline integrity audit and kept the schema-192 ruleset fingerprint.

The development-only Jungle Sources panel previously covered the selected marker in a narrow window. At 360×350, the initial projection adjustment instead put the marker in a 12 CSS-pixel strip beside the panel and clipped the label. The short layout now uses a narrow sidebar and gives focus the open space to its right. The [viewport regression](../e2e/viewport-layout.spec.ts) checks label and marker clearance at five window sizes and after toggling the Navigation legend in Chrome and WebKit. At 360×500, the selector and focus button are fully in view without scrolling the panel.

### Camera: Zoom on mouse wheel

The [camera settings reference](https://wiki.leagueoflegends.com/en-us/Settings#Camera) documents disabling wheel zoom. The web option defaults on to preserve existing controls. The [live browser regression](../e2e/camera-wheel-preference.spec.ts) measured the camera footprint drawn on the minimap in Chrome and WebKit. Trusted wheel input changed the footprint with the setting enabled, left all four corners unchanged with it disabled, and remained prevented to avoid page scrolling. The opt-out survived reload, minimap panning still moved the view, and re-enabling restored zoom.

REA 6.10.1 retained the wheel listener (line 398, columns 63647–63776) of `game-Cj_07bRp.js` (SHA-256 `698584f46d0c309428294fd69d499f3e31105d8fc1d65dd4d7e918f4aaf65772`, static record `ev_496a63c0678a741c999a0083215f653c2fcf9a60c0b15c4dcb47041f0c7b491f`). Production browser record `ev_03c54169787587f1725bb3d8e2a0977443e7ebc60156e161475f884a2021500f` observed the settings transition, persistence when reopening Controls, and a minimap click unlocking the camera. The REA scenario did not deliver wheel input; the two-engine regression did. The served chunk and manifest matched audited pack `0f3998b0ec5f86237ccc20649a5059a0773e6e417a788998055fc1fdd1de223f`, which preserved schema 191. Native default, zoom sensitivity, and limits remain unmeasured.

### Camera: Keyboard scrolling

The [controls reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys) documents four rebindable scroll keys, defaulting to the arrows for an unlocked camera. The [live browser regression](../e2e/camera-keyboard-pan.spec.ts) saw zero horizontal displacement before the change. Chrome and WebKit now measure movement in all four directions, no drift after release, and no movement while locked. Opening pause clears the held key. A rebound key still works after reload and stops when released with Shift held, even when Shift changes the key's character.

REA 6.10.1 retained the press, release, and pan handlers on line 398 of `game-ybIUOk5l.js` (SHA-256 `38411e1dc6a4808642c039035d7acd8b954b328bf2c515db9e4c82d05ef612ec`, static record `ev_381fd35b6faf9b8652c8d76c7b344cec3b996a053509e52fa50060ccf2979510`). Production browser record `ev_38a82f21243562d5f71145e9cce402636789e8233ffbfb40f9d6f7cbabfac39e` observed Right Arrow rebound to `9` and retained after reopening Controls. REA verifies binding capture; Playwright verifies held motion. The served chunk and manifest matched audited pack `c7d7403691f2bdebdf7c5a0b6ba54929d10bb8795290596928a16ba9f9097867`, which preserved schema 191. The web build reuses its edge-pan speed and prioritizes held keys over edge panning; native speed and simultaneous input behavior remain unmeasured.

### Camera: Pan speeds

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) lists independent sliders for mouse edge scrolling and keyboard panning. Both sliders are browser preferences, not match rules. The web build uses 50 for the prior speed and maps 0–100 linearly to 25%–175% of that rate, leaving both inputs usable at the minimum. The native speed curve and minimum are not established by the reference.

The [browser regression](../e2e/camera-pan-speed.spec.ts) confirmed the sliders were missing before the change. On the exact pack, each input moved about 6 minimap pixels per second at 0 and 44–47 at 100 in Chrome and WebKit, with the other slider at the opposite end. The sliders survived reload, and resetting controls restored both midpoints. The measurements describe browser output at one viewport and zoom, not native camera speed.

REA 6.10.1 parsed the shipped `game-DMS5ZIB-.js` (SHA-256 `46db61705aef072a5633c583bcfb46285c6a368edb5a9d61ac6dcf696215ed5b`, static record `ev_4bc9148b21bccce85c7f6bb9f0b40e3b8b43df7232b2b39d93e470f91dc5f723`). Browser record `ev_c4332f8bb3ff8beb1d1b1cc73392758a1271c973cdc2c230171875f7a7e9fc27` set the sliders separately with the arrow keys and observed both values persisted in a new practice match, with no page errors. The served manifest and chunk matched audited pack `e716a1bc22d9b0dd1c87c5511f454d38bab82e5e82e6f89714ee99e40475755d` byte for byte. Schema 191 is unchanged.

### Camera: Smooth panning

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) distinguishes constant-speed panning from acceleration. The web option defaults off to preserve the existing response. When on, edge scrolling and held scroll keys ramp up to their configured rates over 240 ms and stop without coasting. The web ramp, release behavior, and interactions with other camera controls are not measurements of the native client.

The [browser regression](../e2e/camera-smooth-pan.spec.ts) confirmed the setting was absent before the change. With a controlled browser clock, Chrome and WebKit measured slower starts and restarts for both input methods and steady rates within 10% of unsmoothed panning. Mouse exit and key release kept the tracked minimap position at the last draw before release. Rates use actual minimap draw timestamps, not the length of the requested clock advance. The setting survived browser reload.

REA 6.10.1 parsed the shipped `game-Aoglpa-R.js` (SHA-256 `f9fb7583dadb3ce874b17936ba378816a3e494c7c2146c7a38d4de23e40c7d8c`, static record `ev_26691fdee3ccdfc02e6f61252bbecca15e02ae4e206932c83c70184d3be12120`). Browser record `ev_36339374452ca3b61807e593236479faefcc335455299fbfd822c44f4454aae0` observed the default off, toggled it with Space, and verified persistence in a new practice match without page errors. The served manifest and chunk matched audited pack `01e295e358b06250daccce4d7da8426bcd1abaddf7b59c58c223850b48f99d12` byte for byte. Schema 191 is unchanged.

### Camera: Middle mouse dragging

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) lists **Mouse button drag scroll**. Independent player reports from [2016](https://www.reddit.com/r/leagueoflegends/comments/50dhdm/psa_there_are_a_bunch_of_camera_features_you_may/) and [2019](https://www.reddit.com/r/summonerschool/comments/d5n5uw/invert_mouse_drag_option/) distinguish holding the pointer away from the press point to scroll from dragging the ground with the cursor. The web option defaults off. The 12–96 CSS pixel scroll response, projection at the camera's ground level, and priority of lock and held focus are web choices. Native gain, thresholds, bindings, and lock behavior have not been measured on Patch 26.18.

The [browser regression](../e2e/camera-middle-drag.spec.ts) saw no movement on the baseline. In production Chrome and WebKit, a 180 CSS pixel rightward move scrolled right with the option off and moved the camera 11.18 minimap pixels left with it on. Grab mode stopped when the pointer stopped and reversed back to the original footprint when the pointer returned. The test covered release with another mouse button still held, dragging over the HUD, pointer cancellation, pause, blur, camera lock, and held recentering. Recall continued through the drag and was interrupted by a subsequent ordinary right-click. Adjacent wheel, keyboard, smooth panning and startup-mode checks passed on the same pack.

REA 6.10.1 parsed `game-D84u-7MO.js` (SHA-256 `f80179f98471b200166e6508e5f091cc2675917b773a9929fa4263cc681c6e18`, static record `ev_3973acb1d369167d5bc3b91f76b67419960eba1482a168fc535f0851ed95bd34`). Browser record `ev_758423cd18bd140a128c130d137325e9803b96f70c9ef76b808c577310a4fd6b` observed the default off, enabled the option by keyboard, and confirmed persistence in a new practice match with no page errors. The served manifest and chunk matched audited pack `c11350e2084945b51525006f6e16deb5e97f67a43443eb218aa48b4c4b0399b2` byte for byte. Schema 191 is unchanged. REA did not drive a middle-button drag.

### Camera: Default mode

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) lists Free and Locked as choices for session startup. Free preserves the web default. Changing the setting does not affect the current camera lock; the chosen mode applies when starting or loading a match. The [live browser regression](../e2e/camera-default-mode.spec.ts) confirmed both directions in Chrome and WebKit, including starting a new practice match, reloading it, and manually unlocking without changing the saved preference.

REA 6.10.1 retained the startup lock assignment and the settings change handler on line 402 of `game-Dqp-TqoU.js` (SHA-256 `a5f01ff3739fc01fc0f11c696e62d1746edbb814fe03e978fb304e65d5b8cd84`, static record `ev_f7c32c3f0d5778b3958c3175688649dabbd35b4dd45db556b658618ff6e72ba9`). Production browser record `ev_a732ac8937de71d97a0f349fe51954be9c4ec6845d24aaed8219dd7f856a6a99` observed Locked selected by keyboard, the original match still unlocked, the new match locked, and the saved preference still Locked after a manual unlock. The served manifest and chunk matched audited pack `d16e98d08c9726577fb213623000d5fdc35660168fdb6545f54a2baa8abe15c0` byte for byte. Schema 191 is unchanged. The native initial default and camera offsets were not measured.

### Camera: Lock framing modes

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) lists Fixed Offset, Per-Side Offset, and Semi-Locked. Fixed preserves the web default. Per-Side leads toward the opposing fountain by 470 game units at default zoom. Semi-Locked follows the champion at a player-adjusted offset and bounds panning using the champion's projected ground position and a 15% viewport inset. Holding recenter temporarily centers the champion without losing that offset. The lead distance, viewport inset, and precedence of temporary focus describe the web build, not measured native Patch 26.18 behavior.

The [browser regression](../e2e/camera-lock-modes.spec.ts) confirmed the selector was missing before the change. In production Chrome and WebKit at 1440 × 900, Per-Side moved the blue champion's health bar about 104 px left and 78 px down relative to Fixed. A separate development projection fixture confirmed the direction reverses for red; the public client still starts the player on blue. Repeated panning stopped at the same Semi-Locked bound. The camera then followed the moving champion, preserved the offset across a temporary recenter, and kept the champion visible after measured wheel zoom and a resize to 1024 × 720. Middle-button panning worked without unlocking. The prior startup, held pan, wheel, smooth, middle-drag and revive cases passed against the same production pack; revive used the archived dead-player checkpoint.

REA 6.10.1 parsed `game-CtUD7QzH.js` (SHA-256 `36962d787d18ecaa2de4755f14bfe026cea1127ab04c2a9fb5f93412bc8bf8d0`, static record `ev_07280ffaacf169cda282609e6a54f9053eb07b023deb62867c0534dfbbbc26e3`). Browser record `ev_886a1f08a8ae7892285196d3ec931d035d6574f373f3826f83200392d75a9094` saw Fixed as the default, observed that selecting Semi-Locked did not lock the current match, and verified the framing persisted when starting a new match with startup lock enabled. All 14 rows completed with no page errors. The served manifest and chunk matched audited pack `e8787d95d58ca0aa031f89644555777ebe627f9f50e38ec0595fc9f0162e1ddf` byte for byte. Schema 191 is unchanged.

### Camera: Move on revive

The [historical settings reference](https://wiki.leagueoflegends.com/en-us/Settings?oldid=4004924#Camera) describes moving the camera to the player's champion on respawn. The web option defaults off to preserve existing behavior. When enabled it recenters the free camera on a live respawn, without changing its lock state or overriding held camera focus. It does not affect replay playback or seeking. The native default, transition timing, and interaction with held focus were not measured.

The [browser regression](../e2e/camera-revive.spec.ts) loaded the same dead-player checkpoint through the shipped file picker on Chrome and WebKit. Each browser saw the death countdown and moved the camera away before revival. With the setting off, all four minimap footprint corners stayed at the panned position. With it on, they returned to the fountain footprint after either the live countdown or **Advance 30s**. Minimap navigation still worked afterward. The baseline regression stopped at the missing setting; it did not measure a native respawn.

REA 6.10.1 parsed the shipped `game-Bt9TIXUH.js` (SHA-256 `866d3afaef7156211de91d26deb69d91d083da7940817535dcaee12ecaa8c4c1`, static record `ev_6353f7fd5e46d3f65b5be0b62a092bdda241233d846433da7f0d428ba380d960`). Its browser record `ev_bb9dcebed5c07b7f0132c556d57064b783b721e8b70d22be053ef09789cb62fa` observed the default off, enabling the option, and the saved value after starting another practice match, with no page errors. Playwright measured the actual revive behavior. The served manifest and chunk matched audited pack `ccfe96085048f4264d0357ae3092b4adea837eae120e833170dc1b9f45a151b2` byte for byte. Schema 191 is unchanged.

The three older `champion-respawn.spec.ts` fixture checks reproduced their failures on untouched `1956c502` in Chrome: two changed the tick while paused without scheduling a repaint, and one assumed an enemy health bar existed outside vision. These were left unchanged; the simulation's exact-deadline and both-fountain respawn checks passed.

### INPUT-01: Per-slot cast modes

The [controls reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys) distinguishes normal cast, quick cast, and quick cast with an indicator, and allows setting them per spell slot. The web settings now store overrides for Q/W/E/R/D/F separately from the default and from keybindings. The [browser regression](../e2e/champion-casting.spec.ts) checks queued commands on press, release at the current cursor, or confirming click; it also checks persistence, rebinding, point-free Heal, and resetting the overrides.

REA 6.10.1 imported two sealed records from the per-slot checkpoint. The static record `ev_0018ad7be7ee392ec2e5b12924adabd244d23ccb35d3b03d84e6d93413f3e740` retained the slot resolver (line 92, columns 26558–26617) and keydown handler (line 370, columns 59530–63210) in `game-DuMcU3HO.js` (SHA-256 `836052a02ff33fd50744f8127c4104629ddf245ab1f532ef64f6b05a13508b1a`). The production browser record `ev_f8a6cc8a91fbf63a1045b3df8745ef3f5a829dcc26cc27eb8976205622e695a6` selected quick W and normal E in Chrome 158, capturing the settings accessibility tree and hashed storage entry without page errors. This verifies the web controls, not native input timing.

### INPUT-01: Forced quick cast

The community references current during Patch 26.18 describe [Spirit Rush](https://wiki.leagueoflegends.com/en-us/Template:Data_Ahri/Spirit_Rush?oldid=4007764) and [Flash](https://wiki.leagueoflegends.com/en-us/Flash?oldid=4008665) as cursor-directed spells that always quick-cast. The [Ahri](../e2e/ahri-player.spec.ts) and [cast-mode](../e2e/champion-casting.spec.ts) regressions reproduced a held guide or click requirement before the fix. They now check dispatch on keydown at the current pointer, free R recasts on a rebound key, and the locked settings even when a different mode is saved. The lock follows the active spell and leaves slot preferences intact.

On the combined build, REA 6.10.1 imported static record `ev_4781fdf6ffc7804a15b96f58ad7a6ee1ec908a169db0f228320c15cb10c98424` for `game-DKoGI4Vr.js` (SHA-256 `fd51333f85a2a03c4a58bcfce90a145a67912fbff6b68bd09c0136ddaaeecbbf`). It retained the forced-mode predicate (line 290, columns 32072–32175) and keydown handler (line 371, columns 59559–63220). Production browser record `ev_2e74d7cc181df92efcecc6c06976e80753d6cd0fb39f034defdea697f637d02c` retained the locked Flash selector with Normal cast selected as the default. Neither capture measures native latency or Flash's facing and wall correction.

The targeted Chrome and WebKit control cases passed. Firefox could not launch its temporary profile on this host, so the historical three-browser result does not certify these new changes.

### SUMMONER: Flash facing

The [historical Flash reference](https://wiki.leagueoflegends.com/en-us/Flash?oldid=4008665) describes turning with the blink. The simulation previously moved from `(0, 0)` to `(200, 0)` without turning. It now turns toward the resolved landing, leaves facing alone when the champion does not move, and does not redirect an already-aimed spell such as Lux's Final Spark. Chrome reproduced the new heading with a real D keydown before release. Using the corrected displacement for wall landings is a local policy; open-ground angles, wall correction and windup interactions still need matching native captures.

Schema 191 (`985aa6c8936fd1f0e4aeb858c755e87342fb2399d3abda4bc44e72df61f4e7f8`) admits the schema-190 Milestone 11 checkpoint ruleset but not its replays. A real pre-blink save turned on its next tick; a real post-blink save kept its recorded heading. Both matched their migrated checkpoint continuations for 300 ticks. Two separate public-roster seeds reached natural victories with 67 exact checkpoint round-trips and 65 checked continuations. This is not a new 100-seed certification.

The [projection delta file](reference/flash-facing-projection-deltas.json) keeps archived Ahri checks intact. Running the same scenarios against the pre-change World matched all 2,575 archived samples. Comparing each projected state against the new World found 169 changes, all to unit facing or Spirit Rush's recorded source-pose facing after Flash. Only those sample hashes are overridden in the current tests; the archived helpers, producers, and receipts remain unchanged.

REA 6.10.1 imported static record `ev_f721e2d1d63ad78410b5b74a3ab3cd9d776fb799860c82fc2dd1ea8e1a6d358b` for `game-CrWCmxHL.js` (SHA-256 `c855afeb10769c92ec32ba7e0d09f79d2d5b7c5eb04ba15d126d0ade0a3036d1`). The staged chunk contains the conditional heading assignment before the position update (line 146, column 353717). Pack `7650cd7b0457447da84e7440b3942361816bbf7de8276de511ee76dfe38d7bd1` passed the current integrity audit and was rejected in strict historical release mode.

### INPUT-01: Cast a held spell on the next cast key

The [controls reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys#Casting_modes) documents an option to release a held indicator by pressing another spell or active item key. The web option is off by default. When enabled, it queues the first cast at the current pointer before processing the next one. It leaves normal casts, click-opened HUD previews, and ordinary combat validation unchanged. Empty inventory positions do not trigger it. The original game's exact readiness checks and permitted simultaneous casts still need native comparison.

The [browser cases](../e2e/champion-casting.spec.ts) cover ability, summoner, inventory and trinket keys, no duplicate cast on keyup, saved preferences, and the click-only boundary. A separate public-HUD case confirmed Volley entered cooldown before W was released in both Chrome and WebKit on the production pack. The simulation ruleset remained unchanged.

REA 6.10.1 imported static record `ev_16dc208705675083bafcc1b1852fc2215e57d924d1a867f47dd538beeeb6a5cb` for `game-DZjpp84v.js` (SHA-256 `3170be24899aba70aadc1c9acffbf39af20ecbc472d917c4ac531189f1c6b08a`). The emitted keydown handler (line 373, columns 59823–63677) and active-item path (columns 65279–65766) retain the handoff guard. Production browser record `ev_73750d5c9b417ae4aece4de6c183880049b1582a1bfb7e26396e99bfab2e05ed` observed the pressed setting after reopening Controls. These records describe pack `1a716e257623d0d38c16c973762279f8d7c8878109b815df5904fd6b1e4c487d`, not native behavior.

### Item and trinket casting

The [Quickbind reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys#Casting_modes) includes item and trinket cast modes. Targeted inventory slots and the trinket now have independent overrides. By default they still aim on keydown and confirm on release. Quick cast sends the point on keydown; normal cast waits for a click. HUD-clicked actives keep manual aiming, and Oracle Lens and other point-free actives remain instant. Normal Farsight can confirm on the minimap without panning; this is a web input rule, not a measured native behavior.

[Chrome and WebKit regressions](../e2e/champion-casting.spec.ts) verify queued points and input timing, rebinding, persistence, handoff exclusion, and the minimap path. The production HUD kept a trinket charge after key release and spent it on click in both engines. REA 6.10.1 imported static record `ev_389d1aaf1c9b9dfbb37d9332e4000c9c00f36b2d91ed1512aa6b9dad2bd23ca8` for `game-C-c_LseS.js` (SHA-256 `7039263b065e2e5f28de72fb9eec9b2cd383bdc224d409e9fc58b68f8f1e891e`) and production browser record `ev_e6e3f5d3f4629c19a1663d152b0488513190a4995a65366498e3006dbc1f19b2`. The browser capture selected quick cast for item slot 1 and normal cast for the trinket, then observed both after reopening Controls. Pack `eac1bae7069265fa704d563ecabaad79e5b08b867c6f1005dddc18328b0efd7e` passed the current integrity audit and kept the schema-191 fingerprint.

### Champion-specific controls

[Patch 26.8](https://www.leagueoflegends.com/en-gb/news/game-updates/league-of-legends-patch-26-8-notes/) added per-champion hotkey and smartcast overrides configured in a match. The web settings now let the active champion override bindings, cast modes, and cast handoff without copying unrelated global settings. Explicit champion bindings take priority over conflicting global bindings; unmodified choices inherit globals. The exact native conflict and reset behavior is not measured.

The [browser regression](../e2e/champion-casting.spec.ts) switches from Ashe to Lux and back. In Chrome and WebKit, Lux retains release casting on W, while Ashe keeps quick casting on Z across match reloads. A separate production run observes Volley go on cooldown before Z is released. REA 6.10.1 imported static record `ev_deebe67dc1092e06e33c792bac8a50993e97016641cde8a8b9254bd47e3b59b0` for `game-Dp3hyq0n.js` (SHA-256 `07e041ac8ca8f3ffdbd777c5ca9ab14a795ed4b723bf41f9bdd4101e82c823e1`), and production browser record `ev_8fec73c5d6e4d87ebb4610f84c57018d4145ae8b965f96a8b1114a43c944801d` observed global W and Ashe's quick Z separately. Pack `d8075ce3201518cbfaaa27a6e56f091d6585301c3d78cbe0143176368cf8e506` passed the current integrity audit and kept the schema-191 fingerprint.

### Dedicated spell cast keys

The [casting reference](https://wiki.leagueoflegends.com/en-us/Controls_and_Hotkeys#Casting_modes) documents independent mode-specific keys alongside the main bindings. The web has optional Normal, Quick, and Quick + indicator keys for champion and summoner spells. They are global and accept unused, unmodified keys; collisions with any champion profile are rejected. Dedicated role quest and self-cast keys, modifier chords, and native conflict behavior remain outside this check.

The [browser regressions](../e2e/champion-casting.spec.ts) verify that normal cast waits for a click, a quick key starts Volley's production cooldown before release, and only the initiating key releases a held indicator. They also cover cancellation, persistence, the unchanged primary key, and forced quick casting for Flash. REA 6.10.1 imported static record `ev_2faa77b722573d7931005ad5c41529db1e46f4d2112e4e0b9bd1dbf952be94d4` for `game-C7SNHLzl.js` (SHA-256 `32526e21fcd6c5c0caccc565fbd76afb4e0cee3e39e6fe9b80c1da86453de0c0`), including keydown and keyup source ranges on line 389. Production browser record `ev_c43aacb9f50448bd0838c155ade5c1faa9a02ed5a9f0f70e65a259c2b3234d0c` observed the original W binding, the alternate normal aim, and the alternate quick cast's cooldown. Pack `0d9074dc854e9e28d8e2283ce275e1d868c5943b55044ffa56a2f69f5642d1ce` passed the current integrity audit and preserved the schema-191 fingerprint. These results establish web behavior, not native 26.18 parity.

### Dedicated item and trinket cast keys

The six standard item slots and trinket now share the dedicated key space with spells. Old dedicated spell preferences migrate without changing primary bindings. Quick casts fire on press, Normal casts wait for a click, and Quick + indicator uses the initiating key's release unless a different cast triggers the opt-in handoff. HUD clicks still aim manually, and point-free actions such as Oracle Lens remain instant. The web's bonus inventory slot is not the native Role Quest Slot and has no dedicated binding.

The [browser regressions](../e2e/champion-casting.spec.ts) verify input timing, reload persistence, same-slot key rollover, and cast ordering through handoff. REA 6.10.1 imported static record `ev_95c53aaad41d99d26a9145172f2dc935200746a24fb9c18e0779664d79b52cc0` for `game-rxFqqwp-.js` (SHA-256 `f06be2e9cad8e0253dcb60ab7d788b354d2197da8ae686d201fcb3d237caf7c0`), retaining point-cast dispatch and release handling on line 390. Production browser record `ev_fab9135a27fb1b2aaac926ec6001a9801ceebf9620c4dffea614ee1ea7935ed2` observed the unchanged primary `4` binding and the alternate trinket key keeping one charge on release, then spending it on click. Current pack `e611c36882e40b8a5f698c2cbea72621a3d33ede08e2b7c2a0cfd1ccae8d1182` passed the integrity audit with the same schema-191 fingerprint.

## Visual calibration order

1. Fit one coherent camera and coordinate transform across several views. Hold out another location to check the fit; avoid per-screenshot camera adjustments that conceal inconsistent geometry.
2. Align terrain and model silhouettes, feet, orientation, sockets and animation time. Report landmark errors in pixels with a viewport reference.
3. Compare material color, lighting, shadow, fog and outline passes. Preserve a source-quality asset baseline while evaluating delivery optimizations.
4. Compare each effect's emission, trajectory, size, UV animation, color curve, blend, depth interaction and cleanup through time. Inspect the full composite after isolated passes.
5. Match HUD anchoring, typography, scale, bar dimensions and interaction regions at multiple resolutions; test hit regions as well as screenshots.
6. Compare sound onset, cue identity, audibility under fog, mix priority and overlap in a busy fight.

Riot's historical graphics article supports examining separate rendering stages; it is a 2017 description, not a specification of the current renderer. Its clarity article supports evaluating recognition and threat hierarchy in motion. [Graphics pipeline](https://www.riotgames.com/en/news/trip-down-lol-graphics-pipeline), [Clarity in League](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/)

Save side-by-side video, registered stills, landmark error tables and timing deltas. Mask a region only for an explicit reason, such as unrelated UI animation; retain an unmasked view. Use image differences to locate discrepancies, with human review for animation and threat readability. Low image error alone cannot certify correct gameplay.

Source-faithful art and native-pixel agreement are different statuses. A lossless texture import proves preservation of that texture, not that its shader, blend order or on-screen color is correct. Likewise, identical paused/restored browser pixels prove restoration consistency, not native parity.

## Full-match and browser acceptance

The final mode needs all five roles, meaningful jungle and objectives, item/rune behavior, progression, team vision, victory and defeat. Use the [roadmap's seeded match tests](ROADMAP.md) and human playtests to identify indecision, unfair knowledge, poor objective conversion and stalled games. Keep offscreen simulation active. Run bots through the same command validation as the player and expose only team-filtered observations to their decision code.

Measure the complete stress scene on named devices in Chrome, Firefox and Safari. Treat 60 fps at 1080p as a target until measured. Record p95/p99 frame time, simulation time, draw calls, texture allocation, download/decode cost and repeated-match growth. The existing practice benchmark and terrain costs already exceed parts of the proposed budget; a new architecture claim does not erase those measurements. See [the fidelity plan](FIDELITY-PLAN.md).

Offline delivery should use immutable content revisions and an atomic readiness record: fetch the selected pack, verify required entries, mark it ready, and start a match pinned to that revision. A partial download is retryable and must not replace a usable pack. Do not activate incompatible code/content during a saved match. Test a fresh offline reload and a first cast of every supported ability with network disabled.

Store snapshots and settings in IndexedDB, assets in versioned caches, and provide export/import for valuable saves. Handle quota failure and eviction; request persistent storage where appropriate but keep recovery paths. Browser-managed storage is best-effort by default. [MDN storage behavior](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

## Coverage and next decisions

Report separate counts for behavior-verified, source-data-only, approximate, unimplemented and regressed cases. Also report complete champions, objective systems, bot roles and certified device/browser combinations. Keep the denominator fixed within a release audit. A particle emitter count must not become a percentage of overall League accuracy.

The next high-value work is the capture packet and camera/attack/complete-Ashe comparison set, followed by a second kit that exercises new interactions and the complete match systems. Continue performance work where measured costs justify it. Roster expansion should reuse verified primitives while retaining explicit champion exceptions.

Exact Riot content remains a separate production dependency: Riot's developer policy excludes games using its IP. Public source availability does not establish distribution authorization. Keep provenance and content substitution boundaries in the architecture; this research does not establish a license. [Riot developer policy](https://developer.riotgames.com/docs/lol#developer-api-policy)
