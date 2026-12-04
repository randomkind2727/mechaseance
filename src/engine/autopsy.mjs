/**
 * MechaSéance — Mechanism Autopsy Engine
 * Mathematically derives:
 *   1. Exact rigid closure gap at blocked poses
 *   2. Nearest reachable angle & ghost pose
 *   3. Minimum single-dimension repair to restore full 360° continuous rotation
 */

import { degToRad } from './geometry.mjs';
import { solveFourBarPose } from './fourBar.mjs';
import { solveSliderCrankPose } from './sliderCrank.mjs';

function angularDistDeg(a, b) {
  const diff = Math.abs(((a - b + 540) % 360) - 180);
  return diff;
}

/**
 * Finds the nearest reachable angle and solved pose to thetaDeg.
 */
export function findNearestReachablePose(type, params, thetaDeg, branch, reachability) {
  if (!reachability || !reachability.canAssemble || !reachability.reachableIntervals?.length) {
    return null;
  }
  let bestDeg = null;
  let bestDist = Infinity;

  // Check endpoints of every reachable interval (inset slightly by 0.25° to avoid exact tangency noise)
  for (const [startDeg, endDeg] of reachability.reachableIntervals) {
    const candidates = [
      (startDeg + 0.25) % 360,
      (endDeg - 0.25 + 360) % 360,
      startDeg % 360,
      endDeg % 360,
    ];
    for (const cand of candidates) {
      const pose =
        type === 'four_bar'
          ? solveFourBarPose(params, degToRad(cand), branch)
          : solveSliderCrankPose(params, degToRad(cand), branch);
      if (pose.valid) {
        const d = angularDistDeg(thetaDeg, cand);
        if (d < bestDist) {
          bestDist = d;
          bestDeg = cand;
        }
      }
    }
  }

  if (bestDeg === null) return null;
  const pose =
    type === 'four_bar'
      ? solveFourBarPose(params, degToRad(bestDeg), branch)
      : solveSliderCrankPose(params, degToRad(bestDeg), branch);
  return pose.valid ? { thetaDeg: bestDeg, angularDeltaDeg: bestDist, pose } : null;
}

/**
 * Computes an exact mathematical Mechanism Autopsy for a blocked or limited linkage.
 */
export function computeMechanismAutopsy(type, params, thetaDeg, branch, reachability, unit = 'units') {
  if (!reachability) return null;
  if (reachability.fullRotation) {
    return {
      needsRepair: false,
      summary: 'Full 360° continuous rotation is satisfied across all sampled poses.',
      closureGap: 0,
      nearestReachable: null,
      minimumRepair: null,
    };
  }

  const nearestReachable = findNearestReachablePose(type, params, thetaDeg, branch, reachability);

  if (type === 'four_bar') {
    const { a, b, c, d } = params;
    const pose = solveFourBarPose(params, degToRad(thetaDeg), branch);
    const maxSpanAO4 = d + a;
    const minSpanAO4 = Math.abs(d - a);

    // Closure gap at the current pose (or worst-case gap over 360°)
    const distAO4 = pose.valid ? Math.hypot(pose.A.x - d, pose.A.y) : (pose.distanceAO4 ?? maxSpanAO4);
    let closureGap = 0;
    let gapLabel = '';
    if (distAO4 > b + c) {
      closureGap = distAO4 - (b + c);
      gapLabel = `Over-extended by ${closureGap.toFixed(2)} ${unit} (|A−O₄| = ${distAO4.toFixed(2)} > b + c = ${(b + c).toFixed(2)})`;
    } else if (distAO4 < Math.abs(b - c)) {
      closureGap = Math.abs(b - c) - distAO4;
      gapLabel = `Over-compressed by ${closureGap.toFixed(2)} ${unit} (|A−O₄| = ${distAO4.toFixed(2)} < |b − c| = ${Math.abs(b - c).toFixed(2)})`;
    } else {
      const worstTooFar = Math.max(0, maxSpanAO4 - (b + c));
      const worstTooClose = Math.max(0, Math.abs(b - c) - minSpanAO4);
      closureGap = Math.max(worstTooFar, worstTooClose);
      gapLabel =
        worstTooFar >= worstTooClose
          ? `Fails at θ₂ = 180° by ${worstTooFar.toFixed(2)} ${unit} (d + a = ${maxSpanAO4.toFixed(2)} > b + c = ${(b + c).toFixed(2)})`
          : `Fails at θ₂ = 0° by ${worstTooClose.toFixed(2)} ${unit} (|b − c| = ${Math.abs(b - c).toFixed(2)} > |d − a| = ${minSpanAO4.toFixed(2)})`;
    }

    // Exact minimum single-dimension repair to guarantee full 360° crank rotation:
    // Need: b + c > d + a  AND  |b - c| < |d - a|
    // Checking coupler b adjustment first (keeping a, c, d fixed):
    // Valid interval for b is: (max(d + a - c, c - |d - a|), c + |d - a|)
    const margin = Math.max(0.05, 0.03 * Math.max(a, b, c, d));
    const bLower = Math.max(maxSpanAO4 - c, c - minSpanAO4);
    const bUpper = c + minSpanAO4;
    let minimumRepair = null;

    if (bUpper - bLower > 2 * margin && bLower + margin > 0) {
      const targetB = b <= bLower ? Number((bLower + margin).toFixed(2)) : Number((bUpper - margin).toFixed(2));
      const delta = targetB - b;
      minimumRepair = {
        paramKey: 'b',
        paramLabel: 'Coupler b',
        currentVal: b,
        repairedVal: targetB,
        delta,
        explanation: `${delta >= 0 ? 'Increase' : 'Decrease'} coupler b from ${b.toFixed(2)} to ${targetB.toFixed(2)} ${unit} (${delta >= 0 ? '+' : ''}${delta.toFixed(2)} ${unit}) so b + c > d + a and |b − c| < |d − a|.`,
      };
    } else {
      // Fallback: shrink input crank a so a < min(b + c - d, d - |b - c|)
      const aMax = Math.min(b + c - d, d - Math.abs(b - c));
      if (aMax > margin * 2) {
        const targetA = Number(Math.max(0.1, aMax - margin).toFixed(2));
        const delta = targetA - a;
        minimumRepair = {
          paramKey: 'a',
          paramLabel: 'Crank a',
          currentVal: a,
          repairedVal: targetA,
          delta,
          explanation: `Shorten crank a from ${a.toFixed(2)} to ${targetA.toFixed(2)} ${unit} (${delta.toFixed(2)} ${unit}) to restore full 360° crank rotation.`,
        };
      }
    }

    return {
      needsRepair: true,
      closureGap,
      gapLabel,
      nearestReachable,
      minimumRepair,
    };
  } else {
    // Slider-crank: full 360° requires L >= r + |offset|
    const { r, L, offset = 0 } = params;
    const reqL = r + Math.abs(offset);
    const closureGap = Math.max(0, reqL - L);
    const margin = Math.max(0.05, 0.04 * Math.max(r, L, 1));
    const targetL = Number((reqL + margin).toFixed(2));
    const delta = targetL - L;

    return {
      needsRepair: true,
      closureGap,
      gapLabel: `Connecting rod L (${L.toFixed(2)} ${unit}) is short of r + |e| (${reqL.toFixed(2)} ${unit}) by ${closureGap.toFixed(2)} ${unit}.`,
      nearestReachable,
      minimumRepair: {
        paramKey: 'L',
        paramLabel: 'Connecting Rod L',
        currentVal: L,
        repairedVal: targetL,
        delta,
        explanation: `Lengthen connecting rod L from ${L.toFixed(2)} to ${targetL.toFixed(2)} ${unit} (+${delta.toFixed(2)} ${unit}) so L > r + |e|.`,
      },
    };
  }
}
