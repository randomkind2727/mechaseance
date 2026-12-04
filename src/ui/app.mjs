/**
 * MechaSéance — Main Interactive UI Controller
 * Imports the single source of truth production kinematics, autopsy, and validation modules.
 * Zero innerHTML interpolation of user-controlled strings.
 */

import { degToRad, radToDeg, normalizeAngle } from '../engine/geometry.mjs';
import {
  solveFourBarPose,
  analyzeFourBarReachability,
  sampleFourBarPath,
  fourBarFromPoints,
} from '../engine/fourBar.mjs';
import {
  solveSliderCrankPose,
  analyzeSliderCrankReachability,
  sampleSliderCrankSeries,
} from '../engine/sliderCrank.mjs';
import { computeMechanismAutopsy } from '../engine/autopsy.mjs';
import { parseAndValidateProjectJson } from '../state/validateProject.mjs';

const STORAGE_KEY = 'mechaseance_project_v1';
const prefersReduced =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let SAMPLES = [];

const state = {
  mode: 'simulate',
  projectName: 'Pumpjack Four-Bar (Sample)',
  isSample: true,
  sampleId: 'pumpjack',
  type: 'four_bar',
  unit: 'm',
  params: { a: 1.8, b: 4.8, c: 3.4, d: 5.2 },
  backupParams: null,
  branch: 1,
  thetaDeg: 52,
  playing: !prefersReduced,
  speed: 1.0,
  sketchOpacity: 0.75,
  showGhostTrail: true,
  showLengths: true,
  reducedMotion: prefersReduced,
  imageUri: null,
  imageWidth: 800,
  imageHeight: 520,
  frame: { originImg: { x: 185, y: 345 }, angle: 0, pxPerUnit: 70 },
  zoom: 1,
  panX: 0,
  panY: 0,
  traceType: 'four_bar',
  tracePoints: [],
  draggingTraceIdx: -1,
  reachability: null,
  autopsy: null,
  pathSeries: [],
  activeTab: 'motion',
};

const el = {
  stageSvg: document.getElementById('stageSvg'),
  chartSvg: document.getElementById('chartSvg'),
  statusDot: document.getElementById('statusDot'),
  statusLabel: document.getElementById('statusLabel'),
  traceBanner: document.getElementById('traceBanner'),
  tracePrompt: document.getElementById('tracePrompt'),
  traceTypeSelect: document.getElementById('traceTypeSelect'),
  calLengthInput: document.getElementById('calLengthInput'),
  calUnitSelect: document.getElementById('calUnitSelect'),
  btnBringToLife: document.getElementById('btnBringToLife'),
  btnPlayPause: document.getElementById('btnPlayPause'),
  thetaSlider: document.getElementById('thetaSlider'),
  thetaReadout: document.getElementById('thetaReadout'),
  speedSlider: document.getElementById('speedSlider'),
  speedReadout: document.getElementById('speedReadout'),
  opacitySlider: document.getElementById('opacitySlider'),
  opacityReadout: document.getElementById('opacityReadout'),
  reachabilityBox: document.getElementById('reachabilityBox'),
  reachabilityTitle: document.getElementById('reachabilityTitle'),
  reachabilityText: document.getElementById('reachabilityText'),
  autopsyBox: document.getElementById('autopsyBox'),
  autopsyGapText: document.getElementById('autopsyGapText'),
  autopsyRepairText: document.getElementById('autopsyRepairText'),
  btnApplyMinRepair: document.getElementById('btnApplyMinRepair'),
  statTheta: document.getElementById('statTheta'),
  statSecondaryLabel: document.getElementById('statSecondaryLabel'),
  statSecondaryVal: document.getElementById('statSecondaryVal'),
  statTertiaryLabel: document.getElementById('statTertiaryLabel'),
  statTertiaryVal: document.getElementById('statTertiaryVal'),
  statResidual: document.getElementById('statResidual'),
  chkGhostTrail: document.getElementById('chkGhostTrail'),
  chkShowLengths: document.getElementById('chkShowLengths'),
  chkReducedMotion: document.getElementById('chkReducedMotion'),
  explainPoseText: document.getElementById('explainPoseText'),
  equationBox: document.getElementById('equationBox'),
  velocityText: document.getElementById('velocityText'),
  dimensionSliders: document.getElementById('dimensionSliders'),
  btnBreakIt: document.getElementById('btnBreakIt'),
  btnRepairIt: document.getElementById('btnRepairIt'),
  chartTitle: document.getElementById('chartTitle'),
  chartSubtitle: document.getElementById('chartSubtitle'),
  toast: document.getElementById('toast'),
  btnZoomReset: document.getElementById('btnZoomReset'),
  challengeResult: document.getElementById('challengeResult'),
};

let toastTimer = null;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800);
}

function buildImageFrame(originImg, axisEndImg, realLen) {
  const dx = axisEndImg.x - originImg.x;
  const dy = -(axisEndImg.y - originImg.y);
  const pixelLen = Math.hypot(dx, dy);
  if (!Number.isFinite(pixelLen) || pixelLen < 1e-6) return null;
  const angle = Math.atan2(dy, dx);
  const pxPerUnit = realLen && realLen > 1e-6 ? pixelLen / realLen : 1;
  return { originImg: { ...originImg }, angle, pxPerUnit };
}

function imgToMath(frame, pt) {
  const rx = pt.x - frame.originImg.x;
  const ry = -(pt.y - frame.originImg.y);
  const c = Math.cos(frame.angle);
  const s = Math.sin(frame.angle);
  return {
    x: (rx * c + ry * s) / frame.pxPerUnit,
    y: (-rx * s + ry * c) / frame.pxPerUnit,
  };
}

function mathToImg(frame, pt) {
  const lx = pt.x * frame.pxPerUnit;
  const ly = pt.y * frame.pxPerUnit;
  const c = Math.cos(frame.angle);
  const s = Math.sin(frame.angle);
  return {
    x: frame.originImg.x + (lx * c - ly * s),
    y: frame.originImg.y - (lx * s + ly * c),
  };
}

function loadSample(id) {
  const fx = SAMPLES.find((s) => s.id === id) || SAMPLES[0];
  if (!fx) return;
  state.mode = 'simulate';
  state.projectName = fx.name;
  state.isSample = true;
  state.sampleId = fx.id;
  state.type = fx.type;
  state.unit = fx.unit;
  state.params = { ...fx.params };
  state.backupParams = null;
  state.branch = fx.branch;
  state.thetaDeg = fx.initialThetaDeg;
  state.imageUri = fx.imageDataUri || `./public/samples/${fx.image}`;
  state.imageWidth = fx.imageWidth;
  state.imageHeight = fx.imageHeight;
  state.zoom = 1;
  state.panX = 0;
  state.panY = 0;

  if (fx.type === 'four_bar') {
    state.frame = buildImageFrame(fx.points.O2, fx.points.O4, fx.params.d);
    state.tracePoints = [fx.points.O2, fx.points.A, fx.points.B, fx.points.O4];
  } else {
    const s1 = fx.points.S1;
    const s2 = fx.points.S2;
    const axisEnd = { x: fx.points.O.x + (s2.x - s1.x), y: fx.points.O.y + (s2.y - s1.y) };
    const crankPx = Math.hypot(fx.points.A.x - fx.points.O.x, fx.points.A.y - fx.points.O.y);
    const pxPerUnit = crankPx / fx.params.r;
    const dx = axisEnd.x - fx.points.O.x;
    const dy = -(axisEnd.y - fx.points.O.y);
    state.frame = { originImg: { ...fx.points.O }, angle: Math.atan2(dy, dx), pxPerUnit };
    state.tracePoints = [fx.points.O, fx.points.A, fx.points.B, fx.points.S1, fx.points.S2];
  }

  document.querySelectorAll('[data-sample]').forEach((b) => {
    b.classList.toggle('active', b.dataset.sample === fx.id);
  });
  el.traceBanner.classList.remove('open');
  el.btnRepairIt.disabled = true;
  recomputeKinematics();
  buildDimensionSliders();
  renderAll();
  showToast(`Loaded ${fx.name}`);
}

function recomputeKinematics() {
  if (state.type === 'four_bar') {
    state.reachability = analyzeFourBarReachability(state.params, state.branch, 360);
    state.pathSeries = sampleFourBarPath(state.params, state.branch, { u: 0.5, v: 0 }, 180);
  } else {
    state.reachability = analyzeSliderCrankReachability(state.params, state.branch, 360);
    state.pathSeries = sampleSliderCrankSeries(state.params, state.branch, 180);
  }
  state.autopsy = computeMechanismAutopsy(
    state.type,
    state.params,
    state.thetaDeg,
    state.branch,
    state.reachability,
    state.unit
  );
}

function currentPose() {
  const rad = degToRad(state.thetaDeg);
  return state.type === 'four_bar'
    ? solveFourBarPose(state.params, rad, state.branch)
    : solveSliderCrankPose(state.params, rad, state.branch);
}

/**
 * Builds dimension slider controls strictly using DOM nodes and textContent (zero innerHTML).
 */
function buildDimensionSliders() {
  el.dimensionSliders.replaceChildren();
  const defs =
    state.type === 'four_bar'
      ? [
          { key: 'a', label: 'Crank a (O₂–A)', min: Math.max(0.1, state.params.d * 0.08), max: state.params.d * 1.3 },
          { key: 'b', label: 'Coupler b (A–B)', min: Math.max(0.1, state.params.d * 0.15), max: state.params.d * 1.8 },
          { key: 'c', label: 'Rocker c (B–O₄)', min: Math.max(0.1, state.params.d * 0.15), max: state.params.d * 1.6 },
          { key: 'd', label: 'Ground d (O₂–O₄)', min: Math.max(0.2, state.params.a * 0.8), max: Math.max(state.params.d * 1.6, 10) },
        ]
      : [
          { key: 'r', label: 'Crank Radius r (O–A)', min: Math.max(0.1, state.params.L * 0.08), max: state.params.L * 1.1 },
          { key: 'L', label: 'Connecting Rod L (A–B)', min: Math.max(0.1, state.params.r * 0.5), max: state.params.r * 4.5 },
          { key: 'offset', label: 'Slider Axis Offset e', min: -state.params.L * 0.85, max: state.params.L * 0.85 },
        ];

  for (const d of defs) {
    const val = state.params[d.key];
    const step = Math.max(0.01, Number(((d.max - d.min) / 140).toPrecision(2)));

    const box = document.createElement('div');
    box.className = 'dim-control';

    const row = document.createElement('div');
    row.className = 'dim-row';

    const title = document.createElement('strong');
    title.textContent = d.label;

    const valSpan = document.createElement('span');
    valSpan.id = `dimVal_${d.key}`;
    valSpan.textContent = `${val.toFixed(2)} ${state.unit}`;

    row.append(title, valSpan);

    const inp = document.createElement('input');
    inp.type = 'range';
    inp.id = `dimInput_${d.key}`;
    inp.min = d.min.toFixed(3);
    inp.max = d.max.toFixed(3);
    inp.step = String(step);
    inp.value = String(val);

    inp.addEventListener('input', () => {
      if (!state.backupParams) {
        state.backupParams = { ...state.params };
        el.btnRepairIt.disabled = false;
      }
      state.params[d.key] = parseFloat(inp.value);
      valSpan.textContent = `${state.params[d.key].toFixed(2)} ${state.unit}`;
      recomputeKinematics();
      renderAll();
    });

    box.append(row, inp);
    el.dimensionSliders.appendChild(box);
  }
}

function jointGlyph(pt, label, isGround, colorOverride) {
  const fill = isGround ? '#f59e0b' : (colorOverride || '#2dd4bf');
  let out = '';
  if (isGround) {
    out += `<polygon points="${pt.x},${pt.y} ${pt.x - 10},${pt.y + 16} ${pt.x + 10},${pt.y + 16}" fill="rgba(245,158,11,0.22)" stroke="#f59e0b" stroke-width="2"/>`;
  }
  out += `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="7" fill="#0b0e12" stroke="${fill}" stroke-width="3"/>`;
  out += `<text x="${(pt.x + 11).toFixed(1)}" y="${(pt.y - 10).toFixed(1)}" fill="#ede8dd" font-size="13" font-weight="700" font-family="monospace" stroke="#0b0e12" stroke-width="3" paint-order="stroke">${label}</text>`;
  return out;
}

function linkLabel(p1, p2, txt, dyOffset = -10) {
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2 + dyOffset;
  return `<text x="${mx.toFixed(1)}" y="${my.toFixed(1)}" text-anchor="middle" fill="#fde68a" font-size="12" font-family="monospace" stroke="#0b0e12" stroke-width="3.5" paint-order="stroke">${txt}</text>`;
}

function renderTraceOverlay() {
  const labels = state.traceType === 'four_bar' ? ['O₂', 'A', 'B', 'O₄'] : ['O', 'A', 'B', 'Axis 1', 'Axis 2'];
  let html = '';
  const pts = state.tracePoints;
  if (state.traceType === 'four_bar') {
    for (let i = 0; i < pts.length - 1; i++) {
      html += `<line x1="${pts[i].x}" y1="${pts[i].y}" x2="${pts[i + 1].x}" y2="${pts[i + 1].y}" stroke="#2dd4bf" stroke-width="3" stroke-dasharray="6 4"/>`;
    }
    if (pts.length === 4) {
      html += `<line x1="${pts[0].x}" y1="${pts[0].y}" x2="${pts[3].x}" y2="${pts[3].y}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="4 4"/>`;
    }
  } else {
    if (pts.length >= 2) html += `<line x1="${pts[0].x}" y1="${pts[0].y}" x2="${pts[1].x}" y2="${pts[1].y}" stroke="#2dd4bf" stroke-width="3"/>`;
    if (pts.length >= 3) html += `<line x1="${pts[1].x}" y1="${pts[1].y}" x2="${pts[2].x}" y2="${pts[2].y}" stroke="#2dd4bf" stroke-width="3"/>`;
    if (pts.length >= 5) html += `<line x1="${pts[3].x}" y1="${pts[3].y}" x2="${pts[4].x}" y2="${pts[4].y}" stroke="#f59e0b" stroke-width="2.5" stroke-dasharray="8 4"/>`;
  }
  pts.forEach((p, idx) => {
    html += `<circle cx="${p.x}" cy="${p.y}" r="10" fill="rgba(45,212,191,0.28)" stroke="#2dd4bf" stroke-width="2.5" data-trace-idx="${idx}" style="cursor:grab;"/>`;
    html += `<text x="${p.x + 14}" y="${p.y - 10}" fill="#fde68a" font-size="13" font-weight="700" font-family="monospace" stroke="#0b0e12" stroke-width="3" paint-order="stroke">${labels[idx]}</text>`;
  });
  return html;
}

function renderStage() {
  const svg = el.stageSvg;
  const W = state.imageWidth || 800;
  const H = state.imageHeight || 520;
  const vbW = W / state.zoom;
  const vbH = H / state.zoom;
  const vbX = (W - vbW) / 2 - state.panX;
  const vbY = (H - vbH) / 2 - state.panY;
  svg.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);

  let html = `<defs>
    <filter id="glowTeal" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="3.5" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>`;

  if (state.imageUri) {
    html += `<image href="${state.imageUri}" x="0" y="0" width="${W}" height="${H}" opacity="${state.sketchOpacity}" preserveAspectRatio="xMidYMid meet"/>`;
  } else {
    html += `<rect x="0" y="0" width="${W}" height="${H}" fill="#0d1117"/>`;
    html += `<text x="${W / 2}" y="30" text-anchor="middle" fill="#6f7c8b" font-size="13" font-family="monospace">No source image (geometry preserved)</text>`;
  }

  if (state.mode === 'trace') {
    html += renderTraceOverlay();
    svg.innerHTML = html;
    return;
  }

  const pose = currentPose();
  const f = state.frame;
  const reach = state.reachability;
  const autopsy = state.autopsy;

  if (reach && reach.blockedIntervals && reach.blockedIntervals.length > 0 && f) {
    const piv = mathToImg(f, { x: 0, y: 0 });
    const radPx = (state.type === 'four_bar' ? state.params.a : state.params.r) * f.pxPerUnit;
    for (const [sDeg, eDeg] of reach.blockedIntervals) {
      const p1 = mathToImg(f, { x: (radPx / f.pxPerUnit) * Math.cos(degToRad(sDeg)), y: (radPx / f.pxPerUnit) * Math.sin(degToRad(sDeg)) });
      const p2 = mathToImg(f, { x: (radPx / f.pxPerUnit) * Math.cos(degToRad(eDeg)), y: (radPx / f.pxPerUnit) * Math.sin(degToRad(eDeg)) });
      const largeArc = eDeg - sDeg > 180 ? 1 : 0;
      html += `<path d="M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${radPx.toFixed(1)} ${radPx.toFixed(1)} 0 ${largeArc} 0 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}" fill="none" stroke="#ef4444" stroke-width="5" stroke-dasharray="6 4" opacity="0.85"/>`;
    }
    html += `<circle cx="${piv.x.toFixed(1)}" cy="${piv.y.toFixed(1)}" r="${radPx.toFixed(1)}" fill="none" stroke="rgba(45,212,191,0.22)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
  } else if (f) {
    const piv = mathToImg(f, { x: 0, y: 0 });
    const radPx = (state.type === 'four_bar' ? state.params.a : state.params.r) * f.pxPerUnit;
    html += `<circle cx="${piv.x.toFixed(1)}" cy="${piv.y.toFixed(1)}" r="${radPx.toFixed(1)}" fill="none" stroke="rgba(45,212,191,0.25)" stroke-width="1.5" stroke-dasharray="5 5"/>`;
  }

  if (state.showGhostTrail && f) {
    if (state.type === 'four_bar') {
      let seg = [];
      const flush = () => {
        if (seg.length > 1) {
          html += `<polyline points="${seg.join(' ')}" fill="none" stroke="#f59e0b" stroke-width="2.4" opacity="0.72" stroke-dasharray="5 3"/>`;
        }
        seg = [];
      };
      for (const pt of state.pathSeries) {
        if (!pt) { flush(); continue; }
        const pImg = mathToImg(f, { x: pt.x, y: pt.y });
        seg.push(`${pImg.x.toFixed(1)},${pImg.y.toFixed(1)}`);
      }
      flush();
    } else {
      const sLeft = mathToImg(f, { x: -state.params.r - state.params.L * 0.2, y: state.params.offset });
      const sRight = mathToImg(f, { x: state.params.r + state.params.L * 1.15, y: state.params.offset });
      html += `<line x1="${sLeft.x.toFixed(1)}" y1="${sLeft.y.toFixed(1)}" x2="${sRight.x.toFixed(1)}" y2="${sRight.y.toFixed(1)}" stroke="#f59e0b" stroke-width="2" stroke-dasharray="8 5" opacity="0.7"/>`;
    }
  }

  // Mechanism Autopsy: overlay nearest reachable ghost pose when current pose is blocked
  if (!pose.valid && autopsy?.nearestReachable?.pose && f) {
    const np = autopsy.nearestReachable.pose;
    if (state.type === 'four_bar') {
      const gO2 = mathToImg(f, np.O2);
      const gO4 = mathToImg(f, np.O4);
      const gA = mathToImg(f, np.A);
      const gB = mathToImg(f, np.B);
      html += `<g opacity="0.55">
        <line x1="${gO2.x.toFixed(1)}" y1="${gO2.y.toFixed(1)}" x2="${gA.x.toFixed(1)}" y2="${gA.y.toFixed(1)}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
        <line x1="${gA.x.toFixed(1)}" y1="${gA.y.toFixed(1)}" x2="${gB.x.toFixed(1)}" y2="${gB.y.toFixed(1)}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
        <line x1="${gB.x.toFixed(1)}" y1="${gB.y.toFixed(1)}" x2="${gO4.x.toFixed(1)}" y2="${gO4.y.toFixed(1)}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
        <text x="${gB.x.toFixed(1)}" y="${(gB.y - 12).toFixed(1)}" fill="#fde68a" font-size="11" font-family="monospace" stroke="#0b0e12" stroke-width="3" paint-order="stroke">Nearest Valid (${autopsy.nearestReachable.thetaDeg.toFixed(0)}°)</text>
      </g>`;
    } else {
      const gO = mathToImg(f, np.O);
      const gA = mathToImg(f, np.A);
      const gB = mathToImg(f, np.B);
      html += `<g opacity="0.55">
        <line x1="${gO.x.toFixed(1)}" y1="${gO.y.toFixed(1)}" x2="${gA.x.toFixed(1)}" y2="${gA.y.toFixed(1)}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
        <line x1="${gA.x.toFixed(1)}" y1="${gA.y.toFixed(1)}" x2="${gB.x.toFixed(1)}" y2="${gB.y.toFixed(1)}" stroke="#f59e0b" stroke-width="3" stroke-dasharray="6 4"/>
      </g>`;
    }
  }

  if (state.type === 'four_bar' && f) {
    const O2 = mathToImg(f, { x: 0, y: 0 });
    const O4 = mathToImg(f, { x: state.params.d, y: 0 });
    const A = mathToImg(f, pose.A || { x: state.params.a * Math.cos(degToRad(state.thetaDeg)), y: state.params.a * Math.sin(degToRad(state.thetaDeg)) });

    html += `<line x1="${O2.x.toFixed(1)}" y1="${O2.y.toFixed(1)}" x2="${O4.x.toFixed(1)}" y2="${O4.y.toFixed(1)}" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4" opacity="0.65"/>`;

    if (pose.valid) {
      const B = mathToImg(f, pose.B);
      const P = mathToImg(f, pose.P);
      const linkColor = pose.nearToggle ? '#f59e0b' : '#2dd4bf';
      html += `<line x1="${O2.x.toFixed(1)}" y1="${O2.y.toFixed(1)}" x2="${A.x.toFixed(1)}" y2="${A.y.toFixed(1)}" stroke="${linkColor}" stroke-width="5.5" stroke-linecap="round" filter="url(#glowTeal)"/>`;
      html += `<line x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}" stroke="${linkColor}" stroke-width="4.5" stroke-linecap="round"/>`;
      html += `<line x1="${B.x.toFixed(1)}" y1="${B.y.toFixed(1)}" x2="${O4.x.toFixed(1)}" y2="${O4.y.toFixed(1)}" stroke="${linkColor}" stroke-width="5.5" stroke-linecap="round"/>`;
      html += `<circle cx="${P.x.toFixed(1)}" cy="${P.y.toFixed(1)}" r="5" fill="#f59e0b" stroke="#0b0e12" stroke-width="1.5"/>`;

      if (state.showLengths) {
        html += linkLabel(O2, A, `a=${state.params.a.toFixed(2)}`);
        html += linkLabel(A, B, `b=${state.params.b.toFixed(2)}`);
        html += linkLabel(B, O4, `c=${state.params.c.toFixed(2)}`);
        html += linkLabel(O2, O4, `d=${state.params.d.toFixed(2)} ${state.unit}`, 18);
      }

      html += jointGlyph(O2, 'O₂', true);
      html += jointGlyph(O4, 'O₄', true);
      html += jointGlyph(A, 'A', false);
      html += jointGlyph(B, 'B', false);
    } else {
      html += `<line x1="${O2.x.toFixed(1)}" y1="${O2.y.toFixed(1)}" x2="${A.x.toFixed(1)}" y2="${A.y.toFixed(1)}" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>`;
      html += `<line x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${O4.x.toFixed(1)}" y2="${O4.y.toFixed(1)}" stroke="#ef4444" stroke-width="2" stroke-dasharray="5 5"/>`;
      html += `<circle cx="${A.x.toFixed(1)}" cy="${A.y.toFixed(1)}" r="${(state.params.b * f.pxPerUnit).toFixed(1)}" fill="none" stroke="rgba(239,68,68,0.45)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
      html += `<circle cx="${O4.x.toFixed(1)}" cy="${O4.y.toFixed(1)}" r="${(state.params.c * f.pxPerUnit).toFixed(1)}" fill="none" stroke="rgba(239,68,68,0.45)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
      if (autopsy?.closureGap > 0) {
        html += linkLabel(A, O4, `GAP: ${autopsy.closureGap.toFixed(2)} ${state.unit}`, -12);
      }
      html += jointGlyph(O2, 'O₂', true);
      html += jointGlyph(O4, 'O₄', true);
      html += jointGlyph(A, 'A (BLOCKED)', false, '#ef4444');
    }
  } else if (state.type === 'slider_crank' && f) {
    const O = mathToImg(f, { x: 0, y: 0 });
    const A = mathToImg(f, pose.A || { x: state.params.r * Math.cos(degToRad(state.thetaDeg)), y: state.params.r * Math.sin(degToRad(state.thetaDeg)) });

    if (pose.valid) {
      const B = mathToImg(f, pose.B);
      const linkColor = pose.nearToggle ? '#f59e0b' : '#2dd4bf';
      const degAxis = -radToDeg(f.angle);
      html += `<g transform="translate(${B.x.toFixed(1)},${B.y.toFixed(1)}) rotate(${degAxis.toFixed(2)})">
        <rect x="-22" y="-15" width="44" height="30" rx="4" fill="rgba(45,212,191,0.18)" stroke="${linkColor}" stroke-width="2.5"/>
      </g>`;
      html += `<line x1="${O.x.toFixed(1)}" y1="${O.y.toFixed(1)}" x2="${A.x.toFixed(1)}" y2="${A.y.toFixed(1)}" stroke="${linkColor}" stroke-width="5.5" stroke-linecap="round" filter="url(#glowTeal)"/>`;
      html += `<line x1="${A.x.toFixed(1)}" y1="${A.y.toFixed(1)}" x2="${B.x.toFixed(1)}" y2="${B.y.toFixed(1)}" stroke="${linkColor}" stroke-width="4.5" stroke-linecap="round"/>`;
      if (state.showLengths) {
        html += linkLabel(O, A, `r=${state.params.r.toFixed(1)}`);
        html += linkLabel(A, B, `L=${state.params.L.toFixed(1)} ${state.unit}`);
      }
      html += jointGlyph(O, 'O', true);
      html += jointGlyph(A, 'A', false);
      html += jointGlyph(B, 'B', false);
    } else {
      html += `<line x1="${O.x.toFixed(1)}" y1="${O.y.toFixed(1)}" x2="${A.x.toFixed(1)}" y2="${A.y.toFixed(1)}" stroke="#ef4444" stroke-width="5" stroke-linecap="round"/>`;
      html += `<circle cx="${A.x.toFixed(1)}" cy="${A.y.toFixed(1)}" r="${(state.params.L * f.pxPerUnit).toFixed(1)}" fill="none" stroke="rgba(239,68,68,0.5)" stroke-width="1.5" stroke-dasharray="4 4"/>`;
      html += jointGlyph(O, 'O', true);
      html += jointGlyph(A, 'A (BLOCKED)', false, '#ef4444');
    }
  }

  svg.innerHTML = html;
}

function renderChart() {
  const svg = el.chartSvg;
  const W = 820, H = 160;
  const padL = 54, padR = 20, padT = 16, padB = 28;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const isFB = state.type === 'four_bar';
  el.chartTitle.textContent = isFB
    ? 'Transmission Angle μ (°) vs. Input Crank Angle θ₂ (0°–360°)'
    : `Piston Displacement x (${state.unit}) vs. Input Crank Angle θ₂ (0°–360°)`;

  const vals = state.pathSeries
    .map((pt) => (pt ? (isFB ? pt.transmissionAngleDeg : pt.displacement) : null))
    .filter((v) => v !== null && Number.isFinite(v));

  let yMin = isFB ? 0 : (vals.length ? Math.min(...vals) : 0);
  let yMax = isFB ? 180 : (vals.length ? Math.max(...vals) : 10);
  if (Math.abs(yMax - yMin) < 1e-6) { yMin -= 1; yMax += 1; }
  const yPad = isFB ? 0 : (yMax - yMin) * 0.1;
  yMin -= yPad; yMax += yPad;

  el.chartSubtitle.textContent = isFB
    ? (state.reachability?.minTransmissionDeg !== null && state.reachability?.minTransmissionDeg !== undefined
        ? `Range: ${state.reachability.minTransmissionDeg.toFixed(1)}° – ${state.reachability.maxTransmissionDeg.toFixed(1)}°`
        : 'No valid poses')
    : (state.reachability?.stroke !== null && state.reachability?.stroke !== undefined
        ? `Stroke: ${state.reachability.stroke.toFixed(2)} ${state.unit}`
        : 'No valid poses');

  const xOf = (deg) => padL + (deg / 360) * plotW;
  const yOf = (v) => padT + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

  let html = `<rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="#0a0d11" stroke="#263242"/>`;

  if (state.reachability?.blockedIntervals) {
    for (const [sDeg, eDeg] of state.reachability.blockedIntervals) {
      // Wrapped intervals can carry a negative start / >360 end; clip to plot range
      const x1 = xOf(Math.max(0, sDeg));
      const x2 = xOf(Math.min(360, eDeg));
      if (x2 > x1) {
        html += `<rect x="${x1.toFixed(1)}" y="${padT}" width="${Math.max(1, x2 - x1).toFixed(1)}" height="${plotH}" fill="rgba(239,68,68,0.18)"/>`;
      }
    }
  }

  for (let i = 0; i <= 4; i++) {
    const frac = i / 4;
    const y = padT + plotH * (1 - frac);
    const val = yMin + (yMax - yMin) * frac;
    html += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${padL + plotW}" y2="${y.toFixed(1)}" stroke="#1e293b" stroke-width="1"/>`;
    html += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#9ba7b4" font-size="10.5" font-family="monospace">${isFB ? val.toFixed(0) + '°' : val.toFixed(1)}</text>`;
  }

  for (let deg = 0; deg <= 360; deg += 60) {
    const x = xOf(deg);
    html += `<line x1="${x.toFixed(1)}" y1="${padT}" x2="${x.toFixed(1)}" y2="${padT + plotH}" stroke="#1e293b" stroke-width="1"/>`;
    html += `<text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#9ba7b4" font-size="10.5" font-family="monospace">${deg}°</text>`;
  }

  let seg = [];
  const flush = () => {
    if (seg.length > 1) {
      html += `<polyline points="${seg.join(' ')}" fill="none" stroke="#2dd4bf" stroke-width="2.2"/>`;
    }
    seg = [];
  };
  for (const pt of state.pathSeries) {
    const v = pt ? (isFB ? pt.transmissionAngleDeg : pt.displacement) : null;
    if (v === null || !Number.isFinite(v)) { flush(); continue; }
    seg.push(`${xOf(pt.thetaDeg).toFixed(1)},${yOf(v).toFixed(1)}`);
  }
  flush();

  const cx = xOf(state.thetaDeg);
  html += `<line x1="${cx.toFixed(1)}" y1="${padT}" x2="${cx.toFixed(1)}" y2="${padT + plotH}" stroke="#f59e0b" stroke-width="1.8"/>`;
  const pose = currentPose();
  if (pose.valid) {
    const cv = isFB ? pose.transmissionAngleDeg : pose.displacement;
    html += `<circle cx="${cx.toFixed(1)}" cy="${yOf(cv).toFixed(1)}" r="4.5" fill="#f59e0b" stroke="#0b0e12" stroke-width="1.5"/>`;
  }

  svg.innerHTML = html;
}

function renderInspector() {
  const pose = currentPose();
  const reach = state.reachability;
  state.autopsy = computeMechanismAutopsy(
    state.type,
    state.params,
    state.thetaDeg,
    state.branch,
    reach,
    state.unit
  );

  el.thetaSlider.value = String(state.thetaDeg);
  el.thetaReadout.textContent = `${state.thetaDeg.toFixed(1)}°`;
  el.statTheta.textContent = `${state.thetaDeg.toFixed(1)}°`;
  el.btnPlayPause.textContent = state.playing ? 'Pause' : 'Play';

  if (!reach) {
    // Reachability not yet computed (e.g., during initial boot)
    el.reachabilityBox.className = 'diag-box';
    el.reachabilityTitle.textContent = 'Loading...';
    el.reachabilityText.textContent = '';
  } else if (reach.fullRotation && !reach.isChangePoint) {
    el.reachabilityBox.className = 'diag-box ok';
    el.reachabilityTitle.textContent = '✓ Full 360° Rotation Verified';
  } else if (reach.isChangePoint) {
    el.reachabilityBox.className = 'diag-box warn';
    el.reachabilityTitle.textContent = '⚠ Change-Point Degeneracy (s + l ≈ p + q)';
  } else {
    el.reachabilityBox.className = 'diag-box err';
    el.reachabilityTitle.textContent = '✕ Physical Limit / Blocked Interval Detected';
  }
  el.reachabilityText.textContent = reach.diagnostic;

  // Mechanism Autopsy Card
  if (state.autopsy?.needsRepair) {
    el.autopsyBox.style.display = 'block';
    el.autopsyGapText.textContent = state.autopsy.gapLabel;
    el.autopsyRepairText.textContent = state.autopsy.minimumRepair
      ? state.autopsy.minimumRepair.explanation
      : 'Adjust multiple link dimensions to satisfy triangle closure.';
    el.btnApplyMinRepair.disabled = !state.autopsy.minimumRepair;
  } else {
    el.autopsyBox.style.display = 'none';
  }

  if (!pose.valid) {
    el.statusDot.className = 'dot dot-err';
    el.statusLabel.textContent = `BLOCKED AT ${state.thetaDeg.toFixed(1)}°`;
  } else if (pose.nearToggle) {
    el.statusDot.className = 'dot dot-warn';
    el.statusLabel.textContent = `NEAR TOGGLE · ${state.thetaDeg.toFixed(1)}°`;
  } else {
    el.statusDot.className = 'dot dot-ok';
    el.statusLabel.textContent = reach.fullRotation ? 'SOLVED · 360° CONTINUOUS' : 'SOLVED · LIMITED RANGE';
  }

  if (state.type === 'four_bar') {
    el.statSecondaryLabel.textContent = 'Transmission μ';
    el.statTertiaryLabel.textContent = 'Rocker Angle θ₄';
    if (pose.valid) {
      el.statSecondaryVal.textContent = `${pose.transmissionAngleDeg.toFixed(1)}°`;
      el.statTertiaryVal.textContent = `${radToDeg(normalizeAngle(pose.theta4)).toFixed(1)}°`;
      el.statResidual.textContent = `${pose.maxResidual.toExponential(1)}`;
      el.explainPoseText.textContent = pose.nearToggle
        ? `Pose is valid but near a toggle singularity (transmission angle μ = ${pose.transmissionAngleDeg.toFixed(1)}°). Small input torques produce large joint loads.`
        : `Joint B is solved as the ${pose.branch > 0 ? 'open (+1)' : 'crossed (−1)'} intersection of circles centered at A (r = b) and O₄ (r = c).`;
      el.equationBox.textContent =
        `A = (${pose.A.x.toFixed(2)}, ${pose.A.y.toFixed(2)}) ${state.unit}\n` +
        `B = (${pose.B.x.toFixed(2)}, ${pose.B.y.toFixed(2)}) ${state.unit}\n` +
        `Closure: |A−O₂|−a=${pose.residuals.rO2A.toExponential(1)}, |B−A|−b=${pose.residuals.rAB.toExponential(1)}`;
      el.velocityText.textContent = pose.velocitySingular
        ? 'Near velocity singularity (sin(θ₃ − θ₄) ≈ 0): angular velocity ratio is numerically unstable.'
        : `Coupler ω₃/ω₂ = ${pose.omega3Ratio.toFixed(3)} · Rocker ω₄/ω₂ = ${pose.omega4Ratio.toFixed(3)}`;
    } else {
      el.statSecondaryVal.textContent = 'UNREACHABLE';
      el.statTertiaryVal.textContent = '—';
      el.statResidual.textContent = 'BLOCKED';
      el.explainPoseText.textContent = pose.message;
      el.equationBox.textContent = `|A − O₄| = ${pose.distanceAO4?.toFixed(2) ?? '—'} ${state.unit}\nRequired interval: [${Math.abs(state.params.b - state.params.c).toFixed(2)}, ${(state.params.b + state.params.c).toFixed(2)}] ${state.unit}`;
      el.velocityText.textContent = 'Undefined at unreachable pose.';
    }
  } else {
    el.statSecondaryLabel.textContent = `Piston x (${state.unit})`;
    el.statTertiaryLabel.textContent = 'Pressure Angle';
    if (pose.valid) {
      el.statSecondaryVal.textContent = `${pose.displacement.toFixed(2)}`;
      el.statTertiaryVal.textContent = `${pose.pressureAngleDeg.toFixed(1)}°`;
      el.statResidual.textContent = `${pose.maxResidual.toExponential(1)}`;
      el.explainPoseText.textContent = pose.nearToggle
        ? `Valid pose near high pressure angle (${pose.pressureAngleDeg.toFixed(1)}°): lateral force on the slider track is elevated.`
        : `Slider pin B is solved as the ${pose.branch > 0 ? '+x' : '−x'} intersection of the connecting-rod circle (center A, radius L) with track y = ${state.params.offset.toFixed(2)}.`;
      el.equationBox.textContent =
        `A = (${pose.A.x.toFixed(2)}, ${pose.A.y.toFixed(2)}) ${state.unit}\n` +
        `B = (${pose.B.x.toFixed(2)}, ${pose.B.y.toFixed(2)}) ${state.unit}\n` +
        `Closure: |B−A|−L=${pose.residuals.rAB.toExponential(1)}, |y_B−e|=${pose.residuals.rAxis.toExponential(1)}`;
      el.velocityText.textContent = pose.velocitySingular
        ? 'Near velocity singularity (rod perpendicular to track): ds/dθ unstable.'
        : `Piston velocity ratio dx/dθ = ${pose.velocityRatio.toFixed(3)} ${state.unit}/rad`;
    } else {
      el.statSecondaryVal.textContent = 'UNREACHABLE';
      el.statTertiaryVal.textContent = '—';
      el.statResidual.textContent = 'BLOCKED';
      el.explainPoseText.textContent = pose.message;
      el.equationBox.textContent = `Rod L = ${state.params.L.toFixed(2)} ${state.unit} cannot reach y = ${state.params.offset.toFixed(2)} from A_y = ${pose.A?.y.toFixed(2) ?? '—'}`;
      el.velocityText.textContent = 'Undefined at unreachable pose.';
    }
  }
}

function renderAll() {
  renderStage();
  renderInspector();
  renderChart();
}

let lastFrameTime = 0;
function tick(ts) {
  if (!lastFrameTime) lastFrameTime = ts;
  const dt = Math.min(0.05, (ts - lastFrameTime) / 1000);
  lastFrameTime = ts;

  if (state.playing && state.mode === 'simulate' && !state.reducedMotion) {
    const nextDeg = (state.thetaDeg + dt * 55 * state.speed) % 360;
    const nextPose =
      state.type === 'four_bar'
        ? solveFourBarPose(state.params, degToRad(nextDeg), state.branch)
        : solveSliderCrankPose(state.params, degToRad(nextDeg), state.branch);

    if (nextPose.valid) {
      state.thetaDeg = nextDeg;
      renderAll();
    } else {
      state.thetaDeg = nextDeg;
      state.playing = false;
      renderAll();
      showToast('Playback stopped at real kinematic limit.');
    }
  }
  requestAnimationFrame(tick);
}

function updateTracePrompt() {
  const prompts =
    state.traceType === 'four_bar'
      ? [
          'Step 1/4: Tap fixed input pivot O₂',
          'Step 2/4: Tap crank/coupler joint A',
          'Step 3/4: Tap coupler/rocker joint B',
          'Step 4/4: Tap fixed output pivot O₄',
          'All 4 joints placed! Drag any marker to refine, then click Bring to Life.',
        ]
      : [
          'Step 1/5: Tap fixed crank pivot O',
          'Step 2/5: Tap crank pin A',
          'Step 3/5: Tap slider pin B',
          'Step 4/5: Tap first point along slider axis',
          'Step 5/5: Tap second point along slider axis',
          'All 5 points placed! Drag any marker to refine, then click Bring to Life.',
        ];
  const needed = state.traceType === 'four_bar' ? 4 : 5;
  el.tracePrompt.textContent = prompts[Math.min(state.tracePoints.length, needed)];
  el.btnBringToLife.disabled = state.tracePoints.length < needed;
}

function enterTraceMode(resetPoints = true) {
  state.mode = 'trace';
  state.playing = false;
  state.traceType = el.traceTypeSelect.value;
  if (resetPoints) state.tracePoints = [];
  el.traceBanner.classList.add('open');
  updateTracePrompt();
  renderAll();
}

function svgClientToImage(evt) {
  const pt = el.stageSvg.createSVGPoint();
  pt.x = evt.clientX;
  pt.y = evt.clientY;
  const ctm = el.stageSvg.getScreenCTM();
  if (!ctm) return { x: 0, y: 0 };
  const inv = pt.matrixTransform(ctm.inverse());
  return { x: inv.x, y: inv.y };
}

el.stageSvg.addEventListener('pointerdown', (evt) => {
  if (state.mode !== 'trace') return;
  const targetIdx = evt.target?.getAttribute?.('data-trace-idx');
  if (targetIdx !== null && targetIdx !== undefined) {
    state.draggingTraceIdx = parseInt(targetIdx, 10);
    el.stageSvg.setPointerCapture(evt.pointerId);
    return;
  }
  const needed = state.traceType === 'four_bar' ? 4 : 5;
  if (state.tracePoints.length < needed) {
    state.tracePoints.push(svgClientToImage(evt));
    updateTracePrompt();
    renderStage();
  }
});

el.stageSvg.addEventListener('pointermove', (evt) => {
  if (state.mode !== 'trace' || state.draggingTraceIdx < 0) return;
  state.tracePoints[state.draggingTraceIdx] = svgClientToImage(evt);
  renderStage();
});

el.stageSvg.addEventListener('pointerup', () => {
  state.draggingTraceIdx = -1;
});

function bringTraceToLife() {
  const pts = state.tracePoints;
  const calLen = parseFloat(el.calLengthInput.value);
  const unit = calLen > 0 ? el.calUnitSelect.value : 'units';

  if (state.traceType === 'four_bar' && pts.length === 4) {
    const [O2, , , O4] = pts;
    const dPx = Math.hypot(O4.x - O2.x, O4.y - O2.y);
    if (dPx < 4) { showToast('O₂ and O₄ are too close — place distinct pivots.'); return; }
    const realD = calLen > 0 ? calLen : Number((dPx / 70).toFixed(2));
    const frame = buildImageFrame(O2, O4, realD);
    const localPts = pts.map((p) => imgToMath(frame, p));
    const model = fourBarFromPoints(localPts[0], localPts[1], localPts[2], localPts[3]);
    state.type = 'four_bar';
    state.unit = unit;
    state.frame = frame;
    state.params = { a: model.a, b: model.b, c: model.c, d: model.d };
    state.branch = model.branch;
    state.thetaDeg = radToDeg(model.theta0);
  } else if (state.traceType === 'slider_crank' && pts.length === 5) {
    const [O, A, B, S1, S2] = pts;
    const axisLen = Math.hypot(S2.x - S1.x, S2.y - S1.y);
    const rPx = Math.hypot(A.x - O.x, A.y - O.y);
    if (axisLen < 4 || rPx < 4) { showToast('Place distinct crank and slider-axis points.'); return; }
    const realR = calLen > 0 ? calLen : Number((rPx / 70).toFixed(2));
    const axisEnd = { x: O.x + (S2.x - S1.x), y: O.y + (S2.y - S1.y) };
    const frame = buildImageFrame(O, axisEnd, (axisLen / rPx) * realR);
    const lA = imgToMath(frame, A);
    const lB = imgToMath(frame, B);
    const lS1 = imgToMath(frame, S1);
    const r = Math.hypot(lA.x, lA.y);
    const offset = lS1.y;
    const L = Math.hypot(lB.x - lA.x, offset - lA.y);
    state.type = 'slider_crank';
    state.unit = unit;
    state.frame = frame;
    state.params = { r, L, offset };
    state.branch = lB.x >= lA.x ? 1 : -1;
    state.thetaDeg = radToDeg(normalizeAngle(Math.atan2(lA.y, lA.x)));
  } else {
    return;
  }

  state.mode = 'simulate';
  state.isSample = false;
  state.backupParams = null;
  state.playing = !state.reducedMotion;
  el.traceBanner.classList.remove('open');
  el.btnRepairIt.disabled = true;
  recomputeKinematics();
  buildDimensionSliders();
  renderAll();
  showToast('Mechanism brought to life from traced joints!');
}

function applyImportedProjectRaw(rawText) {
  const res = parseAndValidateProjectJson(rawText);
  if (!res.ok) {
    showToast(`Import rejected: ${res.error}`);
    return false;
  }
  const obj = res.project;
  state.mode = 'simulate';
  state.projectName = obj.projectName;
  state.type = obj.type;
  state.unit = obj.unit;
  state.params = { ...obj.params };
  state.branch = obj.branch;
  state.thetaDeg = obj.thetaDeg;
  state.imageWidth = obj.imageWidth;
  state.imageHeight = obj.imageHeight;
  state.frame = obj.frame;
  if (obj.sampleId) {
    const fx = SAMPLES.find((s) => s.id === obj.sampleId);
    state.imageUri = fx ? (fx.imageDataUri || `./public/samples/${fx.image}`) : null;
    state.isSample = Boolean(fx);
    state.sampleId = obj.sampleId;
  } else {
    state.imageUri = null;
    state.isSample = false;
    state.sampleId = null;
  }
  state.backupParams = null;
  el.btnRepairIt.disabled = true;
  el.traceBanner.classList.remove('open');
  recomputeKinematics();
  buildDimensionSliders();
  renderAll();
  showToast(state.imageUri ? `Loaded "${state.projectName}"` : `Loaded "${state.projectName}" (geometry preserved without source photo)`);
  return true;
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 200);
}

// === WIRE UP EVENTS ===
document.getElementById('btnTrySample').addEventListener('click', () => loadSample('pumpjack'));
document.getElementById('btnSamplePumpjack').addEventListener('click', () => loadSample('pumpjack'));
document.getElementById('btnSampleWiper').addEventListener('click', () => loadSample('wiper'));
document.getElementById('btnSamplePiston').addEventListener('click', () => loadSample('piston'));

document.getElementById('btnRetraceMode').addEventListener('click', () => {
  el.traceTypeSelect.value = state.type;
  enterTraceMode(true);
});
el.traceTypeSelect.addEventListener('change', () => enterTraceMode(true));
document.getElementById('btnTraceUndo').addEventListener('click', () => {
  state.tracePoints.pop();
  updateTracePrompt();
  renderStage();
});
document.getElementById('btnTraceClear').addEventListener('click', () => {
  state.tracePoints = [];
  updateTracePrompt();
  renderStage();
});
el.btnBringToLife.addEventListener('click', bringTraceToLife);

document.getElementById('sketchUploadInput').addEventListener('change', (evt) => {
  const file = evt.target.files?.[0];
  if (!file) return;
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    showToast('Unsupported format. Please upload PNG, JPEG, or WebP.');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    showToast('Image exceeds 10 MB limit. Please choose a smaller photo.');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      state.imageUri = reader.result;
      state.imageWidth = img.naturalWidth || 800;
      state.imageHeight = img.naturalHeight || 520;
      state.projectName = file.name.replace(/\.[^.]+$/, '');
      state.zoom = 1; state.panX = 0; state.panY = 0;
      enterTraceMode(true);
      showToast(`Uploaded ${file.name} — tap joints to trace.`);
    };
    img.onerror = () => showToast('Could not decode image file.');
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  evt.target.value = '';
});

el.btnPlayPause.addEventListener('click', () => {
  state.playing = !state.playing;
  if (state.playing && state.reducedMotion) {
    state.reducedMotion = false;
    el.chkReducedMotion.checked = false;
  }
  renderInspector();
});
document.getElementById('btnStepBack').addEventListener('click', () => {
  state.playing = false;
  state.thetaDeg = (state.thetaDeg - 5 + 360) % 360;
  renderAll();
});
document.getElementById('btnStepFwd').addEventListener('click', () => {
  state.playing = false;
  state.thetaDeg = (state.thetaDeg + 5) % 360;
  renderAll();
});
el.thetaSlider.addEventListener('input', () => {
  state.playing = false;
  state.thetaDeg = parseFloat(el.thetaSlider.value);
  renderAll();
});
el.speedSlider.addEventListener('input', () => {
  state.speed = parseFloat(el.speedSlider.value);
  el.speedReadout.textContent = `${state.speed.toFixed(2).replace(/\.00$/, '.0')}×`;
});
el.opacitySlider.addEventListener('input', () => {
  state.sketchOpacity = parseFloat(el.opacitySlider.value) / 100;
  el.opacityReadout.textContent = `${Math.round(state.sketchOpacity * 100)}%`;
  renderStage();
});

document.getElementById('btnZoomIn').addEventListener('click', () => {
  state.zoom = Math.min(3, state.zoom * 1.2);
  el.btnZoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
  renderStage();
});
document.getElementById('btnZoomOut').addEventListener('click', () => {
  state.zoom = Math.max(0.5, state.zoom / 1.2);
  el.btnZoomReset.textContent = `${Math.round(state.zoom * 100)}%`;
  renderStage();
});
el.btnZoomReset.addEventListener('click', () => {
  state.zoom = 1; state.panX = 0; state.panY = 0;
  el.btnZoomReset.textContent = '100%';
  renderStage();
});

el.chkGhostTrail.addEventListener('change', () => { state.showGhostTrail = el.chkGhostTrail.checked; renderStage(); });
el.chkShowLengths.addEventListener('change', () => { state.showLengths = el.chkShowLengths.checked; renderStage(); });
el.chkReducedMotion.checked = state.reducedMotion;
el.chkReducedMotion.addEventListener('change', () => {
  state.reducedMotion = el.chkReducedMotion.checked;
  if (state.reducedMotion) state.playing = false;
  renderInspector();
});
document.getElementById('btnFlipBranch').addEventListener('click', () => {
  state.branch = -state.branch;
  recomputeKinematics();
  renderAll();
  showToast(`Switched to ${state.branch > 0 ? 'open (+1)' : 'crossed (−1)'} assembly branch`);
});
document.getElementById('btnResetPose').addEventListener('click', () => {
  if (state.isSample) loadSample(state.sampleId);
  else { state.thetaDeg = 45; renderAll(); }
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const act = b.dataset.tab === tab;
      b.classList.toggle('active', act);
      b.setAttribute('aria-selected', String(act));
    });
    document.getElementById('paneMotion').classList.toggle('active', tab === 'motion');
    document.getElementById('paneExplain').classList.toggle('active', tab === 'explain');
    document.getElementById('paneExperiment').classList.toggle('active', tab === 'experiment');
  });
});

el.btnBreakIt.addEventListener('click', () => {
  if (!state.backupParams) state.backupParams = { ...state.params };
  if (state.type === 'four_bar') {
    state.params.b = Number(Math.max(0.2, (state.params.d + state.params.a - state.params.c) * 0.72).toFixed(2));
    state.thetaDeg = 180;
  } else {
    state.params.L = Number(Math.max(0.2, (state.params.r + Math.abs(state.params.offset)) * 0.75).toFixed(2));
    state.thetaDeg = 270;
  }
  state.playing = false;
  el.btnRepairIt.disabled = false;
  recomputeKinematics();
  buildDimensionSliders();
  renderAll();
  showToast('Dimension altered — Mechanism Autopsy shows closure gap & nearest valid pose.');
});

el.btnRepairIt.addEventListener('click', () => {
  if (!state.backupParams) return;
  state.params = { ...state.backupParams };
  state.backupParams = null;
  el.btnRepairIt.disabled = true;
  recomputeKinematics();
  buildDimensionSliders();
  state.playing = !state.reducedMotion;
  renderAll();
  showToast('Restored original valid geometry.');
});

el.btnApplyMinRepair.addEventListener('click', () => {
  const rep = state.autopsy?.minimumRepair;
  if (!rep) return;
  if (!state.backupParams) state.backupParams = { ...state.params };
  state.params[rep.paramKey] = rep.repairedVal;
  el.btnRepairIt.disabled = false;
  recomputeKinematics();
  buildDimensionSliders();
  state.playing = !state.reducedMotion;
  renderAll();
  showToast(`Applied minimum repair: ${rep.paramLabel} → ${rep.repairedVal.toFixed(2)} ${state.unit}`);
});

// 30-Second Predict-First Guided Challenge
function runChallenge(predictedFullTurn) {
  loadSample('pumpjack');
  state.backupParams = { ...state.params };
  state.params = { a: 2.4, b: 3.1, c: 3.4, d: 5.2 };
  state.thetaDeg = 180;
  state.playing = false;
  el.btnRepairIt.disabled = false;
  recomputeKinematics();
  buildDimensionSliders();
  renderAll();
  const actualFull = state.reachability.fullRotation;
  const correct = predictedFullTurn === actualFull;
  el.challengeResult.textContent =
    (correct ? '✓ Correct! ' : '✕ Not quite! ') +
    `With a=2.4, b=3.1, c=3.4, d=5.2 m, d+a = 7.6 m > b+c = 6.5 m — so the crank jams around 180° (gap 1.10 m). Check the Motion tab for the Mechanism Autopsy!`;
}
document.getElementById('btnPredictFull').addEventListener('click', () => runChallenge(true));
document.getElementById('btnPredictJam').addEventListener('click', () => runChallenge(false));

document.getElementById('btnSaveLocal').addEventListener('click', () => {
  try {
    const payload = {
      schema: 'mechaseance.project.v1',
      savedAt: new Date().toISOString(),
      projectName: state.projectName,
      type: state.type,
      unit: state.unit,
      params: state.params,
      branch: state.branch,
      thetaDeg: state.thetaDeg,
      frame: state.frame,
      imageWidth: state.imageWidth,
      imageHeight: state.imageHeight,
      sampleId: state.isSample ? state.sampleId : null,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    showToast('Project saved locally in this browser.');
  } catch {
    showToast('Local storage unavailable — use Export JSON instead.');
  }
});

document.getElementById('btnLoadLocal').addEventListener('click', () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) { showToast('No locally saved project found.'); return; }
    applyImportedProjectRaw(raw);
  } catch {
    showToast('Could not read saved project from browser storage.');
  }
});

document.getElementById('btnExportJson').addEventListener('click', () => {
  const payload = {
    schema: 'mechaseance.project.v1',
    exportedAt: new Date().toISOString(),
    projectName: state.projectName,
    type: state.type,
    unit: state.unit,
    params: state.params,
    branch: state.branch,
    thetaDeg: state.thetaDeg,
    frame: state.frame,
    imageWidth: state.imageWidth,
    imageHeight: state.imageHeight,
    sampleId: state.isSample ? state.sampleId : null,
    reachability: state.reachability,
  };
  triggerDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `mechaseance-${state.type}.json`);
  showToast('Exported project JSON.');
});

document.getElementById('importJsonInput').addEventListener('change', (evt) => {
  const file = evt.target.files?.[0];
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) {
    showToast('Import rejected: file exceeds 2 MB limit.');
    evt.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => applyImportedProjectRaw(String(reader.result || ''));
  reader.readAsText(file);
  evt.target.value = '';
});

document.getElementById('btnExportCsv').addEventListener('click', () => {
  let rows;
  if (state.type === 'four_bar') {
    rows = [`theta_deg,coupler_x_${state.unit},coupler_y_${state.unit},jointB_x_${state.unit},jointB_y_${state.unit},transmission_angle_deg`];
    for (const pt of state.pathSeries) {
      if (pt) rows.push(`${pt.thetaDeg.toFixed(1)},${pt.x.toFixed(6)},${pt.y.toFixed(6)},${pt.bx.toFixed(6)},${pt.by.toFixed(6)},${pt.transmissionAngleDeg.toFixed(3)}`);
    }
  } else {
    rows = [`theta_deg,piston_displacement_${state.unit},pressure_angle_deg,velocity_ratio`];
    for (const pt of state.pathSeries) {
      rows.push(`${pt.thetaDeg.toFixed(1)},${pt.displacement !== null ? pt.displacement.toFixed(6) : ''},${pt.pressureAngleDeg !== null ? pt.pressureAngleDeg.toFixed(3) : ''},${pt.velocityRatio !== null ? pt.velocityRatio.toFixed(6) : ''}`);
    }
  }
  triggerDownload(new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }), `mechaseance-${state.type}-series.csv`);
  showToast(`Exported ${rows.length - 1} data rows to CSV.`);
});

document.getElementById('btnExportSvg').addEventListener('click', () => {
  const svgStr = new XMLSerializer().serializeToString(el.stageSvg);
  triggerDownload(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `mechaseance-${state.type}.svg`);
  showToast('Exported SVG snapshot.');
});

document.getElementById('btnExportPng').addEventListener('click', () => {
  const svgStr = new XMLSerializer().serializeToString(el.stageSvg);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = state.imageWidth || 800;
    canvas.height = state.imageHeight || 520;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (blob) { triggerDownload(blob, `mechaseance-${state.type}.png`); showToast('Exported PNG snapshot.'); }
    }, 'image/png');
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
});

document.addEventListener('keydown', (evt) => {
  if (evt.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(evt.target.tagName)) return;
  if (evt.code === 'Space') {
    evt.preventDefault();
    state.playing = !state.playing;
    renderInspector();
  } else if (evt.code === 'ArrowRight') {
    evt.preventDefault();
    state.playing = false;
    state.thetaDeg = (state.thetaDeg + 5) % 360;
    renderAll();
  } else if (evt.code === 'ArrowLeft') {
    evt.preventDefault();
    state.playing = false;
    state.thetaDeg = (state.thetaDeg - 5 + 360) % 360;
    renderAll();
  }
});

// Expose module reference for integration verification
window.__MECHASEANCE_ENGINE__ = { solveFourBarPose, solveSliderCrankPose, computeMechanismAutopsy };

async function boot() {
  if (Array.isArray(window.__MECHASEANCE_BUNDLED_SAMPLES__)) {
    SAMPLES = window.__MECHASEANCE_BUNDLED_SAMPLES__;
  } else {
    const resp = await fetch('./public/samples/fixtures.json');
    SAMPLES = await resp.json();
  }
  loadSample('pumpjack');
  requestAnimationFrame(tick);
}

boot();
