# MechaSéance

> **Turn dead drawings into living machines.**

**MechaSéance** is a zero-install, offline-capable image-to-kinematics laboratory built for **Kiroween 2026 (Frankenstein category)**. Photograph or upload a static 2D mechanical drawing, mark its physical joints, and watch a deterministic rigid-body solver bring the mechanism to life directly over your sketch—with ghost coupler trails, live **Break It / Repair** failure diagnostics, displacement plots, and JSON/SVG/PNG/CSV exports.

## Quick Start (Zero Dependencies)

1. Open `index.html` directly in any modern desktop or mobile browser—no build step, no login, no API key required.
2. Run the verified kinematics & property-based test suite:
   ```bash
   node tests/run_kinematics_tests.mjs
   python3 tests/reference_oracle.py
   ```

## Core Features

- **Two Mechanism Families:** Planar **Four-Bar Linkage** (`O₂, A, B, O₄`) and **Offset Slider-Crank** (`O, A, B + slider axis`).
- **Three Original Bundled Samples:** Pumpjack Four-Bar, Crank-Rocker Wiper, and Offset Slider-Crank Piston (self-authored parchment sketches with documented ground-truth coordinates in `public/samples/fixtures.json`).
- **Upload & Guided Joint Tracing:** Upload PNG/JPEG/WebP (or capture via phone camera), zoom/pan, place/drag joint markers, optionally calibrate real-world units, and press **Bring to Life**.
- **Real Solver & Break It / Repair:** Rigid-link circle-circle and circle-line solvers with branch continuity, closure residual verification (`< 1e-12`), and live reachability diagnostics that stop at real physical limits and explain *why* a linkage locks.
- **Persistence & Exports:** Local browser save/reopen, versioned Project JSON import/export, SVG & PNG snapshot export, and 0°–360° numerical CSV export.

## Safety & Accuracy Limitations

MechaSéance performs **educational 2D rigid-body kinematic analysis**. It does not model friction, link elasticity, joint clearances, dynamic loads, or material stresses, and must **not** be used as certified physical design or safety engineering advice.

## License

MIT — see `LICENSE`.
