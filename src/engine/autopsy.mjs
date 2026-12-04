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

// Scale-safe length formatting: 2 decimals at human scales, significant
// digits for sub-unit mechanisms where toFixed(2) would render 0.00.
function fmtLen(v) {
  if (!Number.isFinite(v)) return '?';
  return Math.abs(v) >= 0.05 ? v.toFixed(2) : v.toPrecision(3);
}

function roundScaled(v) {
  return Number(v.toPrecision(4));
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

  // Check endpoints of every reachable interval (inset slightly by 0.25° to
  // avoid exact tangency noise). Wrapped intervals may carry a negative
  // start (e.g. [-5, 6]); normalize candidates into [0, 360).
  for (const [startDeg, endDeg] of reachability.reachableIntervals) {
    const norm = (deg) => ((deg % 360) + 360) % 360;
    const candidates = [
      norm(startDeg + 0.25),
      norm(endDeg - 0.25),
      norm(startDeg),
      norm(endDeg),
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
      gapLabel = `Over-extended by ${fmtLen(closureGap)} ${unit} (|A−O₄| = ${fmtLen(distAO4)} > b + c = ${fmtLen(b + c)})`;
    } else if (distAO4 < Math.abs(b - c)) {
      closureGap = Math.abs(b - c) - distAO4;
      gapLabel = `Over-compressed by ${fmtLen(closureGap)} ${unit} (|A−O₄| = ${fmtLen(distAO4)} < |b − c| = ${fmtLen(Math.abs(b - c))})`;
    } else {
      const worstTooFar = Math.max(0, maxSpanAO4 - (b + c));
      const worstTooClose = Math.max(0, Math.abs(b - c) - minSpanAO4);
      closureGap = Math.max(worstTooFar, worstTooClose);
      if (closureGap > 0) {
        gapLabel =
          worstTooFar >= worstTooClose
            ? `Fails at θ₂ = 180° by ${fmtLen(worstTooFar)} ${unit} (d + a = ${fmtLen(maxSpanAO4)} > b + c = ${fmtLen(b + c)})`
            : `Fails at θ₂ = 0° by ${fmtLen(worstTooClose)} ${unit} (|b − c| = ${fmtLen(Math.abs(b - c))} > |d − a| = ${fmtLen(minSpanAO4)})`;
      } else {
        // Zero dimensional gap but not full rotation: the blockage is an
        // exact concentric singularity (crank pin A on pivot O₄), not a
        // dimension that is too short or too long.
        gapLabel = `No dimensional closure gap exists — the blockage is the concentric singularity at θ₂ = 0° where crank pin A lands exactly on pivot O₄ (change-point linkage, a = d, b = c), leaving joint B momentarily undetermined.`;
      }
    }

    // Exact minimum single-dimension repair to guarantee full 360° crank rotation:
    // Need: b + c > d + a  AND  |b - c| < |d - a|
    // Scale-relative margin (an absolute 0.05 floor overshoots sub-unit
    // mechanisms by 5x their entire size).
    const fbScale = Math.max(a, b, c, d);
    const margin = Math.max(1e-6, 0.03 * fbScale);
    let minimumRepair = null;

    const makeRepair = (paramKey, paramLabel, currentVal, targetVal, explanation) => ({
      paramKey,
      paramLabel,
      currentVal,
      repairedVal: roundScaled(targetVal),
      delta: roundScaled(targetVal) - currentVal,
      explanation,
    });

    // 1) Coupler b adjustment (keep a, c, d fixed):
    //    valid b interval: (max(d + a - c, c - |d - a|), c + |d - a|)
    const bLower = Math.max(maxSpanAO4 - c, c - minSpanAO4);
    const bUpper = c + minSpanAO4;
    const bWidth = bUpper - bLower;

    if (bWidth > 0 && bUpper > 0) {
      let targetB;
      if (bWidth > 2 * margin) {
        targetB = b <= bLower ? bLower + margin : bUpper - margin;
      } else {
        // Narrow but WORKABLE interval: old code discarded it whenever the
        // width fell under 2 * margin, returning null repairs for mechanisms
        // that a midpoint fix restores. Pick the interior midpoint instead.
        targetB = (bLower + bUpper) / 2;
      }
      const repaired = roundScaled(targetB);
      const delta = repaired - b;
      minimumRepair = makeRepair(
        'b',
        'Coupler b',
        b,
        targetB,
        `${delta >= 0 ? 'Increase' : 'Decrease'} coupler b from ${fmtLen(b)} to ${fmtLen(repaired)} ${unit} (${delta >= 0 ? '+' : ''}${fmtLen(delta)} ${unit}) so b + c > d + a and |b − c| < |d − a|.`
      );
    } else {
      // 2) Rocker c adjustment (keep a, b, d fixed):
      //    valid c interval: (max(d + a - b, b - |d - a|), b + |d - a|)
      const cLower = Math.max(maxSpanAO4 - b, b - minSpanAO4);
      const cUpper = b + minSpanAO4;
      const cWidth = cUpper - cLower;
      if (cWidth > 0 && cUpper > 0) {
        const targetC =
          cWidth > 2 * margin
            ? c <= cLower
              ? cLower + margin
              : cUpper - margin
            : (cLower + cUpper) / 2;
        const repaired = roundScaled(targetC);
        const delta = repaired - c;
        minimumRepair = makeRepair(
          'c',
          'Rocker c',
          c,
          targetC,
          `${delta >= 0 ? 'Increase' : 'Decrease'} rocker c from ${fmtLen(c)} to ${fmtLen(repaired)} ${unit} (${delta >= 0 ? '+' : ''}${fmtLen(delta)} ${unit}) so b + c > d + a and |b − c| < |d − a|.`
        );
      } else {
        // 3) Fallback: shrink input crank a so a < min(b + c - d, d - |b - c|)
        const aMax = Math.min(b + c - d, d - Math.abs(b - c));
        if (aMax > margin * 2) {
          const targetA = Math.max(aMax - margin, margin);
          minimumRepair = makeRepair(
            'a',
            'Crank a',
            a,
            targetA,
            `Shorten crank a from ${fmtLen(a)} to ${fmtLen(roundScaled(targetA))} ${unit} (${fmtLen(roundScaled(targetA) - a)} ${unit}) to restore full 360° crank rotation.`
          );
        }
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
    // Scale-relative margin: Math.max(r, L, 1) floored sub-unit mechanisms at
    // scale 1, overshooting the repair by ~5x the mechanism's own size.
    const scScale = Math.max(r, L, Math.abs(offset));
    const margin = Math.max(1e-6, 0.04 * scScale);
    const targetL = reqL + margin;
    const delta = targetL - L;

    return {
      needsRepair: true,
      closureGap,
      gapLabel: `Connecting rod L (${fmtLen(L)} ${unit}) is short of r + |e| (${fmtLen(reqL)} ${unit}) by ${fmtLen(closureGap)} ${unit}.`,
      nearestReachable,
      minimumRepair: {
        paramKey: 'L',
        paramLabel: 'Connecting Rod L',
        currentVal: L,
        repairedVal: roundScaled(targetL),
        delta: roundScaled(targetL) - L,
        explanation: `Lengthen connecting rod L from ${fmtLen(L)} to ${fmtLen(roundScaled(targetL))} ${unit} (+${fmtLen(delta)} ${unit}) so L > r + |e|.`,
      },
    };
  }
}
