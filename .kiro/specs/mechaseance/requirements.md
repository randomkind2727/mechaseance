# MechaSéance — Feature Spec: Requirements

## 1. Image-Guided Mechanism Reconstruction
- **REQ-1.1** The system SHALL accept a sketch image via file upload or camera capture.
- **REQ-1.2** The system SHALL guide the user through joint tracing: Four-Bar (O2, A, B, O4) and Slider-Crank (O, A, B + axis), with per-joint prompts.
- **REQ-1.3** The system SHALL normalize any arbitrary rotation and scale via an orthonormal frame built from the two traced fixed points (O2→O4 / O→axis), mapping image pixels to mechanism coordinates.
- **REQ-1.4** The system SHALL require human confirmation of joint placement before solving; it SHALL NOT claim automatic sketch recognition.
- **EARS-1.1** **When** the user traces all joints and selects "Bring to Life", **the system shall** derive link lengths and branch sign from the traced points and attempt a solve; **if** the points are degenerate (zero-length link), **the system shall** reject with a specific error.

## 2. Deterministic Kinematics Solver
- **EARS-2.1** **When** a valid mechanism is animated, **the solver shall** hold rigid-link closure residual ≤ 1e-9 × scale for every sampled pose.
- **EARS-2.2** **When** the assembly would require a branch flip mid-sweep, **the solver shall** preserve the captured branch and report blockage instead of teleporting joints.
- **EARS-2.3** **When** the crank pin coincides with a fixed pivot (concentric), **the solver shall** return `concentric_singularity` with a geometric explanation.
- **EARS-2.4** **When** reachability is analyzed, **the solver shall** return full-sweep classification (crank-rocker / drag-link / limited rocker / impossible), reachable and blocked intervals in degrees, and Grashof change-point detection.
- **REQ-2.5** All engine functions SHALL be pure, deterministic, zero-dependency ES modules.

## 3. Break It / Mechanism Autopsy & Repair
- **EARS-3.1** **When** the user activates "Break It", **the system shall** drive the mechanism to a genuinely blocked pose (BLOCKED status with reason).
- **EARS-3.2** **When** blocked, **the system shall** compute: exact closure gap (over-extended/over-compressed, in units), nearest reachable angle and ghost pose, and a mathematically derived minimum single-dimension repair.
- **EARS-3.3** **When** the user applies the minimum repair, **the system shall** restore SOLVED status and full 360° rotation (four-bar: b + c > d + a and |b − c| < |d − a|; slider-crank: L > r + |e|).
- **EARS-3.4** **When** the user takes the Predict-First challenge, **the system shall** score a jam prediction as Correct/Incorrect with the true cause.

## 4. Haunted Drafting-Table UI
- **REQ-4.1** Ghost coupler trails, animated sweep, spirit-lamp dark graphite aesthetic.
- **REQ-4.2** Piston displacement plot for slider-crank (displacement, pressure angle vs θ).
- **REQ-4.3** Local persistence (save/load project to localStorage).
- **REQ-4.4** Export: JSON (validated schema), SVG, PNG, CSV.
- **REQ-4.5** 3 built-in self-authored sample sketches (pumpjack, wiper, piston).
- **REQ-4.6** WCAG AA contrast; keyboard operation (Space, Arrow keys); reduced-motion fallback; no 390px horizontal overflow; non-color-only blockage warnings.

## 5. Security & Import Boundary
- **EARS-5.1** **When** a project JSON is imported, **the system shall** enforce schema allowlist, unit allowlist (mm/cm/m/in/units), numeric bounds, 2 MB size cap, XSS/angle-bracket stripping, and prototype-pollution key rejection, before any state mutation.

## 6. Verification & Testing
- **EARS-6.1** **When** the test suite runs, **it shall** execute ≥ 1,000 randomized four-bar poses and ≥ 1,000 slider-crank poses (property-based), rigid-transform invariance checks, and JSON security tests — all passing.
- **EARS-6.2** **When** the Python oracle runs, **it shall** independently verify solver output to ≤ 1e-9 normalized residual.
- **EARS-6.3** **When** E2E runs, **it shall** pass the sample→Break→Repair→piston→persistence flow on desktop (1440×900) and the reduced-motion mobile (390×844) suite with zero page errors.
