/**
 * MechaSéance — Planar Four-Bar Linkage Kinematics Solver
 * [2026-12-04] PostFileSave hook trigger edit — comment only, no logic change.
 * (Audited live in Kiro session; see docs/BUILD_WITH_KIRO.md)
 *
 * Coordinate frame:
 *   O2 = (0, 0)  (fixed input pivot)
 *   O4 = (d, 0)  (fixed output pivot)
 *   a  = |A - O2| (input crank length)
 *   b  = |B - A|  (coupler length)
 *   c  = |B - O4| (output rocker length)
 *   d  = |O4 - O2| (ground link length)
 */

import { EPS, dist, cross2, intersectCircles, normalizeAngle, radToDeg, buildAngularIntervals, formatDegInterval } from './geometry.mjs';

export function validateFourBarParams(params) {
  const { a, b, c, d } = params || {};
  const vals = [a, b, c, d];
  if (vals.some((v) => !Number.isFinite(v))) {
    return { valid: false, error: 'All link lengths must be finite numbers.' };
  }
  if (vals.some((v) => v <= EPS)) {
    return { valid: false, error: 'All link lengths (a, b, c, d) must be strictly positive.' };
  }
  const minDistAO4 = Math.abs(d - a);
  const maxDistAO4 = d + a;
  const minReachBC = Math.abs(b - c);
  const maxReachBC = b + c;
  if (maxReachBC < minDistAO4 - EPS) {
    return {
      valid: false,
      error: `Coupler + rocker (${(b + c).toFixed(2)}) is too short to bridge the closest crank-to-pivot gap (${minDistAO4.toFixed(2)}).`,
    };
  }
  if (minReachBC > maxDistAO4 + EPS) {
    return {
      valid: false,
      error: `Difference |b - c| (${minReachBC.toFixed(2)}) exceeds the farthest crank-to-pivot span (${maxDistAO4.toFixed(2)}).`,
    };
  }
  return { valid: true, error: null };
}

export function fourBarFromPoints(O2, A, B, O4) {
  const d = dist(O2, O4);
  const a = dist(O2, A);
  const b = dist(A, B);
  const c = dist(B, O4);
  const theta0 = Math.atan2(A.y - O2.y, A.x - O2.x);
  const vAO4 = { x: O4.x - A.x, y: O4.y - A.y };
  const vAB = { x: B.x - A.x, y: B.y - A.y };
  const branch = cross2(vAO4, vAB) >= 0 ? 1 : -1;
  return { a, b, c, d, theta0: normalizeAngle(theta0), branch };
}

export function solveFourBarPose(params, theta, branch = 1, couplerOffset = { u: 0.5, v: 0 }) {
  const { a, b, c, d } = params || {};
  const vals = [a, b, c, d, theta];
  if (vals.some((v) => !Number.isFinite(v)) || a <= EPS || b <= EPS || c <= EPS || d <= EPS) {
    return {
      valid: false,
      reason: 'invalid_parameters',
      message: 'Link lengths must be positive finite numbers.',
    };
  }

  const O2 = { x: 0, y: 0 };
  const O4 = { x: d, y: 0 };
  const A = { x: a * Math.cos(theta), y: a * Math.sin(theta) };

  const inter = intersectCircles(A, b, O4, c, 1e-10);
  if (inter.status !== 'ok' && inter.status !== 'tangent') {
    const gap = inter.distance;
    const degStr = radToDeg(normalizeAngle(theta)).toFixed(1);
    let reason = inter.reason || inter.status;
    let msg;
    if (inter.status === 'concentric') {
      reason = 'concentric_singularity';
      msg =
        Math.abs(b - c) <= 1e-7 * Math.max(1, b, c)
          ? `At ${degStr}°, crank pin A coincides with pivot O₄ and b = c — concentric singularity (joint B has infinite valid positions).`
          : `At ${degStr}°, crank pin A coincides with pivot O₄ while b ≠ c — no assembly exists.`;
    } else if (inter.reason === 'too_far') {
      msg = `At ${degStr}°, the coupler + rocker (${(b + c).toFixed(2)}) cannot reach the distance from crank pin A to pivot O₄ (${gap.toFixed(2)}).`;
    } else if (inter.reason === 'contained') {
      msg = `At ${degStr}°, the crank pin A is too close to pivot O₄ (${gap.toFixed(2)}) for |b − c| = ${Math.abs(b - c).toFixed(2)} to close.`;
    } else {
      msg = `At ${degStr}°, the linkage cannot assemble.`;
    }
    return {
      valid: false,
      reason,
      message: msg,
      O2,
      O4,
      A,
      theta: normalizeAngle(theta),
      distanceAO4: gap,
    };
  }

  const B = branch >= 0 ? inter.points[0] : inter.points[1];

  const ux = (B.x - A.x) / b;
  const uy = (B.y - A.y) / b;
  const uDist = (couplerOffset?.u ?? 0.5) * b;
  const vDist = (couplerOffset?.v ?? 0) * b;
  const P = {
    x: A.x + uDist * ux - vDist * uy,
    y: A.y + uDist * uy + vDist * ux,
  };

  const vBA = { x: A.x - B.x, y: A.y - B.y };
  const vBO4 = { x: O4.x - B.x, y: O4.y - B.y };
  const cosMu = Math.max(-1, Math.min(1, (vBA.x * vBO4.x + vBA.y * vBO4.y) / (b * c)));
  const transmissionAngleDeg = radToDeg(Math.acos(cosMu));
  const nearToggle = transmissionAngleDeg < 15 || transmissionAngleDeg > 165 || inter.tangent;

  const theta3 = Math.atan2(B.y - A.y, B.x - A.x);
  const theta4 = Math.atan2(B.y - O4.y, B.x - O4.x);

  const sin34 = Math.sin(theta3 - theta4);
  let omega3Ratio = null;
  let omega4Ratio = null;
  let velocitySingular = false;
  if (Math.abs(sin34) > 1e-4) {
    omega3Ratio = (a * Math.sin(theta4 - theta)) / (b * sin34);
    omega4Ratio = (a * Math.sin(theta3 - theta)) / (c * sin34);
  } else {
    velocitySingular = true;
  }

  const scaleRef = Math.max(a, b, c, d);
  const residuals = {
    rO2A: Math.abs(dist(A, O2) - a),
    rAB: Math.abs(dist(B, A) - b),
    rBO4: Math.abs(dist(B, O4) - c),
    rO2O4: Math.abs(dist(O4, O2) - d),
  };
  const maxResidual = Math.max(residuals.rO2A, residuals.rAB, residuals.rBO4, residuals.rO2O4);

  return {
    valid: true,
    O2,
    O4,
    A,
    B,
    P,
    theta: normalizeAngle(theta),
    theta3,
    theta4,
    branch: branch >= 0 ? 1 : -1,
    tangent: inter.tangent,
    nearToggle,
    transmissionAngleDeg,
    omega3Ratio,
    omega4Ratio,
    velocitySingular,
    residuals,
    maxResidual,
    closureOk: maxResidual <= 1e-7 * scaleRef,
  };
}

export function analyzeFourBarReachability(params, branch = 1, samples = 360) {
  const check = validateFourBarParams(params);
  if (!check.valid) {
    return {
      canAssemble: false,
      fullRotation: false,
      isChangePoint: false,
      classification: 'impossible',
      reachableIntervals: [],
      blockedIntervals: [[0, 360]],
      diagnostic: check.error,
    };
  }

  const { a, b, c, d } = params;
  const lengths = [a, b, c, d].slice().sort((x, y) => x - y);
  const s = lengths[0];
  const l = lengths[3];
  const p = lengths[1];
  const q = lengths[2];
  const grashofMargin = p + q - (s + l);
  const isChangePoint = Math.abs(grashofMargin) <= 1e-6 * Math.max(1, l);

  const validFlags = [];
  let minTrans = 180;
  let maxTrans = 0;
  let validCount = 0;

  for (let i = 0; i < samples; i++) {
    const deg = (i * 360) / samples;
    const pose = solveFourBarPose(params, (deg * Math.PI) / 180, branch);
    validFlags.push(pose.valid);
    if (pose.valid) {
      validCount++;
      if (pose.transmissionAngleDeg < minTrans) minTrans = pose.transmissionAngleDeg;
      if (pose.transmissionAngleDeg > maxTrans) maxTrans = pose.transmissionAngleDeg;
    }
  }

  const pose0 = solveFourBarPose(params, 0, branch);
  const posePi = solveFourBarPose(params, Math.PI, branch);
  const allSweptValid = validCount === samples && pose0.valid && posePi.valid;

  const { reachableIntervals, blockedIntervals } = buildAngularIntervals(validFlags, samples);

  let classification = 'rocker_limited';
  let diagnostic = '';

  if (allSweptValid) {
    if (isChangePoint) {
      classification = 'change_point_full_turn';
      diagnostic = `Full 360° crank rotation is geometrically reachable, but this is a change-point (degenerate Grashof: s + l ≈ p + q) linkage—at collinear poses, the links can flip assembly branch.`;
    } else if (a <= b && a <= c && a <= d) {
      classification = 'crank_rocker';
      diagnostic = `Full 360° continuous input rotation verified across all ${samples} sampled poses (crank-rocker; transmission angle ${minTrans.toFixed(1)}°–${maxTrans.toFixed(1)}°).`;
    } else if (d <= a && d <= b && d <= c) {
      classification = 'drag_link';
      diagnostic = `Full 360° continuous input rotation verified across all ${samples} sampled poses (double-crank / drag-link; transmission angle ${minTrans.toFixed(1)}°–${maxTrans.toFixed(1)}°).`;
    } else {
      classification = 'full_rotation';
      diagnostic = `Full 360° continuous input rotation verified across all ${samples} sampled poses (transmission angle ${minTrans.toFixed(1)}°–${maxTrans.toFixed(1)}°).`;
    }
  } else if (validCount === 0) {
    classification = 'impossible';
    diagnostic = `No reachable poses exist across 0°–360°: the coupler and rocker cannot close the loop.`;
  } else {
    // Probe the START of the first blocked arc: the first actually-invalid
    // sample angle (the old midpoint probe could land on a valid pose inside
    // a measure-zero blocked sliver, e.g. an exact concentric coincidence).
    const firstBlockedDeg = blockedIntervals[0] ? blockedIntervals[0][0] : 0;
    const blockedProbe = solveFourBarPose(params, (firstBlockedDeg * Math.PI) / 180, branch);

    if (blockedProbe.reason === 'concentric_singularity') {
      // The only blocked samples are exact concentric coincidences (crank pin
      // on pivot O4): a change-point linkage whose sweep is otherwise continuous.
      classification = isChangePoint ? 'change_point_concentric' : 'limited_rocker';
      diagnostic = `The sweep is continuous except at ${blockedIntervals
        .map(formatDegInterval)
        .join(', ')} where crank pin A lands exactly on pivot O₄ — a concentric singularity (change-point linkage, a = d, b = c) at which joint B is momentarily undetermined. Input rotation is otherwise geometrically continuous.`;
    } else {
      classification = 'limited_rocker';
      const reasonText =
        blockedProbe.reason === 'too_far'
          ? `the connecting rod + rocker (${(b + c).toFixed(2)}) cannot reach the output pivot O₄`
          : `the crank pin moves too close to pivot O₄ for |b − c| = ${Math.abs(b - c).toFixed(2)} to close`;
      const blockedStr = blockedIntervals
        .map(formatDegInterval)
        .join(', ');
      diagnostic = `Input crank cannot complete a full turn. Blocked interval: ${blockedStr} because ${reasonText}.`;
    }
  }

  return {
    canAssemble: validCount > 0,
    fullRotation: allSweptValid,
    isChangePoint,
    classification,
    reachableIntervals,
    blockedIntervals,
    minTransmissionDeg: validCount > 0 ? minTrans : null,
    maxTransmissionDeg: validCount > 0 ? maxTrans : null,
    diagnostic,
  };
}

export function sampleFourBarPath(params, branch = 1, couplerOffset = { u: 0.5, v: 0 }, steps = 180) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i * 2 * Math.PI) / steps;
    const pose = solveFourBarPose(params, theta, branch, couplerOffset);
    if (pose.valid) {
      pts.push({
        thetaDeg: (i * 360) / steps,
        x: pose.P.x,
        y: pose.P.y,
        bx: pose.B.x,
        by: pose.B.y,
        transmissionAngleDeg: pose.transmissionAngleDeg,
      });
    } else {
      pts.push(null);
    }
  }
  return pts;
}
