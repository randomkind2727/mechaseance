# MechaSéance

> **Turn dead drawings into living machines.**

**MechaSéance** brings a paper diagram into a living, explainable mechanism by combining human-confirmed image-guided reconstruction, constraint-checked planar kinematics, and visual **Mechanism Autopsy** failure diagnosis in one approachable workflow. Built for **Kiroween 2026 (Frankenstein category)**.

## Architecture (Single Source of Truth)

- `index.html` — Clean HTML shell (zero duplicate inline solver code) loading `./src/ui/styles.css` and native ES Module `./src/ui/app.mjs`.
- `src/engine/geometry.mjs` — Pure 2D vector, circle-circle, circle-line, and frame normalization math.
- `src/engine/fourBar.mjs` — Rigid four-bar linkage solver, branch continuity, full-sweep reachability, and concentric singularity detection.
- `src/engine/sliderCrank.mjs` — Offset slider-crank solver and piston displacement curve generator.
- `src/engine/autopsy.mjs` — **Mechanism Autopsy**: exact closure gap, nearest reachable ghost pose, and mathematically derived minimum single-dimension repair.
- `src/state/validateProject.mjs` — Strict JSON import security boundary (allowlisted units, numeric bounds, XSS & prototype-pollution defense).
- `public/samples/` — 3 self-authored parchment sample sketches + `fixtures.json`.

## Running Locally

Because `index.html` uses native ES Modules (`<script type="module">`), serve the directory over local HTTP (zero build step required):

```bash
python3 -m http.server 4173
# Open http://localhost:4173/
```

## Running Verification Tests

```bash
# Deterministic randomized property tests (2,500 poses), JSON security tests,
# architecture integrity tests, and independent Python/NumPy oracle:
python3 -m pip install -r requirements-dev.txt
npm run test:all

# Optional ESLint & Playwright E2E (after npm install):
npm install
npm run lint
npx playwright install chromium
npm run test:e2e
```

## Honest Scope & Safety Limitations

- Joint placement is **human-confirmed** by design (we do not claim arbitrary automatic sketch recognition).
- MechaSéance performs **educational 2D rigid-body kinematic analysis** and must **not** be used as certified physical design or safety engineering advice.

## License

MIT — see `LICENSE`.
