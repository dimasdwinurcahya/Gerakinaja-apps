/**
 * 30 s seamless promo loop. It opens on the animated Gerakinaja logo (0–3 s), which is the dashboard
 * header's own lockup seen through an extreme close-up: the camera pulls back from it to reveal the
 * whole dashboard, recreated inside a browser window. A virtual camera then glides between its
 * regions while a cursor drives the real editor states, and finally pushes back into the logo.
 * Every animated value (camera, cursor, project, panel scroll, engine time) is identical at T = 0
 * and T = LOOP_DURATION, so the last frame flows straight back into the first.
 */
import { ASPECTS, aspectRatio, type Aspect, type Project } from '@/types/project';
import { createProject } from '@/state/defaults';
import { TEMPLATES } from '@/templates/registry';
import {
  brandMark,
  type TextOpts,
  C,
  center,
  clamp01,
  clickRipple,
  cursor,
  diamond,
  easeIn,
  easeInOut,
  easeOut,
  easeOutBack,
  fillRR,
  fit,
  FONT_DISPLAY,
  FONT_MONO,
  inside,
  lerp,
  lerpRect,
  measure,
  noShadow,
  numberRow,
  pillButton,
  type Rect,
  rr,
  sectionLabel,
  seg,
  segmented,
  shadow,
  spinner,
  strokeRR,
  text,
  type G,
  withAlpha,
} from './kit';
import type { Layout } from './layout';
import { assetId, SAMPLE_COUNT } from './resources';
import type { SceneCtx } from './scenes';
import { LOOP_DURATION } from './timeline';

/* ---------- dashboard geometry (app px, window-local) ---------- */

const BAR = 38;
const WIN: Rect = { x: 0, y: 0, w: 1440, h: 900 + BAR };
const HEADER: Rect = { x: 0, y: BAR, w: 1440, h: 56 };
const LEFT: Rect = { x: 0, y: BAR + 56, w: 268, h: WIN.h - BAR - 56 };
const RIGHT: Rect = { x: 1440 - 320, y: BAR + 56, w: 320, h: WIN.h - BAR - 56 };
const MAIN: Rect = { x: LEFT.w, y: BAR + 56, w: RIGHT.x - LEFT.w, h: WIN.h - BAR - 56 - 56 };
const TRANSPORT: Rect = { x: MAIN.x, y: MAIN.y + MAIN.h, w: MAIN.w, h: 56 };
const STAGE_AREA: Rect = { x: MAIN.x + 32, y: MAIN.y + 32, w: MAIN.w - 64, h: MAIN.h - 64 };
const stageRect = (a: Aspect) => fit(STAGE_AREA, aspectRatio(a));

const SLOTS = 8;
const PROJECT_NAME = 'Nexora launch';

/* ---------- story beats (global seconds) ---------- */

const LB = {
  tplClicks: [5.0, 6.2, 7.4, 8.4],
  clear: 9.9,
  drag: [10.55, 11.45] as const,
  drop: 11.6,
  fill0: 11.75,
  fillStep: 0.09,
  scrollDown: [14.0, 14.6] as const,
  scrollUp: [19.0, 19.55] as const,
  radiusUp: [14.9, 15.7] as const,
  swatches: [16.3, 17.0, 17.7],
  radiusDown: [18.1, 18.7] as const,
  formats: [20.0, 21.2, 22.4, 23.4],
  morph: 0.45,
  exportClick: 24.9,
  modalIn: 25.1,
  startClick: 25.45,
  renderDone: 26.65,
  modalOut: 27.2,
};

/** Gallery indexes (first group) picked in order; ends on the template the loop started with. */
const TPL_SEQ = [0, 2, 5, 1, 0];
const FORMAT_SEQ: Aspect[] = ['16:9', '9:16', '1:1', '4:5', '16:9'];
const BGS = [
  { from: '#1e3a8a', to: '#09090b', name: 'Midnight' },
  { from: '#6d28d9', to: '#0c0716', name: 'Violet' },
  { from: '#047857', to: '#03100b', name: 'Emerald' },
];
/** Background index after each swatch click; ends where it started. */
const BG_SEQ = [0, 1, 2, 0];
const RADIUS = { min: 0, max: 25, from: 3, to: 14 };
const SCROLL = 300;

const stepIndex = (T: number, times: readonly number[]) => times.filter((x) => T >= x).length;

function radiusAt(T: number) {
  if (T < LB.radiusDown[0]) return lerp(RADIUS.from, RADIUS.to, easeInOut(seg(T, ...LB.radiusUp)));
  return lerp(RADIUS.to, RADIUS.from, easeInOut(seg(T, ...LB.radiusDown)));
}

function aspectAt(T: number): { prev: Aspect; cur: Aspect; morph: number } {
  const idx = stepIndex(T, LB.formats);
  const morph = idx === 0 ? 1 : easeInOut(seg(T, LB.formats[idx - 1] + 0.04, LB.formats[idx - 1] + 0.04 + LB.morph));
  return { prev: FORMAT_SEQ[Math.max(0, idx - 1)], cur: FORMAT_SEQ[idx], morph };
}

const slotFilled = (i: number, T: number) => T < LB.clear || T >= LB.fill0 + i * LB.fillStep;
const panelScroll = (T: number) => SCROLL * (easeInOut(seg(T, ...LB.scrollDown)) - easeInOut(seg(T, ...LB.scrollUp)));

function galleryIds(c: SceneCtx) {
  return c.res.gallery[0]?.ids ?? [];
}

function templateAt(c: SceneCtx, T: number) {
  const ids = galleryIds(c);
  const idx = TPL_SEQ[stepIndex(T, LB.tplClicks)];
  return ids[Math.min(idx, ids.length - 1)] ?? 'showcase-ring';
}

function loopProject(c: SceneCtx, T: number): Project {
  const p = createProject(PROJECT_NAME);
  p.id = 'promo-loop';
  p.duration = 10;
  p.templateId = templateAt(c, T);
  const bg = BGS[BG_SEQ[stepIndex(T, LB.swatches)]];
  p.background = { type: 'gradient', from: bg.from, to: bg.to, angle: 160 };
  p.shared.padding = 6;
  p.shared.cornerRadius = radiusAt(T);
  p.slots = Array.from({ length: SLOTS }, (_, i) => ({
    id: `promo-loop-slot-${i}`,
    assetId: slotFilled(i, T) ? assetId(i % SAMPLE_COUNT) : null,
  }));
  p.aspect = aspectAt(T).cur;
  return p;
}

/* ---------- panel geometry ---------- */

const GAL = { pad: 16, gapX: 10, cw: 113, th: 85, pitch: 119, top: LEFT.y + 49 + 16 };

function galleryLayout(c: SceneCtx) {
  const items: { id: string; name: string; rect: Rect; group: number; index: number }[] = [];
  const labels: { text: string; y: number }[] = [];
  let y = GAL.top;
  c.res.gallery.forEach((grp, gi) => {
    labels.push({ text: grp.label, y: y + 6 });
    y += 24;
    grp.ids.forEach((id, i) => {
      const name = TEMPLATES.find((d) => d.id === id)?.name ?? id;
      const rect = { x: GAL.pad + (i % 2) * (GAL.cw + GAL.gapX), y: y + Math.floor(i / 2) * GAL.pitch, w: GAL.cw, h: GAL.th };
      items.push({ id, name, rect, group: gi, index: i });
    });
    y += Math.ceil(grp.ids.length / 2) * GAL.pitch + 8;
  });
  return { items, labels };
}

const thumbRect = (i: number): Rect => ({
  x: GAL.pad + (i % 2) * (GAL.cw + GAL.gapX),
  y: GAL.top + 24 + Math.floor(i / 2) * GAL.pitch,
  w: GAL.cw,
  h: GAL.th,
});

/** Right panel, in panel-local coords (y before scrolling). */
const RP = {
  aspectBtn(i: number): Rect {
    const bw = (288 - 8 - 4 * 5) / 6;
    return { x: 16 + 4 + i * (bw + 4), y: 46 + 4, w: bw, h: 56 };
  },
  media: 128,
  slot(i: number): Rect {
    return { x: 16, y: 128 + 92 + i * 60, w: 288, h: 52 };
  },
  buttonsY: 128 + 92 + SLOTS * 60 + 4,
  style: 128 + 92 + SLOTS * 60 + 4 + 32 + 28,
  swatch(i: number): Rect {
    return { x: 16 + i * 64, y: this.style + 140, w: 56, h: 36 };
  },
};

/** Panel-local → window coords at a given scroll. */
const rpw = (x: number, y: number, scroll: number): [number, number] => [RIGHT.x + x, RIGHT.y + y - scroll];

function radiusThumb(value: number, scroll: number): [number, number] {
  const sx = 16 + 28 + 78 + 8;
  const sw = 288 - (28 + 78 + 8) - 8 - 46;
  return rpw(sx + (sw * (value - RADIUS.min)) / (RADIUS.max - RADIUS.min), RP.style + 46 + 10, scroll);
}

const EXPORT_BTN: Rect = { x: WIN.w - 12 - 88, y: BAR + 12, w: 88, h: 32 };
const MODAL: Rect = { x: WIN.w / 2 - 210 + 40, y: BAR + 160, w: 420, h: 332 };
const MODAL_START: Rect = { x: MODAL.x + MODAL.w - 20 - 112, y: MODAL.y + MODAL.h - 48, w: 112, h: 32 };

/* ---------- camera ---------- */

const union = (...rs: Rect[]): Rect => {
  const x0 = Math.min(...rs.map((r) => r.x));
  const y0 = Math.min(...rs.map((r) => r.y));
  const x1 = Math.max(...rs.map((r) => r.x + r.w));
  const y1 = Math.max(...rs.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};
const inflate = (r: Rect, d: number): Rect => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 });

const STAGE16 = stageRect('16:9');
const REGIONS = {
  full: WIN,
  templates: inflate(union({ x: 0, y: LEFT.y, w: LEFT.w, h: 470 }, STAGE16), 16),
  media: inflate(union({ x: RIGHT.x, y: RIGHT.y + RP.media, w: RIGHT.w, h: RP.buttonsY + 40 - RP.media }, STAGE16), 16),
  style: inflate(union({ x: RIGHT.x, y: RIGHT.y + RP.style - SCROLL - 10, w: RIGHT.w, h: 200 }, STAGE16), 24),
  format: inflate(union({ x: RIGHT.x, y: RIGHT.y, w: RIGHT.w, h: 128 }, STAGE16, stageRect('9:16')), 12),
  export: { x: 860, y: 0, w: 580, h: 320 },
};

/** Portrait frames are narrow: tighter crops that keep the panel and most of the stage. */
const REGIONS_TALL: typeof REGIONS = {
  full: WIN,
  templates: { x: 0, y: LEFT.y, w: 900, h: 640 },
  media: { x: 540, y: RIGHT.y + RP.media - 10, w: 900, h: RP.buttonsY + 50 - RP.media },
  style: { x: 540, y: RIGHT.y + RP.style - SCROLL - 330, w: 900, h: 560 },
  format: { x: 480, y: BAR + 56, w: 960, h: 790 },
  export: { x: 940, y: 0, w: 500, h: 420 },
};

type RegionKey = keyof typeof REGIONS;

/** [time, region, push]. Holds drift in slightly; seam keys (0 and 30) are identical. */
const CAM: [number, RegionKey, number][] = [
  [3.0, 'full', 1],
  [3.5, 'full', 1.012],
  [4.4, 'templates', 1],
  [8.75, 'templates', 1.025],
  [9.6, 'media', 1],
  [13.75, 'media', 1.025],
  [14.45, 'style', 1],
  [18.8, 'style', 1.025],
  [19.5, 'format', 1],
  [23.75, 'format', 1.025],
  [24.4, 'export', 1],
  [25.0, 'export', 1.03],
  [25.8, 'full', 1.035],
  [28.4, 'full', 1],
];

interface Cam {
  cx: number;
  cy: number;
  s: number;
}

function camFor(r: Rect, push: number, view: Rect): Cam {
  const [cx, cy] = center(r);
  return { cx, cy, s: Math.min(view.w / r.w, view.h / r.h) * push };
}

function cameraAt(T: number, view: Rect, portrait: boolean): Cam {
  const logo = logoCam(T, view, portrait);
  if (logo) return logo;
  const R = portrait ? REGIONS_TALL : REGIONS;
  for (let i = 1; i < CAM.length; i++) {
    const [t1, k1, p1] = CAM[i];
    if (T <= t1) {
      const [t0, k0, p0] = CAM[i - 1];
      const a = camFor(R[k0], p0, view);
      const b = camFor(R[k1], p1, view);
      const k = easeInOut(seg(T, t0, t1));
      return { cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), s: a.s * Math.pow(b.s / a.s, k) };
    }
  }
  return camFor(REGIONS.full, 1, view);
}

/* ---------- framing per aspect ---------- */

interface Framing {
  view: Rect;
  band: Rect | null;
  portrait: boolean;
}

function framing(L: Layout): Framing {
  const t = L.showText;
  if (L.aspect === '9:16') {
    return t
      ? { view: { x: 40, y: 640, w: 1000, h: 1060 }, band: { x: 70, y: 210, w: 940, h: 380 }, portrait: true }
      : { view: { x: 40, y: 140, w: 1000, h: 1640 }, band: null, portrait: true };
  }
  if (L.aspect === '4:3') {
    return t
      ? { view: { x: 60, y: 48, w: 1320, h: 832 }, band: { x: 60, y: 896, w: 1320, h: 150 }, portrait: false }
      : { view: { x: 60, y: 60, w: 1320, h: 960 }, band: null, portrait: false };
  }
  return t
    ? { view: { x: 96, y: 52, w: 1728, h: 836 }, band: { x: 96, y: 900, w: 1728, h: 150 }, portrait: false }
    : { view: { x: 110, y: 70, w: 1700, h: 940 }, band: null, portrait: false };
}

/* ---------- cursor ---------- */

type Key = [number, number, number];

function pathAt(T: number, keys: Key[]): [number, number] {
  if (T <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1] = keys[i];
    if (T <= t1) {
      const [t0, x0, y0] = keys[i - 1];
      const k = easeInOut(seg(T, t0, t1));
      return [lerp(x0, x1, k), lerp(y0, y1, k)];
    }
  }
  const l = keys[keys.length - 1];
  return [l[1], l[2]];
}

const REST: [number, number] = [STAGE16.x + STAGE16.w * 0.84, STAGE16.y + STAGE16.h * 0.86];
const DROP_AT: [number, number] = [STAGE16.x + STAGE16.w * 0.5, STAGE16.y + STAGE16.h * 0.45];
const DRAG_FROM: [number, number] = [MAIN.x - 40, WIN.h + 60];

function cursorKeys(): Key[] {
  const tc = (i: number) => center(thumbRect(i));
  const at = (t: number, p: [number, number]): Key => [t, p[0], p[1]];
  const clearBtn = rpw(16 + 140 + 8 + 70, RP.buttonsY + 16, 0);
  const sw = (i: number) => {
    const r = RP.swatch(i);
    return rpw(r.x + r.w / 2, r.y + r.h / 2, SCROLL);
  };
  const fmt = (a: Aspect) => {
    const r = RP.aspectBtn(ASPECTS.indexOf(a));
    return rpw(r.x + r.w / 2, r.y + r.h / 2, 0);
  };
  const [c1, c2, c3, c4] = LB.tplClicks;
  const [f1, f2, f3, f4] = LB.formats;
  const [s1, s2, s3] = LB.swatches;
  return [
    at(0, REST),
    at(3.9, REST),
    at(c1 - 0.15, tc(TPL_SEQ[1])),
    at(c1 + 0.15, tc(TPL_SEQ[1])),
    at(c2 - 0.15, tc(TPL_SEQ[2])),
    at(c2 + 0.15, tc(TPL_SEQ[2])),
    at(c3 - 0.15, tc(TPL_SEQ[3])),
    at(c3 + 0.15, tc(TPL_SEQ[3])),
    at(c4 - 0.15, tc(TPL_SEQ[4])),
    at(c4 + 0.15, tc(TPL_SEQ[4])),
    at(LB.clear - 0.15, clearBtn),
    at(LB.clear + 0.2, clearBtn),
    at(LB.drag[0], DRAG_FROM),
    at(LB.drag[1], DROP_AT),
    at(LB.drop + 0.15, DROP_AT),
    at(12.6, REST),
    at(13.7, REST),
    at(LB.radiusUp[0] - 0.1, radiusThumb(RADIUS.from, SCROLL)),
    at(LB.radiusUp[0], radiusThumb(RADIUS.from, SCROLL)),
    at(LB.radiusUp[1], radiusThumb(RADIUS.to, SCROLL)),
    at(LB.radiusUp[1] + 0.1, radiusThumb(RADIUS.to, SCROLL)),
    at(s1 - 0.15, sw(1)),
    at(s1 + 0.15, sw(1)),
    at(s2 - 0.15, sw(2)),
    at(s2 + 0.15, sw(2)),
    at(s3 - 0.15, sw(0)),
    at(s3 + 0.15, sw(0)),
    at(LB.radiusDown[0] - 0.1, radiusThumb(RADIUS.to, SCROLL)),
    at(LB.radiusDown[0], radiusThumb(RADIUS.to, SCROLL)),
    at(LB.radiusDown[1], radiusThumb(RADIUS.from, SCROLL)),
    at(LB.radiusDown[1] + 0.15, radiusThumb(RADIUS.from, SCROLL)),
    at(f1 - 0.15, fmt('9:16')),
    at(f1 + 0.15, fmt('9:16')),
    at(f2 - 0.15, fmt('1:1')),
    at(f2 + 0.15, fmt('1:1')),
    at(f3 - 0.15, fmt('4:5')),
    at(f3 + 0.15, fmt('4:5')),
    at(f4 - 0.15, fmt('16:9')),
    at(f4 + 0.2, fmt('16:9')),
    at(LB.exportClick - 0.2, center(EXPORT_BTN)),
    at(LB.exportClick + 0.1, center(EXPORT_BTN)),
    at(LB.startClick - 0.12, center(MODAL_START)),
    at(LB.startClick + 0.25, center(MODAL_START)),
    at(26.4, [MODAL.x + MODAL.w + 70, MODAL.y + MODAL.h + 40]),
    at(27.4, [MODAL.x + MODAL.w + 70, MODAL.y + MODAL.h + 40]),
    at(28.9, REST),
    at(LOOP_DURATION, REST),
  ];
}

const CURSOR_KEYS = cursorKeys();
const CLICKS = [...LB.tplClicks, LB.clear, ...LB.swatches, ...LB.formats, LB.exportClick, LB.startClick];
const DRAGS: (readonly [number, number])[] = [[LB.drag[0] + 0.05, LB.drop], LB.radiusUp, LB.radiusDown];

function pressAt(T: number) {
  let p = 0;
  for (const ck of CLICKS) p = Math.max(p, 1 - Math.abs(T - ck) / 0.11);
  for (const [a, b] of DRAGS) p = Math.max(p, seg(T, a - 0.08, a) * (1 - seg(T, b, b + 0.08)));
  return clamp01(p);
}

const clickPress = (T: number, at: number) => clamp01(1 - Math.abs(T - at) / 0.12);

/* ---------- drawing helpers ---------- */

function cover(g: G, img: CanvasImageSource, iw: number, ih: number, r: Rect, radius: number, scale = 1) {
  g.save();
  rr(g, r.x, r.y, r.w, r.h, radius);
  g.clip();
  const sc = Math.max(r.w / iw, r.h / ih) * scale;
  g.drawImage(img, r.x + (r.w - iw * sc) / 2, r.y + (r.h - ih * sc) / 2, iw * sc, ih * sc);
  g.restore();
}

function hline(g: G, x: number, y: number, w: number) {
  g.fillStyle = C.line;
  g.fillRect(x, y, w, 1);
}

function vline(g: G, x: number, y: number, h: number) {
  g.fillStyle = C.line;
  g.fillRect(x, y, 1, h);
}

function clipRect(g: G, r: Rect) {
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
}

function aspectGlyph(g: G, a: Aspect, cx: number, cy: number, color: string) {
  const ar = aspectRatio(a);
  const w = ar >= 1 ? 16 : 16 * ar;
  const h = ar >= 1 ? 16 / ar : 16;
  strokeRR(g, cx - w / 2, cy - h / 2, w, h, 2.5, color, 1.4);
}

/* ---------- dashboard parts ---------- */

function drawBrowserBar(g: G) {
  fillRR(g, 0, 0, WIN.w, BAR + 14, 14, '#0f0f11');
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    g.beginPath();
    g.arc(20 + i * 18, BAR / 2, 5.5, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
  });
  const uw = 320;
  fillRR(g, (WIN.w - uw) / 2, 8, uw, BAR - 16, 7, C.panel2);
  text(g, 'gerakinaja.app', WIN.w / 2, BAR / 2 + 0.5, { size: 11.5, color: C.muted, align: 'center' });
}

function drawHeader(c: SceneCtx, T: number, hideLogo = false) {
  const { g, res } = c;
  const H = HEADER;
  g.fillStyle = C.panel;
  g.fillRect(H.x, H.y, H.w, H.h);
  hline(g, 0, H.y + H.h - 1, H.w);
  const cy = H.y + H.h / 2;
  if (!hideLogo) {
    brandMark(g, MARK_R.x, MARK_R.y, MARK_R.w);
    text(g, WORD, WORD_X, HCY + 0.5, WORD_O);
  }
  vline(g, 154, cy - 10, 20);
  res.icon(g, 'undo', 186, cy, 15, C.faint);
  res.icon(g, 'redo', 220, cy, 15, C.faint);
  text(g, PROJECT_NAME, H.w / 2, cy + 0.5, { size: 13, weight: 500, align: 'center' });

  // Right cluster, laid out from the Export button leftwards.
  const press = clickPress(T, LB.exportClick);
  pillButton(g, EXPORT_BTN.x, EXPORT_BTN.y, 'Export', 'primary', {
    w: EXPORT_BTN.w,
    pressed: press,
    icon: (x, y) => res.icon(g, 'download', x, y, 13, '#ffffff'),
  });
  res.icon(g, 'sun', EXPORT_BTN.x - 26, cy, 15, C.muted);
  const proj = pillButton(g, EXPORT_BTN.x - 54 - 96, EXPORT_BTN.y, 'Projects', 'ghost', {
    w: 96,
    icon: (x, y) => res.icon(g, 'folder', x, y, 13, C.muted),
  });
  pillButton(g, proj.x - 124, EXPORT_BTN.y, 'How it works', 'ghost', {
    w: 120,
    icon: (x, y) => res.icon(g, 'clapperboard', x, y, 13, C.muted),
  });
}

function drawLeftPanel(c: SceneCtx, T: number, cur: [number, number]) {
  const { g, res } = c;
  const P = LEFT;
  g.fillStyle = C.panel;
  g.fillRect(P.x, P.y, P.w, P.h);
  vline(g, P.w - 1, P.y, P.h);

  // Tabs
  const tw = (P.w - 16 - 4) / 2;
  fillRR(g, 8, P.y + 8, tw, 33, 8, C.panel2);
  const tab = (x: number, label: string, icon: 'grid' | 'layers', on: boolean) => {
    const w = measure(g, label, { size: 12.5, weight: 500 }) + 19;
    const sx = x + (tw - w) / 2;
    res.icon(g, icon, sx + 6.5, P.y + 24.5, 13, on ? C.fg : C.muted);
    text(g, label, sx + 19, P.y + 25, { size: 12.5, weight: on ? 500 : 400, color: on ? C.fg : C.muted });
  };
  tab(8, 'Templates', 'grid', true);
  tab(12 + tw, 'Layers', 'layers', false);
  hline(g, 0, P.y + 48, P.w - 1);

  const ids = galleryIds(c);
  const selected = templateAt(c, T);
  const clickIdx = stepIndex(T, LB.tplClicks);
  const lastClick = clickIdx > 0 ? LB.tplClicks[clickIdx - 1] : -10;
  const { items, labels } = galleryLayout(c);
  g.save();
  clipRect(g, { x: 0, y: P.y + 49, w: P.w - 1, h: P.h - 49 });
  for (const l of labels) sectionLabel(g, l.text, GAL.pad, l.y);
  for (const it of items) {
    const r = it.rect;
    if (r.y > WIN.h) continue;
    const isSel = it.id === selected && it.group === 0;
    const hover = inside(r, cur[0], cur[1]);
    const target = it.group === 0 ? TPL_SEQ.slice(1).findIndex((x) => x === it.index) : -1;
    const press = target >= 0 ? clickPress(T, LB.tplClicks[target]) : 0;
    g.save();
    if (press > 0) {
      const [cx, cy] = center(r);
      g.translate(cx, cy);
      g.scale(1 - press * 0.04, 1 - press * 0.04);
      g.translate(-cx, -cy);
    }
    fillRR(g, r.x, r.y, r.w, r.h, 12, C.panel2);
    const live = hover ? c.thumb(it.id, T) : null;
    const img = live ?? res.thumbs.get(it.id);
    if (img) cover(g, img, 320, 240, r, 12, hover ? 1.04 : 1);
    if (isSel) {
      const pop = it.id === ids[TPL_SEQ[clickIdx]] ? easeOutBack(seg(T, lastClick, lastClick + 0.35)) : 1;
      withAlpha(g, pop, () => strokeRR(g, r.x - 3.5, r.y - 3.5, r.w + 7, r.h + 7, 15, C.accent, 2));
    } else strokeRR(g, r.x, r.y, r.w, r.h, 12, hover ? C.lineStrong : C.line, 1);
    text(g, it.name, r.x + 2, r.y + r.h + 13, { size: 11, weight: isSel ? 500 : 400, color: isSel || hover ? C.fg : C.muted });
    g.restore();
  }
  g.restore();
}

function drawStage(c: SceneCtx, T: number, cam: Cam, project: Project) {
  const { g } = c;
  // Dot grid
  g.fillStyle = C.bg;
  g.fillRect(MAIN.x, MAIN.y, MAIN.w, MAIN.h);
  g.fillStyle = 'rgba(255,255,255,0.075)';
  for (let y = MAIN.y + 14; y < MAIN.y + MAIN.h; y += 24) for (let x = MAIN.x + 14; x < MAIN.x + MAIN.w; x += 24) g.fillRect(x, y, 1.4, 1.4);

  const { prev, cur, morph } = aspectAt(T);
  const r1 = stageRect(cur);
  const r = lerpRect(stageRect(prev), r1, morph);
  g.save();
  shadow(g, 60, 24, 'rgba(0,0,0,0.55)');
  fillRR(g, r.x, r.y, r.w, r.h, 12, C.stage);
  g.restore();
  // Render at a resolution matched to the camera zoom (quantised so the engine isn't resized every frame).
  const q = Math.min(Math.ceil(cam.s * 4) / 4, 2400 / Math.max(r1.w, r1.h));
  const img = c.stage(project, r1.w * q, r1.h * q);
  if (img) {
    g.save();
    rr(g, r.x, r.y, r.w, r.h, 12);
    g.clip();
    const sc = Math.max(r.w / r1.w, r.h / r1.h);
    g.drawImage(img, r.x + (r.w - r1.w * sc) / 2, r.y + (r.h - r1.h * sc) / 2, r1.w * sc, r1.h * sc);
    g.restore();
  }
  // Drag-over overlay while the files hover the stage.
  const ov = seg(T, LB.drag[1] - 0.3, LB.drag[1] - 0.1) * (1 - seg(T, LB.drop, LB.drop + 0.18));
  if (ov > 0) {
    withAlpha(g, ov, () => {
      fillRR(g, r.x, r.y, r.w, r.h, 12, 'rgba(47,107,255,0.2)');
      strokeRR(g, r.x, r.y, r.w, r.h, 12, C.accent, 2);
      text(g, 'Drop images to fill empty slots', r.x + r.w / 2, r.y + r.h / 2, { size: 14, weight: 500, color: '#ffffff', align: 'center' });
    });
  }
  strokeRR(g, r.x, r.y, r.w, r.h, 12, C.lineStrong, 1);
}

function drawTransport(c: SceneCtx, T: number) {
  const { g, res } = c;
  const R = TRANSPORT;
  g.fillStyle = C.panel;
  g.fillRect(R.x, R.y, R.w, R.h);
  hline(g, R.x, R.y, R.w);
  const cy = R.y + R.h / 2;
  fillRR(g, R.x + 16, cy - 16, 32, 32, 8, C.panel2);
  res.icon(g, 'pause', R.x + 32, cy, 14, C.fg);
  fillRR(g, R.x + 56, cy - 16, 32, 32, 8, C.panel2);
  res.icon(g, 'skipBack', R.x + 72, cy, 14, C.muted);
  const tt = T % 10;
  const tx = R.x + 108;
  const tw = R.w - 108 - 232;
  fillRR(g, tx, cy - 2, tw, 4, 2, C.panel3);
  fillRR(g, tx, cy - 2, tw * (tt / 10), 4, 2, C.accent);
  g.beginPath();
  g.arc(tx + tw * (tt / 10), cy, 7, 0, Math.PI * 2);
  g.fillStyle = C.accent;
  g.fill();
  g.lineWidth = 2;
  g.strokeStyle = '#ffffff';
  g.stroke();
  text(g, `${tt.toFixed(1)}s / 10.0s`, R.x + R.w - 124, cy + 0.5, { size: 11.5, font: FONT_MONO, color: C.muted, align: 'right' });
  diamond(g, R.x + R.w - 98, cy);
  text(g, 'Keyframes', R.x + R.w - 86, cy + 0.5, { size: 12, color: C.muted });
}

function drawRightPanel(c: SceneCtx, T: number) {
  const { g, res } = c;
  const P = RIGHT;
  g.fillStyle = C.panel;
  g.fillRect(P.x, P.y, P.w, P.h);
  vline(g, P.x, P.y, P.h);
  const scroll = panelScroll(T);
  g.save();
  clipRect(g, P);
  g.translate(P.x, P.y - scroll);

  // Frame
  sectionLabel(g, 'Frame', 16, 24);
  fillRR(g, 16, 46, 288, 64, 12, C.panel2);
  const { cur } = aspectAt(T);
  ASPECTS.forEach((a, i) => {
    const r = RP.aspectBtn(i);
    const on = a === cur;
    const fi = FORMAT_SEQ.slice(1).findIndex((x, k) => x === a && Math.abs(T - LB.formats[k]) < 0.12);
    const press = fi >= 0 ? clickPress(T, LB.formats[fi]) : 0;
    g.save();
    const [cx, cy] = center(r);
    g.translate(cx, cy);
    g.scale(1 - press * 0.06, 1 - press * 0.06);
    g.translate(-cx, -cy);
    if (on) {
      fillRR(g, r.x, r.y, r.w, r.h, 8, C.panel3);
      strokeRR(g, r.x, r.y, r.w, r.h, 8, C.lineStrong, 1);
    }
    aspectGlyph(g, a, cx, r.y + 20, on ? C.fg : C.faint);
    text(g, a, cx, r.y + 42, { size: 10, weight: 500, color: on ? C.fg : C.faint, align: 'center' });
    g.restore();
  });
  hline(g, 0, RP.media - 1, P.w);

  // Media
  const m = RP.media;
  sectionLabel(g, `Media · ${SLOTS} slots`, 16, m + 24);
  res.icon(g, 'chevronUp', 288 - 7 + 8, m + 24, 14, C.muted);
  fillRR(g, 16, m + 46, 288, 34, 10, C.panel2);
  text(g, 'Number of images', 26, m + 63.5, { size: 12, color: C.muted });
  res.icon(g, 'plus', 288, m + 63, 13, C.muted);
  text(g, String(SLOTS), 264, m + 63.5, { size: 12, font: FONT_MONO, align: 'center' });
  res.icon(g, 'minus', 240, m + 63, 13, C.muted);
  for (let i = 0; i < SLOTS; i++) {
    const r = RP.slot(i);
    const has = slotFilled(i, T);
    const ft = LB.fill0 + i * LB.fillStep;
    const flash = T >= ft ? 1 - seg(T, ft, ft + 0.7) : 0;
    fillRR(g, r.x, r.y, r.w, r.h, 12, C.panel2);
    if (flash > 0) fillRR(g, r.x, r.y, r.w, r.h, 12, `rgba(47,107,255,${0.14 * flash})`);
    strokeRR(g, r.x, r.y, r.w, r.h, 12, flash > 0.05 ? `rgba(47,107,255,${0.35 + 0.65 * flash})` : C.line, 1);
    res.icon(g, 'grip', r.x + 13, r.y + r.h / 2, 14, C.faint);
    const tb: Rect = { x: r.x + 28, y: r.y + 6, w: 46, h: 40 };
    fillRR(g, tb.x, tb.y, tb.w, tb.h, 8, C.panel3);
    const sample = c.res.samples[i % c.res.samples.length];
    if (has && sample) {
      const p = T >= LB.fill0 ? easeOutBack(seg(T, ft, ft + 0.4)) : 1;
      g.save();
      const [cx, cy] = center(tb);
      g.translate(cx, cy);
      g.scale(0.55 + 0.45 * p, 0.55 + 0.45 * p);
      g.translate(-cx, -cy);
      g.globalAlpha *= clamp01(p * 1.5);
      cover(g, sample.bitmap, sample.width, sample.height, tb, 8);
      g.restore();
    } else res.icon(g, 'plus', tb.x + tb.w / 2, tb.y + tb.h / 2, 14, C.faint);
    strokeRR(g, tb.x, tb.y, tb.w, tb.h, 8, C.line, 1);
    text(g, `Slot ${i + 1}`, tb.x + tb.w + 10, r.y + 19, { size: 12, weight: 500 });
    text(g, has && sample ? `${sample.width} × ${sample.height}` : 'Drop or click to add', tb.x + tb.w + 10, r.y + 35, { size: 11, color: C.faint });
    if (has) res.icon(g, 'x', r.x + r.w - 16, r.y + r.h / 2, 13, C.faint);
  }
  const bw = 140;
  pillButton(g, 16, RP.buttonsY, 'Sample images', 'secondary', { w: bw, icon: (x, y) => res.icon(g, 'sparkles', x, y, 13, C.fg) });
  const anyFilled = Array.from({ length: SLOTS }, (_, i) => slotFilled(i, T)).some(Boolean);
  withAlpha(g, anyFilled ? 1 : 0.4, () =>
    pillButton(g, 16 + bw + 8, RP.buttonsY, 'Clear images', 'secondary', { w: bw, pressed: clickPress(T, LB.clear) }),
  );
  hline(g, 0, RP.style - 1, P.w);

  // Style
  const s = RP.style;
  sectionLabel(g, 'Style', 16, s + 24);
  res.icon(g, 'chevronUp', 289, s + 24, 14, C.muted);
  const radius = radiusAt(T);
  const dragging = (T >= LB.radiusUp[0] && T <= LB.radiusUp[1] + 0.05) || (T >= LB.radiusDown[0] && T <= LB.radiusDown[1] + 0.05);
  numberRow(g, 16, s + 46, 288, 'Corner radius', (radius - RADIUS.min) / (RADIUS.max - RADIUS.min), `${radius.toFixed(1)}%`, dragging);
  numberRow(g, 16, s + 76, 288, 'Padding', 6 / 30, '6.0%');
  text(g, 'Background', 16, s + 118, { size: 12, color: C.muted });
  segmented(g, 120, s + 106, 184, 26, ['Solid', 'Gradient', 'Image'], 1, 11);
  const bgIdx = BG_SEQ[stepIndex(T, LB.swatches)];
  BGS.forEach((b, i) => {
    const r = RP.swatch(i);
    const k = LB.swatches.findIndex((t, j) => BG_SEQ[j + 1] === i && Math.abs(T - t) < 0.12);
    const press = k >= 0 ? clickPress(T, LB.swatches[k]) : 0;
    g.save();
    const [cx, cy] = center(r);
    g.translate(cx, cy);
    g.scale(1 - press * 0.08, 1 - press * 0.08);
    g.translate(-cx, -cy);
    const gr = g.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    gr.addColorStop(0, b.from);
    gr.addColorStop(1, b.to);
    fillRR(g, r.x, r.y, r.w, r.h, 9, gr);
    if (i === bgIdx) strokeRR(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 11, C.accent, 2);
    else strokeRR(g, r.x, r.y, r.w, r.h, 9, C.lineStrong, 1);
    g.restore();
  });
  text(g, BGS[bgIdx].name, 16 + 3 * 64 + 4, RP.swatch(0).y + 18.5, { size: 11.5, color: C.muted });
  g.restore();
}

function drawExportModal(c: SceneCtx, T: number) {
  const { g, res } = c;
  const a = easeOut(seg(T, LB.modalIn, LB.modalIn + 0.25)) * (1 - easeIn(seg(T, LB.modalOut, LB.modalOut + 0.25)));
  if (a <= 0) return;
  withAlpha(g, a, () => {
    g.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillRect(0, BAR, WIN.w, WIN.h - BAR);
  });
  const M = MODAL;
  const s = 0.96 + 0.04 * a;
  g.save();
  g.globalAlpha *= a;
  g.translate(M.x + M.w / 2, M.y + M.h / 2 + (1 - a) * 10);
  g.scale(s, s);
  g.translate(-M.w / 2, -M.h / 2);
  g.save();
  shadow(g, 50, 16, 'rgba(0,0,0,0.7)');
  fillRR(g, 0, 0, M.w, M.h, 16, C.panel);
  g.restore();
  strokeRR(g, 0, 0, M.w, M.h, 16, C.lineStrong, 1);
  text(g, 'Export video', 20, 28, { size: 14, weight: 600 });
  res.icon(g, 'x', M.w - 28, 28, 16, C.muted);
  const field = (y: number, label: string, opts: string[], sel: number, right?: string) => {
    text(g, label, 20, y + 7, { size: 12, color: C.muted });
    if (right) text(g, right, M.w - 20, y + 7, { size: 11, font: FONT_MONO, color: C.muted, align: 'right' });
    segmented(g, 20, y + 20, M.w - 40, 32, opts, sel, 12);
  };
  field(56, 'Format', ['MP4', 'WebM'], 0);
  field(118, 'Resolution', ['720p', '1080p', '2K'], 1, '1920×1080');
  field(180, 'Frame rate', ['24 fps', '30 fps', '60 fps'], 2);

  const rendering = T >= LB.startClick + 0.1 && T < LB.renderDone;
  const done = T >= LB.renderDone;
  const y0 = 252;
  if (rendering) {
    const p = easeInOut(seg(T, LB.startClick + 0.1, LB.renderDone - 0.05));
    spinner(g, 26.5, y0 + 6, 5.5, T, C.muted);
    text(g, 'Rendering frames…', 40, y0 + 6.5, { size: 12, color: C.muted });
    text(g, `${Math.round(p * 100)}%`, M.w - 20, y0 + 6.5, { size: 12, font: FONT_MONO, align: 'right' });
    fillRR(g, 20, y0 + 22, M.w - 40, 6, 3, C.panel3);
    fillRR(g, 20, y0 + 22, Math.max(6, (M.w - 40) * p), 6, 3, C.accent);
  } else if (done) {
    const k = easeOut(seg(T, LB.renderDone, LB.renderDone + 0.3));
    withAlpha(g, k, () => {
      res.icon(g, 'check', 27, y0 + 6, 14, C.emerald);
      text(g, 'Export complete — download started.', 42, y0 + 6.5, { size: 12, color: C.emerald });
    });
  } else {
    fillRR(g, 20, y0 - 6, M.w - 40, 30, 10, C.panel2);
    text(g, '10s seamless loop · 600 frames · no audio', 32, y0 + 9.5, { size: 11, color: C.muted });
  }
  if (!rendering) {
    pillButton(g, MODAL_START.x - M.x, MODAL_START.y - M.y, done ? 'Export again' : 'Export MP4', 'primary', {
      w: MODAL_START.w,
      pressed: clickPress(T, LB.startClick),
      icon: (x, y) => res.icon(g, 'download', x, y, 13, '#ffffff'),
    });
  } else pillButton(g, MODAL_START.x - M.x, MODAL_START.y - M.y, 'Cancel', 'secondary', { w: MODAL_START.w });
  g.restore();

  // Download toast
  const ta = easeOutBack(seg(T, LB.renderDone + 0.1, LB.renderDone + 0.45), 1.3) * (1 - easeIn(seg(T, 27.35, 27.6)));
  if (ta > 0) {
    const label = 'nexora-launch.mp4';
    const w = measure(g, label, { size: 12, weight: 500 }) + 70;
    const x = MAIN.x + (MAIN.w - w) / 2;
    const y = TRANSPORT.y - 56 + (1 - ta) * 16;
    g.save();
    g.globalAlpha *= clamp01(ta);
    shadow(g, 24, 8, 'rgba(0,0,0,0.5)');
    fillRR(g, x, y, w, 38, 19, C.panel2);
    noShadow(g);
    strokeRR(g, x, y, w, 38, 19, C.lineStrong, 1);
    res.icon(g, 'circleCheck', x + 22, y + 19, 15, C.emerald);
    text(g, label, x + 38, y + 19.5, { size: 12, weight: 500 });
    g.restore();
  }
}

function drawDraggedFiles(c: SceneCtx, T: number, pos: [number, number]) {
  const { g, res } = c;
  const a = seg(T, LB.drag[0], LB.drag[0] + 0.2) * (1 - easeIn(seg(T, LB.drop, LB.drop + 0.28)));
  if (a <= 0) return;
  const shrink = 1 - 0.45 * easeIn(seg(T, LB.drop, LB.drop + 0.28));
  const fw = 64;
  g.save();
  g.globalAlpha *= a;
  g.translate(pos[0], pos[1]);
  g.scale(shrink, shrink);
  const cards: [number, number, number, number][] = [
    [2, -12, 16, 24],
    [1, 9, 10, 17],
    [0, -3, 4, 10],
  ];
  for (const [idx, rot, ox, oy] of cards) {
    const s = res.samples[idx];
    if (!s) continue;
    const h = fw / (s.width / s.height);
    g.save();
    g.translate(ox, oy);
    g.rotate((rot * Math.PI) / 180);
    shadow(g, 18, 8, 'rgba(0,0,0,0.5)');
    fillRR(g, 0, 0, fw, h, 6, '#ffffff');
    noShadow(g);
    cover(g, s.bitmap, s.width, s.height, { x: 2.5, y: 2.5, w: fw - 5, h: h - 5 }, 4);
    g.restore();
  }
  g.beginPath();
  g.arc(fw + 6, 10, 10, 0, Math.PI * 2);
  g.fillStyle = C.accent;
  g.fill();
  text(g, String(SLOTS), fw + 6, 11, { size: 10, weight: 700, color: '#ffffff', align: 'center' });
  g.restore();
}

/* ---------- headlines ---------- */

interface Headline {
  a: number;
  b: number;
  title: string;
  sub: string;
}

const HERO: Omit<Headline, 'a' | 'b'> = { title: 'Your images, in motion.', sub: 'Animated showcases, right in your browser.' };
const HEADLINES: Headline[] = [
  // The hero line is on screen at both ends of the loop, so the seam is invisible.
  { a: -1, b: 3.6, ...HERO },
  { a: 4.5, b: 8.85, title: `${TEMPLATES.length} animated templates`, sub: '3D rings, orbits, grids, bento and more.' },
  { a: 9.6, b: 13.85, title: 'Drop in your images', sub: 'Every slot fills in instantly.' },
  { a: 14.6, b: 18.85, title: 'Make it yours', sub: 'Corners, padding and backgrounds, live.' },
  { a: 19.6, b: 23.85, title: 'Every format, one click', sub: '16:9, 9:16, 1:1, 4:5 and more.' },
  { a: 24.6, b: 27.6, title: 'Export in seconds', sub: 'MP4 or WebM, up to 2K at 60 fps.' },
  { a: 28.1, b: LOOP_DURATION + 1, ...HERO },
];

function drawHeadlines(g: G, L: Layout, F: Framing, T: number) {
  const band = F.band;
  if (!band) return;
  const portrait = F.portrait;
  const titleSize = portrait ? 92 : L.aspect === '4:3' ? 54 : 60;
  const subSize = portrait ? 34 : L.aspect === '4:3' ? 24 : 26;
  // Constant scrim so lines stay legible over a zoomed-in dashboard (also between headlines).
  const dark = 'rgba(10,10,12,0.96)';
  const clear = 'rgba(10,10,12,0)';
  if (portrait) {
    const gr = g.createLinearGradient(0, 0, 0, band.y + band.h + 110);
    gr.addColorStop(0, dark);
    gr.addColorStop((band.y + band.h - 10) / (band.y + band.h + 110), dark);
    gr.addColorStop(1, clear);
    g.fillStyle = gr;
    g.fillRect(0, 0, L.W, band.y + band.h + 110);
  } else {
    const top = band.y - 110;
    const gr = g.createLinearGradient(0, top, 0, L.H);
    gr.addColorStop(0, clear);
    gr.addColorStop(110 / (L.H - top), dark);
    gr.addColorStop(1, dark);
    g.fillStyle = gr;
    g.fillRect(0, top, L.W, L.H - top);
  }
  for (const h of HEADLINES) {
    const inA = h.a < 0 ? 1 : easeOut(seg(T, h.a, h.a + 0.5));
    const outA = h.b > LOOP_DURATION ? 0 : easeIn(seg(T, h.b - 0.4, h.b));
    const al = inA * (1 - outA);
    if (al <= 0) continue;
    const tO = { size: titleSize, weight: 700, font: FONT_DISPLAY, color: C.fg, align: 'center' as const, ls: -titleSize * 0.025 };
    const lines = portrait ? splitBalanced(g, h.title, band.w, tO) : [h.title];
    const rise = (1 - inA) * 18 + outA * -14;
    const blockH = lines.length * titleSize * 1.05 + subSize * 1.9;
    let y = band.y + (band.h - blockH) / 2 + titleSize * 0.5 + rise;
    withAlpha(g, al, () => {
      for (const l of lines) {
        text(g, l, band.x + band.w / 2, y, tO);
        y += titleSize * 1.05;
      }
      text(g, h.sub, band.x + band.w / 2, y - titleSize * 0.5 + subSize * 1.2, { size: subSize, color: C.muted, align: 'center' });
    });
  }
}

function splitBalanced(g: G, s: string, maxW: number, o: Parameters<typeof measure>[2]): string[] {
  if (measure(g, s, o) <= maxW * 0.62) return [s];
  const words = s.split(' ');
  let best: string[] = [s];
  let bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' ');
    const b = words.slice(i).join(' ');
    const w = Math.max(measure(g, a, o), measure(g, b, o));
    if (w < bestW) [best, bestW] = [[a, b], w];
  }
  return best;
}

/* ---------- logo intro / outro ---------- */

/**
 * The intro logo *is* the header lockup (mark + wordmark), filmed in extreme close-up, so pulling the
 * camera back turns it into the dashboard's own logo without a cut. The outro runs the same move in
 * reverse and ends on exactly the frame the loop starts with.
 */
const INTRO_END = 3.0;
const OUTRO_START = 28.4;
const HCY = HEADER.y + HEADER.h / 2;
const MARK_R: Rect = { x: 16, y: HCY - 13, w: 26, h: 26 };
const WORD = 'Gerakinaja';
const WORD_X = 50;
const WORD_O: TextOpts = { size: 15, weight: 600, font: FONT_DISPLAY, ls: -0.2 };
/** Mark + wordmark (wordmark ≈ 82 app px wide at 15 px). */
const LOCKUP_R: Rect = { x: 16, y: HCY - 13, w: WORD_X - 16 + 84, h: 26 };

/** Interpolates between two cameras, zooming exponentially while anchor `p` glides on screen (no swing). */
function zoomCam(a: Cam, b: Cam, k: number, p: [number, number]): Cam {
  const s = a.s * Math.pow(b.s / a.s, k);
  const ox = lerp((p[0] - a.cx) * a.s, (p[0] - b.cx) * b.s, k);
  const oy = lerp((p[1] - a.cy) * a.s, (p[1] - b.cy) * b.s, k);
  return { cx: p[0] - ox / s, cy: p[1] - oy / s, s };
}

function logoCam(T: number, view: Rect, portrait: boolean): Cam | null {
  if (T >= INTRO_END && T < OUTRO_START) return null;
  const mark = camFor(inflate(MARK_R, 30), 1, view);
  const lock = camFor(inflate(LOCKUP_R, 34), 1, view);
  const full = camFor((portrait ? REGIONS_TALL : REGIONS).full, 1, view);
  const mc = center(MARK_R);
  const lc = center(LOCKUP_R);
  if (T < INTRO_END) {
    if (T < 0.35) return mark;
    if (T < 1.6) return zoomCam(mark, lock, easeInOut(seg(T, 0.35, 1.6)), mc);
    if (T < 1.85) return lock;
    return zoomCam(lock, full, easeInOut(seg(T, 1.85, INTRO_END)), lc);
  }
  if (T < 29.3) return zoomCam(full, lock, easeInOut(seg(T, OUTRO_START, 29.3)), lc);
  return zoomCam(lock, mark, easeInOut(seg(T, 29.3, 29.9)), mc);
}

/** The dashboard fades in around the logo as the camera pulls back, and out again at the end. */
function worldAlpha(T: number) {
  if (T < INTRO_END) return easeInOut(seg(T, 1.75, 2.45));
  return 1 - easeInOut(seg(T, 28.85, 29.4));
}

/** Glow behind the logo; same value at T = 0 and T = LOOP_DURATION. */
const GLOW0 = 0.55;
function glowAt(T: number) {
  if (T < INTRO_END) return lerp(GLOW0, 1, easeOut(seg(T, 0, 0.5))) * (1 - easeInOut(seg(T, 1.5, 2.5)));
  return GLOW0 * easeInOut(seg(T, 29.2, LOOP_DURATION));
}

function drawLogo(c: SceneCtx, T: number, cam: Cam, view: Rect) {
  const { g } = c;
  const [vx, vy] = center(view);
  const [mx, my] = center(MARK_R);
  const intro = T < INTRO_END;
  // Cards fan out with a bounce and settle; a lighter flourish as the outro lands. Both end at rest.
  const spread = intro
    ? 1 + 1.3 * (easeOutBack(seg(T, 0.1, 0.55)) - easeInOut(seg(T, 0.75, 1.3)))
    : 1 + 0.6 * (easeOut(seg(T, 29.4, 29.7)) - easeInOut(seg(T, 29.7, LOOP_DURATION)));
  const pulse = intro ? 1 + 0.12 * (easeOut(seg(T, 0.1, 0.4)) - easeInOut(seg(T, 0.4, 1.0))) : 1;
  // Letters rise in one by one, and retract last-first at the end.
  const reveal = intro ? seg(T, 0.45, 1.35) : 1 - seg(T, 29.35, 29.85);

  g.save();
  g.translate(vx - cam.cx * cam.s, vy - cam.cy * cam.s);
  g.scale(cam.s, cam.s);

  const glow = glowAt(T);
  if (glow > 0.001) {
    const gr = g.createRadialGradient(mx, my, 0, mx, my, 80);
    gr.addColorStop(0, `rgba(47,107,255,${0.32 * glow})`);
    gr.addColorStop(1, 'rgba(47,107,255,0)');
    g.fillStyle = gr;
    g.fillRect(mx - 80, my - 80, 160, 160);
  }

  g.save();
  g.translate(mx, my);
  g.scale(pulse, pulse);
  g.translate(-mx, -my);
  brandMark(g, MARK_R.x, MARK_R.y, MARK_R.w, spread);
  g.restore();

  if (reveal >= 1) {
    text(g, WORD, WORD_X, HCY + 0.5, WORD_O);
  } else if (reveal > 0) {
    // Each letter is a clipped window onto the full string, so the layout matches the header exactly.
    const n = WORD.length;
    let x0 = WORD_X;
    for (let i = 0; i < n; i++) {
      const x1 = WORD_X + measure(g, WORD.slice(0, i + 1), WORD_O);
      const p = clamp01(reveal * (n + 3) - i);
      if (p > 0) {
        withAlpha(g, easeOut(p), () => {
          g.save();
          g.beginPath();
          g.rect(x0 - 0.5, HCY - 20, x1 - x0 + 1, 40);
          g.clip();
          text(g, WORD, WORD_X, HCY + 0.5 + (1 - easeOutBack(p)) * 7, WORD_O);
          g.restore();
        });
      }
      x0 = x1;
    }
  }
  g.restore();
}

/* ---------- entry ---------- */

function drawWorld(c: SceneCtx, T: number, cam: Cam, view: Rect, pos: [number, number], withCursor: boolean, hideLogo = false) {
  const { g } = c;
  const [vx, vy] = center(view);
  const project = loopProject(c, T);
  g.save();
  g.translate(vx - cam.cx * cam.s, vy - cam.cy * cam.s);
  g.scale(cam.s, cam.s);

  // Window
  g.save();
  shadow(g, 80, 30, 'rgba(0,0,0,0.6)');
  fillRR(g, 0, 0, WIN.w, WIN.h, 14, C.panel);
  g.restore();
  g.save();
  rr(g, 0, 0, WIN.w, WIN.h, 14);
  g.clip();
  drawBrowserBar(g);
  drawHeader(c, T, hideLogo);
  drawLeftPanel(c, T, pos);
  drawStage(c, T, cam, project);
  drawTransport(c, T);
  drawRightPanel(c, T);
  drawExportModal(c, T);
  g.restore();
  strokeRR(g, 0, 0, WIN.w, WIN.h, 14, C.lineStrong, 1);

  if (withCursor) {
    drawDraggedFiles(c, T, pos);
    const size = 22;
    for (const ck of CLICKS) clickRipple(g, pos[0], pos[1], size, seg(T, ck, ck + 0.5));
    cursor(g, pos[0], pos[1], size, pressAt(T));
  }
  g.restore();
}

export function renderLoop(c: SceneCtx) {
  const { L, T } = c;
  const F = framing(L);
  const cam = cameraAt(T, F.view, F.portrait);
  const logo = T < INTRO_END || T >= OUTRO_START;
  withAlpha(c.g, worldAlpha(T), () => drawWorld(c, T, cam, F.view, pathAt(T, CURSOR_KEYS), true, logo));
  if (logo) drawLogo(c, T, cam, F.view);
  drawHeadlines(c.g, L, F, T);
}

/**
 * The full dashboard, centred (the loop's state as its logo intro lands), optionally pushed in towards the stage.
 * `push` 0 = full dashboard, 1 = stage fills the frame. Used to open and close other films.
 */
export function renderDashboardShot(c: SceneCtx, push: number, cursorAlpha = 1) {
  const F = framing({ ...c.L, showText: false });
  const a = camFor(REGIONS.full, 1, F.view);
  const b = camFor(inflate(STAGE16, 20), 1, F.view);
  const k = clamp01(push);
  const cam: Cam = { cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), s: a.s * Math.pow(b.s / a.s, k) };
  drawWorld(c, 0, cam, F.view, REST, false);
  if (cursorAlpha > 0) {
    const [vx, vy] = center(F.view);
    const x = vx + (REST[0] - cam.cx) * cam.s;
    const y = vy + (REST[1] - cam.cy) * cam.s;
    withAlpha(c.g, cursorAlpha, () => cursor(c.g, x, y, 22 * cam.s, 0));
  }
}

/** Phase (radians) for background motion that repeats exactly once per loop. */
export const loopPhase = (T: number) => (T / LOOP_DURATION) * Math.PI * 2;
