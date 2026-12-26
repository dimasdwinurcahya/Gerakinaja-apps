import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Clapperboard,
  Download,
  FileVideo,
  FolderOpen,
  GripVertical,
  ImagePlus,
  Layers,
  LayoutGrid,
  Minus,
  Pause,
  Plus,
  Redo2,
  RotateCcw,
  SkipBack,
  Sparkles,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import { Engine } from '@/engine/renderer';
import { registerMemoryAsset } from '@/persistence/assets';
import { renderBrandSamples } from '@/state/brandSamples';
import { createProject, makeSlots } from '@/state/defaults';
import { TEMPLATES } from '@/templates/registry';
import { C, type G } from './kit';

const ICONS = {
  check: Check,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  circleCheck: CircleCheck,
  clapperboard: Clapperboard,
  download: Download,
  file: FileVideo,
  folder: FolderOpen,
  grip: GripVertical,
  imagePlus: ImagePlus,
  layers: Layers,
  grid: LayoutGrid,
  minus: Minus,
  pause: Pause,
  plus: Plus,
  redo: Redo2,
  reset: RotateCcw,
  skipBack: SkipBack,
  sparkles: Sparkles,
  sun: Sun,
  undo: Undo2,
  x: X,
} satisfies Record<string, ComponentType<{ size?: number; color?: string; strokeWidth?: number }>>;

export type IconName = keyof typeof ICONS;

const ICON_COLORS = [C.fg, C.muted, C.faint, '#ffffff', C.accent, C.emerald];

export const SAMPLE_COUNT = 8;
export const assetId = (i: number) => `promo-sample-${i}`;

export interface PromoResources {
  samples: { bitmap: ImageBitmap; width: number; height: number }[];
  /** Static placeholder thumbnails (320×240) keyed by template id. */
  thumbs: Map<string, HTMLCanvasElement>;
  /** Templates shown in the Templates panel, in panel order, grouped by category label. */
  gallery: { label: string; ids: string[] }[];
  icon(g: G, name: IconName, cx: number, cy: number, size: number, color: string): void;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function loadIcons() {
  const map = new Map<string, HTMLImageElement>();
  await Promise.all(
    (Object.keys(ICONS) as IconName[]).flatMap((name) =>
      ICON_COLORS.map(async (color) => {
        const svg = renderToStaticMarkup(createElement(ICONS[name], { size: 96, color, strokeWidth: 2 }));
        const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
        map.set(`${name}|${color}`, img);
      }),
    ),
  );
  return map;
}

async function loadFonts() {
  const faces = [
    '400 16px Inter',
    '500 16px Inter',
    '600 16px Inter',
    '700 16px Inter',
    '500 16px "Space Grotesk"',
    '600 16px "Space Grotesk"',
    '700 16px "Space Grotesk"',
    '400 16px "JetBrains Mono"',
    '500 16px "JetBrains Mono"',
  ];
  try {
    await Promise.all(faces.map((f) => document.fonts.load(f)));
    await document.fonts.ready;
  } catch {
    /* fall back to system fonts */
  }
}

function galleryGroups() {
  const by = (cat: string) => TEMPLATES.filter((t) => t.category === cat).map((t) => t.id);
  return [
    { label: '3D & Perspective', ids: by('3d') },
    { label: 'Multiscene', ids: by('multiscene').slice(0, 6) },
  ];
}

async function renderThumbs(ids: string[]) {
  const out = new Map<string, HTMLCanvasElement>();
  let engine: Engine | null = null;
  try {
    engine = new Engine(320, 240);
    for (const id of ids) {
      const def = TEMPLATES.find((t) => t.id === id)!;
      const p = createProject();
      p.templateId = id;
      p.aspect = '4:3';
      p.slots = makeSlots(def.defaultSlots);
      p.background = { type: 'gradient', from: '#26262c', to: '#141417', angle: 160 };
      p.shared.padding = 4;
      engine.render(p, p.duration * 0.37, { placeholders: true, overlays: false });
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 240;
      c.getContext('2d')!.drawImage(engine.canvas, 0, 0);
      out.set(id, c);
    }
  } finally {
    engine?.dispose();
  }
  return out;
}

let pending: Promise<PromoResources> | null = null;

/** Loads everything the promo renderer needs (once per session). */
export function loadPromoResources(): Promise<PromoResources> {
  pending ??= (async () => {
    await loadFonts();
    const [icons, blobs] = await Promise.all([loadIcons(), renderBrandSamples(SAMPLE_COUNT)]);
    const samples = await Promise.all(
      blobs.map(async (b, i) => {
        const a = await registerMemoryAsset(assetId(i), b);
        return { bitmap: a.bitmap, width: a.width, height: a.height };
      }),
    );
    const gallery = galleryGroups();
    const thumbs = await renderThumbs(gallery.flatMap((g) => g.ids));
    return {
      samples,
      thumbs,
      gallery,
      icon(g, name, cx, cy, size, color) {
        const img = icons.get(`${name}|${color}`) ?? icons.get(`${name}|${C.fg}`);
        if (img) g.drawImage(img, cx - size / 2, cy - size / 2, size, size);
      },
    };
  })();
  pending.catch(() => (pending = null));
  return pending;
}
