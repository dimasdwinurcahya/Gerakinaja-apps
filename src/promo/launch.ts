/**
 * 30 s SaaS launch film: problem → solution, cut to the soundtrack in ./audio.ts.
 *
 *  0.0  Full dashboard (the loop's dashboard shot) glitches away
 *  0.5  Problem: scattered, lifeless screenshots → a rigid grid of static JPGs
 *  4.6  Clunky editors: a cluttered timeline drowning in error dialogs
 *  6.2  Hours of keyframes: diamonds multiply while the clock races, for a 3 s result
 *  9.6  "There has to be a better way" — a riser pulls everything into a point of light
 * 12.0  Drop: Gerakinaja reveal
 * 14.2  Template carousel → images fly into the real engine stage
 * 17.0  The stage morphs through every format, one click each
 * 19.6  In-browser export races to done
 * 24.4  End card
 * 28.6  Pull back out to the full dashboard — the last frame is the first
 */
import { aspectRatio, type Aspect, type Project } from '@/types/project';
import { createProject } from '@/state/defaults';
import {
  brandMark,
  C,
  clamp01,
  cursor,
  easeIn,
  easeInOut,
  easeOut,
  easeOutBack,
  easeOutQuint,
  fillRR,
  fit,
  FONT_DISPLAY,
  FONT_MONO,
  lerp,
  lerpRect,
  measure,
  noShadow,
  panelSurface,
  type Rect,
  rr,
  seg,
  segmented,
  shadow,
  spinner,
  strokeRR,
  text,
  type TextOpts,
  type G,
  withAlpha,
  wrapBalanced,
} from './kit';
import { renderDashboardShot } from './loop';
import { assetId, SAMPLE_COUNT } from './resources';
import type { SceneCtx } from './scenes';
import { NARRATION } from './timeline';

/* ---------- palette & helpers ---------- */

const RED = '#ff4d5e';
const AMBER = '#ff9f43';
const BLUE = C.accent;
const ALL_ASPECTS: Aspect[] = ['16:9', '4:3', '1:1', '4:5', '3:4', '9:16'];

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Frame {
  W: number;
  H: number;
  cx: number;
  cy: number;
  /** Design px per 1080 short-side px. */
  u: number;
  portrait: boolean;
  base: Aspect;
}

function frameOf(c: SceneCtx): Frame {
  const { W, H } = c.L;
  return {
    W,
    H,
    cx: W / 2,
    cy: H / 2,
    u: Math.min(W, H) / 1080,
    portrait: H > W,
    base: c.L.aspect === '9:16' ? '9:16' : c.L.aspect === '4:3' ? '4:3' : '16:9',
  };
}

function cover(g: G, img: CanvasImageSource, iw: number, ih: number, r: Rect, radius: number) {
  g.save();
  rr(g, r.x, r.y, r.w, r.h, radius);
  g.clip();
  const sc = Math.max(r.w / iw, r.h / ih);
  g.drawImage(img, r.x + (r.w - iw * sc) / 2, r.y + (r.h - ih * sc) / 2, iw * sc, ih * sc);
  g.restore();
}

function fillAll(g: G, F: Frame, color: string | CanvasGradient) {
  g.fillStyle = color;
  g.fillRect(-200, -200, F.W + 400, F.H + 400);
}

function glow(g: G, F: Frame, x: number, y: number, r: number, color: string) {
  const gr = g.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  gr.addColorStop(0, color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  fillAll(g, F, gr);
}

function vignette(g: G, F: Frame, strength: number) {
  const M = Math.max(F.W, F.H);
  const v = g.createRadialGradient(F.cx, F.cy, M * 0.25, F.cx, F.cy, M * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, `rgba(0,0,0,${strength})`);
  fillAll(g, F, v);
}

function scaleAbout(g: G, x: number, y: number, s: number) {
  g.translate(x, y);
  g.scale(s, s);
  g.translate(-x, -y);
}

function project(id: string, tpl: string, aspect: Aspect, filled: (i: number) => boolean): Project {
  const p = createProject('Launch');
  p.id = id;
  p.duration = 10;
  p.templateId = tpl;
  p.aspect = aspect;
  p.background = { type: 'gradient', from: '#1d2c6e', to: '#0a0c18', angle: 160 };
  p.shared.padding = 6;
  p.shared.cornerRadius = 10;
  p.slots = Array.from({ length: 8 }, (_, i) => ({ id: `${id}-slot-${i}`, assetId: filled(i) ? assetId(i % SAMPLE_COUNT) : null }));
  return p;
}

/**
 * Engine time for the launch film's stages: each shot starts a few seconds into the template's
 * 10 s cycle so the cards are mid-motion (not entering or exiting) while on screen.
 */
const stageTime = (T: number, shotStart: number, offset = 1.2) => T - shotStart + offset;

/** Draws the real engine render of `p` (rendered at `full`'s size) into the (possibly morphing) rect `r`. */
function drawStage(c: SceneCtx, p: Project, r: Rect, full: Rect, radius: number, time: number) {
  const { g } = c;
  g.save();
  shadow(g, 70, 30, 'rgba(0,0,0,0.6)');
  fillRR(g, r.x, r.y, r.w, r.h, radius, '#0f1020');
  g.restore();
  const img = c.stage(p, full.w, full.h, time);
  if (img) cover(g, img, full.w, full.h, r, radius);
  strokeRR(g, r.x, r.y, r.w, r.h, radius, 'rgba(255,255,255,0.12)', 1.5);
}

function gallery(c: SceneCtx) {
  const ids = c.res.gallery.flatMap((x) => x.ids);
  return ids.length ? ids : ['showcase-ring'];
}

/* ---------- kinetic captions ---------- */

interface SayOpts {
  size: number;
  maxW: number;
  weight?: number;
  color?: string;
  accent?: string[];
  accentColor?: string;
  stagger?: number;
  lh?: number;
  ls?: number;
}

const bare = (w: string) => w.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Centred caption whose words slam in one by one (scale + fade) and lift out at `t1`. `y` is the block's vertical centre. */
function say(g: G, s: string, x: number, y: number, T: number, t0: number, t1: number, o: SayOpts) {
  if (T < t0 || T > t1) return;
  const f: TextOpts = { size: o.size, weight: o.weight ?? 700, font: FONT_DISPLAY, ls: o.ls ?? -o.size * 0.025 };
  let lines = wrapBalanced(g, s, o.maxW, f);
  while (f.size > 18 && lines.some((l) => measure(g, l, f) > o.maxW)) {
    f.size *= 0.92;
    f.ls = o.ls ?? -f.size * 0.025;
    lines = wrapBalanced(g, s, o.maxW, f);
  }
  const lh = f.size * (o.lh ?? 1.04);
  const top = y - ((lines.length - 1) * lh) / 2;
  const out = easeIn(seg(T, t1 - 0.22, t1));
  const stagger = o.stagger ?? 0.09;
  const sp = measure(g, ' ', f);
  let wi = 0;
  lines.forEach((ln, li) => {
    const words = ln.split(' ');
    const ws = words.map((w) => measure(g, w, f));
    const total = ws.reduce((a, b) => a + b, 0) + sp * (words.length - 1);
    let wx = x - total / 2;
    words.forEach((w, i) => {
      const p = seg(T, t0 + wi * stagger, t0 + wi * stagger + 0.26);
      const a = easeOut(p) * (1 - out);
      if (a > 0.001) {
        const color = o.accent?.includes(bare(w)) ? (o.accentColor ?? BLUE) : (o.color ?? '#ffffff');
        withAlpha(g, a, () => {
          g.save();
          g.translate(wx + ws[i] / 2, top + li * lh - out * f.size * 0.25 + (1 - easeOut(p)) * f.size * 0.12);
          const sc = lerp(1.4, 1, easeOutBack(p, 1.1));
          g.scale(sc, sc);
          text(g, w, 0, 0, { ...f, align: 'center', color });
          g.restore();
        });
      }
      wx += ws[i] + sp;
      wi++;
    });
  });
}

const line = (i: number) => NARRATION[i];

/* ---------- global effects (beats match ./audio.ts) ---------- */

const IMPACTS: [number, number][] = [
  [0.5, 0.6],
  [2.7, 0.45],
  [4.6, 0.55],
  [6.2, 0.6],
  [12.0, 1.2],
  [24.4, 0.7],
];

function shakeAt(T: number): [number, number] {
  let x = 0;
  let y = 0;
  IMPACTS.forEach(([t, a], i) => {
    const d = T - t;
    if (d < 0 || d > 0.9) return;
    const e = a * 22 * Math.exp(-d * 7);
    x += e * Math.sin(d * 58 + i * 1.7);
    y += e * Math.cos(d * 47 + i * 2.3);
  });
  return [x, y];
}

/** [start, peak alpha, length, rgb] */
const FLASHES: [number, number, number, string][] = [
  [0.5, 0.35, 0.25, '255,77,94'],
  [2.7, 0.18, 0.2, '255,255,255'],
  [4.6, 0.2, 0.2, '255,255,255'],
  [6.2, 0.2, 0.2, '255,255,255'],
  [12.0, 1, 0.5, '255,255,255'],
  [24.4, 0.55, 0.4, '255,255,255'],
];

/** [start, end, amount] */
const GLITCHES: [number, number, number][] = [
  [0.42, 0.68, 1],
  [2.7, 2.82, 0.7],
  [4.58, 4.7, 0.8],
  [5.8, 5.98, 0.6],
  [6.18, 6.28, 0.7],
  [11.82, 11.86, 0.5],
];

/** Slice displacement + RGB ghosting on the finished frame (device pixels). */
function glitchPass(g: G, T: number, amount: number) {
  const cv = g.canvas;
  const W = cv.width;
  const H = cv.height;
  const rnd = mulberry32(Math.floor(T * 60) * 7919 + 13);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const n = 4 + Math.floor(rnd() * 7 * amount);
  for (let i = 0; i < n; i++) {
    const y = Math.floor(rnd() * H * 0.95);
    const h = Math.max(2, Math.min(H - y, Math.floor((0.012 + rnd() * 0.07) * H)));
    const dx = Math.round((rnd() - 0.5) * W * 0.09 * amount);
    g.drawImage(cv, 0, y, W, h, dx, y, W, h);
  }
  const dx = Math.round(W * 0.008 * amount * (rnd() < 0.5 ? -1 : 1));
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = 0.3 * amount;
  g.drawImage(cv, dx, 0);
  g.globalAlpha = 1;
  for (let i = 0; i < 3; i++) {
    const y = rnd() * H;
    g.fillStyle = i % 2 ? 'rgba(0,210,255,0.22)' : 'rgba(255,0,80,0.22)';
    g.fillRect(0, y, W, (0.004 + rnd() * 0.02) * H);
  }
  g.restore();
}

let grainTile: HTMLCanvasElement | null = null;
function grain(g: G, F: Frame, T: number, alpha: number) {
  if (!grainTile) {
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 256;
    const tg = grainTile.getContext('2d')!;
    const img = tg.createImageData(256, 256);
    const rnd = mulberry32(99);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.floor(rnd() * 255);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    tg.putImageData(img, 0, 0);
  }
  const pat = g.createPattern(grainTile, 'repeat');
  if (!pat) return;
  const k = Math.floor(T * 24);
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = 'overlay';
  g.translate(-((k * 73) % 256), -((k * 151) % 256));
  g.fillStyle = pat;
  g.fillRect(0, 0, F.W + 512, F.H + 512);
  g.restore();
}

function letterbox(g: G, F: Frame, T: number) {
  const k = easeOut(seg(T, 0.5, 0.9)) * (1 - easeInOut(seg(T, 11.9, 12.2)));
  if (k <= 0) return;
  const h = F.H * 0.055 * k;
  g.fillStyle = '#000';
  g.fillRect(-50, -50, F.W + 100, h + 50);
  g.fillRect(-50, F.H - h, F.W + 100, h + 50);
}

/* ---------- problem act ---------- */

function problemBg(g: G, F: Frame, T: number) {
  fillAll(g, F, '#070708');
  const beat = T >= 1 && T < 9.6 ? Math.exp(-(T - Math.floor(T)) * 5) : 0;
  glow(g, F, F.cx, F.cy * 1.1, Math.max(F.W, F.H) * 0.6, `rgba(255,60,80,${0.07 + beat * 0.06})`);
}

interface Card {
  x: number;
  y: number;
  w: number;
  rot: number;
}

function scatter(F: Frame): Card[] {
  const rnd = mulberry32(5);
  return Array.from({ length: 8 }, () => ({
    x: F.cx + (rnd() - 0.5) * F.W * (F.portrait ? 0.62 : 0.66),
    y: F.H * 0.42 + (rnd() - 0.5) * F.H * (F.portrait ? 0.5 : 0.46),
    w: Math.min(F.W, F.H) * (0.27 + rnd() * 0.08),
    rot: (rnd() - 0.5) * 0.55,
  }));
}

function grid(F: Frame): Card[] {
  const cols = F.portrait ? 2 : 4;
  const rows = F.portrait ? 4 : 2;
  const area: Rect = F.portrait
    ? { x: F.W * 0.08, y: F.H * 0.1, w: F.W * 0.84, h: F.H * 0.56 }
    : { x: F.W * 0.1, y: F.H * 0.11, w: F.W * 0.8, h: F.H * 0.56 };
  const cw = area.w / cols;
  const ch = area.h / rows;
  const w = Math.min(cw * 0.88, (ch * 0.86) / 0.75);
  return Array.from({ length: 8 }, (_, i) => ({
    x: area.x + cw * ((i % cols) + 0.5),
    y: area.y + ch * (Math.floor(i / cols) + 0.5),
    w,
    rot: 0,
  }));
}

function photoCard(c: SceneCtx, i: number, k: Card, alpha: number) {
  const { g } = c;
  const s = c.res.samples[i % c.res.samples.length];
  const w = k.w;
  const h = w * 0.75;
  withAlpha(g, alpha, () => {
    g.save();
    g.translate(k.x, k.y);
    g.rotate(k.rot);
    shadow(g, 30, 14, 'rgba(0,0,0,0.6)');
    fillRR(g, -w / 2, -h / 2, w, h, 6, '#d9d9de');
    noShadow(g);
    const pad = w * 0.035;
    const r: Rect = { x: -w / 2 + pad, y: -h / 2 + pad, w: w - pad * 2, h: h - pad * 2 };
    if (s) cover(g, s.bitmap, s.width, s.height, r, 3);
    // Drain the colour out of the image.
    g.save();
    rr(g, r.x, r.y, r.w, r.h, 3);
    g.clip();
    g.globalCompositeOperation = 'saturation';
    g.fillStyle = 'rgba(128,128,128,0.85)';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(10,10,12,0.42)';
    g.fillRect(r.x, r.y, r.w, r.h);
    g.restore();
    g.restore();
  });
}

function staticMarker(g: G, F: Frame, k: Card, p: number) {
  const h = k.w * 0.75;
  withAlpha(g, clamp01(p), () => {
    const bx = k.x - k.w / 2 + k.w * 0.07;
    const by = k.y - h / 2 + k.w * 0.07;
    fillRR(g, bx, by, 58 * F.u, 26 * F.u, 6 * F.u, 'rgba(0,0,0,0.7)');
    text(g, 'JPG', bx + 29 * F.u, by + 13.5 * F.u, { size: 14 * F.u, weight: 700, font: FONT_MONO, color: '#c8c8cf', align: 'center' });
    // A play button that has been struck out.
    const r = k.w * 0.11 * p;
    g.save();
    g.translate(k.x, k.y);
    g.beginPath();
    g.arc(0, 0, Math.max(0.01, r), 0, Math.PI * 2);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.3, -r * 0.42);
    g.lineTo(r * 0.45, 0);
    g.lineTo(-r * 0.3, r * 0.42);
    g.closePath();
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.7, r * 0.7);
    g.lineTo(r * 0.7, -r * 0.7);
    g.strokeStyle = RED;
    g.lineWidth = r * 0.16;
    g.lineCap = 'round';
    g.stroke();
    g.restore();
  });
}

function cardsScene(c: SceneCtx, F: Frame, T: number) {
  const a = scatter(F);
  const b = grid(F);
  const snap = easeOutQuint(seg(T, 2.7, 2.98));
  for (let i = 0; i < 8; i++) {
    const appear = seg(T, 0.6 + i * 0.12, 0.6 + i * 0.12 + 0.22);
    if (appear <= 0) continue;
    const drop = 1 - easeOut(appear);
    const k: Card = {
      x: lerp(a[i].x, b[i].x, snap),
      y: lerp(a[i].y - drop * 30 * F.u, b[i].y, snap),
      w: lerp(a[i].w * (1 + drop * 0.25), b[i].w, snap),
      rot: lerp(a[i].rot * (1 + drop), 0, snap),
    };
    photoCard(c, i, k, appear);
    const mark = easeOutBack(seg(T, 3.1 + i * 0.12, 3.3 + i * 0.12));
    if (mark > 0) staticMarker(c.g, F, k, mark);
  }
}

function warnIcon(g: G, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x, y - s * 0.5);
  g.lineTo(x + s * 0.55, y + s * 0.45);
  g.lineTo(x - s * 0.55, y + s * 0.45);
  g.closePath();
  g.fillStyle = AMBER;
  g.fill();
  text(g, '!', x, y + s * 0.12, { size: s * 0.62, weight: 800, color: '#1a1206', align: 'center' });
}

function trafficLights(g: G, x: number, y: number, r: number, gap: number) {
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    g.beginPath();
    g.arc(x + i * gap, y, r, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  });
}

const DIALOGS: [number, string, string, number, number][] = [
  [5.0, 'Render failed', 'Error 0x80070057: codec mismatch', -0.18, -0.12],
  [5.45, 'Plugin missing', 'MotionPro 3 is required to open this project', 0.14, 0.02],
  [5.8, 'Out of memory', 'Close other applications and try again', -0.04, 0.16],
];

function editorScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const t = T - 4.6;
  const u = F.u;
  const r: Rect = F.portrait
    ? { x: F.W * 0.05, y: F.H * 0.12, w: F.W * 0.9, h: F.H * 0.5 }
    : { x: F.W * 0.11, y: F.H * 0.08, w: F.W * 0.78, h: F.H * 0.6 };
  g.save();
  g.translate(T > 5 ? Math.sin(T * 90) * 2 * u : 0, 0);
  scaleAbout(g, F.cx, r.y + r.h / 2, lerp(0.94, 1, easeOutQuint(seg(t, 0, 0.3))));
  shadow(g, 60, 26, 'rgba(0,0,0,0.7)');
  fillRR(g, r.x, r.y, r.w, r.h, 10 * u, '#1b1b1f');
  noShadow(g);
  g.save();
  rr(g, r.x, r.y, r.w, r.h, 10 * u);
  g.clip();
  // Title bar + overloaded toolbar.
  g.fillStyle = '#26262b';
  g.fillRect(r.x, r.y, r.w, 34 * u);
  trafficLights(g, r.x + 18 * u, r.y + 17 * u, 5 * u, 18 * u);
  text(g, 'promo_final_v7_REAL_final.prproj', r.x + r.w / 2, r.y + 17 * u, { size: 13 * u, color: '#8c8c95', align: 'center', font: FONT_MONO });
  const rnd = mulberry32(3);
  for (let x = r.x + 10 * u; x < r.x + r.w - 20 * u; x += 24 * u) {
    fillRR(g, x, r.y + 42 * u, 18 * u, 18 * u, 3 * u, `rgba(255,255,255,${0.06 + rnd() * 0.08})`);
  }
  // Viewer + side panels
  const top = r.y + 68 * u;
  const vh = r.h * 0.42;
  const vw = Math.min(vh * (16 / 9), r.w * 0.6);
  const vx = r.x + (r.w - vw) / 2;
  g.fillStyle = '#0b0b0d';
  g.fillRect(vx, top, vw, vh);
  text(g, 'MEDIA OFFLINE', vx + vw / 2, top + vh / 2, { size: 22 * u, weight: 700, color: RED, align: 'center', font: FONT_MONO });
  g.fillStyle = '#202024';
  g.fillRect(r.x + 8 * u, top, vx - r.x - 16 * u, vh);
  g.fillRect(vx + vw + 8 * u, top, r.x + r.w - vx - vw - 16 * u, vh);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let i = 0; i < 9; i++) {
    g.fillRect(r.x + 16 * u, top + 12 * u + i * 22 * u, (vx - r.x - 40 * u) * (0.4 + rnd() * 0.6), 10 * u);
    g.fillRect(vx + vw + 16 * u, top + 12 * u + i * 22 * u, (r.x + r.w - vx - vw - 40 * u) * (0.4 + rnd() * 0.6), 10 * u);
  }
  // Timeline tracks scroll past too fast to follow.
  const tl = top + vh + 14 * u;
  const tracks = 11;
  const th = (r.y + r.h - tl - 10 * u) / tracks;
  const cols = ['#5b7cfa', '#b55df2', '#3fbf8f', '#e0a14a', '#d9586f', '#4ab0d9'];
  for (let k = 0; k < tracks; k++) {
    const tr = mulberry32(k * 31 + 7);
    let x = r.x + 8 * u - ((t * 900 * u * (0.6 + (k % 3) * 0.3)) % (300 * u));
    while (x < r.x + r.w) {
      const w = (40 + tr() * 180) * u;
      fillRR(g, x, tl + k * th + 2 * u, w - 3 * u, th - 4 * u, 3 * u, cols[Math.floor(tr() * cols.length)] + 'aa');
      x += w;
    }
  }
  const ph = r.x + r.w * (0.35 + Math.sin(T * 13) * 0.08 + Math.sin(T * 31) * 0.03);
  g.fillStyle = RED;
  g.fillRect(ph - u, tl - 6 * u, 2 * u, r.y + r.h - tl);
  g.restore();
  g.restore();

  // Error dialogs pile up.
  for (const [at, title, body, ox, oy] of DIALOGS) {
    const p = seg(T, at, at + 0.22);
    if (p <= 0) continue;
    const dw = Math.min(r.w * 0.8, 560 * u);
    const dh = 150 * u;
    const dx = F.cx + ox * r.w - dw / 2;
    const dy = r.y + r.h * (0.42 + oy) - dh / 2;
    withAlpha(g, clamp01(p * 2), () => {
      g.save();
      scaleAbout(g, dx + dw / 2, dy + dh / 2, lerp(0.6, 1, easeOutBack(p, 2)));
      shadow(g, 50, 20, 'rgba(0,0,0,0.75)');
      fillRR(g, dx, dy, dw, dh, 10 * u, '#2a2a30');
      noShadow(g);
      strokeRR(g, dx, dy, dw, dh, 10 * u, 'rgba(255,255,255,0.12)', 1);
      warnIcon(g, dx + 40 * u, dy + 50 * u, 34 * u);
      text(g, title, dx + 74 * u, dy + 42 * u, { size: 22 * u, weight: 600, color: '#f0f0f2' });
      text(g, body, dx + 74 * u, dy + 72 * u, { size: 15 * u, color: '#a0a0a8' });
      fillRR(g, dx + dw - 104 * u, dy + dh - 50 * u, 84 * u, 32 * u, 6 * u, '#3a3a42');
      text(g, 'OK', dx + dw - 62 * u, dy + dh - 34 * u, { size: 14 * u, weight: 600, color: '#dddddd', align: 'center' });
      g.restore();
    });
  }
}

const fmtClock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const x = Math.floor(s % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
};

function keyframeScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  const t = T - 6.2;
  const enter = easeOutQuint(seg(t, 0, 0.3));

  // Clock + racing timer
  const secs = 24137 * easeIn(seg(T, 6.3, 9.3));
  const ty = F.H * 0.17;
  const timerSize = (F.portrait ? 92 : 104) * u;
  const tf: TextOpts = { size: timerSize, weight: 500, font: FONT_MONO, color: '#ffffff' };
  const tw = measure(g, '00:00:00', tf);
  const clockR = timerSize * 0.48;
  const x0 = F.cx - (clockR * 2 + 28 * u + tw) / 2;
  withAlpha(g, enter, () => {
    g.beginPath();
    g.arc(x0 + clockR, ty, clockR, 0, Math.PI * 2);
    g.strokeStyle = AMBER;
    g.lineWidth = 5 * u;
    g.stroke();
    const hand = (ang: number, len: number, w: number) => {
      g.beginPath();
      g.moveTo(x0 + clockR, ty);
      g.lineTo(x0 + clockR + Math.sin(ang) * len, ty - Math.cos(ang) * len);
      g.lineWidth = w;
      g.lineCap = 'round';
      g.stroke();
    };
    hand((secs / 3600) * Math.PI * 2, clockR * 0.75, 5 * u);
    hand((secs / 43200) * Math.PI * 2, clockR * 0.5, 7 * u);
    text(g, fmtClock(secs), x0 + clockR * 2 + 28 * u, ty + 4 * u, tf);
    text(g, 'TIME SPENT ANIMATING', F.cx, ty + timerSize * 0.78, { size: 16 * u, weight: 600, color: AMBER, align: 'center', ls: 4 * u });
  });

  // Keyframes multiply.
  const area: Rect = F.portrait
    ? { x: F.W * 0.06, y: F.H * 0.29, w: F.W * 0.88, h: F.H * 0.36 }
    : { x: F.W * 0.08, y: F.H * 0.33, w: F.W * 0.84, h: F.H * 0.36 };
  const rows = F.portrait ? 12 : 9;
  const rh = area.h / rows;
  withAlpha(g, enter * (1 - 0.55 * seg(T, 7.9, 8.2)), () => {
    for (let k = 0; k < rows; k++) {
      g.fillStyle = k % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(255,255,255,0.05)';
      g.fillRect(area.x, area.y + k * rh, area.w, rh - 2 * u);
    }
    const count = Math.min(900, Math.floor(6 * Math.pow(2, t * 2.4)));
    const rnd = mulberry32(17);
    const d = rh * 0.28;
    g.beginPath();
    for (let i = 0; i < count; i++) {
      const x = area.x + d + rnd() * (area.w - d * 2);
      const y = area.y + (Math.floor(rnd() * rows) + 0.5) * rh;
      g.moveTo(x, y - d);
      g.lineTo(x + d, y);
      g.lineTo(x, y + d);
      g.lineTo(x - d, y);
      g.closePath();
    }
    g.fillStyle = AMBER;
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(area.x + area.w * ((t * 0.9) % 1) - 1.5 * u, area.y - 10 * u, 3 * u, area.h + 20 * u);
  });

  // …for a three-second result.
  const res = easeOutBack(seg(T, 7.95, 8.3));
  if (res > 0) {
    const pw = 300 * u;
    const phh = 64 * u;
    const px = F.cx - pw / 2;
    const py = area.y + area.h / 2 - phh / 2;
    withAlpha(g, clamp01(res), () => {
      g.save();
      scaleAbout(g, F.cx, py + phh / 2, lerp(0.5, 1, res));
      shadow(g, 40, 16, 'rgba(0,0,0,0.7)');
      fillRR(g, px, py, pw, phh, phh / 2, '#1d1d22');
      noShadow(g);
      strokeRR(g, px, py, pw, phh, phh / 2, 'rgba(255,255,255,0.15)', 1.5);
      text(g, 'RESULT', px + 30 * u, py + phh / 2, { size: 15 * u, weight: 700, color: '#8c8c95', ls: 3 * u });
      const bx = px + 110 * u;
      const bw = 110 * u;
      fillRR(g, bx, py + phh / 2 - 3 * u, bw, 6 * u, 3 * u, '#2e2e33');
      fillRR(g, bx, py + phh / 2 - 3 * u, bw * ((T * 0.8) % 1), 6 * u, 3 * u, '#ffffff');
      text(g, '0:03', px + pw - 26 * u, py + phh / 2, { size: 18 * u, weight: 500, font: FONT_MONO, color: '#ffffff', align: 'right' });
      g.restore();
    });
  }
}

function turnScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  fillAll(g, F, '#000000');
  // Light streams converge on the centre with the riser.
  const k = seg(T, 9.9, 11.85);
  if (k > 0 && T < 11.85) {
    const rnd = mulberry32(42);
    const M = Math.max(F.W, F.H) * 0.75;
    g.save();
    g.lineCap = 'round';
    for (let i = 0; i < 140; i++) {
      const ang = rnd() * Math.PI * 2;
      const off = rnd();
      const speed = 0.6 + rnd() * 0.8;
      const f = (off + (T - 9.9) * speed * (0.5 + k * 1.6)) % 1;
      const d = M * (1 - easeIn(f));
      const len = (20 + 260 * k) * u * (1 - f * 0.5);
      g.strokeStyle = `rgba(${i % 4 ? '120,160,255' : '255,255,255'},${(0.15 + 0.6 * k) * Math.min(1, f * 4)})`;
      g.lineWidth = (1 + 2.5 * k) * u;
      g.beginPath();
      g.moveTo(F.cx + Math.cos(ang) * d, F.cy + Math.sin(ang) * d);
      g.lineTo(F.cx + Math.cos(ang) * (d + len), F.cy + Math.sin(ang) * (d + len));
      g.stroke();
    }
    g.restore();
    glow(g, F, F.cx, F.cy, (40 + 380 * easeIn(k)) * u, `rgba(120,160,255,${0.15 + 0.7 * k})`);
    glow(g, F, F.cx, F.cy, (10 + 90 * easeIn(k)) * u, `rgba(255,255,255,${0.5 * k})`);
  }
  if (c.L.showText) {
    say(g, line(4).text, F.cx, F.portrait ? F.H * 0.42 : F.cy, T, line(4).start + 0.05, 11.75, {
      size: (F.portrait ? 92 : 100) * u,
      maxW: F.W * 0.8,
      weight: 600,
      ls: lerp(0, 8, seg(T, 9.6, 11.8)) * u,
      stagger: 0.12,
      accent: ['better'],
    });
  }
  // Iris closes into silence.
  const iris = easeIn(seg(T, 11.55, 11.85));
  if (iris > 0) {
    g.beginPath();
    g.rect(-200, -200, F.W + 400, F.H + 400);
    g.arc(F.cx, F.cy, Math.max(0.01, (Math.hypot(F.W, F.H) / 2) * (1 - iris)), 0, Math.PI * 2, true);
    g.fillStyle = '#000';
    g.fill('evenodd');
  }
  if (T >= 11.85) fillAll(g, F, '#000');
}

function problemAct(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  if (T >= 9.6) {
    turnScene(c, F, T);
    // The keyframe scene fades out over the black.
    const out = 1 - easeInOut(seg(T, 9.6, 9.95));
    if (out > 0) {
      withAlpha(g, out, () => {
        problemBg(g, F, T);
        keyframeScene(c, F, T);
      });
    }
    return;
  }
  problemBg(g, F, T);
  g.save();
  scaleAbout(g, F.cx, F.cy, 1 + 0.05 * seg(T, 0.5, 4.6));
  if (T < 4.6) cardsScene(c, F, T);
  else if (T < 6.2) editorScene(c, F, T);
  else keyframeScene(c, F, T);
  g.restore();

  if (!c.L.showText) return;
  const capY = F.portrait ? F.H * 0.8 : F.H * 0.84;
  const maxW = F.W * (F.portrait ? 0.86 : 0.8);
  const big = (F.portrait ? 120 : 132) * u;
  if (T < 2.7) {
    say(g, line(0).text, F.cx, capY, T, line(0).start, 2.68, { size: (F.portrait ? 96 : 104) * u, maxW, accent: ['better'], accentColor: RED });
  } else if (T < 4.6) {
    say(g, line(1).text, F.cx, capY, T, 2.72, 4.58, { size: big, maxW, accent: ['static'], accentColor: RED, stagger: 0.32 });
  } else if (T < 6.2) {
    say(g, line(2).text, F.cx, capY, T, 4.62, 6.18, { size: big, maxW, accent: ['clunky'], accentColor: RED, stagger: 0.3 });
  } else {
    // Two blocks, each kept to a single line so the second can sit directly under the first.
    const first = 'Hours of keyframes,';
    const second = 'for seconds of motion.';
    let s = (F.portrait ? 82 : 86) * u;
    const fo: TextOpts = { size: s, weight: 700, font: FONT_DISPLAY, ls: -s * 0.025 };
    const widest = Math.max(measure(g, first, fo), measure(g, second, fo));
    if (widest > maxW) s *= maxW / widest;
    const y1 = capY - s * 0.6;
    say(g, first, F.cx, y1, T, 6.24, 9.5, { size: s, maxW: maxW * 1.02, accent: ['hours'], accentColor: AMBER, stagger: 0.12 });
    say(g, second, F.cx, y1 + s * 1.15, T, 7.9, 9.5, { size: s, maxW: maxW * 1.02, accent: ['seconds'], accentColor: AMBER, stagger: 0.12 });
  }
}

/* ---------- solution act ---------- */

function solutionBg(g: G, F: Frame, T: number) {
  fillAll(g, F, '#05060c');
  const M = Math.max(F.W, F.H);
  glow(g, F, F.cx + Math.sin(T * 0.6) * F.W * 0.08, F.cy * 0.9, M * 0.7, 'rgba(47,107,255,0.26)');
  glow(g, F, F.W * 0.12 + Math.cos(T * 0.4) * F.W * 0.05, F.H * 0.1, M * 0.5, 'rgba(139,92,246,0.14)');
  const step = 34 * F.u;
  const d = 1.6 * F.u;
  g.fillStyle = 'rgba(255,255,255,0.06)';
  for (let y = step / 2; y < F.H; y += step) for (let x = step / 2; x < F.W; x += step) g.fillRect(x, y, d, d);
}

/** Logo + wordmark. Landscape: side by side; portrait: stacked. `reveal` 0..1 drives the letters, `mark` the logo slam. */
function lockup(g: G, F: Frame, cx: number, cy: number, size: number, reveal: number, mark: number) {
  const word = 'Gerakinaja';
  const f: TextOpts = { size, weight: 700, font: FONT_DISPLAY, ls: -size * 0.03 };
  const ww = measure(g, word, f);
  const ms = size * 1.15;
  const stacked = F.portrait;
  const mx = stacked ? cx - ms / 2 : cx - (ms + size * 0.35 + ww) / 2;
  const my = stacked ? cy - ms - size * 0.15 : cy - ms / 2;
  const tx = stacked ? cx - ww / 2 : mx + ms + size * 0.35;
  const ty = stacked ? cy + size * 0.5 : cy;
  if (mark > 0) {
    withAlpha(g, clamp01(mark * 1.5), () => {
      g.save();
      scaleAbout(g, mx + ms / 2, my + ms / 2, lerp(2.4, 1, easeOutBack(mark, 1.3)));
      brandMark(g, mx, my, ms, lerp(2.2, 1, easeOutBack(mark, 1.3)));
      g.restore();
    });
  }
  let x = tx;
  for (let i = 0; i < word.length; i++) {
    const cw = measure(g, word[i], f);
    const p = clamp01(reveal * (word.length + 4) - i);
    if (p > 0) {
      withAlpha(g, easeOut(p), () => {
        text(g, word[i], x + cw / 2, ty + (1 - easeOutBack(p)) * size * 0.4, { ...f, align: 'center', color: '#ffffff' });
      });
    }
    x += cw;
  }
}

function revealScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  const M = Math.max(F.W, F.H);
  const t = T - 12;
  const out = easeIn(seg(T, 13.95, 14.25));
  // Rays
  withAlpha(g, 0.07 * (1 - out), () => {
    g.save();
    g.translate(F.cx, F.cy);
    g.rotate(t * 0.15);
    g.fillStyle = '#9fb8ff';
    for (let i = 0; i < 14; i++) {
      g.rotate((Math.PI * 2) / 14);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(M, -M * 0.06);
      g.lineTo(M, M * 0.06);
      g.closePath();
      g.fill();
    }
    g.restore();
  });
  // Shockwave + speed lines on the drop.
  const sp = seg(T, 12, 12.9);
  if (sp > 0 && sp < 1) {
    g.beginPath();
    g.arc(F.cx, F.cy, easeOut(sp) * M * 0.75, 0, Math.PI * 2);
    g.strokeStyle = `rgba(160,190,255,${0.8 * (1 - sp)})`;
    g.lineWidth = 40 * u * (1 - sp);
    g.stroke();
    const rnd = mulberry32(8);
    g.lineCap = 'round';
    g.strokeStyle = `rgba(255,255,255,${0.5 * (1 - sp)})`;
    g.lineWidth = 2.5 * u;
    for (let i = 0; i < 70; i++) {
      const ang = rnd() * Math.PI * 2;
      const d0 = (0.1 + rnd() * 0.3) * M + easeOut(sp) * M * (0.4 + rnd() * 0.5);
      const len = (80 + rnd() * 220) * u * (1 - sp);
      g.beginPath();
      g.moveTo(F.cx + Math.cos(ang) * d0, F.cy + Math.sin(ang) * d0);
      g.lineTo(F.cx + Math.cos(ang) * (d0 + len), F.cy + Math.sin(ang) * (d0 + len));
      g.stroke();
    }
  }
  g.save();
  scaleAbout(g, F.cx, F.cy, 1 + out * 0.6 + t * 0.015);
  withAlpha(g, 1 - out, () => {
    lockup(g, F, F.cx, F.cy, (F.portrait ? 150 : 168) * u, seg(T, 12.3, 13.0), seg(T, 12.0, 12.5));
    if (c.L.showText) {
      const p = easeOut(seg(T, 12.3, 12.6));
      withAlpha(g, p, () =>
        text(g, 'MEET', F.cx, F.cy - (F.portrait ? 330 : 150) * u - (1 - p) * 20 * u, {
          size: 24 * u,
          weight: 700,
          color: '#8fb0ff',
          align: 'center',
          ls: 10 * u,
        }),
      );
    }
  });
  g.restore();
}

function stageArea(F: Frame): Rect {
  if (F.portrait) return { x: F.W * 0.08, y: F.H * 0.1, w: F.W * 0.84, h: F.H * 0.58 };
  if (F.base === '4:3') return { x: F.W * 0.12, y: F.H * 0.08, w: F.W * 0.76, h: F.H * 0.6 };
  return { x: F.W * 0.18, y: F.H * 0.08, w: F.W * 0.64, h: F.H * 0.62 };
}

function formatSeq(F: Frame): Aspect[] {
  if (F.portrait) return ['9:16', '1:1', '16:9', '4:5', '9:16'];
  if (F.base === '4:3') return ['4:3', '9:16', '1:1', '16:9', '4:3'];
  return ['16:9', '9:16', '1:1', '4:5', '16:9'];
}
const FORMAT_TIMES = [17.5, 18.0, 18.5, 19.0];
const FORMAT_NAMES: Record<Aspect, string> = {
  '16:9': 'YouTube',
  '4:3': 'Slides',
  '1:1': 'Feed',
  '4:5': 'Portrait',
  '3:4': 'Pinterest',
  '9:16': 'Stories',
};

function formatState(F: Frame, T: number) {
  const seq = formatSeq(F);
  const idx = FORMAT_TIMES.filter((x) => T >= x).length;
  const morph = idx === 0 ? 1 : easeOutBack(seg(T, FORMAT_TIMES[idx - 1], FORMAT_TIMES[idx - 1] + 0.32), 1.2);
  return { prev: seq[Math.max(0, idx - 1)], cur: seq[idx], morph, idx };
}

const fillAt = (i: number) => 16.0 + i * 0.1;

/** 14.2–15.9: templates orbit in a 3D ring, slow down, and the front one becomes the stage. */
function carousel(c: SceneCtx, F: Frame, T: number, ids: string[], sel: number, stageR: Rect, area: Rect) {
  const { g } = c;
  const u = F.u;
  const ringIn = easeOut(seg(T, 14.05, 14.4));
  const pick = easeInOut(seg(T, 15.35, 15.9));
  const N = Math.min(ids.length, 12);
  const front = sel % N;
  const spin = Math.PI * 2 * 1.5 * (1 - easeOutQuint(seg(T, 14.05, 15.35)));
  const R = F.portrait ? F.W * 0.38 : F.W * 0.3;
  const tw = (F.portrait ? 330 : 380) * u;
  const cy = area.y + area.h / 2;
  const items = Array.from({ length: N }, (_, i) => {
    const th = ((i - front) / N) * Math.PI * 2 - spin;
    return { i, x: Math.sin(th), z: Math.cos(th) };
  }).sort((a, b) => a.z - b.z);
  for (const it of items) {
    const isFront = it.i === front;
    const depth = (it.z + 1) / 2;
    const w = tw * (0.45 + 0.55 * depth);
    const h = w * 0.75;
    let r: Rect = { x: F.cx + it.x * R - w / 2, y: cy - h / 2 - it.z * 30 * u, w, h };
    let a = ringIn * (0.35 + 0.65 * depth);
    if (isFront) {
      r = lerpRect(r, stageR, pick);
      a = ringIn;
    } else a *= 1 - pick;
    const img = c.res.thumbs.get(ids[it.i]);
    withAlpha(g, a, () => {
      g.save();
      shadow(g, 30, 12, 'rgba(0,0,0,0.6)');
      fillRR(g, r.x, r.y, r.w, r.h, 10 * u, '#1a1a1f');
      g.restore();
      if (isFront && pick > 0) {
        withAlpha(g, pick, () => drawStage(c, project('promo-launch-make', ids[sel], F.base, () => false), r, stageR, 14 * u, stageTime(T, 15.35)));
        if (img) withAlpha(g, 1 - pick, () => cover(g, img, 320, 240, r, 10 * u));
      } else if (img) cover(g, img, 320, 240, r, 10 * u);
      const ring = isFront ? `rgba(47,107,255,${0.4 + 0.6 * seg(T, 14.9, 15.3)})` : 'rgba(255,255,255,0.1)';
      strokeRR(g, r.x, r.y, r.w, r.h, 10 * u, ring, isFront ? 3 * u : 1);
    });
  }
}

/** 15.9–19.7: images fly into the real stage, then it morphs through formats with one click each. */
function stageMontage(c: SceneCtx, F: Frame, T: number, ids: string[], sel: number, area: Rect) {
  const { g } = c;
  const u = F.u;
  const fs = formatState(F, T);
  const seq = formatSeq(F);
  const full = fit(area, aspectRatio(fs.cur));
  const r = lerpRect(fit(area, aspectRatio(fs.prev)), full, fs.morph);
  const exit = easeIn(seg(T, 19.4, 19.7));
  g.save();
  scaleAbout(g, F.cx, area.y + area.h / 2, 1 - exit * 0.15);
  withAlpha(g, 1 - exit, () => {
    drawStage(c, project('promo-launch-make', ids[sel], fs.cur, (i) => T >= fillAt(i)), r, full, 14 * u, stageTime(T, 15.35));

    // Images fly in from both sides.
    for (let i = 0; i < 8; i++) {
      const p = seg(T, fillAt(i) - 0.32, fillAt(i));
      if (p <= 0 || p >= 1) continue;
      const s = c.res.samples[i % c.res.samples.length];
      if (!s) continue;
      const side = i % 2 ? 1 : -1;
      const e = easeIn(p);
      const w = lerp(260, 90, e) * u;
      const h = w * (s.height / s.width);
      const x = lerp(F.cx + side * F.W * 0.62, r.x + r.w / 2, e);
      const y = lerp(F.H * (0.2 + ((i * 37) % 60) / 100), r.y + r.h / 2, e);
      withAlpha(g, 1 - e * 0.6, () => {
        g.save();
        g.translate(x, y);
        g.rotate(side * (1 - e) * 0.4);
        shadow(g, 24, 10, 'rgba(0,0,0,0.5)');
        fillRR(g, -w / 2 - 4 * u, -h / 2 - 4 * u, w + 8 * u, h + 8 * u, 6 * u, '#ffffff');
        noShadow(g);
        cover(g, s.bitmap, s.width, s.height, { x: -w / 2, y: -h / 2, w, h }, 3 * u);
        g.restore();
      });
    }

    // Format badge
    if (T >= 17.3) {
      const at = fs.idx ? FORMAT_TIMES[fs.idx - 1] : 17.3;
      const b = easeOutBack(seg(T, at, at + 0.25), 2);
      const label = `${fs.cur}  ${FORMAT_NAMES[fs.cur]}`;
      const o: TextOpts = { size: 26 * u, weight: 600, font: FONT_MONO, color: '#ffffff' };
      const bw = measure(g, label, o) + 36 * u;
      const bx = r.x + 18 * u;
      const by = r.y + 18 * u;
      withAlpha(g, clamp01(b), () => {
        g.save();
        scaleAbout(g, bx, by, lerp(0.6, 1, b));
        fillRR(g, bx, by, bw, 48 * u, 24 * u, 'rgba(10,12,24,0.78)');
        strokeRR(g, bx, by, bw, 48 * u, 24 * u, 'rgba(255,255,255,0.18)', 1.5);
        text(g, label, bx + 18 * u, by + 25 * u, o);
        g.restore();
      });
    }

    // The app's format control, clicked once per format.
    const ctl = easeOut(seg(T, 16.9, 17.25));
    if (ctl > 0) {
      const k = (F.portrait ? 2.2 : 1.9) * u;
      const cw = 380;
      const ch = 32;
      const idxOf = (a: Aspect) => ALL_ASPECTS.indexOf(a);
      const selF = lerp(idxOf(fs.prev), idxOf(fs.cur), clamp01(fs.morph));
      const targets = seq.slice(1).map((a) => (idxOf(a) + 0.5) * ((cw - 4) / 6) + 2);
      let px = cw * 0.9;
      let press = 0;
      FORMAT_TIMES.forEach((ft, i) => {
        const from = i === 0 ? cw * 0.9 : targets[i - 1];
        if (T >= ft - 0.4) px = lerp(from, targets[i], easeInOut(seg(T, ft - 0.4, ft - 0.08)));
        press = Math.max(press, clamp01(1 - Math.abs(T - ft) / 0.1));
      });
      withAlpha(g, ctl, () => {
        g.save();
        g.translate(F.cx - (cw * k) / 2, area.y + area.h + 26 * u + (1 - ctl) * 20 * u);
        g.scale(k, k);
        segmented(g, 0, 0, cw, ch, ALL_ASPECTS, selF, 11.5);
        cursor(g, px, ch * 0.6, 20, press);
        g.restore();
      });
    }
  });
  g.restore();
}

function makeScene(c: SceneCtx, F: Frame, T: number) {
  const ids = gallery(c);
  const sel = Math.min(2, ids.length - 1);
  const area = stageArea(F);
  if (T < 15.95) carousel(c, F, T, ids, sel, fit(area, aspectRatio(F.base)), area);
  else stageMontage(c, F, T, ids, sel, area);
}

/** 19.6–24.4: a browser window renders the export, then feature chips pop in. */
function browserScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  const ids = gallery(c);
  const enter = easeOutQuint(seg(T, 19.5, 19.95));
  const exit = easeIn(seg(T, 24.05, 24.4));
  const BW = 960;
  const BH = 600;
  const k = F.portrait ? (F.W * 0.9) / BW : Math.min((F.W * 0.62) / BW, (F.H * 0.6) / BH);
  const bx = F.cx - (BW * k) / 2;
  const by = (F.portrait ? F.H * 0.2 : F.H * 0.08) + (1 - enter) * 40 * u;
  g.save();
  scaleAbout(g, F.cx, by + (BH * k) / 2, lerp(1.08, 1, enter) * (1 + exit * 0.5));
  withAlpha(g, enter * (1 - exit), () => {
    g.save();
    g.translate(bx, by);
    g.scale(k, k);
    g.save();
    shadow(g, 80, 30, 'rgba(0,0,0,0.65)');
    fillRR(g, 0, 0, BW, BH, 14, C.panel);
    g.restore();
    g.save();
    rr(g, 0, 0, BW, BH, 14);
    g.clip();
    g.fillStyle = '#1a1a1d';
    g.fillRect(0, 0, BW, 40);
    trafficLights(g, 20, 20, 5.5, 18);
    fillRR(g, BW / 2 - 170, 9, 340, 22, 11, '#0e0e10');
    text(g, 'gerakinaja.app', BW / 2, 20.5, { size: 12, color: C.muted, align: 'center' });
    // App content behind the modal (real engine render).
    const sr = fit({ x: 24, y: 64, w: BW - 48, h: BH - 88 }, 16 / 9);
    const img = c.stage(project('promo-launch-export', ids[Math.min(2, ids.length - 1)], '16:9', () => true), sr.w * k, sr.h * k, stageTime(T, 19.5, 2));
    if (img) cover(g, img, sr.w, sr.h, sr, 10);
    g.fillStyle = 'rgba(0,0,0,0.55)';
    g.fillRect(0, 40, BW, BH - 40);

    // Export modal
    const m = easeOutBack(seg(T, 19.85, 20.15), 1.4);
    const MW = 420;
    const MH = 300;
    const mx = (BW - MW) / 2;
    const my = (BH - MH) / 2 + 18;
    withAlpha(g, clamp01(m), () => {
      g.save();
      scaleAbout(g, BW / 2, my + MH / 2, lerp(0.85, 1, m));
      panelSurface(g, mx, my, MW, MH, 16);
      text(g, 'Export video', mx + 22, my + 30, { size: 15, weight: 600, font: FONT_DISPLAY });
      c.res.icon(g, 'x', mx + MW - 28, my + 30, 16, C.muted);
      const rows: [string, string][] = [
        ['Format', 'MP4 · H.264'],
        ['Resolution', '1920 × 1080'],
        ['Frame rate', '60 fps'],
      ];
      rows.forEach(([a, b], i) => {
        const y = my + 70 + i * 34;
        text(g, a, mx + 22, y, { size: 12.5, color: C.muted });
        text(g, b, mx + MW - 22, y, { size: 12.5, color: C.fg, font: FONT_MONO, align: 'right' });
        g.fillStyle = C.line;
        g.fillRect(mx + 22, y + 17, MW - 44, 1);
      });
      const p = easeInOut(seg(T, 20.1, 21.55));
      const done = T >= 21.6;
      const py = my + 190;
      if (!done) {
        spinner(g, mx + 30, py, 7, T, C.accent);
        text(g, p > 0 ? 'Rendering in your browser…' : 'Ready', mx + 46, py + 0.5, { size: 12.5, weight: 500 });
      } else {
        c.res.icon(g, 'circleCheck', mx + 30, py, 17, C.emerald);
        text(g, 'Done in 4.2 s · gerakinaja.mp4', mx + 46, py + 0.5, { size: 12.5, weight: 500, color: C.emerald });
      }
      text(g, `${Math.round(p * 100)}%`, mx + MW - 22, py + 0.5, { size: 12, font: FONT_MONO, color: C.muted, align: 'right' });
      fillRR(g, mx + 22, py + 18, MW - 44, 6, 3, C.panel3);
      fillRR(g, mx + 22, py + 18, (MW - 44) * p, 6, 3, done ? C.emerald : C.accent);
      text(g, `frame ${Math.round(p * 1800).toLocaleString('en-US')} / 1,800`, mx + 22, py + 42, { size: 11, font: FONT_MONO, color: C.faint });
      const flash = done ? 1 - seg(T, 21.6, 22.0) : 0;
      if (flash > 0) withAlpha(g, flash * 0.35, () => fillRR(g, mx, my, MW, MH, 16, C.emerald));
      g.restore();
    });
    g.restore();
    strokeRR(g, 0, 0, BW, BH, 14, C.lineStrong, 1);
    g.restore();

    // Feature chips below the window
    const chips = ['MP4 & WebM', '60 fps', 'No uploads', 'No installs'];
    const o: TextOpts = { size: (F.portrait ? 30 : 26) * u, weight: 600, color: '#ffffff' };
    const pad = 26 * u;
    const ch = 58 * u;
    const gap = 14 * u;
    const widths = chips.map((s) => measure(g, s, o) + pad * 2);
    const perRow = F.portrait ? 2 : 4;
    const top = by + BH * k + (F.portrait ? 60 : 38) * u;
    for (let row = 0; row * perRow < chips.length; row++) {
      const idx = chips.map((_, i) => i).slice(row * perRow, row * perRow + perRow);
      let x = F.cx - (idx.reduce((a, i) => a + widths[i], 0) + gap * (idx.length - 1)) / 2;
      for (const i of idx) {
        const p = easeOutBack(seg(T, 22.0 + i * 0.15, 22.25 + i * 0.15), 2);
        const y = top + row * (ch + gap);
        const w = widths[i];
        const cx = x;
        withAlpha(g, clamp01(p), () => {
          g.save();
          scaleAbout(g, cx + w / 2, y + ch / 2, lerp(0.5, 1, p));
          fillRR(g, cx, y, w, ch, ch / 2, 'rgba(47,107,255,0.16)');
          strokeRR(g, cx, y, w, ch, ch / 2, 'rgba(120,160,255,0.45)', 1.5);
          text(g, chips[i], cx + w / 2, y + ch / 2 + 1, { ...o, align: 'center' });
          g.restore();
        });
        x += w + gap;
      }
    }
  });
  g.restore();
}

function ctaScene(c: SceneCtx, F: Frame, T: number) {
  const { g } = c;
  const u = F.u;
  const ids = gallery(c);
  const t = T - 24.4;
  // Full-bleed engine render behind the end card.
  g.save();
  scaleAbout(g, F.cx, F.cy, 1.08 - 0.06 * seg(T, 24.4, 28.6));
  const img = c.stage(project('promo-launch-cta', ids[Math.min(4, ids.length - 1)], F.base, () => true), F.W, F.H, stageTime(T, 24.4, 1.5));
  if (img) cover(g, img, F.W, F.H, { x: 0, y: 0, w: F.W, h: F.H }, 0);
  g.restore();
  fillAll(g, F, 'rgba(4,5,12,0.66)');
  glow(g, F, F.cx, F.cy, Math.max(F.W, F.H) * 0.5, 'rgba(47,107,255,0.25)');

  const slam = seg(T, 24.4, 24.75);
  const ly = F.portrait ? F.cy - 120 * u : F.cy - 90 * u;
  g.save();
  scaleAbout(g, F.cx, ly, lerp(1.25, 1, easeOutQuint(slam)) + t * 0.012);
  withAlpha(g, easeOut(slam), () => lockup(g, F, F.cx, ly, (F.portrait ? 132 : 150) * u, 1, 1));
  g.restore();

  const tag = easeOut(seg(T, 25.4, 25.8));
  const tagY = ly + (F.portrait ? 200 : 135) * u;
  withAlpha(g, tag, () =>
    text(g, 'Your images, in motion.', F.cx, tagY + (1 - tag) * 20 * u, {
      size: (F.portrait ? 58 : 54) * u,
      weight: 500,
      font: FONT_DISPLAY,
      color: '#dfe6ff',
      align: 'center',
      ls: -u,
    }),
  );

  const btn = easeOutBack(seg(T, 26.0, 26.35), 1.6);
  if (btn <= 0) return;
  const label = 'Start creating, free';
  const o: TextOpts = { size: 30 * u, weight: 600, color: '#ffffff' };
  const bw = measure(g, label, o) + 80 * u;
  const bh = 76 * u;
  const bx = F.cx - bw / 2;
  const by = tagY + 70 * u;
  withAlpha(g, clamp01(btn), () => {
    g.save();
    scaleAbout(g, F.cx, by + bh / 2, lerp(0.7, 1, btn));
    shadow(g, 40, 14, 'rgba(47,107,255,0.55)');
    fillRR(g, bx, by, bw, bh, bh / 2, BLUE);
    noShadow(g);
    // Shine sweep
    g.save();
    rr(g, bx, by, bw, bh, bh / 2);
    g.clip();
    const sx = bx - bw * 0.3 + (Math.max(0, T - 26.3) % 1.6) * bw * 1.2;
    const sh = g.createLinearGradient(sx - 60 * u, 0, sx + 60 * u, 0);
    sh.addColorStop(0, 'rgba(255,255,255,0)');
    sh.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    sh.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sh;
    g.fillRect(bx, by, bw, bh);
    g.restore();
    text(g, label, F.cx, by + bh / 2 + 1, { ...o, align: 'center' });
    g.restore();
    text(g, 'gerakinaja.app', F.cx, by + bh + 48 * u, { size: 24 * u, font: FONT_MONO, color: 'rgba(223,230,255,0.7)', align: 'center' });
  });
}

function solutionCaptions(c: SceneCtx, F: Frame, T: number) {
  if (!c.L.showText || T < 14.2 || T >= 24.4) return;
  const { g } = c;
  const capY = F.portrait ? F.H * 0.85 : F.H * 0.88;
  const o = { size: (F.portrait ? 76 : 70) * F.u, maxW: F.W * 0.86, stagger: 0.07 };
  if (T < 17) say(g, line(6).text, F.cx, capY, T, line(6).start + 0.05, 16.95, { ...o, accent: ['template', 'images'] });
  else if (T < 19.6) say(g, line(7).text, F.cx, F.portrait ? F.H * 0.88 : capY + 6 * F.u, T, line(7).start + 0.02, 19.5, { ...o, accent: ['every', 'one'] });
  else say(g, line(8).text, F.cx, F.portrait ? F.H * 0.09 : F.H * 0.9, T, line(8).start + 0.3, 24.0, { ...o, size: o.size * 0.9, accent: ['seconds', 'browser'] });
}

/* ---------- entry ---------- */

export function renderLaunch(c: SceneCtx) {
  const { g, T } = c;
  const F = frameOf(c);

  if (T < 0.5) {
    // Open: the loop's first frame, then a punch-in as it glitches away.
    renderDashboardShot(c, easeIn(seg(T, 0.2, 0.5)) * 0.4, 1 - seg(T, 0.1, 0.3));
  } else if (T >= 28.6) {
    // Close: the end card pulls back to reveal the full dashboard (= frame 0).
    renderDashboardShot(c, 1 - easeInOut(seg(T, 28.6, 29.55)), seg(T, 29.35, 29.75));
    const out = 1 - easeInOut(seg(T, 28.6, 29.05));
    if (out > 0) {
      withAlpha(g, out, () => {
        g.save();
        scaleAbout(g, F.cx, F.cy, 1 + (1 - out) * 0.25);
        ctaScene(c, F, T);
        g.restore();
      });
    }
  } else {
    const [sx, sy] = shakeAt(T);
    g.save();
    g.translate(sx * F.u, sy * F.u);
    if (T < 12) {
      problemAct(c, F, T);
      grain(g, F, T, 0.09);
    } else {
      solutionBg(g, F, T);
      if (T < 14.25) revealScene(c, F, T);
      if (T >= 14.05 && T < 19.7) makeScene(c, F, T);
      if (T >= 19.5 && T < 24.4) browserScene(c, F, T);
      if (T >= 24.4) ctaScene(c, F, T);
    }
    g.restore();
    vignette(g, F, T < 12 ? 0.75 : 0.5);
    letterbox(g, F, T);
    solutionCaptions(c, F, T);
  }

  for (const [t, a, d, rgb] of FLASHES) {
    const p = seg(T, t, t + d);
    if (T >= t && p < 1) {
      g.fillStyle = `rgba(${rgb},${a * (1 - easeOut(p))})`;
      g.fillRect(-200, -200, F.W + 400, F.H + 400);
    }
  }
  for (const [a, b, amt] of GLITCHES) if (T >= a && T < b) glitchPass(g, T, amt);
}
