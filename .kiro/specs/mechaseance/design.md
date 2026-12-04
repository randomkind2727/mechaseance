# MechaSéance — Feature Spec: Design

## Architecture (Single Source of Truth)
```
index.html            — HTML shell, native ES module entry (no build step)
src/ui/app.mjs        — application state machine + SVG stage rendering + bindings
src/ui/styles.css     — haunted drafting-table theme (WCAG AA)
src/engine/geometry.mjs   — pure 2D math: vectors, circle-circle, circle-line, frames
src/engine/fourBar.mjs    — four-bar solver, reachability, Grashof, path sampling
src/engine/sliderCrank.mjs — slider-crank solver, displacement series
src/engine/autopsy.mjs   — closure gap, nearest reachable pose, minimum repair
src/state/validateProject.mjs — JSON import security boundary
public/samples/       — sample sketches + fixtures.json
tests/                 — property tests, security tests, architecture tests,
                          Python/NumPy oracle, Playwright E2E
```

## Key Design Decisions

### D1 — Pure engine, zero dependencies
The engine is a set of pure deterministic functions. Circle-circle and circle-line intersections carry scaled tolerances, radicand clamping near tangency, and explicit failure reasons (`too_far`, `contained`, `concentric`, `numerical`). No engine code touches the DOM or `Math.random`.

### D2 — Branch via cross-product sign at capture time
`fourBarFromPoints` computes `branch = sign(cross(A→O4, A→B))`. Solvers index the intersection pair by branch, preserving assembly branch across the sweep. At concentric/change-point degeneracies the solver refuses and reports rather than teleporting (regression: `a=d=2, b=c=4`).

### D3 — Reachability by full sweep sampling, not closed-form alone
360-sample sweep over θ, plus explicit θ=0°/180° (four-bar) and 90°/270° (slider-crank) checks, produces reachable/blocked intervals and interval-string diagnostics. Grashof/change-point detection is closed-form (s + l vs p + q with scaled tolerance).

### D4 — Mechanism Autopsy derives repair from closure inequalities
- Four-bar full rotation ⇔ `b + c > d + a` AND `|b − c| < |d − a|`. The repair computes a valid interval for `b` (or shrinks `a` as fallback) with a size-scaled margin (3–4% of largest link).
- Slider-crank full rotation ⇔ `L > r + |e|`; repair lengthens L past `r + |e|` + margin.

### D5 — Security boundary before any state mutation
`parseAndValidateProjectJson` enforces byte cap, forbidden keys (`__proto__`, `constructor`, `prototype`), schema/unit/type allowlists, bounded numerics, and returns a whitelisted clean copy; names are stripped of control chars and angle brackets and rendered via textContent.

### D6 — Human-confirmed tracing
The stage shows the uploaded sketch; the user clicks joints in order; `buildNormalizedFrame` maps pixels → mechanism coordinates (rotation + scale). The UI never guesses joints.

### D7 — Test pyramid
1. Property-based randomized poses (JS) — 10 suites incl. 1,500 four-bar + 1,000 slider-crank poses.
2. Independent Python/NumPy oracle.
3. Import-security and architecture-integrity suites.
4. Playwright E2E (desktop + reduced-motion mobile).

## Risks & Mitigations
- Floating-point degeneracies at tangency → scaled tolerances + explicit `tangent`/`nearToggle` flags.
- Branch ambiguity at change-points → explicit `concentric_singularity` classification (regression-tested).
- Prototype pollution via imported JSON → allowlist + forbidden-key scan (regression-tested).
