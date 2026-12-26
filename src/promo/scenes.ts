import { ASPECTS, aspectRatio, type Aspect, type Project } from '@/types/project';
import { ease, EASING_OPTIONS } from '@/engine/easing';
import { exportSize } from '@/export/exporter';
import { TEMPLATES } from '@/templates/registry';
import { clamp } from '@/lib/math';
import {
  C,
  FONT_DISPLAY,
  FONT_MONO,
  brandMark,
  center,
  clamp01,
  clickRipple,
  cursor,
  easeIn,
  easeInOut,
  easeOut,
  easeOutBack,
  easeOutQuint,
  fillRR,
  fit,
  inside,
  lerp,
  lerpRect,
  measure,
  noShadow,
  numberRow,
  panelSurface,
  pillButton,
  rr,
  sectionLabel,
  seg,
  segmented,
  shadow,
  spinner,
  strokeRR,
  text,
  withAlpha,
  wrap,
  wrapBalanced,
  type G,
  type Rect,
  type TextOpts,
} from './kit';
import type { Layout } from './layout';
import type { PromoResources } from './resources';
import {
  FINAL_TEMPLATE,
  FIRST_TEMPLATE,
  RADIUS,
  SLOT_COUNT,
  TILT,
  GRADIENT,
  dragValue,
  formatAspectAt,
  projectAt,
  slotFillTime,
} from './story';
import { BEATS, PROMO_DURATION, STEPS, formatSequence, type PromoAspect, type SceneDef, type SceneId } from './timeline';

export interface SceneCtx {
  g: G;
  L: Layout;
  res: PromoResources;
  target: PromoAspect;
  /** Global time. */
  T: number;
  /** Scene-local time. */
  t: number;
  dur: number;
  /** Renders the editor project with the real engine at a design-space size (at global time unless `time` is given). */
  stage(project: Project, w: number, h: number, time?: number): CanvasImageSource | null;
  /** Live, placeholder template preview (320×240), like the panel's hover animation. */
  thumb(templateId: string, time: number): CanvasImageSource | null;
}

/* ---------- helpers ---------- */

interface Frame {
  x: number;
  y: number;
  k: number;
}

const gp = (F: Frame, x: number, y: number): [number, number] => [F.x + x * F.k, F.y + y * F.k];
const gc = (F: Frame, r: Rect): [number, number] => gp(F, r.x + r.w / 2, r.y + r.h / 2);
const local = (F: Frame, x: number, y: number): [number, number] => [(x - F.x) / F.k, (y - F.y) / F.k];

interface Anim {
  a: number;
  dy: number;
  s: number;
}

function enterExit(t: number, dur: number, delay: number): Anim {
  const i = easeOutQuint(seg(t, delay, delay + 0.9));
  const o = easeIn(seg(t, dur - 0.5, dur - 0.08));
  return { a: i * (1 - o), dy: (1 - i) * 56 - o * 30, s: 0.965 + 0.035 * i };
}

function withAnim(g: G, r: Rect, an: Anim, fn: () => void) {
  if (an.a <= 0.001) return;
  g.save();
  g.globalAlpha *= an.a;
  const [cx, cy] = center(r);
  g.translate(cx, cy + an.dy);
  g.scale(an.s, an.s);
  g.translate(-cx, -cy);
  fn();
  g.restore();
}

function inFrame(g: G, F: Frame, fn: () => void) {
  g.save();
  g.translate(F.x, F.y);
  g.scale(F.k, F.k);
  fn();
  g.restore();
}

/** Splits the UI box into a settings panel and a stage area. */
function split(L: Layout, natural: (wApp: number) => number, rowW = 320, maxColW = 640) {
  const { ui, k } = L;
  if (ui.w / ui.h > 1.1) {
    const pw = rowW * k;
    const ph = Math.min(natural(rowW) * k, ui.h);
    const gap = 44;
    return {
      panel: { x: ui.x, y: ui.y + (ui.h - ph) / 2, w: pw, h: ph },
      area: { x: ui.x + pw + gap, y: ui.y, w: ui.w - pw - gap, h: ui.h },
    };
  }
  const wApp = Math.min(ui.w / k, maxColW);
  const pw = wApp * k;
  const ph = Math.min(natural(wApp) * k, ui.h * 0.56);
  const gap = 40;
  return {
    panel: { x: ui.x + (ui.w - pw) / 2, y: ui.y + ui.h - ph, w: pw, h: ph },
    area: { x: ui.x, y: ui.y, w: ui.w, h: ui.h - ph - gap },
  };
}

type Key = [t: number, x: number, y: number];

function path(t: number, keys: Key[]): [number, number] {
  if (t <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 1; i < keys.length; i++) {
    const [t1, x1, y1] = keys[i];
    const [t0, x0, y0] = keys[i - 1];
    if (t <= t1) {
      const p = easeInOut(seg(t, t0, t1));
      return [lerp(x0, x1, p), lerp(y0, y1, p)];
    }
  }
  const l = keys[keys.length - 1];
  return [l[1], l[2]];
}

function pressAt(t: number, clicks: number[], drags: (readonly [number, number])[] = []) {
  let p = 0;
  for (const c of clicks) p = Math.max(p, 1 - Math.abs(t - c) / 0.11);
  for (const [a, b] of drags) p = Math.max(p, seg(t, a - 0.08, a) * (1 - seg(t, b, b + 0.08)));
  return clamp01(p);
}

function drawCursor(c: SceneCtx, pos: [number, number], clicks: number[], drags: (readonly [number, number])[] = []) {
  const { g, L, t, dur } = c;
  const a = 1 - easeIn(seg(t, dur - 0.5, dur - 0.1));
  withAlpha(g, a, () => {
    for (const ck of clicks) clickRipple(g, pos[0], pos[1], L.cursor, seg(t, ck, ck + 0.5));
    cursor(g, pos[0], pos[1], L.cursor, pressAt(t, clicks, drags));
  });
}

const offscreen = (L: Layout): [number, number] => [L.ui.x + L.ui.w + 90, L.ui.y + L.ui.h + 70];

function drawStage(
  c: SceneCtx,
  r: Rect,
  project: Project,
  o: { render?: Rect; overlay?: number; contentAlpha?: number; contentScale?: number } = {},
) {
  const { g, L } = c;
  const rad = 14 * L.k;
  g.save();
  shadow(g, 90, 36, 'rgba(0,0,0,0.6)');
  fillRR(g, r.x, r.y, r.w, r.h, rad, C.stage);
  g.restore();
  const src = o.render ?? r;
  const img = c.stage(project, src.w, src.h);
  g.save();
  rr(g, r.x, r.y, r.w, r.h, rad);
  g.clip();
  if (img) {
    const sc = Math.max(r.w / src.w, r.h / src.h) * (o.contentScale ?? 1);
    const dw = src.w * sc;
    const dh = src.h * sc;
    g.globalAlpha *= o.contentAlpha ?? 1;
    g.drawImage(img, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
  }
  g.restore();
  const ov = o.overlay ?? 0;
  if (ov > 0) {
    withAlpha(g, ov, () => {
      fillRR(g, r.x, r.y, r.w, r.h, rad, 'rgba(47,107,255,0.2)');
      strokeRR(g, r.x, r.y, r.w, r.h, rad, C.accent, 2 * L.k);
      text(g, 'Drop images to fill empty slots', r.x + r.w / 2, r.y + r.h / 2, {
        size: 14 * L.k,
        weight: 500,
        color: '#ffffff',
        align: 'center',
      });
    });
  }
  strokeRR(g, r.x, r.y, r.w, r.h, rad, C.lineStrong, 1.5);
}

/** Fades the bottom of a scrolling panel into the panel colour. */
function bottomFade(g: G, w: number, h: number, size = 36) {
  const gr = g.createLinearGradient(0, h - size, 0, h);
  gr.addColorStop(0, 'rgba(20,20,22,0)');
  gr.addColorStop(1, 'rgba(20,20,22,1)');
  g.fillStyle = gr;
  g.fillRect(1, h - size, w - 2, size - 1);
}

function sectionHeader(c: SceneCtx, w: number, title: string, withReset = false) {
  const { g, res } = c;
  let x = 16;
  if (withReset) {
    res.icon(g, 'reset', x + 6, 24, 12, C.faint);
    x += 22;
  }
  sectionLabel(g, title, x, 24);
  res.icon(g, 'chevronUp', w - 16 - 7, 24, 14, C.muted);
}

function colorRow(g: G, x: number, y: number, w: number, label: string, hex: string) {
  text(g, label, x, y + 16, { size: 12, color: C.muted });
  const sx = x + w - 36;
  fillRR(g, sx, y, 36, 32, 8, hex);
  strokeRR(g, sx, y, 36, 32, 8, C.lineStrong, 1);
  const hx = sx - 6 - 86;
  fillRR(g, hx, y, 86, 32, 8, C.panel2);
  strokeRR(g, hx, y, 86, 32, 8, C.line, 1);
  text(g, hex.toUpperCase(), hx + 8, y + 16.5, { size: 11, font: FONT_MONO, color: C.fg });
}

function drawImageCover(g: G, img: CanvasImageSource, iw: number, ih: number, r: Rect, radius: number, scale = 1) {
  g.save();
  rr(g, r.x, r.y, r.w, r.h, radius);
  g.clip();
  const sc = Math.max(r.w / iw, r.h / ih) * scale;
  const dw = iw * sc;
  const dh = ih * sc;
  g.drawImage(img, r.x + (r.w - dw) / 2, r.y + (r.h - dh) / 2, dw, dh);
  g.restore();
}

/* ---------- step text & chrome ---------- */

function titleOpts(L: Layout, size = L.title): TextOpts {
  return { size, weight: 600, font: FONT_DISPLAY, color: C.fg, ls: -size * 0.03, baseline: 'alphabetic' };
}

/** Masked word-by-word title reveal. Returns the height used. */
function revealTitle(g: G, lines: string[], x: number, y: number, o: TextOpts, t: number, start: number, out: number, align: 'left' | 'center' = 'left') {
  const lh = o.size * 1.04;
  let wi = 0;
  lines.forEach((line, li) => {
    const words = line.split(' ');
    const lineW = measure(g, line, o);
    let wx = align === 'center' ? x - lineW / 2 : x;
    const base = y + lh * li + o.size * 0.86;
    g.save();
    g.beginPath();
    g.rect(-10000, base - o.size * 1.05, 30000, o.size * 1.35);
    if (out <= 0) g.clip();
    for (const w of words) {
      const d = start + wi * 0.07;
      const p = easeOutQuint(seg(t, d, d + 0.75));
      withAlpha(g, p * (1 - out), () => {
        text(g, w, wx, base + (1 - p) * o.size * 0.9 - out * 24, { ...o, align: 'left' });
      });
      wx += measure(g, `${w} `, o);
      wi++;
    }
    g.restore();
  });
  return lines.length * lh;
}

export function drawStepText(c: SceneCtx, def: SceneDef) {
  const { g, L, t, dur } = c;
  const out = easeIn(seg(t, dur - 0.5, dur - 0.08));
  const R = L.text;
  const tOpts = titleOpts(L);
  const cOpts: TextOpts = { size: L.caption, color: C.muted, baseline: 'alphabetic' };
  const lines = wrap(g, def.title, R.w, tOpts);
  const capLines = wrapBalanced(g, def.caption, L.mode === 'row' ? Math.min(R.w, 560) : R.w, cOpts);
  const eyebrowH = L.eyebrow * 2.6;
  const capLH = L.caption * 1.45;
  const blockH = eyebrowH + lines.length * L.title * 1.04 + L.caption * 0.85 + capLines.length * capLH;
  let y = L.mode === 'row' ? R.y + (R.h - blockH) / 2 : R.y;

  const ea = easeOut(seg(t, 0.05, 0.5)) * (1 - out);
  withAlpha(g, ea, () => {
    const n = String(def.step).padStart(2, '0');
    const eo: TextOpts = { size: L.eyebrow, weight: 500, font: FONT_MONO, color: C.accent, ls: L.eyebrow * 0.12, baseline: 'alphabetic' };
    const ey = y + L.eyebrow - out * 24 + (1 - ea) * 10;
    text(g, `STEP ${n}`, R.x, ey, eo);
    const w = measure(g, `STEP ${n}`, eo);
    text(g, ` / 0${STEPS.length}`, R.x + w, ey, { ...eo, color: C.faint });
  });
  y += eyebrowH;
  y += revealTitle(g, lines, R.x, y, tOpts, t, 0.12, out);
  y += L.caption * 0.85;
  const ca = easeOut(seg(t, 0.55, 1.15));
  withAlpha(g, ca * (1 - out), () => {
    capLines.forEach((l, i) => text(g, l, R.x, y + capLH * i + L.caption - out * 24 + (1 - ca) * 18, cOpts));
  });
}

/** Six-segment step progress and brand watermark, shown during the steps. */
export function drawChrome(g: G, L: Layout, T: number) {
  const first = STEPS[0].start;
  const last = STEPS[STEPS.length - 1].end;
  const a = seg(T, first, first + 0.4) * (1 - seg(T, last - 0.45, last - 0.05));
  if (a <= 0) return;
  withAlpha(g, a, () => {
    const P = L.progress;
    const gap = 10;
    const w = (P.w - gap * (STEPS.length - 1)) / STEPS.length;
    STEPS.forEach((s, i) => {
      const x = P.x + i * (w + gap);
      fillRR(g, x, P.y, w, P.h, P.h / 2, 'rgba(236,236,238,0.12)');
      const f = clamp01((T - s.start) / (s.end - s.start));
      if (f > 0) fillRR(g, x, P.y, Math.max(P.h, w * f), P.h, P.h / 2, f >= 1 ? 'rgba(236,236,238,0.55)' : C.accent);
    });
    if (L.mark) {
      const m = L.mark;
      brandMark(g, m.x, m.y - m.size / 2, m.size);
      text(g, 'Gerakinaja', m.x + m.size * 1.25, m.y + 1, { size: m.size * 0.62, weight: 600, font: FONT_DISPLAY, color: C.fg, ls: -0.3 });
    }
  });
}

/* ---------- 01 · Pick a template ---------- */

function pickScene(c: SceneCtx) {
  const { g, L, res, t, dur, T, target } = c;
  const B = BEATS.pick;
  const { panel, area } = split(L, () => L.ui.h / L.k, 300);
  const F: Frame = { x: panel.x, y: panel.y, k: L.k };
  const PW = panel.w / L.k;
  const PH = panel.h / L.k;
  const cols = PW >= 480 ? 3 : 2;
  const pad = 16;
  const gapX = 10;
  const gapY = 12;
  const cw = (PW - pad * 2 - gapX * (cols - 1)) / cols;
  const th = cw * 0.75;
  const ch = th + 6 + 14;
  const top = 49;

  const items: { id: string; name: string; x: number; y: number }[] = [];
  const labels: { text: string; y: number }[] = [];
  let y = pad;
  for (const grp of res.gallery) {
    labels.push({ text: grp.label, y: y + 6 });
    y += 24;
    grp.ids.forEach((id, i) => {
      const name = TEMPLATES.find((d) => d.id === id)?.name ?? id;
      items.push({ id, name, x: pad + (i % cols) * (cw + gapX), y: y + Math.floor(i / cols) * (ch + gapY) });
    });
    y += Math.ceil(grp.ids.length / cols) * (ch + gapY) - gapY + 20;
  }
  const viewH = PH - top;
  const targetItem = items.find((i) => i.id === FINAL_TEMPLATE) ?? items[0];
  const maxScroll = Math.max(0, y - viewH);
  const targetScroll = clamp(targetItem.y - (viewH - ch) * 0.45, 0, maxScroll);
  const sy = targetScroll * easeInOut(seg(t, B.scroll[0], B.scroll[1]));
  const itemRect = (it: { x: number; y: number }, scroll: number): Rect => ({ x: it.x, y: top + it.y - scroll, w: cw, h: th });

  const stage = fit(area, aspectRatio('4:5'));
  const p1 = gc(F, itemRect(items[1], 0));
  const p2 = gc(F, itemRect(targetItem, targetScroll));
  const rest: [number, number] = [stage.x + stage.w * 0.8, stage.y + stage.h * 0.84];
  const pos = path(t, [
    [B.hoverMove[0], ...offscreen(L)],
    [B.hoverMove[1], ...p1],
    [B.move[0], ...p1],
    [B.move[1], ...p2],
    [3.55, ...p2],
    [4.35, ...rest],
  ]);
  const [lx, ly] = local(F, pos[0], pos[1]);
  const hovered =
    ly > top && ly < PH ? items.find((it) => inside(itemRect(it, sy), lx, ly))?.id ?? null : null;
  const selected = t >= B.click ? FINAL_TEMPLATE : FIRST_TEMPLATE;

  // Stage
  withAnim(g, stage, enterExit(t, dur, 0.1), () => {
    const b = Math.sin(Math.PI * seg(t, B.click, B.click + 0.4));
    drawStage(c, stage, projectAt(T, target), { contentAlpha: 1 - 0.85 * b, contentScale: 1 - 0.05 * b });
  });

  // Templates panel
  withAnim(g, panel, enterExit(t, dur, 0.22), () =>
    inFrame(g, F, () => {
      panelSurface(g, 0, 0, PW, PH);
      const tw = (PW - 16 - 4) / 2;
      fillRR(g, 8, 8, tw, 32, 8, C.panel2);
      const tab = (x: number, label: string, icon: 'grid' | 'layers', on: boolean) => {
        const w = measure(g, label, { size: 12, weight: 500 }) + 19;
        const sx = x + (tw - w) / 2;
        res.icon(g, icon, sx + 6.5, 24, 13, on ? C.fg : C.muted);
        text(g, label, sx + 19, 24.5, { size: 12, weight: 500, color: on ? C.fg : C.muted });
      };
      tab(8, 'Templates', 'grid', true);
      tab(12 + tw, 'Layers', 'layers', false);
      g.fillStyle = C.line;
      g.fillRect(1, 48, PW - 2, 1);

      g.save();
      rr(g, 0, 0, PW, PH, 16);
      g.clip();
      g.beginPath();
      g.rect(0, top, PW, PH - top);
      g.clip();
      for (const l of labels) sectionLabel(g, l.text, pad, top + l.y - sy);
      for (const it of items) {
        const r = itemRect(it, sy);
        if (r.y > PH || r.y + ch < top) continue;
        const isSel = it.id === selected;
        const isHover = it.id === hovered;
        const press = it.id === targetItem.id ? 1 - Math.min(1, Math.abs(t - B.click) / 0.12) : 0;
        g.save();
        if (press > 0) {
          const [cx, cy] = center(r);
          g.translate(cx, cy);
          g.scale(1 - press * 0.03, 1 - press * 0.03);
          g.translate(-cx, -cy);
        }
        fillRR(g, r.x, r.y, r.w, r.h, 12, C.panel2);
        const live = isHover ? c.thumb(it.id, T) : null;
        const img = live ?? res.thumbs.get(it.id);
        if (img) drawImageCover(g, img, 320, 240, r, 12, isHover ? 1.04 : 1);
        if (isSel) {
          const sp = easeOutBack(seg(t, it.id === FINAL_TEMPLATE ? B.click : -1, (it.id === FINAL_TEMPLATE ? B.click : -1) + 0.35));
          withAlpha(g, sp, () => {
            rr(g, r.x - 3.5, r.y - 3.5, r.w + 7, r.h + 7, 15);
            g.strokeStyle = C.accent;
            g.lineWidth = 2;
            g.stroke();
          });
        } else strokeRR(g, r.x, r.y, r.w, r.h, 12, isHover ? C.lineStrong : C.line, 1);
        text(g, it.name, r.x + 2, r.y + r.h + 13, {
          size: 11,
          weight: isSel ? 500 : 400,
          color: isSel || isHover ? C.fg : C.muted,
        });
        g.restore();
      }
      g.restore();
      bottomFade(g, PW, PH);
    }),
  );

  drawCursor(c, pos, [B.click]);
}

/* ---------- 02 · Drop your assets ---------- */

function mediaGeo(w: number) {
  const cols = w >= 480 ? 2 : 1;
  const rowH = 50;
  const gap = 6;
  const colGap = 8;
  const slotsY = 92;
  const rows = Math.ceil(SLOT_COUNT / cols);
  const colW = (w - 32 - colGap * (cols - 1)) / cols;
  const slot = (i: number): Rect => ({
    x: 16 + (cols === 1 ? 0 : (i % cols) * (colW + colGap)),
    y: slotsY + (cols === 1 ? i : Math.floor(i / cols)) * (rowH + gap),
    w: colW,
    h: rowH,
  });
  const buttonsY = slotsY + rows * (rowH + gap) - gap + 12;
  return { slot, buttonsY, h: buttonsY + 32 + 16 };
}

function dropScene(c: SceneCtx) {
  const { g, L, res, t, dur, T, target } = c;
  const B = BEATS.drop;
  // 4:3 is too short for a single column of eight slots; use the two-column media grid.
  const { panel, area } = split(L, (w) => mediaGeo(w).h, L.aspect === '4:3' ? 480 : 320);
  const F: Frame = { x: panel.x, y: panel.y, k: L.k };
  const PW = panel.w / L.k;
  const PH = panel.h / L.k;
  const geo = mediaGeo(PW);
  const stage = fit(area, aspectRatio('4:5'));
  const project = projectAt(T, target);

  const dropAt: [number, number] = [stage.x + stage.w * 0.52, stage.y + stage.h * 0.44];
  const restSlot = geo.slot(Math.min(SLOT_COUNT - 1, 4));
  const keys: Key[] = [
    [B.enter[0], ...offscreen(L)],
    [B.enter[1], ...dropAt],
    [B.drop + 0.4, ...dropAt],
    [3.4, ...gp(F, restSlot.x + restSlot.w * 0.72, restSlot.y + restSlot.h * 0.5)],
  ];
  const pos = path(t, keys);
  // First moment the dragged files are over the stage.
  let tEnter: number = B.enter[1];
  for (let s: number = B.enter[0]; s <= B.enter[1]; s += 1 / 60) {
    const [x, y] = path(s, keys);
    if (inside(stage, x, y)) {
      tEnter = s;
      break;
    }
  }
  const overlay = seg(t, tEnter, tEnter + 0.15) * (1 - seg(t, B.drop, B.drop + 0.18));

  withAnim(g, stage, enterExit(t, dur, 0.1), () => drawStage(c, stage, project, { overlay }));

  withAnim(g, panel, enterExit(t, dur, 0.22), () =>
    inFrame(g, F, () => {
      panelSurface(g, 0, 0, PW, PH);
      g.save();
      rr(g, 0, 0, PW, PH, 16);
      g.clip();
      sectionHeader(c, PW, `Media · ${SLOT_COUNT} slots`);
      fillRR(g, 16, 46, PW - 32, 34, 12, 'rgba(28,28,31,0.6)');
      text(g, 'Number of images', 26, 63.5, { size: 12, color: C.muted });
      res.icon(g, 'plus', PW - 16 - 16, 63, 13, C.muted);
      text(g, String(SLOT_COUNT), PW - 16 - 40, 63.5, { size: 12, font: FONT_MONO, color: C.fg, align: 'center' });
      res.icon(g, 'minus', PW - 16 - 64, 63, 13, C.muted);

      let filled = 0;
      for (let i = 0; i < SLOT_COUNT; i++) {
        const r = geo.slot(i);
        const ft = slotFillTime(i);
        const has = t >= ft;
        if (has) filled++;
        const flash = has ? 1 - seg(t, ft, ft + 0.7) : 0;
        fillRR(g, r.x, r.y, r.w, r.h, 12, 'rgba(28,28,31,0.6)');
        if (flash > 0) fillRR(g, r.x, r.y, r.w, r.h, 12, `rgba(47,107,255,${0.12 * flash})`);
        strokeRR(g, r.x, r.y, r.w, r.h, 12, flash > 0.05 ? `rgba(47,107,255,${0.35 + 0.65 * flash})` : C.line, 1);
        res.icon(g, 'grip', r.x + 13, r.y + r.h / 2, 14, C.faint);
        const tb: Rect = { x: r.x + 26, y: r.y + 5, w: 48, h: 40 };
        fillRR(g, tb.x, tb.y, tb.w, tb.h, 8, C.panel3);
        const sample = res.samples[i % res.samples.length];
        if (has && sample) {
          const p = easeOutBack(seg(t, ft, ft + 0.4));
          g.save();
          const [cx, cy] = center(tb);
          g.translate(cx, cy);
          g.scale(0.55 + 0.45 * p, 0.55 + 0.45 * p);
          g.translate(-cx, -cy);
          g.globalAlpha *= clamp01(p * 1.5);
          drawImageCover(g, sample.bitmap, sample.width, sample.height, tb, 8);
          g.restore();
        } else res.icon(g, 'plus', tb.x + tb.w / 2, tb.y + tb.h / 2, 14, C.faint);
        strokeRR(g, tb.x, tb.y, tb.w, tb.h, 8, C.line, 1);
        text(g, `Slot ${i + 1}`, tb.x + tb.w + 10, r.y + 18, { size: 12, weight: 500, color: C.fg });
        text(g, has && sample ? `${sample.width} × ${sample.height}` : 'Drop or click to add', tb.x + tb.w + 10, r.y + 34, {
          size: 11,
          color: C.faint,
        });
        if (has) res.icon(g, 'x', r.x + r.w - 16, r.y + r.h / 2, 13, C.faint);
      }
      const bw = (PW - 32 - 8) / 2;
      pillButton(g, 16, geo.buttonsY, 'Sample images', 'secondary', {
        w: bw,
        icon: (x, y) => res.icon(g, 'sparkles', x, y, 13, C.fg),
      });
      withAlpha(g, filled ? 1 : 0.4, () => pillButton(g, 24 + bw, geo.buttonsY, 'Clear images', 'secondary', { w: bw }));
      g.restore();
      if (geo.h > PH + 1) bottomFade(g, PW, PH);
    }),
  );

  // Dragged files
  const fileA = seg(t, B.enter[0], B.enter[0] + 0.2) * (1 - easeIn(seg(t, B.drop, B.drop + 0.28)));
  if (fileA > 0) {
    const shrink = 1 - 0.45 * easeIn(seg(t, B.drop, B.drop + 0.28));
    const fw = 92 * L.k;
    g.save();
    g.globalAlpha *= fileA;
    g.translate(pos[0], pos[1]);
    g.scale(shrink, shrink);
    const cards: [number, number, number, number][] = [
      [2, -12, 22, 34],
      [1, 9, 14, 24],
      [0, -3, 6, 14],
    ];
    for (const [idx, rot, ox, oy] of cards) {
      const s = res.samples[idx];
      if (!s) continue;
      const h = fw / (s.width / s.height);
      g.save();
      g.translate(ox * L.k * 0.8, oy * L.k * 0.8);
      g.rotate((rot * Math.PI) / 180);
      shadow(g, 24, 10, 'rgba(0,0,0,0.5)');
      fillRR(g, 0, 0, fw, h, 8, '#ffffff');
      noShadow(g);
      drawImageCover(g, s.bitmap, s.width, s.height, { x: 3, y: 3, w: fw - 6, h: h - 6 }, 6);
      g.restore();
    }
    const bx = 6 * L.k * 0.8 + fw;
    const by = 14 * L.k * 0.8;
    g.beginPath();
    g.arc(bx, by, 13 * L.k * 0.8, 0, Math.PI * 2);
    g.fillStyle = C.accent;
    g.fill();
    text(g, String(SLOT_COUNT), bx, by + 1, { size: 13 * L.k * 0.8, weight: 700, color: '#ffffff', align: 'center' });
    g.restore();
  }

  drawCursor(c, pos, [], [[B.enter[0] + 0.05, B.drop]]);
}

/* ---------- 03 · Tune to perfection ---------- */

interface TuneRow {
  key: string;
  label: string;
  min: number;
  max: number;
  value: number;
  fmt: (v: number) => string;
}

function tuneGeo(w: number) {
  const two = w >= 520;
  const colW = two ? (w - 32 - 24) / 2 : w - 32;
  const perCol = two ? 4 : 7;
  const row = (i: number) => ({ x: 16 + (two && i >= perCol ? colW + 24 : 0), y: 46 + (i % perCol) * 30, w: colW });
  const bgY = 46 + perCol * 30 + 6;
  const segRect: Rect = { x: 16, y: bgY + 18, w: two ? colW : w - 32, h: 24 };
  const colorY = bgY + 18 + 24 + 12;
  const h = colorY + (two ? 32 : 32 + 10 + 32) + 16;
  return { two, colW, row, bgY, segRect, colorY, h };
}

const thumbX = (r: { x: number; w: number }, pct: number) => r.x + 114 + (r.w - 114 - 8 - 46) * pct;

function tuneScene(c: SceneCtx) {
  const { g, L, t, dur, T, target } = c;
  const B = BEATS.tune;
  const { panel, area } = split(L, (w) => tuneGeo(w).h, 320);
  const F: Frame = { x: panel.x, y: panel.y, k: L.k };
  const PW = panel.w / L.k;
  const PH = panel.h / L.k;
  const geo = tuneGeo(PW);
  const stage = fit(area, aspectRatio('4:5'));

  const radius = dragValue(t, B.radius, RADIUS.from, RADIUS.to);
  const tilt = dragValue(t, B.tilt, TILT.from, TILT.to);
  const rows: TuneRow[] = [
    { key: 'padding', label: 'Padding', min: 0, max: 30, value: 6, fmt: (v) => `${v.toFixed(1)}%` },
    { key: 'radius', label: 'Corner radius', min: RADIUS.min, max: RADIUS.max, value: radius, fmt: (v) => `${v.toFixed(1)}%` },
    { key: 'size', label: 'Card size', min: 10, max: 100, value: 44, fmt: (v) => `${Math.round(v)}%` },
    { key: 'ring', label: 'Radius', min: 40, max: 200, value: 95, fmt: (v) => `${Math.round(v)}%` },
    { key: 'focus', label: 'Focus scale', min: 100, max: 160, value: 125, fmt: (v) => `${Math.round(v)}%` },
    { key: 'dim', label: 'Side dimming', min: 0, max: 100, value: 55, fmt: (v) => `${Math.round(v)}%` },
    { key: 'tilt', label: 'Tilt', min: TILT.min, max: TILT.max, value: tilt, fmt: (v) => `${Math.round(v)}°` },
  ];
  const pct = (r: TuneRow, v = r.value) => (v - r.min) / (r.max - r.min);
  const rRow = geo.row(1);
  const tRow = geo.row(6);
  const thumbG = (row: { x: number; y: number; w: number }, r: TuneRow, v: number) => gp(F, thumbX(row, pct(r, v)), row.y + 10);
  const segW = geo.segRect.w / 3;
  const gradBtn = gp(F, geo.segRect.x + segW * 1.5, geo.segRect.y + 12);
  const pos = path(t, [
    [0.45, ...offscreen(L)],
    [B.radius[0] - 0.06, ...thumbG(rRow, rows[1], RADIUS.from)],
    [B.radius[0], ...thumbG(rRow, rows[1], RADIUS.from)],
    [B.radius[1], ...thumbG(rRow, rows[1], RADIUS.to)],
    [B.radius[1] + 0.06, ...thumbG(rRow, rows[1], RADIUS.to)],
    [B.tilt[0] - 0.06, ...thumbG(tRow, rows[6], TILT.from)],
    [B.tilt[0], ...thumbG(tRow, rows[6], TILT.from)],
    [B.tilt[1], ...thumbG(tRow, rows[6], TILT.to)],
    [B.tilt[1] + 0.06, ...thumbG(tRow, rows[6], TILT.to)],
    [B.gradient - 0.12, ...gradBtn],
    [B.gradient + 0.5, ...gradBtn],
    [5.3, stage.x + stage.w * 0.82, stage.y + stage.h * 0.86],
  ]);
  const activeKey = t >= B.radius[0] && t <= B.radius[1] + 0.05 ? 'radius' : t >= B.tilt[0] && t <= B.tilt[1] + 0.05 ? 'tilt' : '';

  withAnim(g, stage, enterExit(t, dur, 0.1), () => drawStage(c, stage, projectAt(T, target)));

  withAnim(g, panel, enterExit(t, dur, 0.22), () =>
    inFrame(g, F, () => {
      panelSurface(g, 0, 0, PW, PH);
      g.save();
      rr(g, 0, 0, PW, PH, 16);
      g.clip();
      sectionHeader(c, PW, 'Cover Ring', true);
      rows.forEach((r, i) => {
        const p = geo.row(i);
        numberRow(g, p.x, p.y, p.w, r.label, pct(r), r.fmt(r.value), r.key === activeKey);
      });
      text(g, 'Background', 16, geo.bgY + 7, { size: 12, color: C.muted });
      const sel = easeInOut(seg(t, B.gradient, B.gradient + 0.2));
      const sr = geo.segRect;
      segmented(g, sr.x, sr.y, sr.w, sr.h, ['Colour', 'Gradient', 'Image'], sel);
      const gradOn = t >= B.gradient;
      const fade = gradOn ? easeOut(seg(t, B.gradient, B.gradient + 0.3)) : 1;
      withAlpha(g, fade, () => {
        if (!gradOn) colorRow(g, 16, geo.colorY, geo.two ? geo.colW : PW - 32, 'Colour', '#101014');
        else if (geo.two) {
          colorRow(g, 16, geo.colorY, geo.colW, 'From', GRADIENT.from);
          colorRow(g, 16 + geo.colW + 24, geo.colorY, geo.colW, 'To', GRADIENT.to);
        } else {
          colorRow(g, 16, geo.colorY, PW - 32, 'From', GRADIENT.from);
          colorRow(g, 16, geo.colorY + 42, PW - 32, 'To', GRADIENT.to);
        }
      });
      g.restore();
      if (geo.h > PH + 1) bottomFade(g, PW, PH);
    }),
  );

  drawCursor(c, pos, [B.gradient], [B.radius, B.tilt]);
}

/* ---------- 04 · Shape the easing ---------- */

function easeGeo(w: number) {
  const two = w >= 520;
  const colW = two ? (w - 32 - 20) / 2 : w - 32;
  const select: Rect = { x: 16, y: 64, w: colW, h: 32 };
  if (two) {
    const curve: Rect = { x: 16 + colW + 20, y: 46, w: colW, h: 170 };
    const motion: Rect = { x: 16, y: 128, w: colW, h: 28 };
    const direction: Rect = { x: 16, y: 188, w: colW, h: 28 };
    return { select, curve, motion, direction, h: 232 };
  }
  const curve: Rect = { x: 16, y: 110, w: colW, h: 138 };
  const motion: Rect = { x: 16, y: curve.y + curve.h + 32, w: colW, h: 28 };
  const direction: Rect = { x: 16, y: motion.y + 28 + 32, w: colW, h: 28 };
  return { select, curve, motion, direction, h: direction.y + 28 + 16 };
}

function curveValue(x: number, easing: string, stepped: boolean) {
  if (!stepped) return ease(easing, x);
  const hold = 0.4;
  return x < hold ? 0 : ease(easing === 'linear' ? 'smooth' : easing, (x - hold) / (1 - hold));
}

function easeScene(c: SceneCtx) {
  const { g, L, res, t, dur, T, target } = c;
  const B = BEATS.ease;
  const { panel, area } = split(L, (w) => easeGeo(w).h, 320);
  const F: Frame = { x: panel.x, y: panel.y, k: L.k };
  const PW = panel.w / L.k;
  const PH = panel.h / L.k;
  const geo = easeGeo(PW);
  const stage = fit(area, aspectRatio('4:5'));

  const options = EASING_OPTIONS.map((o) => o.label);
  const pop: Rect = { x: geo.select.x, y: geo.select.y + 36, w: geo.select.w, h: 8 + options.length * 28 };
  const itemRect = (i: number): Rect => ({ x: pop.x + 4, y: pop.y + 4 + i * 28, w: pop.w - 8, h: 28 });
  const segW = geo.motion.w / 2;
  const steppedBtn = gp(F, geo.motion.x + segW * 1.5, geo.motion.y + 14);
  const selC = gc(F, geo.select);
  const pos = path(t, [
    [0.45, ...offscreen(L)],
    [B.open - 0.1, ...selC],
    [B.open + 0.08, ...selC],
    [B.open + 0.35, ...gc(F, itemRect(1))],
    [B.open + 0.62, ...gc(F, itemRect(2))],
    [B.pick - 0.12, ...gc(F, itemRect(3))],
    [B.pick + 0.5, ...gc(F, itemRect(3))],
    [B.motion - 0.15, ...steppedBtn],
    [B.motion + 0.5, ...steppedBtn],
    [4.7, ...gp(F, geo.curve.x + geo.curve.w * 0.84, geo.curve.y + geo.curve.h * 0.88)],
  ]);
  const [lx, ly] = local(F, pos[0], pos[1]);
  const popA = easeOut(seg(t, B.open + 0.02, B.open + 0.16)) * (1 - seg(t, B.pick + 0.03, B.pick + 0.15));
  const hoverIdx = popA > 0 ? options.findIndex((_, i) => inside(itemRect(i), lx, ly)) : -1;
  const easing = t >= B.pick ? 'elastic' : 'smooth';
  const stepped = t >= B.motion;
  const morph1 = easeInOut(seg(t, B.pick, B.pick + 0.45));
  const morph2 = easeInOut(seg(t, B.motion, B.motion + 0.45));

  withAnim(g, stage, enterExit(t, dur, 0.1), () => drawStage(c, stage, projectAt(T, target)));

  withAnim(g, panel, enterExit(t, dur, 0.22), () =>
    inFrame(g, F, () => {
      panelSurface(g, 0, 0, PW, PH);
      sectionHeader(c, PW, 'Cover Ring', true);
      // Easing select
      text(g, 'Easing', geo.select.x, geo.select.y - 11, { size: 12, color: C.muted });
      const s = geo.select;
      const open = popA > 0.01;
      fillRR(g, s.x, s.y, s.w, s.h, 8, C.panel2);
      strokeRR(g, s.x, s.y, s.w, s.h, 8, open ? C.accent : C.line, 1);
      text(g, easing === 'elastic' ? 'Elastic' : 'Smooth', s.x + 10, s.y + 16.5, { size: 12, color: C.fg });
      res.icon(g, 'chevronDown', s.x + s.w - 17, s.y + 16, 14, C.muted);
      // Motion & direction
      text(g, 'Motion', geo.motion.x, geo.motion.y - 11, { size: 12, color: C.muted });
      const m = geo.motion;
      segmented(g, m.x, m.y, m.w, m.h, ['Continuous', 'Stepped'], morph2, 12);
      if (geo.direction.y + 28 <= PH) {
        const d = geo.direction;
        text(g, 'Direction', d.x, d.y - 11, { size: 12, color: C.muted });
        segmented(g, d.x, d.y, d.w, d.h, ['Left', 'Right'], 0, 12);
      }
      // Curve preview
      const cv = geo.curve;
      fillRR(g, cv.x, cv.y, cv.w, cv.h, 12, 'rgba(28,28,31,0.6)');
      strokeRR(g, cv.x, cv.y, cv.w, cv.h, 12, C.line, 1);
      text(g, 'Curve', cv.x + 12, cv.y + 16, { size: 11, color: C.muted });
      text(g, `${easing === 'elastic' ? 'Elastic' : 'Smooth'} · ${stepped ? 'Stepped' : 'Continuous'}`, cv.x + cv.w - 12, cv.y + 16, {
        size: 10.5,
        font: FONT_MONO,
        color: C.fg,
        align: 'right',
      });
      const gx = cv.x + 14;
      const gw = cv.w - 28;
      const gy = cv.y + 32;
      const gh = cv.h - 44;
      const vmin = -0.08;
      const vmax = 1.18;
      const Y = (v: number) => gy + gh - ((v - vmin) / (vmax - vmin)) * gh;
      g.save();
      g.setLineDash([3, 4]);
      g.strokeStyle = C.lineStrong;
      g.lineWidth = 1;
      for (const v of [0, 1]) {
        g.beginPath();
        g.moveTo(gx, Y(v));
        g.lineTo(gx + gw, Y(v));
        g.stroke();
      }
      g.restore();
      const val = (x: number) => {
        const a = curveValue(x, 'smooth', false);
        const b = curveValue(x, 'elastic', false);
        const cc = curveValue(x, 'elastic', true);
        return lerp(lerp(a, b, morph1), cc, morph2);
      };
      const N = 72;
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = i / N;
        const px = gx + gw * x;
        const py = Y(val(x));
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.save();
      g.lineTo(gx + gw, Y(vmin));
      g.lineTo(gx, Y(vmin));
      g.closePath();
      const fillG = g.createLinearGradient(0, gy, 0, gy + gh);
      fillG.addColorStop(0, 'rgba(47,107,255,0.22)');
      fillG.addColorStop(1, 'rgba(47,107,255,0)');
      g.fillStyle = fillG;
      g.fill();
      g.restore();
      g.beginPath();
      for (let i = 0; i <= N; i++) {
        const x = i / N;
        const px = gx + gw * x;
        const py = Y(val(x));
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.strokeStyle = C.accent;
      g.lineWidth = 2.25;
      g.lineJoin = 'round';
      g.stroke();
      // Travelling dot
      const ph = ((T % 1.6) + 1.6) % 1.6;
      const dx = clamp01(ph / 1.25);
      const dpx = gx + gw * dx;
      const dpy = Y(val(dx));
      g.fillStyle = 'rgba(236,236,238,0.12)';
      g.fillRect(dpx - 0.5, gy, 1, gh);
      g.beginPath();
      g.arc(dpx, dpy, 4.5, 0, Math.PI * 2);
      g.fillStyle = '#ffffff';
      g.fill();
      g.lineWidth = 2;
      g.strokeStyle = C.accent;
      g.stroke();
      // Dropdown
      if (popA > 0.01) {
        withAlpha(g, popA, () => {
          g.save();
          g.translate(pop.x, pop.y);
          g.scale(1, 0.94 + 0.06 * popA);
          g.translate(-pop.x, -pop.y);
          shadow(g, 28, 12, 'rgba(0,0,0,0.6)');
          fillRR(g, pop.x, pop.y, pop.w, pop.h, 10, C.panel3);
          noShadow(g);
          strokeRR(g, pop.x, pop.y, pop.w, pop.h, 10, C.lineStrong, 1);
          options.forEach((o, i) => {
            const r = itemRect(i);
            const hot = i === hoverIdx;
            if (hot) fillRR(g, r.x, r.y, r.w, r.h, 6, C.accent);
            const current = o === (easing === 'elastic' ? 'Elastic' : 'Smooth');
            if (current) res.icon(g, 'check', r.x + 12, r.y + 14, 12, hot ? '#ffffff' : C.fg);
            text(g, o, r.x + 26, r.y + 14.5, { size: 12, color: hot ? '#ffffff' : C.fg });
          });
          g.restore();
        });
      }
    }),
  );

  drawCursor(c, pos, [B.open, B.pick, B.motion]);
}

/* ---------- 05 · Switch the format ---------- */

function formatScene(c: SceneCtx) {
  const { g, L, t, dur, T, target } = c;
  const B = BEATS.format;
  const natural = () => 156;
  const { panel, area } = split(L, natural, 300, 440);
  const F: Frame = { x: panel.x, y: panel.y, k: L.k };
  const PW = panel.w / L.k;
  const PH = panel.h / L.k;
  const seq = formatSequence(target) as Aspect[];
  const { prev, cur, morph } = formatAspectAt(t, target);

  const gx = 16;
  const gy = 44;
  const gw = PW - 32;
  const bw = (gw - 8 - 4 * (ASPECTS.length - 1)) / ASPECTS.length;
  const btn = (a: Aspect): Rect => {
    const i = ASPECTS.indexOf(a);
    return { x: gx + 4 + i * (bw + 4), y: gy + 4, w: bw, h: 54 };
  };
  const pos = path(t, [
    [0.45, ...offscreen(L)],
    [B.clicks[0] - 0.14, ...gc(F, btn(seq[1]))],
    [B.clicks[0] + 0.35, ...gc(F, btn(seq[1]))],
    [B.clicks[1] - 0.14, ...gc(F, btn(seq[2]))],
    [B.clicks[1] + 0.35, ...gc(F, btn(seq[2]))],
    [B.clicks[2] - 0.14, ...gc(F, btn(seq[3]))],
    [B.clicks[2] + 0.45, ...gc(F, btn(seq[3]))],
    [5.1, ...gp(F, PW * 0.86, PH + 40)],
  ]);

  // Reserve room under the frame for its size label.
  const stageArea: Rect = { ...area, h: area.h - 36 * L.k };
  const r0 = fit(stageArea, aspectRatio(prev));
  const r1 = fit(stageArea, aspectRatio(cur));
  const frame = lerpRect(r0, r1, morph);
  const stageBox = fit(stageArea, aspectRatio('4:5'));
  withAnim(g, stageBox, enterExit(t, dur, 0.1), () => {
    drawStage(c, frame, projectAt(T, target), { render: r1 });
    const size = exportSize(cur, 1080);
    text(g, `${cur}  ·  ${size.width} × ${size.height}`, frame.x + frame.w / 2, frame.y + frame.h + 26 * L.k * 0.8, {
      size: 12 * L.k,
      font: FONT_MONO,
      color: C.muted,
      align: 'center',
    });
  });

  withAnim(g, panel, enterExit(t, dur, 0.22), () =>
    inFrame(g, F, () => {
      panelSurface(g, 0, 0, PW, PH);
      sectionLabel(g, 'Frame', 16, 24);
      fillRR(g, gx, gy, gw, 62, 12, C.panel2);
      for (const a of ASPECTS) {
        const r = btn(a);
        const on = a === cur;
        const pressed = seq.slice(1).some((sa, i) => sa === a && Math.abs(t - B.clicks[i]) < 0.12);
        g.save();
        if (pressed) {
          const [cx, cy] = center(r);
          g.translate(cx, cy);
          g.scale(0.95, 0.95);
          g.translate(-cx, -cy);
        }
        if (on) {
          fillRR(g, r.x, r.y, r.w, r.h, 8, C.panel3);
          strokeRR(g, r.x, r.y, r.w, r.h, 8, C.lineStrong, 1);
        }
        const ar = aspectRatio(a);
        const iw = ar >= 1 ? 18 : 18 * ar;
        const ih = ar >= 1 ? 18 / ar : 18;
        const col = on ? C.fg : C.faint;
        strokeRR(g, r.x + (r.w - iw) / 2, r.y + 8 + (22 - ih) / 2, iw, ih, 3, col, 1.5);
        text(g, a, r.x + r.w / 2, r.y + 42, { size: 10, weight: 500, color: col, align: 'center' });
        g.restore();
      }
      const size = exportSize(cur, 1080);
      text(g, 'Export size', 16, 130, { size: 12, color: C.muted });
      text(g, `${size.width} × ${size.height}`, PW - 16, 130, { size: 11, font: FONT_MONO, color: C.fg, align: 'right' });
    }),
  );

  drawCursor(c, pos, [...B.clicks]);
}

/* ---------- 06 · Export in seconds ---------- */

function exportScene(c: SceneCtx) {
  const { g, L, res, t, dur, T, target } = c;
  const B = BEATS.export;
  const ui = L.ui;
  const k = L.k;
  const HW = ui.w / k;
  const headerH = 56;
  const header: Rect = { x: ui.x, y: ui.y, w: ui.w, h: headerH * k };
  const HF: Frame = { x: ui.x, y: ui.y, k };
  const area: Rect = { x: ui.x, y: ui.y + header.h + 28, w: ui.w, h: ui.h - header.h - 28 };
  const stage = fit({ ...area, h: area.h - 40 }, aspectRatio(target));
  const size = exportSize(target, 1080);
  const fileName = `nexora-launch-${size.width}x${size.height}.mp4`;

  // Export button in header
  const exportW = measure(g, 'Export', { size: 12, weight: 500 }) + 28 + 20;
  const exportBtn: Rect = { x: HW - 12 - exportW, y: 12, w: exportW, h: 32 };

  // Dialog geometry (app px)
  const dk = k * 1.08;
  const DW = 400;
  const fy = 56;
  const fieldY = (i: number) => fy + i * 68;
  const infoY = fieldY(3);
  const msgY = infoY + 38 + 16;
  const footerY = msgY + 30;
  const DH = footerY + 32 + 16;
  const RUN_H = fy + 6 + 72 + 32 + 16;
  const D: Frame = { x: ui.x + (ui.w - DW * dk) / 2, y: area.y + (area.h - DH * dk) / 2, k: dk };
  const dialogRect: Rect = { x: D.x, y: D.y, w: DW * dk, h: DH * dk };
  const segW = (DW - 40) / 3;
  const fpsBtn: Rect = { x: 20 + segW * 2, y: fieldY(2) + 20, w: segW, h: 32 };
  const primaryW = measure(g, 'Export MP4', { size: 12, weight: 500 }) + 28 + 20;
  const primary: Rect = { x: DW - 20 - primaryW, y: footerY, w: primaryW, h: 32 };

  const running = t >= B.start + 0.08 && t < B.done;
  const done = t >= B.done;
  const progress = easeInOut(seg(t, B.start + 0.12, B.done - 0.08));
  const dlgA = easeOut(seg(t, B.open + 0.05, B.open + 0.3));
  const fpsSel = 1 + easeInOut(seg(t, B.fps, B.fps + 0.18));
  const fps = t >= B.fps ? 60 : 30;

  const pos = path(t, [
    [0.4, ...offscreen(L)],
    [B.open - 0.12, ...gc(HF, exportBtn)],
    [B.open + 0.25, ...gc(HF, exportBtn)],
    [B.fps - 0.15, ...gc(D, fpsBtn)],
    [B.fps + 0.2, ...gc(D, fpsBtn)],
    [B.start - 0.15, ...gc(D, primary)],
    [B.start + 0.3, ...gc(D, primary)],
    [3.4, ...gp(D, primary.x + primary.w + 26, primary.y + 70)],
  ]);

  const an = enterExit(t, dur, 0.1);
  withAnim(g, ui, an, () => {
    drawStage(c, stage, projectAt(T, target));
    inFrame(g, HF, () => {
      panelSurface(g, 0, 0, HW, headerH, 14);
      brandMark(g, 16, 15, 26);
      text(g, 'Gerakinaja', 48, 28.5, { size: 15, weight: 600, font: FONT_DISPLAY, color: C.fg, ls: -0.3 });
      if (HW >= 620) text(g, 'Nexora launch', HW / 2, 28.5, { size: 13, weight: 500, color: C.fg, align: 'center' });
      const press = 1 - Math.min(1, Math.abs(t - B.open) / 0.12);
      pillButton(g, exportBtn.x, exportBtn.y, 'Export', 'primary', {
        w: exportBtn.w,
        pressed: clamp01(press),
        icon: (x, y) => res.icon(g, 'download', x, y, 14, '#ffffff'),
      });
      res.icon(g, 'sun', exportBtn.x - 6 - 16, 28, 15, C.muted);
      const projW = measure(g, 'Projects', { size: 12, weight: 500 }) + 28 + 20;
      pillButton(g, exportBtn.x - 6 - 32 - 6 - projW, 12, 'Projects', 'ghost', {
        w: projW,
        icon: (x, y) => res.icon(g, 'folder', x, y, 14, C.muted),
      });
    });

    // Modal overlay
    if (dlgA > 0) {
      withAlpha(g, dlgA, () => fillRR(g, ui.x - 12, ui.y - 12, ui.w + 24, ui.h + 24, 24, 'rgba(0,0,0,0.55)'));
      withAnim(g, dialogRect, { a: dlgA, dy: (1 - dlgA) * 12, s: 0.96 + 0.04 * dlgA }, () =>
        inFrame(g, D, () => {
          // The dialog shrinks to fit the progress view while rendering, like the real dialog.
          const m = easeInOut(seg(t, B.start + 0.06, B.start + 0.36)) * (1 - easeInOut(seg(t, B.done - 0.02, B.done + 0.28)));
          const curH = lerp(DH, RUN_H, m);
          const fyNow = curH - 48;
          g.translate(0, (DH - curH) / 2);
          g.save();
          shadow(g, 50, 16, 'rgba(0,0,0,0.7)');
          fillRR(g, 0, 0, DW, curH, 16, C.panel);
          g.restore();
          strokeRR(g, 0, 0, DW, curH, 16, C.lineStrong, 1);
          rr(g, 0, 0, DW, curH, 16);
          g.clip();
          text(g, 'Export video', 20, 28, { size: 14, weight: 600, color: C.fg });
          if (!running) res.icon(g, 'x', DW - 28, 28, 16, C.muted);

          if (running) {
            g.globalAlpha *= seg(m, 0.85, 1);
            const y0 = fy + 6;
            spinner(g, 26.5, y0 + 8, 5.5, T, C.muted);
            text(g, 'Rendering frames…', 40, y0 + 8.5, { size: 12, color: C.muted });
            text(g, `${Math.round(progress * 100)}%`, DW - 20, y0 + 8.5, { size: 12, font: FONT_MONO, color: C.fg, align: 'right' });
            fillRR(g, 20, y0 + 26, DW - 40, 6, 3, C.panel3);
            if (progress > 0) fillRR(g, 20, y0 + 26, Math.max(6, (DW - 40) * progress), 6, 3, C.accent);
            text(g, `${size.width}×${size.height} · 60 fps · 10s. Keep this tab open.`, 20, y0 + 52, { size: 11, color: C.faint });
            pillButton(g, DW - 20 - 112, fyNow, 'Cancel export', 'secondary', { w: 112 });
          } else {
            g.globalAlpha *= 1 - seg(m, 0, 0.12);
            const field = (i: number, label: string, opts: string[], sel: number, right?: string) => {
              const y0 = fieldY(i);
              text(g, label, 20, y0 + 7, { size: 12, color: C.muted });
              if (right) text(g, right, DW - 20, y0 + 7, { size: 11, font: FONT_MONO, color: C.muted, align: 'right' });
              segmented(g, 20, y0 + 20, DW - 40, 32, opts, sel, 12);
            };
            field(0, 'Format', ['MP4', 'WebM'], 0);
            field(1, 'Resolution', ['720p', '1080p', '2K'], 1, `${size.width}×${size.height}`);
            field(2, 'Frame rate', ['24 fps', '30 fps', '60 fps'], fpsSel);
            fillRR(g, 20, infoY, DW - 40, 38, 12, C.panel2);
            text(g, `10s seamless loop · ${10 * fps} frames · no audio`, 32, infoY + 19.5, { size: 11, color: C.muted });
            if (done) {
              const a = easeOut(seg(t, B.done, B.done + 0.3));
              withAlpha(g, a, () => {
                res.icon(g, 'check', 27, msgY + 8, 14, C.emerald);
                text(g, 'Export complete — your download has started.', 42, msgY + 8.5, { size: 12, color: C.emerald });
              });
            }
            const ghostW = done ? 64 : 72;
            const pW = done ? measure(g, 'Export again', { size: 12, weight: 500 }) + 48 : primary.w;
            pillButton(g, DW - 20 - pW - 8 - ghostW, fyNow, done ? 'Close' : 'Cancel', 'ghost', { w: ghostW });
            const press = 1 - Math.min(1, Math.abs(t - B.start) / 0.12);
            pillButton(g, DW - 20 - pW, fyNow, done ? 'Export again' : 'Export MP4', 'primary', {
              w: pW,
              pressed: clamp01(press),
              icon: (x, y) => res.icon(g, 'download', x, y, 13, '#ffffff'),
            });
          }
        }),
      );
    }

    // Downloaded file chip
    const chipA = easeOutBack(seg(t, B.done + 0.15, B.done + 0.6), 1.2);
    if (chipA > 0) {
      const ck = k * 1.05;
      const cw = measure(g, fileName, { size: 13, weight: 500 }) + 84;
      const ch = 44;
      const cx = ui.x + (ui.w - cw * ck) / 2;
      const cy = ui.y + ui.h - ch * ck - 4 + (1 - chipA) * 40;
      withAlpha(g, clamp01(chipA), () =>
        inFrame(g, { x: cx, y: cy, k: ck }, () => {
          g.save();
          shadow(g, 30, 10, 'rgba(0,0,0,0.55)');
          fillRR(g, 0, 0, cw, ch, ch / 2, C.panel2);
          g.restore();
          strokeRR(g, 0, 0, cw, ch, ch / 2, C.lineStrong, 1);
          res.icon(g, 'file', 26, ch / 2, 17, C.accent);
          text(g, fileName, 44, ch / 2 + 0.5, { size: 13, weight: 500, color: C.fg });
          res.icon(g, 'circleCheck', cw - 22, ch / 2, 16, C.emerald);
        }),
      );
    }
  });

  drawCursor(c, pos, [B.open, B.fps, B.start]);
}

/* ---------- Intro & outro ---------- */

function lockup(g: G, x: number, y: number, size: number, t: number, align: 'left' | 'center' = 'left') {
  const wo: TextOpts = { size: size * 0.78, weight: 600, font: FONT_DISPLAY, color: C.fg, ls: -size * 0.02 };
  const ww = measure(g, 'Gerakinaja', wo);
  const bo: TextOpts = { size: size * 0.3, weight: 600, color: C.accent, ls: size * 0.02 };
  const bw = measure(g, 'BETA', bo) + size * 0.36;
  const total = size * 1.2 + ww + size * 0.3 + bw;
  const sx = align === 'center' ? x - total / 2 : x;
  const mp = easeOutBack(seg(t, 0.1, 0.85), 1.4);
  g.save();
  g.translate(sx + size / 2, y);
  g.scale(0.6 + 0.4 * clamp01(mp), 0.6 + 0.4 * clamp01(mp));
  g.globalAlpha *= clamp01(mp * 1.4);
  brandMark(g, -size / 2, -size / 2, size, mp);
  g.restore();
  const wp = easeOutQuint(seg(t, 0.35, 1.05));
  g.save();
  g.beginPath();
  g.rect(sx + size * 1.1, y - size, ww + size * 2 + bw, size * 2);
  g.clip();
  withAlpha(g, wp, () => {
    text(g, 'Gerakinaja', sx + size * 1.2 - (1 - wp) * size * 0.8, y + size * 0.03, wo);
    const bx = sx + size * 1.2 + ww + size * 0.3 - (1 - wp) * size * 0.8;
    const bh = size * 0.5;
    fillRR(g, bx, y - bh / 2, bw, bh, bh / 2, 'rgba(47,107,255,0.16)');
    text(g, 'BETA', bx + bw / 2, y + 1, { ...bo, align: 'center' });
  });
  g.restore();
}

function chipRow(g: G, items: string[], x: number, y: number, maxW: number, o: { size: number; t: number; start: number; out: number; numbered?: boolean; align?: 'left' | 'center' }) {
  const h = o.size * 2.5;
  const gap = o.size * 0.6;
  const padX = o.size * 1.05;
  const numO: TextOpts = { size: o.size * 0.82, weight: 500, font: FONT_MONO, color: C.accent };
  const labO: TextOpts = { size: o.size, weight: 500, color: C.fg };
  const widths = items.map((s, i) => {
    const n = o.numbered ? measure(g, `0${i + 1}`, numO) + o.size * 0.6 : 0;
    return n + measure(g, s, labO) + padX * 2;
  });
  // Greedy rows.
  const rows: number[][] = [];
  let cur: number[] = [];
  let cw = 0;
  widths.forEach((w, i) => {
    if (cur.length && cw + gap + w > maxW) {
      rows.push(cur);
      cur = [];
      cw = 0;
    }
    cw += (cur.length ? gap : 0) + w;
    cur.push(i);
  });
  if (cur.length) rows.push(cur);
  rows.forEach((row, ri) => {
    const rw = row.reduce((s, i) => s + widths[i], 0) + gap * (row.length - 1);
    let cx = o.align === 'center' ? x - rw / 2 : x;
    const cy = y + ri * (h + gap);
    for (const i of row) {
      const d = o.start + i * 0.09;
      const p = easeOutQuint(seg(o.t, d, d + 0.6));
      withAlpha(g, p * (1 - o.out), () => {
        const yy = cy + (1 - p) * o.size * 0.9 - o.out * 20;
        fillRR(g, cx, yy, widths[i], h, h / 2, 'rgba(20,20,22,0.92)');
        strokeRR(g, cx, yy, widths[i], h, h / 2, C.lineStrong, 1);
        let tx = cx + padX;
        if (o.numbered) {
          text(g, `0${i + 1}`, tx, yy + h / 2 + 1, numO);
          tx += measure(g, `0${i + 1}`, numO) + o.size * 0.6;
        }
        text(g, items[i], tx, yy + h / 2 + 1, labO);
      });
      cx += widths[i] + gap;
    }
  });
  return rows.length * (h + gap) - gap;
}

/** Project state at the end of the story: final template, every slot filled, target aspect. */
const PROMO_FINAL_T = PROMO_DURATION - 0.5;

/** Text-free opening/closing: the finished showcase alone, centred in the frame. */
function heroStage(c: SceneCtx, enter: number, exit: number) {
  const { g, L, target } = c;
  const stage = fit(L.ui, aspectRatio(target));
  const e = easeOutQuint(enter);
  const x = easeIn(exit);
  withAnim(g, stage, { a: easeOut(enter) * (1 - x), dy: (1 - e) * 50 - x * 30, s: 0.94 + 0.06 * e - 0.03 * x }, () =>
    drawStage(c, stage, projectAt(PROMO_FINAL_T, target)),
  );
}

function introScene(c: SceneCtx) {
  const { g, L, t, dur } = c;
  if (!L.showText) return heroStage(c, seg(t, 0.1, 1.1), seg(t, dur - 0.55, dur - 0.05));
  const out = easeIn(seg(t, dur - 0.55, dur - 0.05));
  const cx = L.W / 2;
  const tall = L.H > L.W;
  const head0 = tall ? 150 : L.aspect === '4:3' ? 128 : 144;
  // Keep the headline inside generous side margins in narrow formats.
  const head = Math.min(head0, (head0 * (L.W - 200)) / measure(g, 'How it works', titleOpts(L, head0)));
  const lock = tall ? 64 : 56;
  const capSize = tall ? 36 : 30;
  const chipSize = tall ? 26 : 20;
  const tOpts = titleOpts(L, head);
  const cap = 'Six steps from a few images to an animated showcase.';
  const capLines = wrapBalanced(g, cap, L.W - 160, { size: capSize });
  const chips = STEPS.map((s) => s.chip);
  const chipW = tall ? L.W - 120 : Math.min(L.W - 200, 1180);
  const chipRowsH = tall ? 3 * chipSize * 2.5 + 2 * chipSize * 0.6 : 2 * chipSize * 2.5 + chipSize * 0.6;
  const blockH = lock + head * 0.5 + head * 1.04 + capSize * 1.5 + capLines.length * capSize * 1.4 + head * 0.42 + chipRowsH;
  let y = (L.H - blockH) / 2;

  g.save();
  g.globalAlpha *= 1 - out;
  g.translate(0, -out * 30);
  lockup(g, cx, y + lock / 2, lock, t, 'center');
  y += lock + head * 0.5;
  revealTitle(g, ['How it works'], cx, y, { ...tOpts, align: 'center' }, t, 0.9, 0, 'center');
  y += head * 1.04 + capSize * 1.5;
  const ca = easeOut(seg(t, 1.35, 1.9));
  withAlpha(g, ca, () =>
    capLines.forEach((l, i) =>
      text(g, l, cx, y + i * capSize * 1.4 + (1 - ca) * 14, { size: capSize, color: C.muted, align: 'center', baseline: 'alphabetic' }),
    ),
  );
  y += capLines.length * capSize * 1.4 + head * 0.42 - capSize;
  chipRow(g, chips, cx, y, chipW, { size: chipSize, t, start: 1.85, out: 0, numbered: true, align: 'center' });
  g.restore();
}

function outroScene(c: SceneCtx) {
  const { g, L, t, T, target } = c;
  if (!L.showText) return heroStage(c, seg(t, 0.05, 0.95), 0);
  const R = L.text;
  const row = L.mode === 'row';
  const wide43 = L.aspect === '4:3';
  const lines = ['Your images,', 'in motion.'];
  const base = row ? L.title * 1.05 : L.title * 1.1;
  const widest = Math.max(...lines.map((l) => measure(g, l, titleOpts(L, base))));
  const tOpts = titleOpts(L, Math.min(base, (base * R.w) / widest));
  const capO: TextOpts = { size: L.caption, color: C.muted, baseline: 'alphabetic' };
  const capLines = wrapBalanced(g, 'Pick, drop, tune and export — no account, right in your browser.', row ? Math.min(R.w, 560) : R.w, capO);
  const lock = row ? 46 : wide43 ? 34 : 48;
  const chipSize = row ? 18 : 22;
  const showChips = !wide43;
  const chipsH = showChips ? chipSize * 2.5 * 2 + chipSize * 0.6 : 0;
  const capH = capLines.length * L.caption * 1.45;
  const blockH = lock * 1.9 + lines.length * tOpts.size * 1.04 + L.caption * 0.85 + capH + (showChips ? L.caption * 1.2 + chipsH : 0);
  const top = row ? R.y + (R.h - blockH) / 2 : wide43 ? 64 : 150;

  // Stage: right column in landscape, below the text otherwise.
  const area: Rect = row ? L.ui : { x: L.ui.x, y: top + blockH + 56, w: L.ui.w, h: L.H - (top + blockH + 56) - (wide43 ? 40 : 110) };
  const stage = fit(area, aspectRatio(target));
  withAnim(g, stage, { a: easeOut(seg(t, 0.05, 0.8)), dy: (1 - easeOutQuint(seg(t, 0.05, 0.95))) * 50, s: 0.95 + 0.05 * easeOutQuint(seg(t, 0.05, 0.95)) }, () =>
    drawStage(c, stage, projectAt(T, target)),
  );

  let y = top;
  lockup(g, R.x, y + lock / 2, lock, t);
  y += lock * 1.9;
  y += revealTitle(g, lines, R.x, y, tOpts, t, 0.5, 0);
  y += L.caption * 0.85;
  const ca = easeOut(seg(t, 0.95, 1.5));
  withAlpha(g, ca, () => capLines.forEach((l, i) => text(g, l, R.x, y + i * L.caption * 1.45 + L.caption + (1 - ca) * 16, capO)));
  y += capH + L.caption * 1.2;
  if (showChips) {
    chipRow(g, [`${TEMPLATES.length} templates`, '6 aspect ratios', 'MP4 · WebM', 'Up to 2K · 60 fps'], R.x, y, R.w, {
      size: chipSize,
      t,
      start: 1.3,
      out: 0,
    });
  }
}

export const SCENE_FNS: Record<SceneId, (c: SceneCtx) => void> = {
  intro: introScene,
  pick: pickScene,
  drop: dropScene,
  tune: tuneScene,
  ease: easeScene,
  format: formatScene,
  export: exportScene,
  outro: outroScene,
};
