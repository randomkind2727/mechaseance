---
inclusion: always
---

# MechaSéance — Honesty & Scope Steering

## Never Fabricate
- **No fabricated user trials, benchmarks, or "user feedback."** If no real trial happened, say so.
- **No fabricated Kiro logs.** Evidence in `docs/BUILD_WITH_KIRO.md` must be real captured output from actual sessions. Never attribute sandbox-written code to Kiro, and never invent hook output, spec files, or agent runs.
- **No fabricated AI vision capabilities.** Joint placement is human-confirmed; we never claim automatic sketch recognition.

## Test-Gated Completion
- No task may be marked complete without **real test output** pasted/verified (exit codes, pass counts, oracle residuals).
- If a check cannot be run, the task stays open and the blocker is documented.

## Scope Honesty
- State limitations plainly (educational 2D kinematics; not certified design/safety advice) in the README, UI, and all documentation.
- Prior-art differentiation must be factual and linkable (`docs/PRIOR_ART.md`).

## Evidence Format
- Record real commands, real dates, real commit hashes. Placeholders are allowed only for facts not yet obtainable, and must be visibly marked `[FILL IN]`.
