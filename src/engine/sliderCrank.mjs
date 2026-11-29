/**
 * MechaSéance — Planar Slider-Crank Kinematics Solver
 *
 * Coordinate frame (normalized so ground pivot O is at (0,0) and slider axis is horizontal y = offset):
 *   O      = (0, 0)       (fixed crank pivot)
 *   r      = |A - O|      (crank radius)
 *   L      = |B - A|      (connecting rod length)
 *   offset = e            (signed perpendicular offset of slider axis from O; 0 = in-line)
 *   Slider axis: y = offset, direction = (+1, 0)
 *
 * Branch convention:
 *   branch = +1 (slider on +x side of crank pin A)
 *   branch = -1 (slider on -x side of crank pin A)
 */

import { EPS, dist, intersectCircleLine, normalizeAngle, radToDeg } from './geometry.mjs';

export function validateSliderCrankParams(params) {
  const { r, L, offset = 0 } = params || {};
  if (!Number.isFinite(r) || !Number.isFinite(L) || !Number.isFinite(offset)) {
    return { valid: false, error: 'Crank radius, rod length, and axis offset must be finite numbers.' };
  }
  if (r <= EPS || L <= EPS) {
    return { valid: false, error: 'Crank radius (r) and connecting rod (L) must be strictly positive.' };
  }
  // Minimum possible vertical distance from A to slider line y=offset is max(0, |offset| - r)
  const minPerp = Math.max(0, Math.abs(offset) - r);
  if (L < minPerp - EPS) {
    return {
      valid: false,
      error: `Connecting rod (${L.toFixed(2)}) is too short to reach the slider axis (minimum distance ${minPerp.toFixed(2)}).`,
    };
  }
  return { valid: true, error: null };
}

/**
 * Solves a single slider-crank pose at input angle theta (radians).
 */
export function solveSliderCrankPose(params, theta, branch = 1) {
  const { r, L, offset = 0 } = params || {};
  if (!Number.isFinite(r) || !Number.isFinite(L) || !Number.isFinite(offset) || !Number.isFinite(theta) || r <= EPS || L <= EPS) {
    return {
      valid: false,
      reason: 'invalid_parameters',
      message: 'Crank radius and connecting rod length must be positive finite numbers.',
    };
  }

  const O = { x: 0, y: 0 };
  const A = { x: r * Math.cos(theta), y: r * Math.sin(theta) };
  const linePt = { x: 0, y: offset };
  const lineDir = { x: 1, y: 0 };

  const inter = intersectCircleLine(A, L, linePt, lineDir, 1e-10);
  if (inter.status !== 'ok' && inter.status !== 'tangent') {
    return {
      valid: false,
      reason: 'rod_too_short',
      message: `At ${radToDeg(normalizeAngle(theta)).toFixed(1)}°, the connecting rod (${L.toFixed(2)}) cannot reach the slider track (vertical distance ${inter.perpDist?.toFixed(2) ?? '?'}).`,
      O,
      A,
      theta: normalizeAngle(theta),
    };
  }

  const B = branch >= 0 ? inter.points[0] : inter.points[1];
  const displacement = B.x;
  const rodAngle = Math.atan2(B.y - A.y, B.x - A.x);
  // Pressure angle: angle between rod and slider axis (0° is ideal, 90° is jammed/tangent)
  const pressureAngleDeg = Math.abs(radToDeg(Math.asin(Math.max(-1, Math.min(1, (A.y - offset) / L)))));
  const nearToggle = pressureAngleDeg > 75 || inter.tangent;

  // Piston velocity per unit input angular velocity (ds/dtheta)
  const dx = B.x - A.x;
  let velocityRatio = null;
  let velocitySingular = false;
  if (Math.abs(dx) > 1e-4) {
    velocityRatio = -r * Math.sin(theta) - (r * Math.cos(theta) * (A.y - offset)) / dx;
  } else {
    velocitySingular = true;
  }

  // Closure residual verification
  const scaleRef = Math.max(1, r, L, Math.abs(offset));
  const residuals = {
    rOA: Math.abs(dist(A, O) - r),
    rAB: Math.abs(dist(B, A) - L),
    rAxis: Math.abs(B.y - offset),
  };
  const maxResidual = Math.max(residuals.rOA, residuals.rAB, residuals.rAxis);

  return {
    valid: true,
    O,
    A,
    B,
    displacement,
    theta: normalizeAngle(theta),
    rodAngle,
    branch: branch >= 0 ? 1 : -1,
    tangent: inter.tangent,
    nearToggle,
    pressureAngleDeg,
    velocityRatio,
    velocitySingular,
    residuals,
    maxResidual,
    closureOk: maxResidual <= 1e-7 * scaleRef,
  };
}

/**
 * Analyzes full-turn reachability of a slider-crank across 0°–360°.
 */
export function analyzeSliderCrankReachability(params, branch = 1, samples = 360) {
  const check = validateSliderCrankParams(params);
  if (!check.valid) {
    return {
      canAssemble: false,
      fullRotation: false,
      classification: 'impossible',
      reachableIntervals: [],
      blockedIntervals: [[0, 360]],
      stroke: 0,
      diagnostic: check.error,
    };
  }

  const { r, L, offset = 0 } = params;
  const validFlags = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let validCount = 0;

  for (let i = 0; i < samples; i++) {
    const deg = (i * 360) / samples;
    const pose = solveSliderCrankPose(params, (deg * Math.PI) / 180, branch);
    validFlags.push(pose.valid);
    if (pose.valid) {
      validCount++;
      if (pose.displacement < minX) minX = pose.displacement;
      if (pose.displacement > maxX) maxX = pose.displacement;
    }
  }

  const pose90 = solveSliderCrankPose(params, Math.PI / 2, branch);
  const pose270 = solveSliderCrankPose(params, (3 * Math.PI) / 2, branch);
  const allSweptValid = validCount === samples && pose90.valid && pose270.valid;

  const reachableIntervals = [];
  const blockedIntervals = [];
  let curStart = 0;
  let curState = validFlags[0];
  for (let i = 1; i <= samples; i++) {
    const state = i < samples ? validFlags[i] : !curState;
    if (state !== curState) {
      const seg = [(curStart * 360) / samples, (i * 360) / samples];
      if (curState) reachableIntervals.push(seg);
      else blockedIntervals.push(seg);
      curStart = i;
      curState = state;
    }
  }

  let classification = 'limited_crank';
  let diagnostic = '';
  const stroke = validCount > 0 ? maxX - minX : 0;

  if (allSweptValid) {
    classification = 'full_rotation_piston';
    diagnostic = `Full 360° continuous rotation verified across all ${samples} sampled poses (stroke ${stroke.toFixed(2)}, offset ${offset.toFixed(2)}).`;
  } else if (validCount === 0) {
    classification = 'impossible';
    diagnostic = `No reachable poses exist: connecting rod (${L.toFixed(2)}) cannot reach the slider track.`;
  } else {
    const blockedStr = blockedIntervals
      .map(([sDeg, eDeg]) => `${sDeg.toFixed(0)}°–${eDeg.toFixed(0)}°`)
      .join(', ');
    diagnostic = `Crank cannot complete a full turn (requires L ≥ r + |offset| = ${(r + Math.abs(offset)).toFixed(2)}). Blocked interval: ${blockedStr}.`;
  }

  return {
    canAssemble: validCount > 0,
    fullRotation: allSweptValid,
    classification,
    reachableIntervals,
    blockedIntervals,
    minDisplacement: validCount > 0 ? minX : null,
    maxDisplacement: validCount > 0 ? maxX : null,
    stroke,
    diagnostic,
  };
}

/**
 * Generates slider displacement vs crank angle series across 0°–360°.
 */
export function sampleSliderCrankSeries(params, branch = 1, steps = 180) {
  const series = [];
  for (let i = 0; i <= steps; i++) {
    const thetaDeg = (i * 360) / steps;
    const pose = solveSliderCrankPose(params, (thetaDeg * Math.PI) / 180, branch);
    if (pose.valid) {
      series.push({
        thetaDeg,
        displacement: pose.displacement,
        pressureAngleDeg: pose.pressureAngleDeg,
        velocityRatio: pose.velocityRatio,
      });
    } else {
      series.push({ thetaDeg, displacement: null, pressureAngleDeg: null, velocityRatio: null });
    }
  }
  return series;
}
