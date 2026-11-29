# Prior Art Comparison — MechaSéance

Audited November 30, 2026 before building MechaSéance to verify genuine differentiation and avoid false novelty claims.

## Existing Tools Audited

1. **[LinkLab & CamLab](https://mechsim.dev/)** ([GitHub: `supermrpj/machinery-lab`](https://github.com/supermrpj/machinery-lab), GPL-3.0): Free, offline-capable browser teaching software for Mechanics of Machinery with Newton-Raphson and closed-form planar linkage/cam analysis, force/torque plots, and DXF/STL export.
2. **[Sketch Mechanisms](https://github.com/masoudmim/sketch-mechanisms)**: Obsidian community plugin that renders live, hand-drawn `rough.js` SVG animations of six 2D mechanism families directly from Markdown code blocks, with Grashof rocking-range detection and an independent Python reference test suite.

## Five Concrete Ways MechaSéance Differs

1. **Photo/Sketch-First Recovery (Not Blank-Canvas Drafting or Code Blocks):** LinkLab starts from a blank digital drafting board and Sketch Mechanisms starts from typed YAML parameters; MechaSéance starts from a user's actual photographed notebook or workshop drawing, normalizes arbitrary photo rotation/scale, and overlays the solved rigid mechanism directly back onto the original paper sketch.
2. **Human-Confirmed Tracing with Rigid-Constraint Reconciliation:** Instead of claiming opaque AI auto-detection or requiring CAD input, MechaSéance guides 4–5 quick joint taps (`O₂, A, B, O₄` or `O, A, B + slider axis`) and reconciles imperfect hand-drawn coordinates into exact rigid link lengths with verified closure residuals (`< 1e-12`).
3. **Interactive "Break It / Repair" Failure Laboratory:** Rather than silently rocking or hiding limits, MechaSéance lets learners edit any dimension live or trigger **Break It**, stops the mechanism at the exact solver-computed limit angle, shades the blocked angular interval, and explains *why* the geometry cannot close—then restores it with **Repair**.
4. **Zero-Install, Zero-Account Single-Flow Onboarding:** Designed for a sub-2-minute classroom or workshop workflow from phone camera capture to working motion overlay, coupler/piston plot, and JSON/SVG/PNG/CSV export—with no Obsidian vault, no CAD license, and no paid runtime API.
5. **Haunted Precision Instrument UX:** Pairs a dark graphite drafting table, luminous electric-teal solved links, and onion-skin ghost coupler trails with explicit accessibility (keyboard scrubbing, high contrast, `prefers-reduced-motion` support) so visual storytelling enhances legibility.
