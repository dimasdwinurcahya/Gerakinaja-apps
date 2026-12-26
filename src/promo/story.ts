import { createProject } from '@/state/defaults';
import type { Aspect, Project } from '@/types/project';
import { easeInOut, seg } from './kit';
import { assetId, SAMPLE_COUNT } from './resources';
import { BEATS, formatSequence, scene, type PromoAspect } from './timeline';

export const SLOT_COUNT = 8;
export const FIRST_TEMPLATE = 'showcase-ring';
export const FINAL_TEMPLATE = 'cover-ring';
export const GRADIENT = { from: '#1e3a8a', to: '#09090b', angle: 160 };

export const RADIUS = { from: 3, to: 9, min: 0, max: 25 };
export const TILT = { from: 0, to: 12, min: -30, max: 30 };

const S = {
  pick: scene('pick').start,
  drop: scene('drop').start,
  tune: scene('tune').start,
  ease: scene('ease').start,
  format: scene('format').start,
};

export function slotFillTime(i: number) {
  return BEATS.drop.fill0 + i * BEATS.drop.fillStep;
}

/** Value of a dragged slider at scene-local time t (same easing the cursor uses). */
export function dragValue(t: number, span: readonly [number, number], from: number, to: number) {
  return from + (to - from) * easeInOut(seg(t, span[0], span[1]));
}

/** Aspect shown on stage at scene-local time t of the format step. */
export function formatAspectAt(t: number, target: PromoAspect): { prev: Aspect; cur: Aspect; morph: number } {
  const seq = formatSequence(target) as Aspect[];
  const clicks = BEATS.format.clicks;
  let idx = 0;
  for (let i = 0; i < clicks.length; i++) if (t >= clicks[i]) idx = i + 1;
  const morph = idx === 0 ? 1 : easeInOut(seg(t, clicks[idx - 1] + 0.04, clicks[idx - 1] + 0.04 + BEATS.format.morph));
  return { prev: seq[Math.max(0, idx - 1)], cur: seq[idx], morph };
}

/** The editor project as it evolves through the story at global time T. */
export function projectAt(T: number, target: PromoAspect): Project {
  const p = createProject('Nexora launch');
  p.id = 'promo';
  p.duration = 10;
  p.background = { type: 'colour', color: '#101014' };
  p.shared.padding = 6;

  // 1 · template
  p.templateId = T < S.pick + BEATS.pick.swap ? FIRST_TEMPLATE : FINAL_TEMPLATE;

  // 2 · assets
  p.slots = Array.from({ length: SLOT_COUNT }, (_, i) => ({
    id: `promo-slot-${i}`,
    assetId: T >= S.drop + slotFillTime(i) ? assetId(i % SAMPLE_COUNT) : null,
  }));

  // 3 · tune
  const tt = T - S.tune;
  p.shared.cornerRadius = dragValue(tt, BEATS.tune.radius, RADIUS.from, RADIUS.to);
  const tilt = dragValue(tt, BEATS.tune.tilt, TILT.from, TILT.to);
  if (tt >= BEATS.tune.gradient) p.background = { type: 'gradient', ...GRADIENT };

  // 4 · easing
  const te = T - S.ease;
  p.templateParams[FINAL_TEMPLATE] = {
    tilt,
    easing: te >= BEATS.ease.pick ? 'elastic' : 'smooth',
    motion: te >= BEATS.ease.motion ? 'stepped' : 'continuous',
  };
  p.templateParams[FIRST_TEMPLATE] = { motion: 'continuous', easing: 'linear' };

  // 5 · format
  p.aspect = T < S.format ? '4:5' : formatAspectAt(T - S.format, target).cur;
  return p;
}
