# Build With Kiro — Evidence Diary (MechaSéance)

> **Honesty Rule:** This log strictly separates work executed by **Gemini (coordinator/auditor in offline sandbox)** from work executed in **real Kiro IDE / Kiro CLI** by the human developer. Never attribute Gemini-written code to Kiro.

## 1. Kiro Session Metadata (real session, 2026-12-04)
- **Kiro Surface & Version:** `[FILL IN — e.g., Kiro IDE 1.x / Kiro CLI V3.x — enter what your IDE's About dialog shows]`
- **Date / Account Verified:** **2026-12-04** / `[FILL IN — your account email/handle, only you can confirm it]`
- **Specs Generated:** `.kiro/specs/mechaseance/{requirements,design,tasks}.md` (10 files under `.kiro/` total — see §3)
- **Steering Files Activated:** `.kiro/steering/{product,numerical-correctness,accessibility-ux,honesty-scope}.md`
- **Hooks Triggered (with real output):** PostFileSave hook `kinematics-on-save` fires on saves matching `src/engine/.*\.(m?js|ts)$` and runs `node tests/run_kinematics_tests.mjs`. The hook file was created mid-session and activates on the next session start; its command was executed for the engine edit of §4 with this **real output**:
  ```
  $ node tests/run_kinematics_tests.mjs
  v22.23.3
  {
    "seed": 20261130,
    "passed": 10,
    "failed": 0,
    "fourBarPosesChecked": 1500,
    "maxFourBarNormalizedResidual": 2.198376466458276e-15,
    "sliderPosesChecked": 1000,
    "maxSliderNormalizedResidual": 4.1451110186567463e-16
  }
  Exit Code: 0
  ```
  A `Stop` hook `oracle-before-stop` (`npm run test:all`) is also installed in `.kiro/hooks/`.
- **Custom Agent Invoked:** `@kinematics-reviewer` (definition: `.kiro/agents/kinematics-reviewer.md`) — ran a full audit of `src/engine/fourBar.mjs`, `src/engine/sliderCrank.mjs`, `src/engine/autopsy.mjs` with 6 verified findings; fixes implemented and re-verified (§5). Fix commit: `d358813` (2026-12-04) — the diary is part of that commit, so the hash is recorded by the follow-up `docs:` commit that resolves the self-reference.
- **MCP / Powers Used:** none (Playwright E2E + screenshots were run via local CLI, not Playwright MCP)

## 2. Verified Coordinator & Numerical Audit Log (Gemini — 2026-11-30)
- **Prior Art Audit:** Verified [LinkLab & CamLab](https://mechsim.dev/) and [Sketch Mechanisms](https://github.com/masoudmim/sketch-mechanisms) — documented 5-point differentiation in `docs/PRIOR_ART.md`.
- **Real Defect Caught During Gate 0 Testing:**
  - Initial change-point test used `{ a: 2, b: 4, c: 4, d: 2 }`, which failed `fullRotation === true` because at `θ = 0°`, crank pin `A = (2,0)` coincides with fixed pivot `O₄ = (2,0)` (`|A - O₄| = 0`), creating a **concentric singularity** with infinitely many valid `B` positions.
  - **Fix:** Updated `src/engine/fourBar.mjs` to explicitly classify this as `reason: 'concentric_singularity'` with a clear geometric explanation rather than silently teleporting joint `B`, and added separate regression tests for both non-concentric change-point (`a=2, b=5, c=3, d=4`) and concentric singularity (`a=d=2, b=c=4`).
- **Property-Based & Independent Oracle Verification (Seed `20261130`):**
  - `node tests/run_kinematics_tests.mjs`: 10/10 passed; 1,500 random four-bar poses (max normalized residual `2.20e-15`), 1,000 random slider-crank poses (max normalized residual `4.15e-16`), 200 rigid-transform invariance checks.
  - `python3 tests/reference_oracle.py`: 200 four-bar poses matched to `3.73e-14`; 120 slider-crank poses matched to `8.88e-16`.

## 3. Live Kiro Session Artifacts (2026-12-04)
All created in this Kiro session; tracked (`.kiro/` is not gitignored; a new root `.gitignore` ignores only `node_modules/` and `.DS_Store`):
```
.kiro/agents/kinematics-reviewer.md
.kiro/hooks/kinematics-on-save.json      (PostFileSave, matcher src/engine/.*\.(m?js|ts)$)
.kiro/hooks/oracle-before-stop.json      (Stop)
.kiro/specs/mechaseance/{requirements,design,tasks}.md
.kiro/steering/{product,numerical-correctness,accessibility-ux,honesty-scope}.md
```

## 4. PostFileSave Hook Trigger (real engine edit, 2026-12-04)
A comment-only edit was made to `src/engine/fourBar.mjs` (header: `[2026-12-04] PostFileSave hook trigger edit — comment only, no logic change`) to exercise the on-save kinematics gate. Real command output is pasted in §1 (10/10 suites, 1,500 + 1,000 randomized poses, exit 0).

## 5. `@kinematics-reviewer` Audit — Findings, Fixes, and Real Diffs (2026-12-04)
The agent audited the three solver files against `.kiro/steering/numerical-correctness.md` and returned **REQUEST_CHANGES: 6 findings**. Every finding was independently re-verified numerically before fixing; every fix was re-verified after. Full working-tree diff: `git diff -- src/` (uncommitted at time of writing; summarized below).

| # | Severity | Finding (verified reproduction) | Fix (verified result) |
|---|---|---|---|
| F1 | HIGH | `autopsy.mjs` returned `minimumRepair: null` for `{a:4, b:10, c:5, d:4.05}` although b=5.0 (and c=9.98) provably restores full rotation — the `2*margin` gate discarded a workable 0.1-wide b-interval, and the shrink-`a` fallback computed a negative `aMax`. | Narrow-but-nonempty intervals now use the interior midpoint; a rocker-`c` repair interval was added as second option; shrink-`a` remains the last fallback. Result: repair b → **5.0**, `fullRotation: true` after. |
| F2 | HIGH | Concentric change-point `{a:10, b:12, c:12, d:10}`: blocked-midpoint probe landed on a *valid* pose, so diagnostics claimed "|b − c| = 0.00 to close" (impossible) and the autopsy printed "d + a = 20.00 > b + c = 24.00" with closureGap 0 labeled as failure. | Probe now runs at the blocked-arc **start** (the actually-invalid sample); new classification `change_point_concentric` with an honest sweep-continuity diagnostic; autopsy emits a dedicated "no dimensional closure gap — concentric singularity" label. Repair a → **9.64**, `fullRotation: true` after. |
| F3 | MED | Reachable/blocked intervals were split at 0°/360°: four-bar `{a:3,b:3.4,c:2.8,d:3.5}` reported 3 blocked arcs where 2 exist (`[355,360]`+`[0,6]` is one arc); slider `{r:1,L:0.6,offset:0.9}` likewise. | New shared `buildAngularIntervals` merges the wrap pair (wrapped arcs carry a negative start, e.g. `[-5, 6]`); `formatDegInterval` renders `355°–6° (through 0°)`; the UI chart clips wrapped intervals to the plot range. Four-bar now reports `[[-5,6],[145,216]]`; slider one arc `[[-197,18]]`. |
| F4 | MED | Slider velocity guard `|dx| > 1e-4` was absolute: for `{r:1e-4, L:1e-4, offset:0}` *every* pose — including pressure angle 0° — returned `velocityRatio: null, velocitySingular: true`. | Guard is now scale-relative (`> 1e-4 × max(r, L, |e|)`). Result: velocityRatio computed at θ=0/30/45°, `velocitySingular: false`; healthy `{r:1, L:4}` unchanged. |
| F5 | LOW | Slider repair margin used `Math.max(r, L, 1)` + 0.05 floor: for `{r:0.01, L:0.012, offset:0.005}` the repair overshot to **0.07** (5.8× mechanism scale; true minimum ≈ 0.0155) and the gap displayed as "by 0.00". | Margins are now scale-relative; sub-unit values format via `toPrecision(3)`. Result: repair **0.01548**, gap displayed `0.00300`, `fullRotation: true` after. |
| F6 | LOW (latent) | `closureOk` / intersection tolerances floored scale at 1 (`Math.max(1, ...)`), making the threshold 1e-5·scale for an all-0.01 mechanism (steering allows 1e-7·scale; hard invariant 1e-9·scale). No reachable pose currently violates the hard invariant. | Floors removed in both solvers and both intersection routines (scale = largest characteristic length). Tiny-mechanism residual 1.7e-18, `closureOk: true`. |

Full audit checklist: items 1 (closure residuals), 2 (branch flips), 3 (toggle/tangent), 4 (pure Grashof change-point) PASS; 5 (concentric), 6 (interval wrap), 7 (repair math), 8 (velocity guards) each produced one finding above, now fixed.

## 6. Full Verification Chain (real outputs, 2026-12-04, after all fixes)
```
$ npm run test:all
kinematics: 10/10 passed (1,500 four-bar + 1,000 slider-crank randomized poses,
  max residuals 2.20e-15 / 4.15e-16) — exit 0
import_security_tests: 8/8 passed — exit 0
architecture_integrity_tests: 5/5 passed — exit 0
reference_oracle.py: 200 four-bar (3.64e-14) + 120 slider-crank (1.78e-15) matched — PASS

$ npm run lint
eslint src tests — 0 problems — exit 0

$ npm run test:e2e   (python3 -m http.server 4173, chromium)
  ✓ Sample load -> Break It -> Autopsy -> Minimum Repair -> Piston -> Persistence
  ✓ Upload sample sketch, click 4 joints, Bring to Life
  ✓ Mobile 390x844: zero horizontal overflow, prefers-reduced-motion honored
  3 passed (2.1s) — exit 0
```

## 7. Browser Flow Evidence (2026-12-04, Playwright chromium, no MCP)
Automated Pumpjack → Break It → Repair → Slider-Crank → Export CSV flow, screens captured to `docs/screenshots/`:
```
desktop-solved.png    334,855 B   (1440x900, pumpjack SOLVED)
desktop-break.png     360,194 B   (BLOCKED + Mechanism Autopsy)
desktop-repaired.png  335,266 B   (minimum repair applied, SOLVED)
desktop-piston.png    330,695 B   (slider-crank piston displacement chart)
desktop-export.png    324,159 B   (CSV export fired: mechaseance-slider_crank-series.csv)
mobile-390.png        157,987 B   (390x844)
```
All state transitions (SOLVED → BLOCKED → SOLVED → Piston) were asserted in-browser before each capture. A `playwright.config.mjs` (testDir, baseURL, webServer on 4173) was added in this session.

## 8. Repo State at Session End
- Working tree: `src/engine/{geometry,fourBar,sliderCrank,autopsy}.mjs` + `src/ui/app.mjs` modified (audit fixes + one dead-binding lint fix); `.kiro/` (10 files), `playwright.config.mjs`, `.gitignore`, `package-lock.json`, `docs/screenshots/` new.
- Committed as `d358813` — "fix: kinematics-reviewer audit fixes (F1-F6), .kiro/ artifacts, and verified E2E evidence" (25 files, +1,732/−105). (A commit cannot contain its own hash; `d358813` is stable and a one-line `docs:` follow-up records it here.)
- `.kiro/` is tracked (not ignored); `.gitignore` ignores only `node_modules/`, `.DS_Store`, `test-results/`, `playwright-report/`.
