/**
 * Canvas 2D drawing kit that reproduces Gerakinaja's dark editor UI (colours, type, controls)
 * so the promo can be rendered deterministically frame by frame.
 */
import { clamp } from '@/lib/math';

export type G = CanvasRenderingContext2D;

/** Dark theme tokens from src/index.css. */
export const C = {
  bg: '#0d0d0f',
  stage: '#111113',
  dot: '#26262b',
  panel: '#141416',
  panel2: '#1c1c1f',
  panel3: '#242428',
  line: '#222226',
  lineStrong: '#2e2e33',
  fg: '#ececee',
  muted: '#8c8c95',
  faint: '#5b5b63',
  accent: '#2f6bff',
  thumb: '#f2f2f4',
  emerald: '#10b981',
};

export const FONT_UI = "Inter, ui-sans-serif, system-ui, sans-serif";
export const FONT_DISPLAY = "'Space Grotesk', Inter, ui-sans-serif, sans-serif";
export const FONT_MONO = "'JetBrains Mono', ui-monospace, monospace";

/* ---------- easing & timing ---------- */
export const clamp01 = (v: number) => clamp(v, 0, 1);
/** Progress of t through [a, b], clamped to 0..1. */
export const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a || 1));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
export const easeOutQuint = (t: number) => 1 - Math.pow(1 - clamp01(t), 5);
export const easeIn = (t: number) => Math.pow(clamp01(t), 3);
export const easeInOut = (t: number) => {
  t = clamp01(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutBack = (t: number, s = 1.6) => {
  t = clamp01(t);
  return 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const center = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
export const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Largest rect of aspect `a` centred inside `area`. */
export function fit(area: Rect, a: number): Rect {
  let w = area.w;
  let h = w / a;
  if (h > area.h) {
    h = area.h;
    w = h * a;
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h };
}

export function lerpRect(a: Rect, b: Rect, t: number): Rect {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) };
}

/* ---------- shapes ---------- */
export function rr(g: G, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

export function fillRR(g: G, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  rr(g, x, y, w, h, r);
  g.fillStyle = fill;
  g.fill();
}

export function strokeRR(g: G, x: number, y: number, w: number, h: number, r: number, stroke: string, lw = 1) {
  rr(g, x + lw / 2, y + lw / 2, w - lw, h - lw, r);
  g.strokeStyle = stroke;
  g.lineWidth = lw;
  g.stroke();
}

export function withAlpha(g: G, a: number, fn: () => void) {
  if (a <= 0.001) return;
  g.save();
  g.globalAlpha *= clamp01(a);
  fn();
  g.restore();
}

export function shadow(g: G, blur: number, y: number, color = 'rgba(0,0,0,0.55)') {
  g.shadowColor = color;
  g.shadowBlur = blur;
  g.shadowOffsetX = 0;
  g.shadowOffsetY = y;
}

export function noShadow(g: G) {
  g.shadowColor = 'transparent';
  g.shadowBlur = 0;
  g.shadowOffsetY = 0;
}

/* ---------- text ---------- */
export interface TextOpts {
  size: number;
  weight?: number;
  color?: string;
  font?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  /** Letter spacing in px. */
  ls?: number;
}

type SpacingCtx = G & { letterSpacing?: string };

export function setFont(g: G, o: TextOpts) {
  g.font = `${o.weight ?? 400} ${o.size}px ${o.font ?? FONT_UI}`;
  g.fillStyle = o.color ?? C.fg;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = o.baseline ?? 'middle';
  const sg = g as SpacingCtx;
  if ('letterSpacing' in sg) sg.letterSpacing = `${o.ls ?? 0}px`;
}

export function text(g: G, s: string, x: number, y: number, o: TextOpts) {
  setFont(g, o);
  g.fillText(s, x, y);
  const sg = g as SpacingCtx;
  if (o.ls && 'letterSpacing' in sg) sg.letterSpacing = '0px';
}

export function measure(g: G, s: string, o: TextOpts) {
  setFont(g, o);
  const w = g.measureText(s).width;
  const sg = g as SpacingCtx;
  if (o.ls && 'letterSpacing' in sg) sg.letterSpacing = '0px';
  return w;
}

export function wrap(g: G, s: string, maxW: number, o: TextOpts): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && measure(g, next, o) > maxW) {
      lines.push(line);
      line = w;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wraps like `wrap`, then narrows the measure so lines are evenly filled (no one-word orphans). */
export function wrapBalanced(g: G, s: string, maxW: number, o: TextOpts): string[] {
  const base = wrap(g, s, maxW, o);
  if (base.length < 2) return base;
  let lo = maxW * 0.4;
  let hi = maxW;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (wrap(g, s, mid, o).length > base.length) lo = mid;
    else hi = mid;
  }
  return wrap(g, s, hi, o);
}

/** Uppercase section label (.section-label). */
export function sectionLabel(g: G, s: string, x: number, y: number, color = C.muted) {
  text(g, s.toUpperCase(), x, y, { size: 10.5, weight: 600, color, ls: 1.47 });
}

/* ---------- controls ---------- */

/** Floating panel surface. */
export function panelSurface(g: G, x: number, y: number, w: number, h: number, r = 16) {
  g.save();
  shadow(g, 60, 24, 'rgba(0,0,0,0.55)');
  fillRR(g, x, y, w, h, r, C.panel);
  g.restore();
  strokeRR(g, x, y, w, h, r, C.lineStrong, 1);
}

/**
 * Segmented control. `sel` may be fractional to animate the highlight between options.
 * Returns the option rects.
 */
export function segmented(
  g: G,
  x: number,
  y: number,
  w: number,
  h: number,
  labels: string[],
  sel: number,
  fontSize = 11,
): Rect[] {
  fillRR(g, x, y, w, h, 8, C.panel2);
  const pad = 2;
  const gap = 2;
  const n = labels.length;
  const bw = (w - pad * 2 - gap * (n - 1)) / n;
  const rects = labels.map((_, i) => ({ x: x + pad + i * (bw + gap), y: y + pad, w: bw, h: h - pad * 2 }));
  if (sel >= 0) {
    const hx = x + pad + sel * (bw + gap);
    fillRR(g, hx, y + pad, bw, h - pad * 2, 6, C.panel3);
    strokeRR(g, hx, y + pad, bw, h - pad * 2, 6, C.lineStrong, 1);
  }
  labels.forEach((l, i) => {
    const on = Math.abs(i - sel) < 0.5;
    const [cx, cy] = center(rects[i]);
    text(g, l, cx, cy + 0.5, { size: fontSize, weight: on ? 500 : 400, color: on ? C.fg : C.muted, align: 'center' });
  });
  return rects;
}

/** Slider track + thumb. Returns the thumb centre. */
export function slider(g: G, x: number, y: number, w: number, pct: number, active = false): [number, number] {
  const cy = y + 10;
  fillRR(g, x, cy - 1.5, w, 3, 1.5, C.panel3);
  fillRR(g, x, cy - 1.5, w * pct, 3, 1.5, 'rgba(236,236,238,0.22)');
  const tx = x + w * pct;
  const s = active ? 1.08 : 1;
  g.save();
  g.translate(tx, cy);
  g.scale(s, s);
  shadow(g, 3, 1, 'rgba(0,0,0,0.35)');
  fillRR(g, -11, -7, 22, 14, 7, C.thumb);
  noShadow(g);
  g.fillStyle = '#737373';
  g.fillRect(-1.5, -3, 1, 6);
  g.fillRect(1, -3, 1, 6);
  g.restore();
  return [tx, cy];
}

export function diamond(g: G, cx: number, cy: number, state: 'none' | 'on' = 'none') {
  g.save();
  g.translate(cx, cy);
  g.rotate(Math.PI / 4);
  rr(g, -4.5, -4.5, 9, 9, 1.5);
  if (state === 'on') {
    g.fillStyle = C.accent;
    g.fill();
  } else {
    g.strokeStyle = C.faint;
    g.lineWidth = 1;
    g.stroke();
  }
  g.restore();
}

/** NumberControl row: [◇] Label —o— value. Returns thumb centre. */
export function numberRow(
  g: G,
  x: number,
  y: number,
  w: number,
  label: string,
  pct: number,
  value: string,
  active = false,
): [number, number] {
  diamond(g, x + 10, y + 10);
  text(g, label, x + 28, y + 10.5, { size: 12, color: active ? C.fg : C.muted });
  const sx = x + 28 + 78 + 8;
  const sw = w - (28 + 78 + 8) - 8 - 46;
  const thumb = slider(g, sx, y, sw, pct, active);
  text(g, value, x + w, y + 10.5, { size: 11, font: FONT_MONO, color: active ? C.fg : C.muted, align: 'right' });
  return thumb;
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function pillButton(
  g: G,
  x: number,
  y: number,
  label: string,
  variant: ButtonVariant,
  opts: { icon?: (cx: number, cy: number, color: string) => void; w?: number; h?: number; pressed?: number } = {},
): Rect {
  const h = opts.h ?? 32;
  const iconW = opts.icon ? 20 : 0;
  const w = opts.w ?? Math.ceil(measure(g, label, { size: 12, weight: 500 }) + 28 + iconW);
  const press = opts.pressed ?? 0;
  g.save();
  const cx = x + w / 2;
  const cy = y + h / 2;
  g.translate(cx, cy);
  g.scale(1 - press * 0.04, 1 - press * 0.04);
  g.translate(-cx, -cy);
  if (variant === 'primary') {
    fillRR(g, x, y, w, h, h / 2, C.accent);
    if (press) fillRR(g, x, y, w, h, h / 2, `rgba(255,255,255,${0.12 * press})`);
  } else if (variant === 'secondary') {
    fillRR(g, x, y, w, h, h / 2, C.panel2);
    strokeRR(g, x, y, w, h, h / 2, C.line, 1);
  }
  const color = variant === 'primary' ? '#ffffff' : variant === 'ghost' ? C.muted : C.fg;
  const contentW = measure(g, label, { size: 12, weight: 500 }) + iconW;
  let tx = x + (w - contentW) / 2;
  if (opts.icon) {
    opts.icon(tx + 7, cy, color);
    tx += iconW;
  }
  text(g, label, tx, cy + 0.5, { size: 12, weight: 500, color });
  g.restore();
  return { x, y, w, h };
}

/** The two-card brand mark from the header (26×26 design box at `size`). */
export function brandMark(g: G, x: number, y: number, size: number, spread = 1) {
  const s = size / 26;
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.save();
  g.translate(9, 14.5);
  g.rotate((-12 * spread * Math.PI) / 180);
  fillRR(g, -6, -7.5, 12, 15, 3, 'rgba(236,236,238,0.25)');
  g.restore();
  g.save();
  g.translate(14, 11.5);
  g.rotate((8 * spread * Math.PI) / 180);
  fillRR(g, -6, -7.5, 12, 15, 3, C.accent);
  g.restore();
  g.restore();
}

/** Pointer cursor with press feedback. (x, y) is the hotspot. */
export function cursor(g: G, x: number, y: number, size: number, press = 0) {
  const s = (size / 24) * (1 - press * 0.12);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadow(g, 6, 2, 'rgba(0,0,0,0.45)');
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 21);
  g.lineTo(5.2, 16.2);
  g.lineTo(8.6, 23.6);
  g.lineTo(12.2, 22);
  g.lineTo(8.9, 14.8);
  g.lineTo(15.8, 14.6);
  g.closePath();
  g.fillStyle = '#ffffff';
  g.fill();
  noShadow(g);
  g.lineJoin = 'round';
  g.lineWidth = 1.4;
  g.strokeStyle = '#0b0b0d';
  g.stroke();
  g.restore();
}

/** Expanding ring shown when the cursor clicks. `p` is 0..1 progress since the click. */
export function clickRipple(g: G, x: number, y: number, size: number, p: number) {
  if (p <= 0 || p >= 1) return;
  g.save();
  g.beginPath();
  g.arc(x, y, size * (0.3 + easeOut(p) * 1.1), 0, Math.PI * 2);
  g.strokeStyle = `rgba(255,255,255,${0.55 * (1 - p)})`;
  g.lineWidth = size * 0.08;
  g.stroke();
  g.restore();
}

/** Simple spinner like lucide Loader2. */
export function spinner(g: G, cx: number, cy: number, r: number, t: number, color: string) {
  g.save();
  g.translate(cx, cy);
  g.rotate(t * Math.PI * 2 * 1.2);
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 1.5);
  g.strokeStyle = color;
  g.lineWidth = r * 0.28;
  g.lineCap = 'round';
  g.stroke();
  g.restore();
}
