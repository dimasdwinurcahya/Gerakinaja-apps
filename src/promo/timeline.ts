import { TEMPLATES } from '@/templates/registry';

export type PromoAspect = '16:9' | '9:16' | '4:3';
export const PROMO_ASPECTS: PromoAspect[] = ['16:9', '9:16', '4:3'];

export const PROMO_DURATION = 45;
export const PROMO_FPS = 60;
export const PROMO_FRAMES = PROMO_DURATION * PROMO_FPS;

export type SceneId = 'intro' | 'pick' | 'drop' | 'tune' | 'ease' | 'format' | 'export' | 'outro';

export interface SceneDef {
  id: SceneId;
  start: number;
  end: number;
  /** 1-based step number for the six "how it works" steps. */
  step?: number;
  title: string;
  caption: string;
  chip: string;
}

export const SCENES: SceneDef[] = [
  { id: 'intro', start: 0, end: 4, title: 'How it works', caption: '', chip: 'Intro' },
  {
    id: 'pick',
    start: 4,
    end: 10,
    step: 1,
    title: 'Pick a template',
    caption: `Start from ${TEMPLATES.length} animated layouts — 3D rings, orbits, grids, bento and more.`,
    chip: 'Pick a template',
  },
  {
    id: 'drop',
    start: 10,
    end: 16,
    step: 2,
    title: 'Drop your assets',
    caption: 'Drag your images onto the stage. Every slot fills in instantly.',
    chip: 'Drop your assets',
  },
  {
    id: 'tune',
    start: 16,
    end: 22,
    step: 3,
    title: 'Tune to perfection',
    caption: 'Dial in radius, tilt and background with a live preview.',
    chip: 'Tune to perfection',
  },
  {
    id: 'ease',
    start: 22,
    end: 28,
    step: 4,
    title: 'Shape the easing',
    caption: 'Linear, smooth, snappy or elastic — continuous or stepped.',
    chip: 'Shape the easing',
  },
  {
    id: 'format',
    start: 28,
    end: 34,
    step: 5,
    title: 'Switch the format',
    caption: 'From 9:16 stories to 16:9 widescreen in one click.',
    chip: 'Switch the format',
  },
  {
    id: 'export',
    start: 34,
    end: 40,
    step: 6,
    title: 'Export in seconds',
    caption: 'MP4 or WebM up to 2K at 60 fps, rendered right in your browser.',
    chip: 'Export in seconds',
  },
  { id: 'outro', start: 40, end: 45, title: 'Your images, in motion.', caption: '', chip: 'Outro' },
];

export const STEPS = SCENES.filter((s) => s.step);

export function sceneAt(t: number): SceneDef {
  for (const s of SCENES) if (t < s.end) return s;
  return SCENES[SCENES.length - 1];
}

export function scene(id: SceneId): SceneDef {
  return SCENES.find((s) => s.id === id)!;
}

/** Scene-local interaction times (seconds from the scene start). UI and stage both read these. */
export const BEATS = {
  pick: { scroll: [1.0, 2.1] as const, hoverMove: [0.55, 1.0] as const, move: [2.35, 2.9] as const, click: 3.05, swap: 3.25 },
  drop: { enter: [0.55, 1.75] as const, drop: 2.15, fill0: 2.35, fillStep: 0.1 },
  tune: { radius: [1.05, 2.05] as const, tilt: [2.55, 3.55] as const, gradient: 4.35 },
  ease: { open: 0.95, pick: 1.95, motion: 3.45 },
  format: { clicks: [1.0, 2.4, 3.8] as const, morph: 0.5 },
  export: { open: 0.9, fps: 1.85, start: 2.6, done: 4.35 },
};

/** Aspect sequence clicked in the "Switch the format" step; always ends on the video's own aspect. */
export function formatSequence(target: PromoAspect): ['4:5', string, string, string] {
  if (target === '9:16') return ['4:5', '16:9', '1:1', '9:16'];
  if (target === '4:3') return ['4:5', '9:16', '1:1', '4:3'];
  return ['4:5', '9:16', '1:1', '16:9'];
}

/* ---------- Video variants ---------- */

export type PromoVariant = 'how-it-works' | 'loop' | 'launch';
export const PROMO_VARIANTS: PromoVariant[] = ['how-it-works', 'loop', 'launch'];

export interface Chapter {
  id: string;
  start: number;
  end: number;
  label: string;
  /** Optional step number shown in the transport/chapter list. */
  num?: number;
}

export interface VariantDef {
  id: PromoVariant;
  name: string;
  blurb: string;
  duration: number;
  frames: number;
  /** Last frame flows straight back into the first. */
  loop: boolean;
  chapters: Chapter[];
  file: string;
  /** Has a soundtrack (sound effects + narrator). */
  audio: boolean;
}

/** 30 s promo loop: opens and closes on the full dashboard so it repeats without a cut. */
export const LOOP_DURATION = 30;
export const LOOP_CHAPTERS: Chapter[] = [
  { id: 'logo', start: 0, end: 3, label: 'Logo' },
  { id: 'hero', start: 3, end: 4, label: 'Dashboard' },
  { id: 'templates', start: 4, end: 9, label: 'Templates', num: 1 },
  { id: 'media', start: 9, end: 14, label: 'Media', num: 2 },
  { id: 'style', start: 14, end: 19, label: 'Style', num: 3 },
  { id: 'format', start: 19, end: 24, label: 'Format', num: 4 },
  { id: 'export', start: 24, end: 27.5, label: 'Export', num: 5 },
  { id: 'return', start: 27.5, end: 28.4, label: 'Back to dashboard' },
  { id: 'logo-out', start: 28.4, end: 30, label: 'Back to logo' },
];

/** 30 s SaaS launch film: dashboard → problem → solution → dashboard, with sound and narration. */
export const LAUNCH_DURATION = 30;
export const LAUNCH_CHAPTERS: Chapter[] = [
  { id: 'open', start: 0, end: 0.5, label: 'Dashboard' },
  { id: 'deserve', start: 0.5, end: 2.7, label: 'Your images deserve better' },
  { id: 'static', start: 2.7, end: 4.6, label: 'Static screenshots', num: 1 },
  { id: 'clunky', start: 4.6, end: 6.2, label: 'Clunky editors', num: 2 },
  { id: 'hours', start: 6.2, end: 9.6, label: 'Hours of keyframes', num: 3 },
  { id: 'turn', start: 9.6, end: 12, label: 'A better way' },
  { id: 'meet', start: 12, end: 14.2, label: 'Meet Gerakinaja' },
  { id: 'make', start: 14.2, end: 17, label: 'Templates & images', num: 4 },
  { id: 'formats', start: 17, end: 19.6, label: 'Every format', num: 5 },
  { id: 'export', start: 19.6, end: 24.4, label: 'Export in seconds', num: 6 },
  { id: 'cta', start: 24.4, end: 28.6, label: 'Your images, in motion' },
  { id: 'close', start: 28.6, end: 30, label: 'Back to dashboard' },
];

/** Narrator lines; timings match the baked narration track (src/promo/audio/narration-en.mp3). */
export const NARRATION: { start: number; dur: number; text: string }[] = [
  { start: 0.6, dur: 2.04, text: 'Your images deserve better.' },
  { start: 2.7, dur: 1.9, text: 'Static screenshots.' },
  { start: 4.6, dur: 1.55, text: 'Clunky editors.' },
  { start: 6.2, dur: 3.27, text: 'Hours of keyframes, for seconds of motion.' },
  { start: 9.6, dur: 2.1, text: 'There has to be a better way.' },
  { start: 12.3, dur: 1.65, text: 'Meet Gerakinaja.' },
  { start: 14.2, dur: 2.65, text: 'Pick a template. Drop your images.' },
  { start: 17.0, dur: 2.23, text: 'Every format. One click.' },
  { start: 19.6, dur: 3.15, text: 'Export in seconds, right in your browser.' },
  { start: 24.4, dur: 3.19, text: 'Gerakinaja. Your images, in motion.' },
];

export const VARIANTS: Record<PromoVariant, VariantDef> = {
  'how-it-works': {
    id: 'how-it-works',
    name: 'How it works',
    blurb: '6 steps, explained',
    duration: PROMO_DURATION,
    frames: PROMO_FRAMES,
    loop: false,
    chapters: SCENES.map((s) => ({ id: s.id, start: s.start, end: s.end, label: s.step ? s.title : s.chip, num: s.step })),
    file: 'how-it-works',
    audio: false,
  },
  loop: {
    id: 'loop',
    name: 'Promo loop',
    blurb: 'Seamless dashboard promo',
    duration: LOOP_DURATION,
    frames: LOOP_DURATION * PROMO_FPS,
    loop: true,
    chapters: LOOP_CHAPTERS,
    file: 'promo-loop',
    audio: false,
  },
  launch: {
    id: 'launch',
    name: 'SaaS launch',
    blurb: 'Problem → solution, with sound & narrator',
    duration: LAUNCH_DURATION,
    frames: LAUNCH_DURATION * PROMO_FPS,
    loop: true,
    chapters: LAUNCH_CHAPTERS,
    file: 'saas-launch',
    audio: true,
  },
};

export function chapterAt(variant: PromoVariant, t: number): Chapter {
  const list = VARIANTS[variant].chapters;
  for (const c of list) if (t < c.end) return c;
  return list[list.length - 1];
}
