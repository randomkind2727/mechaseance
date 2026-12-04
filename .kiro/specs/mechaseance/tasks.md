# MechaSéance — Feature Spec: Tasks

> Honesty rule: a task may only be marked complete with real, captured verification output. The application engine/UI/tests below were implemented and verified in earlier sessions (see `docs/BUILD_WITH_KIRO.md` Gate 0 log, 2026-11-30); tasks 8–12 are the live Kiro-session work.

## Implemented & Verified (Gate 0, Gemini sandbox, 2026-11-30)
- [x] 1. `src/engine/geometry.mjs` — pure 2D math, scaled-tolerance intersections, normalized frames. (10/10 suites; oracle matched)
- [x] 2. `src/engine/fourBar.mjs` — solver, branch preservation, reachability, concentric-singularity classification. (1,500 random poses, max residual 2.20e-15)
- [x] 3. `src/engine/sliderCrank.mjs` — offset solver, displacement series. (1,000 poses, max residual 4.15e-16)
- [x] 4. `src/engine/autopsy.mjs` — closure gap, nearest reachable pose, minimum repair. (verified in E2E flow)
- [x] 5. `src/state/validateProject.mjs` — JSON import security boundary. (security suite green)
- [x] 6. `src/ui/` — haunted drafting-table UI, samples, exports, persistence.
- [x] 7. Test suites: property-based, Python oracle, security, architecture, Playwright E2E.

## Live Kiro-Session Tasks (2026-12-04)
- [x] 8. Create `.kiro/steering/` — product, numerical-correctness, accessibility-ux, honesty-scope.
- [x] 9. Create `.kiro/specs/mechaseance/` — requirements.md (EARS), design.md, tasks.md.
- [x] 10. Create v1 hooks: `kinematics-on-save` (PostFileSave, engine files → `node tests/run_kinematics_tests.mjs`) and `oracle-before-stop` (Stop → `npm run test:all`); trigger PostFileSave via a real engine edit and capture real output.
- [x] 11. Create `.kiro/agents/kinematics-reviewer.md`; run the audit on `fourBar.mjs`, `sliderCrank.mjs`, `autopsy.mjs`; implement any valid fix and record the real diff. (6 findings F1–F6, all fixed and re-verified 2026-12-04)
- [x] 12. Run full verification (`npm install`, chromium, lint, `test:all`, `test:e2e` with local server), capture desktop + mobile screenshots to `docs/screenshots/`, and populate `docs/BUILD_WITH_KIRO.md` with real outputs (date 2026-12-04; `[FILL IN]` only for account/version). (all green; 6 screenshots captured)
