---
inclusion: fileMatch
fileMatchPattern: 'src/engine/**'
---

# MechaSéance — Numerical Correctness Steering

Applies to all code under `src/engine/`.

## Closure Invariants
- Every solved pose must satisfy rigid-link closure: **max closure residual ≤ 1e-9 × scale** where scale = largest characteristic length in the mechanism (use 1e-7 × scale as the `closureOk` report threshold; hard-fail anything above).
- Report residuals explicitly (`residuals`, `maxResidual`, `closureOk`) — never silently drop them.

## Branch Preservation
- The assembly branch (±1, cross-product sign at capture time) must be preserved throughout a continuous sweep. Solvers must never silently flip branch mid-animation.
- At a genuine toggle/change-point, surface an explicit diagnostic (see below) instead of flipping.

## Explicit Diagnostics (No Silent Failures)
- **Concentric singularity**: crank pin coincident with a fixed pivot with infinite valid joint positions — return `reason: 'concentric_singularity'` with a geometric explanation. Never teleport joint B.
- **Tangency**: near-toggle poses must be flagged (`tangent`, `nearToggle`), not absorbed.
- **Unreachable**: too-far / contained failures must return the exact gap and a human-readable reason; no NaN, no garbage poses.
- Velocity/pressure-angle singularities (`velocitySingular`) must be reported, not swallowed.

## Floating-Point Discipline
- All reachability tolerances must scale with mechanism size (relative, not absolute, epsilons).
- Clamp radicands near tangency only within an explicitly scaled tolerance band; beyond it, fail loudly with a reason.
- Deterministic, pure functions only — no hidden state, no `Math.random` in engine code, no external dependencies.

## Verification Standard
- Any engine change must keep `tests/run_kinematics_tests.mjs` green (1,000+ randomized property configs) and match the independent Python/NumPy oracle (`tests/reference_oracle.py`) to ≤ 1e-9 normalized.
