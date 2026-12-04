/**
 * MechaSéance — Pure 2D Vector & Intersection Geometry Engine
 * Zero external dependencies. Deterministic, pure functions.
 */

export const EPS = 1e-9;

export function vec(x, y) {
  return { x, y };
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v, s) {
  return { x: v.x * s, y: v.y * s };
}

export function dot(a, b) {
  return a.x * b.x + a.y * b.y;
}

export function cross2(a, b) {
  return a.x * b.y - a.y * b.x;
}

export function distSq(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function normalizeAngle(rad) {
  const twoPi = 2 * Math.PI;
  let r = rad % twoPi;
  if (r < 0) r += twoPi;
  return r;
}

export function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Builds reachable/blocked angular intervals from per-degree validity flags.
 * Merges the wrap-around pair so an arc crossing 0°/360° is reported as ONE
 * interval with a negative start (e.g. [-5, 6] means 355° → 6°).
 */
export function buildAngularIntervals(validFlags, samples) {
  const segments = [];
  let curStart = 0;
  let curState = validFlags[0];
  for (let i = 1; i <= samples; i++) {
    const state = i < samples ? validFlags[i] : !curState;
    if (state !== curState) {
      segments.push({ state: curState, start: (curStart * 360) / samples, end: (i * 360) / samples });
      curStart = i;
      curState = state;
    }
  }
  if (segments.length >= 2 && segments[0].state === segments[segments.length - 1].state) {
    const last = segments.pop();
    segments[0].start = last.start - 360;
  }
  const reachableIntervals = [];
  const blockedIntervals = [];
  for (const s of segments) (s.state ? reachableIntervals : blockedIntervals).push([s.start, s.end]);
  return { reachableIntervals, blockedIntervals };
}

/**
 * Formats one angular interval for diagnostics; makes wrap-around arcs explicit.
 */
export function formatDegInterval([s, e]) {
  const f = (deg) => ((deg % 360) + 360) % 360;
  return s < 0 || e > 360
    ? `${f(s).toFixed(0)}°–${f(e).toFixed(0)}° (through 0°)`
    : `${s.toFixed(0)}°–${e.toFixed(0)}°`;
}

export function isFinitePoint(p) {
  return Boolean(p && Number.isFinite(p.x) && Number.isFinite(p.y));
}

/**
 * Circle-Circle intersection in 2D.
 * Circle 1: center c1, radius r1
 * Circle 2: center c2, radius r2
 * Returns { status, points, tangent, distance }
 *   status: 'ok' | 'tangent' | 'no_intersection' | 'concentric' | 'invalid'
 */
export function intersectCircles(c1, r1, c2, r2, tol = 1e-9) {
  if (!isFinitePoint(c1) || !isFinitePoint(c2) || !Number.isFinite(r1) || !Number.isFinite(r2)) {
    return { status: 'invalid', points: [], tangent: false, distance: NaN };
  }
  if (r1 <= tol || r2 <= tol) {
    return { status: 'invalid', points: [], tangent: false, distance: dist(c1, c2) };
  }

  const dx = c2.x - c1.x;
  const dy = c2.y - c1.y;
  const d = Math.hypot(dx, dy);
  // Scale = largest characteristic length of the pair (no absolute floor:
  // sub-unit mechanisms must keep tolerances proportional to their own scale)
  const scaleRef = Math.max(r1, r2, d);
  const eps = tol * scaleRef;

  if (d <= eps) {
    return { status: 'concentric', points: [], tangent: false, distance: d };
  }

  // Reachability checks with floating-point tolerance
  if (d > r1 + r2 + eps) {
    return { status: 'no_intersection', reason: 'too_far', points: [], tangent: false, distance: d };
  }
  if (d < Math.abs(r1 - r2) - eps) {
    return { status: 'no_intersection', reason: 'contained', points: [], tangent: false, distance: d };
  }

  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  let hSq = r1 * r1 - a * a;

  // Clamp tiny negative floating-point radicands near tangency
  const tangentTol = eps * scaleRef * 10;
  if (hSq < 0) {
    if (hSq >= -tangentTol) {
      hSq = 0;
    } else {
      return { status: 'no_intersection', reason: 'numerical', points: [], tangent: false, distance: d };
    }
  }

  const h = Math.sqrt(hSq);
  const ux = dx / d;
  const uy = dy / d;
  const mx = c1.x + a * ux;
  const my = c1.y + a * uy;

  // Branch +1 is to the left of vector c1->c2, branch -1 is to the right
  const pPlus = { x: mx - h * uy, y: my + h * ux };
  const pMinus = { x: mx + h * uy, y: my - h * ux };
  const isTangent = h <= eps * 10;

  return {
    status: isTangent ? 'tangent' : 'ok',
    points: [pPlus, pMinus],
    tangent: isTangent,
    distance: d,
    height: h,
  };
}

/**
 * Circle-Line intersection in 2D.
 * Circle: center c, radius r
 * Line: passes through linePoint with unit direction lineDir
 * Returns points ordered by signed projection t along lineDir: [tHigh, tLow]
 */
export function intersectCircleLine(c, r, linePoint, lineDir, tol = 1e-9) {
  if (!isFinitePoint(c) || !isFinitePoint(linePoint) || !isFinitePoint(lineDir) || !Number.isFinite(r)) {
    return { status: 'invalid', points: [], params: [], tangent: false };
  }
  const dirLen = Math.hypot(lineDir.x, lineDir.y);
  if (r <= tol || dirLen <= tol) {
    return { status: 'invalid', points: [], params: [], tangent: false };
  }

  const ux = lineDir.x / dirLen;
  const uy = lineDir.y / dirLen;
  const rx = c.x - linePoint.x;
  const ry = c.y - linePoint.y;

  // Projection of circle center onto line
  const proj = rx * ux + ry * uy;
  // Signed perpendicular distance from line to circle center
  const perp = rx * (-uy) + ry * ux;
  // Scale-relative (no absolute floor) so sub-unit mechanisms keep proportional tolerances
  const scaleRef = Math.max(r, Math.abs(proj), Math.abs(perp));
  const eps = tol * scaleRef;

  let disc = r * r - perp * perp;
  if (disc < 0) {
    if (disc >= -eps * scaleRef * 10) {
      disc = 0;
    } else {
      return { status: 'no_intersection', points: [], params: [], tangent: false, perpDist: Math.abs(perp) };
    }
  }

  const halfChord = Math.sqrt(disc);
  const tPlus = proj + halfChord;
  const tMinus = proj - halfChord;
  const pPlus = { x: linePoint.x + tPlus * ux, y: linePoint.y + tPlus * uy };
  const pMinus = { x: linePoint.x + tMinus * ux, y: linePoint.y + tMinus * uy };
  const isTangent = halfChord <= eps * 10;

  return {
    status: isTangent ? 'tangent' : 'ok',
    points: [pPlus, pMinus],
    params: [tPlus, tMinus],
    tangent: isTangent,
    perpDist: Math.abs(perp),
  };
}

/**
 * Builds an orthonormal frame from two image points O2 -> O4 (or O -> axis).
 * Maps image coordinates to normalized mechanism coordinates where O2=(0,0), O4=(d,0).
 */
export function buildNormalizedFrame(origin, axisEnd, realWorldLength = null) {
  const dx = axisEnd.x - origin.x;
  const dy = axisEnd.y - origin.y;
  const pixelLen = Math.hypot(dx, dy);
  if (!Number.isFinite(pixelLen) || pixelLen <= EPS) {
    return null;
  }
  const angle = Math.atan2(dy, dx);
  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  const scaleFactor = realWorldLength && realWorldLength > EPS ? realWorldLength / pixelLen : 1;

  return {
    origin: { x: origin.x, y: origin.y },
    angle,
    pixelLen,
    scaleFactor,
    toLocal(pt) {
      const rx = pt.x - origin.x;
      const ry = pt.y - origin.y;
      return {
        x: (rx * cosA + ry * sinA) * scaleFactor,
        y: (-rx * sinA + ry * cosA) * scaleFactor,
      };
    },
    toWorld(pt) {
      const lx = pt.x / scaleFactor;
      const ly = pt.y / scaleFactor;
      return {
        x: origin.x + lx * cosA - ly * sinA,
        y: origin.y + lx * sinA + ly * cosA,
      };
    },
  };
}
