/**
 * MechaSéance — Property-Based, Edge-Case & Rigid-Transform Invariance Test Suite
 * Run with: node tests/run_kinematics_tests.mjs
 */

import assert from 'node:assert/strict';
import {
  intersectCircles,
  buildNormalizedFrame,
} from '../src/engine/geometry.mjs';
import {
  solveFourBarPose,
  analyzeFourBarReachability,
  fourBarFromPoints,
} from '../src/engine/fourBar.mjs';
import {
  solveSliderCrankPose,
  analyzeSliderCrankReachability,
} from '../src/engine/sliderCrank.mjs';

const SEED = 20261130;
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);
const randRange = (lo, hi) => lo + rand() * (hi - lo);

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`FAIL: ${name}\n  ${err.message}`);
  }
}

test('Zero-length links and NaN inputs fail gracefully without throwing', () => {
  const badCases = [
    { a: 0, b: 5, c: 5, d: 5 },
    { a: -2, b: 5, c: 5, d: 5 },
    { a: NaN, b: 5, c: 5, d: 5 },
    { a: Infinity, b: 5, c: 5, d: 5 },
    null,
  ];
  for (const p of badCases) {
    assert.equal(solveFourBarPose(p, 0.5, 1).valid, false);
  }
  const badSC = [
    { r: 0, L: 5, offset: 0 },
    { r: 2, L: 0, offset: 0 },
    { r: NaN, L: 5, offset: 0 },
    null,
  ];
  for (const p of badSC) {
    assert.equal(solveSliderCrankPose(p, 0.5, 1).valid, false);
  }
});

test('Coincident circle centers return concentric status without NaN', () => {
  const res = intersectCircles({ x: 1, y: 2 }, 3, { x: 1, y: 2 }, 3);
  assert.equal(res.status, 'concentric');
  assert.equal(res.points.length, 0);
});

test('Exact tangency and near-negative radicand handled cleanly', () => {
  const res = intersectCircles({ x: 0, y: 0 }, 3, { x: 5, y: 0 }, 2);
  assert.equal(res.status, 'tangent');
  assert.ok(Math.abs(res.points[0].x - 3) < 1e-9);
  assert.ok(Math.abs(res.points[0].y) < 1e-9);

  const resPerturbed = intersectCircles({ x: 0, y: 0 }, 3, { x: 5 + 1e-12, y: 0 }, 2);
  assert.ok(resPerturbed.status === 'tangent' || resPerturbed.status === 'ok');
  assert.ok(Math.abs(resPerturbed.points[0].x - 3) < 1e-6);
});

test('Degenerate Grashof change-point (non-concentric: a=2,b=5,c=3,d=4) flagged honestly', () => {
  const res = analyzeFourBarReachability({ a: 2, b: 5, c: 3, d: 4 }, 1, 360);
  assert.equal(res.fullRotation, true);
  assert.equal(res.isChangePoint, true);
  assert.equal(res.classification, 'change_point_full_turn');
});

test('Concentric singularity (a=d=2, b=c=4 at theta=0) explicitly rejected rather than teleporting B', () => {
  const pose = solveFourBarPose({ a: 2, b: 4, c: 4, d: 2 }, 0, 1);
  assert.equal(pose.valid, false);
  assert.equal(pose.reason, 'concentric_singularity');
});

test('Break-the-machine diagnostic detects blocked interval when coupler shortened', () => {
  const ok = analyzeFourBarReachability({ a: 2, b: 5, c: 4, d: 5.5 }, 1, 360);
  assert.equal(ok.fullRotation, true);

  const broken = analyzeFourBarReachability({ a: 2, b: 2.8, c: 4, d: 5.5 }, 1, 360);
  assert.equal(broken.fullRotation, false);
  assert.equal(broken.classification, 'limited_rocker');
  assert.ok(broken.blockedIntervals.length >= 1);
  assert.ok(broken.diagnostic.includes('Blocked interval'));
});

test('Slider-crank break/fix detects rod-too-short blockage accurately', () => {
  const ok = analyzeSliderCrankReachability({ r: 1.6, L: 4.5, offset: 0.4 }, 1, 360);
  assert.equal(ok.fullRotation, true);

  const broken = analyzeSliderCrankReachability({ r: 1.6, L: 1.5, offset: 0.4 }, 1, 360);
  assert.equal(broken.fullRotation, false);
  assert.ok(broken.blockedIntervals.length >= 1);
});

let maxFourBarResidual = 0;
let fourBarPosesChecked = 0;

test('Property test: 1,500 randomized feasible four-bar configurations satisfy closure <= 1e-9 * scale', () => {
  let tested = 0;
  let attempts = 0;
  while (tested < 1500 && attempts < 10000) {
    attempts++;
    const a = randRange(0.5, 10);
    const b = randRange(0.5, 15);
    const c = randRange(0.5, 15);
    const d = randRange(0.5, 15);
    const theta = randRange(0, 2 * Math.PI);
    const branch = rand() < 0.5 ? 1 : -1;
    const pose = solveFourBarPose({ a, b, c, d }, theta, branch);
    if (!pose.valid) continue;

    tested++;
    fourBarPosesChecked++;
    const scaleRef = Math.max(1, a, b, c, d);
    const tol = 1e-9 * scaleRef;
    const normRes = pose.maxResidual / scaleRef;
    if (normRes > maxFourBarResidual) maxFourBarResidual = normRes;
    assert.ok(pose.maxResidual <= tol);
  }
  assert.equal(tested, 1500);
});

let maxSliderResidual = 0;
let sliderPosesChecked = 0;

test('Property test: 1,000 randomized feasible slider-crank configurations satisfy closure <= 1e-9 * scale', () => {
  let tested = 0;
  let attempts = 0;
  while (tested < 1000 && attempts < 10000) {
    attempts++;
    const r = randRange(0.5, 8);
    const offset = randRange(-4, 4);
    const L = randRange(Math.max(0.5, Math.abs(offset) - r + 0.2), 18);
    const theta = randRange(0, 2 * Math.PI);
    const branch = rand() < 0.5 ? 1 : -1;
    const pose = solveSliderCrankPose({ r, L, offset }, theta, branch);
    if (!pose.valid) continue;

    tested++;
    sliderPosesChecked++;
    const scaleRef = Math.max(1, r, L, Math.abs(offset));
    const tol = 1e-9 * scaleRef;
    const normRes = pose.maxResidual / scaleRef;
    if (normRes > maxSliderResidual) maxSliderResidual = normRes;
    assert.ok(pose.maxResidual <= tol);
  }
  assert.equal(tested, 1000);
});

test('Rigid-transform invariance: 200 random translations, rotations, and uniform scales preserve normalized mechanism', () => {
  const basePts = [
    { x: 0, y: 0 },
    { x: 1.2, y: 1.6 },
    { x: 5.5, y: 3.1 },
    { x: 5.0, y: 0.0 },
  ];
  const baseModel = fourBarFromPoints(...basePts);

  for (let i = 0; i < 200; i++) {
    const tx = randRange(-500, 500);
    const ty = randRange(-500, 500);
    const rot = randRange(-Math.PI, Math.PI);
    const sc = randRange(0.2, 50);
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);

    const transformed = basePts.map((p) => ({
      x: tx + sc * (p.x * cosR - p.y * sinR),
      y: ty + sc * (p.x * sinR + p.y * cosR),
    }));

    const frame = buildNormalizedFrame(transformed[0], transformed[3], baseModel.d);
    assert.ok(frame !== null);
    const localPts = transformed.map((p) => frame.toLocal(p));
    const recovered = fourBarFromPoints(...localPts);

    assert.ok(Math.abs(recovered.a - baseModel.a) < 1e-9);
    assert.ok(Math.abs(recovered.b - baseModel.b) < 1e-9);
    assert.ok(Math.abs(recovered.c - baseModel.c) < 1e-9);
    assert.ok(Math.abs(recovered.d - baseModel.d) < 1e-9);
    assert.equal(recovered.branch, baseModel.branch);
  }
});

console.log(
  JSON.stringify(
    {
      seed: SEED,
      passed,
      failed,
      fourBarPosesChecked,
      maxFourBarNormalizedResidual: maxFourBarResidual,
      sliderPosesChecked,
      maxSliderNormalizedResidual: maxSliderResidual,
    },
    null,
    2
  )
);

if (failed > 0) process.exit(1);
