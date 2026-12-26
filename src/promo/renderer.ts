import { Engine } from '@/engine/renderer';
import { createProject, makeSlots } from '@/state/defaults';
import { getTemplate } from '@/templates/registry';
import type { Project } from '@/types/project';
import { layoutFor, type Layout } from './layout';
import type { PromoResources } from './resources';
import { renderLaunch } from './launch';
import { renderLoop } from './loop';
import { SCENE_FNS, drawChrome, drawStepText, type SceneCtx } from './scenes';
import { sceneAt, VARIANTS, type PromoAspect, type PromoVariant } from './timeline';

const POOL_SIZE = 3;

/**
 * Renders a promo video (45 s "how it works", the 30 s loop or the 30 s launch film) at any time `T` into a 2D canvas.
 * Pure function of (variant, aspect, text, T): preview and export share it, so the download
 * matches the preview frame for frame.
 */
export class PromoRenderer {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private L: Layout;
  private aspect: PromoAspect;
  private s = 1;
  private engines = new Map<string, { engine: Engine; used: number }>();
  private frameNo = 0;
  private dots: { s: number; pattern: CanvasPattern } | null = null;
  private thumbProjects = new Map<string, Project>();

  constructor(
    private res: PromoResources,
    aspect: PromoAspect,
    width: number,
    height: number,
    canvas?: HTMLCanvasElement,
    private text = true,
    private variant: PromoVariant = 'how-it-works',
  ) {
    this.canvas = canvas ?? document.createElement('canvas');
    this.g = this.canvas.getContext('2d', { alpha: false })!;
    this.aspect = aspect;
    this.L = layoutFor(aspect, text);
    this.setSize(width, height);
  }

  /** `text: false` hides titles/captions and centres the editor frame. */
  setAspect(aspect: PromoAspect, width: number, height: number, text = this.text) {
    this.aspect = aspect;
    this.text = text;
    this.L = layoutFor(aspect, text);
    this.setSize(width, height);
  }

  setVariant(variant: PromoVariant) {
    this.variant = variant;
  }

  setSize(width: number, height: number) {
    width = Math.max(2, Math.round(width));
    height = Math.max(2, Math.round(height));
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    this.s = width / this.L.W;
  }

  private engineFor(w: number, h: number): Engine | null {
    const key = `${w}x${h}`;
    this.frameNo++;
    const hit = this.engines.get(key);
    if (hit) {
      hit.used = this.frameNo;
      return hit.engine;
    }
    try {
      if (this.engines.size >= POOL_SIZE) {
        let oldest: string | null = null;
        let min = Infinity;
        for (const [k, v] of this.engines) if (v.used < min) [min, oldest] = [v.used, k];
        if (oldest) {
          const v = this.engines.get(oldest)!;
          this.engines.delete(oldest);
          v.engine.setSize(w, h);
          this.engines.set(key, { engine: v.engine, used: this.frameNo });
          return v.engine;
        }
      }
      const engine = new Engine(w, h);
      this.engines.set(key, { engine, used: this.frameNo });
      return engine;
    } catch {
      return null;
    }
  }

  private stage = (project: Project, w: number, h: number, time = this.T) => {
    const pw = Math.max(2, Math.round(w * this.s));
    const ph = Math.max(2, Math.round(h * this.s));
    const e = this.engineFor(pw, ph);
    if (!e) return null;
    e.render(project, time, { overlays: false });
    return e.canvas;
  };

  private thumb = (templateId: string, time: number) => {
    let p = this.thumbProjects.get(templateId);
    if (!p) {
      p = createProject();
      p.templateId = templateId;
      p.aspect = '4:3';
      p.slots = makeSlots(getTemplate(templateId).defaultSlots);
      p.background = { type: 'gradient', from: '#26262c', to: '#141417', angle: 160 };
      p.shared.padding = 4;
      this.thumbProjects.set(templateId, p);
    }
    const e = this.engineFor(320, 240);
    if (!e) return null;
    e.render(p, time, { placeholders: true, overlays: false });
    return e.canvas;
  };

  private T = 0;

  private background(T: number) {
    const { g, L } = this;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const s = this.s;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0a0a0c';
    g.fillRect(0, 0, W, H);

    const glow = (x: number, y: number, r: number, color: string) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, color);
      gr.addColorStop(1, 'rgba(10,10,12,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    };
    const M = Math.max(W, H);
    const row = L.mode === 'row';
    // Looping films' glow completes exactly one orbit per loop so the seam is invisible.
    const loop = VARIANTS[this.variant].loop;
    const ph = (T / VARIANTS[this.variant].duration) * Math.PI * 2;
    glow(
      W * (loop ? 0.5 : row ? 0.68 : 0.62) + (loop ? Math.sin(ph) : Math.sin(T * 0.21)) * W * 0.04,
      H * (loop ? 0.45 : row ? 0.42 : 0.6) + (loop ? Math.cos(ph) : Math.cos(T * 0.17)) * H * 0.03,
      M * 0.62,
      'rgba(47,107,255,0.15)',
    );
    glow(W * 0.06, H * 0.04, M * 0.45, 'rgba(129,140,248,0.07)');

    // Dot grid (.stage-dots), built at device pixels.
    const step = 30 * s;
    if (!this.dots || this.dots.s !== s) {
      const tile = document.createElement('canvas');
      const size = Math.max(4, Math.round(step));
      tile.width = size;
      tile.height = size;
      const tg = tile.getContext('2d')!;
      tg.fillStyle = 'rgba(255,255,255,0.075)';
      tg.beginPath();
      tg.arc(size / 2, size / 2, Math.max(0.6, 1.3 * s), 0, Math.PI * 2);
      tg.fill();
      this.dots = { s, pattern: g.createPattern(tile, 'repeat')! };
    }
    g.fillStyle = this.dots.pattern;
    g.fillRect(0, 0, W, H);

    const v = g.createRadialGradient(W / 2, H / 2, M * 0.3, W / 2, H / 2, M * 0.78);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.6)');
    g.fillStyle = v;
    g.fillRect(0, 0, W, H);
  }

  render(T: number) {
    this.T = T;
    const { g, L } = this;
    g.save();
    this.background(T);
    g.setTransform(this.s, 0, 0, this.s, 0, 0);
    if (this.variant === 'loop') {
      renderLoop({ g, L, res: this.res, target: this.aspect, T, t: T, dur: 30, stage: this.stage, thumb: this.thumb });
      g.restore();
      return;
    }
    if (this.variant === 'launch') {
      renderLaunch({ g, L, res: this.res, target: this.aspect, T, t: T, dur: VARIANTS.launch.duration, stage: this.stage, thumb: this.thumb });
      g.restore();
      return;
    }
    const sc = sceneAt(T);
    const ctx: SceneCtx = {
      g,
      L,
      res: this.res,
      target: this.aspect,
      T,
      t: T - sc.start,
      dur: sc.end - sc.start,
      stage: this.stage,
      thumb: this.thumb,
    };
    SCENE_FNS[sc.id](ctx);
    if (L.showText) {
      if (sc.step) drawStepText(ctx, sc);
      drawChrome(g, L, T);
    }
    g.restore();
  }

  dispose() {
    for (const { engine } of this.engines.values()) engine.dispose();
    this.engines.clear();
  }
}
