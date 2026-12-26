import type { Rect } from './kit';
import type { PromoAspect } from './timeline';

/** Design-space layout. The short side is always 1080 design px; output scales uniformly. */
export interface Layout {
  aspect: PromoAspect;
  /** Titles, captions, step progress and watermark are drawn. */
  showText: boolean;
  W: number;
  H: number;
  mode: 'row' | 'col';
  progress: Rect;
  text: Rect;
  ui: Rect;
  /** App px → design px scale for recreated UI. */
  k: number;
  title: number;
  caption: number;
  eyebrow: number;
  mark: { x: number; y: number; size: number } | null;
  cursor: number;
}

export function promoSize(aspect: PromoAspect, short: number) {
  const even = (n: number) => Math.round(n / 2) * 2;
  if (aspect === '16:9') return { width: even((short * 16) / 9), height: short };
  if (aspect === '4:3') return { width: even((short * 4) / 3), height: short };
  return { width: short, height: even((short * 16) / 9) };
}

/**
 * Without text the editor frame takes over the canvas: the UI box is enlarged and centred so the
 * panel + stage group sits in the middle (sized so a 4:5 stage exactly fills the stage area).
 */
const FRAME_ONLY_UI: Record<PromoAspect, Rect> = {
  '16:9': { x: 324, y: 72, w: 1272, h: 936 },
  '9:16': { x: 56, y: 200, w: 968, h: 1520 },
  '4:3': { x: 122, y: 80, w: 1196, h: 920 },
};

export function layoutFor(aspect: PromoAspect, text = true): Layout {
  const base = textLayout(aspect);
  return text ? base : { ...base, showText: false, ui: FRAME_ONLY_UI[aspect], mark: null };
}

function textLayout(aspect: PromoAspect): Layout {
  if (aspect === '16:9') {
    return {
      aspect,
      showText: true,
      W: 1920,
      H: 1080,
      mode: 'row',
      progress: { x: 104, y: 104, w: 520, h: 4 },
      text: { x: 104, y: 150, w: 540, h: 800 },
      ui: { x: 712, y: 96, w: 1112, h: 888 },
      k: 1.5,
      title: 88,
      caption: 29,
      eyebrow: 20,
      mark: { x: 104, y: 952, size: 30 },
      cursor: 36,
    };
  }
  if (aspect === '9:16') {
    return {
      aspect,
      showText: true,
      W: 1080,
      H: 1920,
      mode: 'col',
      progress: { x: 72, y: 104, w: 936, h: 5 },
      text: { x: 72, y: 176, w: 936, h: 480 },
      ui: { x: 56, y: 640, w: 968, h: 1150 },
      k: 1.6,
      title: 100,
      caption: 35,
      eyebrow: 24,
      mark: { x: 72, y: 1830, size: 34 },
      cursor: 40,
    };
  }
  return {
    aspect,
    showText: true,
    W: 1440,
    H: 1080,
    mode: 'col',
    progress: { x: 88, y: 64, w: 1264, h: 4 },
    text: { x: 88, y: 104, w: 1264, h: 220 },
    ui: { x: 88, y: 344, w: 1264, h: 680 },
    k: 1.3,
    title: 68,
    caption: 26,
    eyebrow: 18,
    mark: null,
    cursor: 32,
  };
}
