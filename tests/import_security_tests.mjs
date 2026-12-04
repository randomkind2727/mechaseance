/**
 * MechaSéance — JSON Import Security & Validation Test Suite
 * Run with: node tests/import_security_tests.mjs
 */

import assert from 'node:assert/strict';
import {
  PROJECT_SCHEMA,
  parseAndValidateProjectJson,
  validateProjectObject,
} from '../src/state/validateProject.mjs';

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

const VALID_FOUR_BAR = {
  schema: PROJECT_SCHEMA,
  projectName: 'Pumpjack Demo',
  type: 'four_bar',
  unit: 'm',
  params: { a: 1.8, b: 4.8, c: 3.4, d: 5.2 },
  branch: 1,
  thetaDeg: 52,
  imageWidth: 800,
  imageHeight: 520,
  frame: { originImg: { x: 185, y: 345 }, angle: 0, pxPerUnit: 70 },
  sampleId: 'pumpjack',
};

test('Valid four-bar project roundtrips cleanly', () => {
  const res = parseAndValidateProjectJson(JSON.stringify(VALID_FOUR_BAR));
  assert.equal(res.ok, true);
  assert.equal(res.project.unit, 'm');
  assert.equal(res.project.params.a, 1.8);
  assert.equal(res.project.branch, 1);
});

test('Rejects script/HTML injection inside unit field', () => {
  const xssPayloads = [
    '<img src=x onerror=alert(1)>',
    'm"><script>alert(1)</script>',
    'javascript:alert(1)',
    'mm; background:url(x)',
  ];
  for (const badUnit of xssPayloads) {
    const res = parseAndValidateProjectJson(JSON.stringify({ ...VALID_FOUR_BAR, unit: badUnit }));
    assert.equal(res.ok, false, `Expected rejection for unit: ${badUnit}`);
    assert.match(res.error, /Invalid length unit/);
  }
});

test('Sanitizes angle brackets and control chars in projectName', () => {
  const res = parseAndValidateProjectJson(
    JSON.stringify({ ...VALID_FOUR_BAR, projectName: '<script>evil()</script> Link\x00Test' })
  );
  assert.equal(res.ok, true);
  assert.equal(res.project.projectName.includes('<'), false);
  assert.equal(res.project.projectName.includes('>'), false);
});

test('Rejects NaN-like strings, null, and missing params', () => {
  const cases = [
    { ...VALID_FOUR_BAR, params: null },
    { ...VALID_FOUR_BAR, params: { a: 'NaN', b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, params: { a: '1.8', b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, params: { a: 1.8, b: 4.8 } },
    { ...VALID_FOUR_BAR, thetaDeg: 'NaN' },
  ];
  for (const c of cases) {
    const res = validateProjectObject(c);
    assert.equal(res.ok, false);
  }
});

test('Rejects absurd, zero, or negative numeric link lengths and bad branches', () => {
  const cases = [
    { ...VALID_FOUR_BAR, params: { a: 0, b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, params: { a: -2, b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, params: { a: 1e308, b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, params: { a: Infinity, b: 4.8, c: 3.4, d: 5.2 } },
    { ...VALID_FOUR_BAR, branch: 2 },
    { ...VALID_FOUR_BAR, branch: '1' },
    { ...VALID_FOUR_BAR, imageWidth: 999999 },
    { ...VALID_FOUR_BAR, frame: { originImg: { x: 0, y: 0 }, angle: 0, pxPerUnit: -5 } },
  ];
  for (const c of cases) {
    const res = validateProjectObject(c);
    assert.equal(res.ok, false);
  }
});

test('Rejects wrong schema version and invalid mechanism type', () => {
  assert.equal(validateProjectObject({ ...VALID_FOUR_BAR, schema: 'v999' }).ok, false);
  assert.equal(validateProjectObject({ ...VALID_FOUR_BAR, type: 'six_bar' }).ok, false);
});

test('Rejects prototype-pollution keys (__proto__, constructor, prototype)', () => {
  const protoRaw = '{"schema":"mechaseance.project.v1","type":"four_bar","unit":"m","branch":1,"thetaDeg":0,"params":{"a":1,"b":2,"c":2,"d":2,"__proto__":{"polluted":true}}}';
  const res1 = parseAndValidateProjectJson(protoRaw);
  assert.equal(res1.ok, false);
  assert.equal(({}).polluted, undefined);

  const ctorRaw = '{"schema":"mechaseance.project.v1","type":"four_bar","unit":"m","branch":1,"thetaDeg":0,"constructor":{"prototype":{"polluted":true}},"params":{"a":1,"b":2,"c":2,"d":2}}';
  const res2 = parseAndValidateProjectJson(ctorRaw);
  assert.equal(res2.ok, false);
});

test('Rejects oversized (> 2 MB) payloads safely', () => {
  const huge = ' '.repeat(2 * 1024 * 1024 + 50);
  const res = parseAndValidateProjectJson(huge);
  assert.equal(res.ok, false);
  assert.match(res.error, /2 MB/);
});

console.log(JSON.stringify({ suite: 'import_security_tests', passed, failed }, null, 2));
if (failed > 0) process.exit(1);
