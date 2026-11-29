# Build With Kiro — Evidence Diary (MechaSéance)

> **Honesty Rule:** This log strictly separates work executed by **Gemini (coordinator/auditor in offline sandbox)** from work executed in **real Kiro IDE / Kiro CLI** by the human developer. Never attribute Gemini-written code to Kiro.

## 1. Kiro Session Metadata *(TO BE COMPLETED IN REAL KIRO SESSION)*
- **Kiro Surface & Version:** `[e.g., Kiro IDE 1.x / Kiro CLI V3.x]`
- **Date / Account Verified:** `[YYYY-MM-DD]`
- **Specs Generated:** `[.kiro/specs/mechaseance/{requirements,design,tasks}.md]`
- **Steering Files Activated:** `[.kiro/steering/*.md]`
- **Hooks Triggered (with real output):** `[paste actual PostFileSave / Stop hook output]`
- **Custom Agent Invoked:** `[@kinematics-reviewer critique + commit hash of fix]`
- **MCP / Powers Used:** `[Playwright MCP / none]`

## 2. Verified Coordinator & Numerical Audit Log (Gemini — 2026-11-30)
- **Prior Art Audit:** Verified [LinkLab & CamLab](https://mechsim.dev/) and [Sketch Mechanisms](https://github.com/masoudmim/sketch-mechanisms) — documented 5-point differentiation in `docs/PRIOR_ART.md`.
- **Real Defect Caught During Gate 0 Testing:**
  - Initial change-point test used `{ a: 2, b: 4, c: 4, d: 2 }`, which failed `fullRotation === true` because at `θ = 0°`, crank pin `A = (2,0)` coincides with fixed pivot `O₄ = (2,0)` (`|A - O₄| = 0`), creating a **concentric singularity** with infinitely many valid `B` positions.
  - **Fix:** Updated `src/engine/fourBar.mjs` to explicitly classify this as `reason: 'concentric_singularity'` with a clear geometric explanation rather than silently teleporting joint `B`, and added separate regression tests for both non-concentric change-point (`a=2, b=5, c=3, d=4`) and concentric singularity (`a=d=2, b=c=4`).
- **Property-Based & Independent Oracle Verification (Seed `20261130`):**
  - `node tests/run_kinematics_tests.mjs`: 10/10 passed; 1,500 random four-bar poses (max normalized residual `2.20e-15`), 1,000 random slider-crank poses (max normalized residual `4.15e-16`), 200 rigid-transform invariance checks.
  - `python3 tests/reference_oracle.py`: 200 four-bar poses matched to `3.73e-14`; 120 slider-crank poses matched to `8.88e-16`.
