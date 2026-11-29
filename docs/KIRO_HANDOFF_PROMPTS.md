# Executable Kiro Handoff Prompts (Run in Real Kiro IDE / Kiro CLI)

> **Why this file exists:** Kiroween 2026 requires a working application built using **Kiro** and a public `.kiro/` directory at repo root. Because Gemini cannot sign in to or invoke Kiro directly from this sandbox, **do not fabricate `.kiro/` logs**. Open this repository in **Kiro IDE (1.x)** or **Kiro CLI (V3)** signed in with your account, and run the prompts below in order to generate genuine Kiro specs, steering rules, hooks, custom agents, and evidence logs.

## Step 1 — Create `.kiro/steering/` Rules in Kiro
In Kiro IDE (Steering panel → `+`) or Kiro CLI chat, run:
```text
Create four workspace steering files under .kiro/steering/ using Kiro's YAML frontmatter inclusion modes:
1. product.md (inclusion: always) — MechaSéance promise ("Turn dead drawings into living machines"), Frankenstein category rationale, educational 2D kinematics scope (four-bar + slider-crank), and explicit non-goals (no fake AI auto-detection, no certified structural/safety claims).
2. numerical-correctness.md (inclusion: fileMatch, fileMatchPattern: "src/engine/**") — Enforce rigid-link closure residual <= 1e-9 * scale, branch preservation, explicit concentric/tangent/unreachable diagnostics, and zero silent link teleportation.
3. accessibility-ux.md (inclusion: always) — Enforce WCAG AA contrast on dark graphite theme, keyboard-operable controls (Space, Arrow keys), reduced-motion fallback, and non-color-only blockage warnings.
4. honesty-scope.md (inclusion: always) — Never fabricate user trials, Kiro logs, or AI vision capabilities; require real test output before marking any task complete.
```

## Step 2 — Create Kiro Feature Spec (`.kiro/specs/mechaseance/`)
Open Kiro **Spec** mode and paste:
```text
Create a feature spec named `mechaseance` (.kiro/specs/mechaseance/requirements.md, design.md, tasks.md) with EARS-style acceptance criteria for:
1. Image upload/camera capture + guided joint tracing (Four-Bar O2-A-B-O4 and Slider-Crank O-A-B + axis) with arbitrary rotation/scale normalization.
2. Pure deterministic kinematics solver with closure invariants, branch continuity, full-sweep reachability analysis, and Break It / Repair diagnostics.
3. Interactive haunted-drafting-table UI with ghost coupler trails, displacement plots, local persistence, and JSON/SVG/PNG/CSV export.
4. Property-based tests (fast-check >= 1,000 configs) + independent Python/NumPy oracle + Playwright E2E on desktop and 360px mobile viewports.
```

## Step 3 — Activate Real Kiro Hooks (`.kiro/hooks/*.json`, v1 Schema)
Ask Kiro in chat:
```text
Create two active v1 hooks in .kiro/hooks/:
1. .kiro/hooks/kinematics-on-save.json — trigger: PostFileSave, matcher: "src/engine/.*\\.(m?js|ts)$", action: { type: "command", command: "node tests/run_kinematics_tests.mjs" }.
2. .kiro/hooks/oracle-before-stop.json — trigger: Stop, action: { type: "command", command: "npm run test:all" }.
Then edit a comment in src/engine/fourBar.mjs to trigger the PostFileSave hook and save the real terminal output into docs/BUILD_WITH_KIRO.md.
```

## Step 4 — Create & Run Custom Agent (`.kiro/agents/kinematics-reviewer.md`)
Ask Kiro:
```text
Create a custom agent at .kiro/agents/kinematics-reviewer.md whose role is to audit src/engine/ for floating-point edge cases, toggle singularities, Grashof change-point degeneracies, and branch flips, loading .kiro/steering/numerical-correctness.md in its resources. Invoke @kinematics-reviewer on src/engine/fourBar.mjs and src/engine/sliderCrank.mjs, implement any valid critique it finds, and record the before/after diff in docs/BUILD_WITH_KIRO.md.
```

## Step 5 — Optional MCP Verification (Playwright)
If Playwright MCP is configured in Kiro:
```text
Use Playwright MCP to open index.html at 1440x900 and 390x844, run the Pumpjack sample -> Break It -> Repair -> Slider-Crank -> Export CSV flow, capture screenshots to docs/screenshots/, and record the real MCP transcript summary in docs/BUILD_WITH_KIRO.md.
```
