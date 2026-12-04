/**
 * MechaSéance — Strict Project JSON Import Validator & Security Boundary
 * Guards against XSS/markup injection, prototype pollution, NaN/Infinity,
 * oversized payloads, and out-of-bounds geometry without mutating caller state.
 */

export const PROJECT_SCHEMA = 'mechaseance.project.v1';
export const ALLOWED_TYPES = Object.freeze(['four_bar', 'slider_crank']);
export const ALLOWED_UNITS = Object.freeze(['mm', 'cm', 'm', 'in', 'units']);
export const MAX_JSON_BYTES = 2 * 1024 * 1024; // 2 MB
export const MIN_LINK_LENGTH = 1e-4;
export const MAX_LINK_LENGTH = 1e6;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function hasForbiddenKeys(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return false;
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    const val = obj[key];
    if (val && typeof val === 'object' && hasForbiddenKeys(val, depth + 1)) {
      return true;
    }
  }
  return false;
}

function isPositiveBounded(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= MIN_LINK_LENGTH && v <= MAX_LINK_LENGTH;
}

function isSignedBounded(v) {
  return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= MAX_LINK_LENGTH;
}

export function sanitizeProjectName(raw) {
  if (typeof raw !== 'string') return 'Imported Mechanism';
  // Strip control chars and angle brackets; always render via textContent in DOM
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'Imported Mechanism';
}

/**
 * Validates raw JSON text (enforcing byte size limit + forbidden key checks).
 */
export function parseAndValidateProjectJson(rawText) {
  if (typeof rawText !== 'string') {
    return { ok: false, error: 'Import payload must be a JSON string.' };
  }
  if (rawText.length > MAX_JSON_BYTES) {
    return { ok: false, error: 'Project file exceeds 2 MB safety limit.' };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Malformed JSON file.' };
  }
  return validateProjectObject(parsed);
}

/**
 * Validates a parsed project object and returns a clean, whitelisted copy.
 */
export function validateProjectObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { ok: false, error: 'Project root must be a JSON object.' };
  }
  if (hasForbiddenKeys(obj)) {
    return { ok: false, error: 'Rejected unsafe property key in project JSON.' };
  }
  if (obj.schema !== PROJECT_SCHEMA) {
    return { ok: false, error: `Unsupported project schema (expected "${PROJECT_SCHEMA}").` };
  }
  if (!ALLOWED_TYPES.includes(obj.type)) {
    return { ok: false, error: `Invalid mechanism type (must be "four_bar" or "slider_crank").` };
  }
  if (!ALLOWED_UNITS.includes(obj.unit)) {
    return { ok: false, error: `Invalid length unit (allowed: ${ALLOWED_UNITS.join(', ')}).` };
  }
  if (!obj.params || typeof obj.params !== 'object' || Array.isArray(obj.params)) {
    return { ok: false, error: 'Missing or invalid mechanism parameters.' };
  }

  let cleanParams;
  if (obj.type === 'four_bar') {
    const { a, b, c, d } = obj.params;
    if (!isPositiveBounded(a) || !isPositiveBounded(b) || !isPositiveBounded(c) || !isPositiveBounded(d)) {
      return {
        ok: false,
        error: `Four-bar link lengths (a, b, c, d) must be finite numbers between ${MIN_LINK_LENGTH} and ${MAX_LINK_LENGTH}.`,
      };
    }
    cleanParams = { a, b, c, d };
  } else {
    const { r, L, offset = 0 } = obj.params;
    if (!isPositiveBounded(r) || !isPositiveBounded(L) || !isSignedBounded(offset)) {
      return {
        ok: false,
        error: `Slider-crank parameters (r, L > 0; bounded offset) must be valid finite numbers.`,
      };
    }
    cleanParams = { r, L, offset };
  }

  if (obj.branch !== 1 && obj.branch !== -1) {
    return { ok: false, error: 'Assembly branch must be strictly +1 or -1.' };
  }
  if (typeof obj.thetaDeg !== 'number' || !Number.isFinite(obj.thetaDeg)) {
    return { ok: false, error: 'Crank angle thetaDeg must be a finite number.' };
  }
  const cleanThetaDeg = ((obj.thetaDeg % 360) + 360) % 360;

  const imgW = obj.imageWidth === undefined ? 800 : obj.imageWidth;
  const imgH = obj.imageHeight === undefined ? 520 : obj.imageHeight;
  if (
    typeof imgW !== 'number' || !Number.isFinite(imgW) || imgW < 16 || imgW > 16384 ||
    typeof imgH !== 'number' || !Number.isFinite(imgH) || imgH < 16 || imgH > 16384
  ) {
    return { ok: false, error: 'Image dimensions must be finite numbers between 16 and 16384.' };
  }

  let cleanFrame = { originImg: { x: 200, y: 320 }, angle: 0, pxPerUnit: 60 };
  if (obj.frame !== undefined && obj.frame !== null) {
    const f = obj.frame;
    if (
      typeof f !== 'object' ||
      !f.originImg ||
      typeof f.originImg.x !== 'number' || !Number.isFinite(f.originImg.x) || Math.abs(f.originImg.x) > 1e5 ||
      typeof f.originImg.y !== 'number' || !Number.isFinite(f.originImg.y) || Math.abs(f.originImg.y) > 1e5 ||
      typeof f.angle !== 'number' || !Number.isFinite(f.angle) || Math.abs(f.angle) > 100 ||
      typeof f.pxPerUnit !== 'number' || !Number.isFinite(f.pxPerUnit) || f.pxPerUnit < 1e-4 || f.pxPerUnit > 1e6
    ) {
      return { ok: false, error: 'Invalid coordinate frame bounds in project JSON.' };
    }
    cleanFrame = {
      originImg: { x: f.originImg.x, y: f.originImg.y },
      angle: f.angle,
      pxPerUnit: f.pxPerUnit,
    };
  }

  const allowedSamples = new Set(['pumpjack', 'wiper', 'piston']);
  const cleanSampleId = typeof obj.sampleId === 'string' && allowedSamples.has(obj.sampleId) ? obj.sampleId : null;

  return {
    ok: true,
    error: null,
    project: {
      schema: PROJECT_SCHEMA,
      projectName: sanitizeProjectName(obj.projectName),
      type: obj.type,
      unit: obj.unit,
      params: cleanParams,
      branch: obj.branch,
      thetaDeg: cleanThetaDeg,
      imageWidth: Math.round(imgW),
      imageHeight: Math.round(imgH),
      frame: cleanFrame,
      sampleId: cleanSampleId,
    },
  };
}
