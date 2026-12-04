---
inclusion: always
---

# MechaSéance — Accessibility & UX Steering

## Contrast & Theme
- Dark graphite/haunted-parchment theme must maintain **WCAG AA contrast (≥ 4.5:1)** for all body text and controls against their actual rendered backgrounds.
- Status colors (SOLVED / BLOCKED) must be paired with text labels and icons — never color alone.

## Keyboard Operability
- All primary controls (animation play/pause, Break It, Repair, tab switching, export) must be reachable and operable by keyboard.
- **Space** toggles play/pause; **Arrow keys** step the crank. Focus must be visible on every interactive element.
- Tracing clicks on the stage must have a keyboard-equivalent alternative or an explicitly documented pointer-only exception.

## Reduced Motion
- Honor `prefers-reduced-motion`: provide a reduced-motion toggle (auto-checked when the OS requests it) that disables ambient animation and limits coupler-trail ghosting while keeping the mechanism state fully legible.

## Responsive & Layout
- No horizontal overflow down to **390×844** (mobile) — verify in E2E.
- Touch targets ≥ 44×44 px on the mobile layout.

## Failure & Blockage Warnings
- Blocked/unreachable states must be communicated with text + icon (non-color-only), including the reason string from the engine diagnostics.
