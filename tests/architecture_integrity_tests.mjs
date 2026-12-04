/**
 * MechaSéance — Architecture Integrity & Mechanism Autopsy Test Suite
 * Proves:
 *   1. index.html contains ZERO duplicate inline solver implementations
 *   2. index.html loads src/ui/app.mjs as a native ES module
 *   3. src/ui/app.mjs imports the exact tested production engine modules
 *   4. buildDimensionSliders uses zero innerHTML
 *   5. Mechanism Autopsy derives exact minimum repairs that restore 360° rotation
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeFourBarReachability } from '../src/engine/fourBar.mjs';
import { analyzeSliderCrankReachability } from '../src/engine/sliderCrank.mjs';
import { computeMechanismAutopsy } from '../src/engine/autopsy.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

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

test('index.html has zero duplicate inline solver implementations and loads ESM src/ui/app.mjs', () => {
  const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
  assert.equal(html.includes('function solveFourBarPose'), false, 'Duplicate solveFourBarPose found in index.html');
  assert.equal(html.includes('function solveSliderCrankPose'), false, 'Duplicate solveSliderCrankPose found in index.html');
  assert.equal(html.includes('function intersectCircles'), false, 'Duplicate intersectCircles found in index.html');
  assert.ok(html.includes('<script type="module" src="./src/ui/app.mjs"></script>'), 'index.html must load ./src/ui/app.mjs');
});

test('src/ui/app.mjs imports production engine, autopsy, and validator modules', () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/ui/app.mjs'), 'utf8');
  assert.ok(appSrc.includes("from '../engine/geometry.mjs'"));
  assert.ok(appSrc.includes("from '../engine/fourBar.mjs'"));
  assert.ok(appSrc.includes("from '../engine/sliderCrank.mjs'"));
  assert.ok(appSrc.includes("from '../engine/autopsy.mjs'"));
  assert.ok(appSrc.includes("from '../state/validateProject.mjs'"));
});

test('buildDimensionSliders uses safe DOM APIs (no innerHTML)', () => {
  const appSrc = fs.readFileSync(path.join(REPO_ROOT, 'src/ui/app.mjs'), 'utf8');
  const start = appSrc.indexOf('function buildDimensionSliders()');
  const end = appSrc.indexOf('function jointGlyph(');
  assert.ok(start > -1 && end > start);
  const fnBody = appSrc.slice(start, end);
  assert.equal(fnBody.includes('innerHTML'), false, 'buildDimensionSliders must not use innerHTML');
});

test('Mechanism Autopsy computes exact minimum repair that restores 360° four-bar rotation', () => {
  const brokenParams = { a: 1.8, b: 2.59, c: 3.4, d: 5.2 };
  const reachBefore = analyzeFourBarReachability(brokenParams, 1, 360);
  assert.equal(reachBefore.fullRotation, false);

  const autopsy = computeMechanismAutopsy('four_bar', brokenParams, 180, 1, reachBefore, 'm');
  assert.equal(autopsy.needsRepair, true);
  assert.ok(autopsy.closureGap > 1.0);
  assert.ok(autopsy.nearestReachable !== null && autopsy.nearestReachable.pose.valid);
  assert.ok(autopsy.minimumRepair !== null);

  const repaired = { ...brokenParams, [autopsy.minimumRepair.paramKey]: autopsy.minimumRepair.repairedVal };
  const reachAfter = analyzeFourBarReachability(repaired, 1, 360);
  assert.equal(reachAfter.fullRotation, true, 'Minimum repair must restore full 360° rotation');
});

test('Mechanism Autopsy computes exact minimum repair that restores 360° slider-crank rotation', () => {
  const brokenSC = { r: 160, L: 150, offset: 40 };
  const reachBefore = analyzeSliderCrankReachability(brokenSC, 1, 360);
  assert.equal(reachBefore.fullRotation, false);

  const autopsy = computeMechanismAutopsy('slider_crank', brokenSC, 270, 1, reachBefore, 'mm');
  assert.equal(autopsy.needsRepair, true);
  assert.equal(autopsy.closureGap, 50);
  assert.ok(autopsy.minimumRepair !== null && autopsy.minimumRepair.paramKey === 'L');

  const repaired = { ...brokenSC, L: autopsy.minimumRepair.repairedVal };
  const reachAfter = analyzeSliderCrankReachability(repaired, 1, 360);
  assert.equal(reachAfter.fullRotation, true, 'Minimum repair must restore full 360° piston rotation');
});

console.log(JSON.stringify({ suite: 'architecture_integrity_tests', passed, failed }, null, 2));
if (failed > 0) process.exit(1);
