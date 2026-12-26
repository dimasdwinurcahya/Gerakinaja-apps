import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Clapperboard,
  Download,
  Loader2,
  Pause,
  Play,
  Repeat,
  Rocket,
  SkipBack,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStore } from '@/state/store';
import { Button, Field, IconButton, Segmented } from '@/components/ui/controls';
import {
  ExportCanceled,
  RESOLUTIONS,
  downloadBlob,
  findCodec,
  webCodecsAvailable,
  type ExportFormat,
} from '@/export/exporter';
import { clamp } from '@/lib/math';
import { buildSoundtrack, SoundPlayer } from './audio';
import { promoSize } from './layout';
import { PromoRenderer } from './renderer';
import { loadPromoResources, type PromoResources } from './resources';
import { exportPromo, promoFileName } from './export';
import { chapterAt, PROMO_ASPECTS, PROMO_FPS, PROMO_VARIANTS, VARIANTS, type PromoAspect, type PromoVariant } from './timeline';

export const PROMO_HASH = '#how-it-works';

const ASPECT_LABEL: Record<PromoAspect, string> = { '16:9': 'Landscape', '9:16': 'Portrait', '4:3': 'Classic' };

interface Clock {
  time: number;
  playing: boolean;
  /** Length of the selected video variant, in seconds. */
  duration: number;
  set(p: Partial<Omit<Clock, 'set'>>): void;
}

const useClock = create<Clock>((set) => ({ time: 0, playing: true, duration: VARIANTS['how-it-works'].duration, set }));

function readHash() {
  const h = window.location.hash;
  const q = new URLSearchParams(h.includes('?') ? h.slice(h.indexOf('?') + 1) : '');
  const a = (q.get('aspect') ?? '').replace('x', ':') as PromoAspect;
  const t = Number(q.get('t'));
  const v = q.get('v') as PromoVariant | null;
  const variant = v && PROMO_VARIANTS.includes(v) ? v : null;
  return {
    variant,
    aspect: PROMO_ASPECTS.includes(a) ? a : null,
    time: Number.isFinite(t) && q.has('t') ? clamp(t, 0, VARIANTS[variant ?? 'how-it-works'].duration - 0.001) : null,
    frameOnly: q.has('frame'),
    text: q.get('text') === '0' ? false : q.get('text') === '1' ? true : null,
  };
}

const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function AspectGlyph({ aspect, className = '' }: { aspect: PromoAspect; className?: string }) {
  const [w, h] = aspect.split(':').map(Number);
  const r = w / h;
  const W = r >= 1 ? 22 : 22 * r;
  const H = r >= 1 ? 22 / r : 22;
  return <span className={`block rounded-[3px] border-[1.5px] border-current ${className}`} style={{ width: W, height: H }} />;
}

/* ---------- Player ---------- */

function Player({
  res,
  variant,
  aspect,
  showText,
  frozen,
  frameOnly,
}: {
  res: PromoResources;
  variant: PromoVariant;
  aspect: PromoAspect;
  showText: boolean;
  frozen: boolean;
  frameOnly: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<PromoRenderer | null>(null);
  const dirty = useRef(true);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const ratio = aspect === '16:9' ? 16 / 9 : aspect === '9:16' ? 9 / 16 : 4 / 3;

  useEffect(() => {
    const el = wrapRef.current!;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const availW = Math.max(60, r.width - (frameOnly ? 0 : 64));
      const availH = Math.max(60, r.height - (frameOnly ? 0 : 48));
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setBox({ w: Math.floor(w), h: Math.floor(h) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ratio, frameOnly]);

  useEffect(() => {
    const renderer = new PromoRenderer(res, aspect, 2, 2, canvasRef.current!);
    rendererRef.current = renderer;
    let raf = 0;
    let last = performance.now();
    const unsub = useClock.subscribe((s, p) => {
      if (s.time !== p.time) dirty.current = true;
    });
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (document.hidden || frozenRef.current) return;
      const c = useClock.getState();
      if (c.playing) c.set({ time: (c.time + dt) % c.duration });
      if (!dirty.current) return;
      dirty.current = false;
      renderer.render(useClock.getState().time);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
      renderer.dispose();
      rendererRef.current = null;
    };
  }, [res]);

  useEffect(() => {
    const r = rendererRef.current;
    if (!r || !box.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = box.w * dpr;
    let h = box.h * dpr;
    const short = Math.min(w, h);
    if (short > 1080) {
      w *= 1080 / short;
      h *= 1080 / short;
    }
    r.setVariant(variant);
    r.setAspect(aspect, w, h, showText);
    dirty.current = true;
  }, [variant, aspect, showText, box, res]);

  return (
    <div ref={wrapRef} className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden ${frameOnly ? 'bg-black' : 'stage-dots'}`}>
      <div
        className={frameOnly ? 'relative' : 'relative overflow-hidden rounded-[14px] shadow-[0_30px_80px_-30px_rgb(0_0_0/0.6)] ring-1 ring-line-strong'}
        style={{ width: box.w, height: box.h }}
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full cursor-pointer"
          aria-label={`${VARIANTS[variant].name} video preview`}
          onClick={() => {
            const c = useClock.getState();
            c.set({ playing: !c.playing });
          }}
        />
      </div>
    </div>
  );
}

/* ---------- Transport ---------- */

interface PreviewSound {
  muted: boolean;
  loading: boolean;
  toggle(): void;
}

function Transport({ variant, sound }: { variant: PromoVariant; sound: PreviewSound | null }) {
  const time = useClock((s) => s.time);
  const playing = useClock((s) => s.playing);
  const set = useClock((s) => s.set);
  const track = useRef<HTMLDivElement>(null);
  const V = VARIANTS[variant];
  const D = V.duration;
  const current = chapterAt(variant, time);

  const seek = (clientX: number) => {
    const r = track.current!.getBoundingClientRect();
    set({ time: clamp((clientX - r.left) / r.width, 0, 0.99999) * D });
  };
  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const wasPlaying = useClock.getState().playing;
    set({ playing: false });
    seek(e.clientX);
    const move = (ev: PointerEvent) => seek(ev.clientX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      if (wasPlaying) set({ playing: true });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div className="shrink-0 border-t border-line bg-panel px-4 py-3">
      <div className="flex items-center gap-2">
        <IconButton label={playing ? 'Pause (Space)' : 'Play (Space)'} onClick={() => set({ playing: !playing })} className="bg-panel-2">
          {playing ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
        </IconButton>
        <IconButton label="Back to start" onClick={() => set({ time: 0 })} className="bg-panel-2">
          <SkipBack size={14} />
        </IconButton>
        <div
          ref={track}
          role="slider"
          tabIndex={0}
          aria-label="Playhead"
          aria-valuemin={0}
          aria-valuemax={D}
          aria-valuenow={Number(time.toFixed(2))}
          aria-valuetext={`${time.toFixed(1)} seconds, ${current.label}`}
          onPointerDown={onPointerDown}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 1 : 1 / PROMO_FPS;
            if (e.key === 'ArrowRight') set({ time: clamp(time + step, 0, D - 0.001) });
            if (e.key === 'ArrowLeft') set({ time: clamp(time - step, 0, D - 0.001) });
          }}
          className="relative mx-3 flex h-6 flex-1 cursor-pointer touch-none items-center gap-[3px]"
        >
          {V.chapters.map((s) => {
            const f = clamp((time - s.start) / (s.end - s.start), 0, 1);
            return (
              <div
                key={s.id}
                className="relative h-[5px] overflow-hidden rounded-full bg-panel-3"
                style={{ flexGrow: s.end - s.start, flexBasis: 0 }}
                title={s.num ? `${String(s.num).padStart(2, '0')} · ${s.label}` : s.label}
              >
                <div className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${f * 100}%` }} />
              </div>
            );
          })}
          <div
            className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent shadow"
            style={{ left: `${(time / D) * 100}%` }}
          />
        </div>
        <span className="w-[96px] text-right font-mono text-[11px] tabular-nums text-muted">
          {time.toFixed(1)}s / {D.toFixed(1)}s
        </span>
        {sound && (
          <IconButton
            label={sound.muted ? 'Unmute preview (M)' : 'Mute preview (M)'}
            onClick={sound.toggle}
            className={`bg-panel-2 ${sound.muted ? 'text-faint' : ''}`}
          >
            {sound.loading ? <Loader2 size={14} className="animate-spin" /> : sound.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          </IconButton>
        )}
      </div>
      <div className={`mt-1.5 flex items-center justify-between pl-[84px] text-[11px] ${sound ? 'pr-[148px]' : 'pr-[108px]'}`}>
        <span className="text-muted">
          {current.num ? (
            <>
              <span className="font-mono text-accent">{String(current.num).padStart(2, '0')}</span>
              <span className="ml-2 text-fg">{current.label}</span>
            </>
          ) : (
            <span className="text-fg">{current.label}</span>
          )}
        </span>
        <span className="font-mono text-faint">
          frame {Math.min(V.frames, Math.floor(time * PROMO_FPS) + 1)} / {V.frames}
        </span>
      </div>
    </div>
  );
}

/* ---------- Studio ---------- */

type Job =
  | { kind: 'running'; queue: PromoAspect[]; index: number; progress: number }
  | { kind: 'done'; files: string[] }
  | { kind: 'error'; message: string };

export function PromoStudio() {
  const initial = useRef(readHash()).current;
  const [res, setRes] = useState<PromoResources | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [variant, setVariantState] = useState<PromoVariant>(initial.variant ?? 'how-it-works');
  const [aspect, setAspect] = useState<PromoAspect>(initial.aspect ?? '16:9');
  const [showText, setShowText] = useState(initial.text ?? true);
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [short, setShort] = useState(1080);
  const [job, setJob] = useState<Job | null>(null);
  const [sfx, setSfx] = useState(true);
  const [voice, setVoice] = useState(true);
  const [muted, setMuted] = useState(false);
  const [soundtrack, setSoundtrack] = useState<AudioBuffer | null>(null);
  const [soundState, setSoundState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [codecOk, setCodecOk] = useState<boolean | null>(null);
  const abort = useRef<AbortController | null>(null);
  const supported = webCodecsAvailable();
  const running = job?.kind === 'running';
  const size = promoSize(aspect, short);
  const V = VARIANTS[variant];
  const hasSound = V.audio && (sfx || voice);

  // Soundtrack for the preview (export reuses the same cached render).
  useEffect(() => {
    if (!V.audio) {
      setSoundtrack(null);
      setSoundState('idle');
      return;
    }
    let alive = true;
    setSoundState('loading');
    buildSoundtrack({ sfx, voice })
      .then((b) => {
        if (!alive) return;
        setSoundtrack(b);
        setSoundState('ready');
      })
      .catch(() => alive && setSoundState('error'));
    return () => {
      alive = false;
    };
  }, [V.audio, sfx, voice]);

  // Keep preview audio locked to the clock: follows play/pause, seeks and the loop wrap.
  const player = useRef<SoundPlayer | null>(null);
  const silence = useRef(false);
  silence.current = muted || running;
  useEffect(() => {
    const p = new SoundPlayer();
    player.current = p;
    const sync = () => {
      const c = useClock.getState();
      p.sync(c.time, c.playing && !document.hidden, silence.current);
    };
    const unsub = useClock.subscribe(sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      unsub();
      document.removeEventListener('visibilitychange', sync);
      p.dispose();
      player.current = null;
    };
  }, []);
  useEffect(() => {
    const p = player.current;
    if (!p) return;
    p.setBuffer(soundtrack);
    const c = useClock.getState();
    p.sync(c.time, c.playing && !document.hidden, muted || running);
  }, [soundtrack, muted, running]);

  const setVariant = (v: PromoVariant) => {
    if (v === variant) return;
    setVariantState(v);
    useClock.getState().set({ duration: VARIANTS[v].duration, time: 0 });
  };

  useEffect(() => {
    const duration = VARIANTS[initial.variant ?? 'how-it-works'].duration;
    useClock.getState().set(initial.time !== null ? { time: initial.time, playing: false, duration } : { time: 0, playing: true, duration });
    loadPromoResources()
      .then(setRes)
      .catch(() => setLoadError(true));
    if (!window.location.hash.startsWith(PROMO_HASH)) history.replaceState(null, '', PROMO_HASH);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep links: #how-it-works?t=12.5&aspect=9x16 seeks (and pauses) without reloading.
  useEffect(() => {
    const onHash = () => {
      if (!window.location.hash.startsWith(PROMO_HASH)) return;
      const h = readHash();
      if (h.variant) {
        setVariantState(h.variant);
        useClock.getState().set({ duration: VARIANTS[h.variant].duration });
      }
      if (h.aspect) setAspect(h.aspect);
      if (h.text !== null) setShowText(h.text);
      if (h.time !== null) useClock.getState().set({ time: h.time, playing: false });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!supported) return;
    let alive = true;
    setCodecOk(null);
    Promise.all(PROMO_ASPECTS.map((a) => findCodec(format, promoSize(a, short).width, promoSize(a, short).height, PROMO_FPS)))
      .then((codecs) => alive && setCodecOk(Boolean(codecs[PROMO_ASPECTS.indexOf(aspect)])))
      .catch(() => alive && setCodecOk(false));
    return () => {
      alive = false;
    };
  }, [supported, format, short, aspect]);

  const close = () => {
    if (running) return;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    useStore.getState().set({ promoOpen: false });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.getAttribute('role') === 'slider' && e.code !== 'Space')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        const c = useClock.getState();
        c.set({ playing: !c.playing });
      } else if (e.key === 'Escape') close();
      else if ((e.key === 'm' || e.key === 'M') && V.audio) setMuted((m) => !m);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const run = async (queue: PromoAspect[]) => {
    const ctrl = new AbortController();
    abort.current = ctrl;
    useStore.getState().set({ exporting: true });
    const files: string[] = [];
    try {
      for (let i = 0; i < queue.length; i++) {
        setJob({ kind: 'running', queue, index: i, progress: 0 });
        let lastPct = -1;
        const blob = await exportPromo({
          variant,
          aspect: queue[i],
          format,
          short,
          text: showText,
          sound: { sfx, voice },
          signal: ctrl.signal,
          onProgress: (p) => {
            const pct = Math.floor(p * 200);
            if (pct !== lastPct) {
              lastPct = pct;
              setJob({ kind: 'running', queue, index: i, progress: p });
            }
          },
        });
        const name = promoFileName(variant, queue[i], short, format, showText, { sfx, voice });
        downloadBlob(blob, name);
        files.push(name);
      }
      setJob({ kind: 'done', files });
    } catch (e) {
      if (e instanceof ExportCanceled) setJob(files.length ? { kind: 'done', files } : null);
      else setJob({ kind: 'error', message: e instanceof Error ? e.message : 'Export failed' });
    } finally {
      abort.current = null;
      useStore.getState().set({ exporting: false });
    }
  };

  if (initial.frameOnly) {
    return (
      <div className="fixed inset-0 z-50 flex bg-black" role="dialog" aria-modal="true" aria-label={`${V.name} video`}>
        {res && <Player res={res} variant={variant} aspect={aspect} showText={showText} frozen={false} frameOnly />}
      </div>
    );
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={`${V.name} video`} className="fixed inset-0 z-40 flex flex-col bg-bg text-fg">
      <header className="grid h-14 shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-line bg-panel px-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" onClick={close} disabled={running}>
            <ArrowLeft size={14} /> Editor
          </Button>
          <div className="h-5 w-px bg-line" />
          <span className="font-display text-[15px] font-semibold tracking-tight">{V.name}</span>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-accent">
            {V.loop ? 'LOOP' : 'VIDEO'}
          </span>
          {V.audio && (
            <span className="rounded-full bg-panel-3 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-muted">SOUND</span>
          )}
        </div>
        <span className="font-mono text-[11px] text-muted">
          {V.duration}s · {PROMO_FPS} fps · {V.frames.toLocaleString()} frames
        </span>
        <div className="flex justify-end">
          <Button variant="primary" disabled={!res || running || !supported || codecOk === false} onClick={() => void run([aspect])}>
            <Download size={14} /> Download {aspect}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">
          {res ? (
            <Player res={res} variant={variant} aspect={aspect} showText={showText} frozen={running} frameOnly={false} />
          ) : (
            <div className="stage-dots flex flex-1 items-center justify-center text-xs text-muted">
              {loadError ? (
                <span className="flex items-center gap-2 text-amber-500">
                  <AlertTriangle size={14} /> Could not prepare the video scenes. Reload to try again.
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Loader2 size={14} className="animate-spin" /> Preparing scenes…
                </span>
              )}
            </div>
          )}
          <Transport
            variant={variant}
            sound={V.audio ? { muted: muted || !hasSound, loading: soundState === 'loading', toggle: () => setMuted((m) => !m) } : null}
          />
        </main>

        <aside aria-label="Video settings" className="scroll-thin flex w-[320px] shrink-0 flex-col overflow-y-auto border-l border-line bg-panel">
          <section className="border-b border-line px-4 py-4">
            <h3 className="section-label mb-3">Animation</h3>
            <div role="radiogroup" aria-label="Animation" className="space-y-1.5">
              {PROMO_VARIANTS.map((v) => {
                const d = VARIANTS[v];
                const on = v === variant;
                const Icon = d.audio ? Rocket : d.loop ? Repeat : Clapperboard;
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={running}
                    onClick={() => setVariant(v)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition disabled:opacity-50 ${
                      on ? 'border-accent bg-accent/10' : 'border-line bg-panel-2 hover:border-line-strong'
                    }`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${on ? 'bg-accent/15' : 'bg-panel-3'}`}>
                      <Icon size={15} className={on ? 'text-accent' : 'text-muted'} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-xs font-medium ${on ? 'text-fg' : 'text-muted'}`}>{d.name}</span>
                      <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-faint">{d.blurb}</span>
                    </span>
                    <span className="font-mono text-[10.5px] text-faint">{d.duration}s</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="border-b border-line px-4 py-4">
            <h3 className="section-label mb-3">Format</h3>
            <div role="radiogroup" aria-label="Video aspect ratio" className="grid grid-cols-3 gap-1 rounded-xl bg-panel-2 p-1">
              {PROMO_ASPECTS.map((a) => {
                const on = a === aspect;
                return (
                  <button
                    key={a}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    disabled={running}
                    onClick={() => setAspect(a)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg py-2.5 transition disabled:opacity-50 ${
                      on ? 'bg-panel-3 text-fg shadow-[inset_0_0_0_1px_var(--line-strong)]' : 'text-faint hover:text-muted'
                    }`}
                  >
                    <span className="flex h-[26px] items-center">
                      <AspectGlyph aspect={a} />
                    </span>
                    <span className="text-[11px] font-medium">{a}</span>
                    <span className="text-[10px] text-faint">{ASPECT_LABEL[a]}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4">
              <Field label="Text">
                <Segmented
                  label="Text"
                  value={showText ? 'on' : 'off'}
                  options={[
                    { value: 'on', label: 'Titles & captions' },
                    { value: 'off', label: 'No text' },
                  ]}
                  onChange={(v) => !running && setShowText(v === 'on')}
                />
              </Field>
              <p className="mt-2 text-[11px] leading-relaxed text-faint">
                {V.audio
                  ? showText
                    ? 'Kinetic captions follow the narrator, word by word.'
                    : 'Captions are hidden; the logo reveal and end card stay.'
                  : V.loop
                  ? showText
                    ? 'Headlines appear over the dashboard for each chapter.'
                    : 'Only the dashboard, centred in the frame.'
                  : showText
                    ? 'Step titles, captions and progress sit beside the editor UI.'
                    : 'Text is hidden and the editor frame is centred and enlarged.'}
              </p>
            </div>
          </section>

          {V.audio && (
            <section className="space-y-4 border-b border-line px-4 py-4">
              <h3 className="section-label">Sound</h3>
              <Field label="Sound effects & music">
                <Segmented
                  label="Sound effects and music"
                  value={sfx ? 'on' : 'off'}
                  options={[
                    { value: 'on', label: 'On' },
                    { value: 'off', label: 'Off' },
                  ]}
                  onChange={(v) => !running && setSfx(v === 'on')}
                />
              </Field>
              <Field label="Narrator">
                <Segmented
                  label="Narrator"
                  value={voice ? 'on' : 'off'}
                  options={[
                    { value: 'on', label: 'English voice' },
                    { value: 'off', label: 'Off' },
                  ]}
                  onChange={(v) => !running && setVoice(v === 'on')}
                />
              </Field>
              <p className="text-[11px] leading-relaxed text-faint">
                {soundState === 'loading' ? (
                  <span className="flex items-center gap-2">
                    <Loader2 size={12} className="animate-spin" /> Mixing soundtrack…
                  </span>
                ) : soundState === 'error' ? (
                  <span className="text-amber-500">The soundtrack could not be prepared. Reload to try again.</span>
                ) : hasSound ? (
                  'Synthesised hits, risers and a 120 bpm drop, with the music ducked under the narrator. Included in downloads.'
                ) : (
                  'Downloads will be silent.'
                )}
              </p>
            </section>
          )}

          <section className="space-y-4 border-b border-line px-4 py-4">
            <h3 className="section-label">Video</h3>
            <Field label="Container">
              <Segmented<ExportFormat>
                label="Container"
                value={format}
                options={[
                  { value: 'mp4', label: 'MP4' },
                  { value: 'webm', label: 'WebM' },
                ]}
                onChange={(v) => !running && setFormat(v)}
              />
            </Field>
            <Field label="Resolution" right={<span className="font-mono text-[11px]">{size.width}×{size.height}</span>}>
              <Segmented
                label="Resolution"
                value={String(short)}
                options={RESOLUTIONS.map((r) => ({ value: String(r.short), label: r.label }))}
                onChange={(v) => !running && setShort(Number(v))}
              />
            </Field>
            <div className="space-y-1.5 rounded-xl bg-panel-2 px-3 py-2.5 text-[11px] text-muted">
              <div className="flex justify-between">
                <span>Frame rate</span>
                <span className="font-mono text-fg">{PROMO_FPS} fps</span>
              </div>
              <div className="flex justify-between">
                <span>Duration</span>
                <span className="font-mono text-fg">
                  {V.duration}s · {V.frames.toLocaleString()} frames
                </span>
              </div>
              <div className="flex justify-between">
                <span>Audio</span>
                <span className="font-mono text-fg">{hasSound ? `stereo · 48 kHz · ${format === 'mp4' ? 'AAC/Opus' : 'Opus'}` : 'none'}</span>
              </div>
              <div className="flex justify-between">
                <span>Loop</span>
                <span className="font-mono text-fg">{V.loop ? 'seamless' : 'no'}</span>
              </div>
            </div>
          </section>

          <section className="space-y-2.5 border-b border-line px-4 py-4">
            {!supported ? (
              <div className="flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-relaxed">
                <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-500" />
                <p className="text-muted">
                  Downloading needs the WebCodecs API. Open Gerakinaja in a recent version of Chrome, Edge or Safari.
                </p>
              </div>
            ) : running ? (
              <div className="space-y-3" aria-live="polite">
                {job.queue.map((a, i) => {
                  const p = i < job.index ? 1 : i === job.index ? job.progress : 0;
                  return (
                    <div key={a} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`flex items-center gap-2 ${i === job.index ? 'text-fg' : 'text-muted'}`}>
                          {i < job.index ? (
                            <Check size={13} className="text-emerald-500" />
                          ) : i === job.index ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <span className="w-[13px]" />
                          )}
                          {a} · {promoSize(a, short).width}×{promoSize(a, short).height}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-muted">{Math.round(p * 100)}%</span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`Rendering ${a}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(p * 100)}
                        className="h-1.5 overflow-hidden rounded-full bg-panel-3"
                      >
                        <div className="h-full rounded-full bg-accent" style={{ width: `${p * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
                <p className="text-[11px] text-faint">Rendering frame by frame at {PROMO_FPS} fps. Keep this tab open.</p>
                <Button className="w-full" onClick={() => abort.current?.abort()}>
                  Cancel
                </Button>
              </div>
            ) : (
              <>
                <Button variant="primary" className="w-full" disabled={!res || codecOk === false} onClick={() => void run([aspect])}>
                  <Download size={13} /> Download {aspect} {format.toUpperCase()}
                </Button>
                <Button className="w-full" disabled={!res || codecOk === false} onClick={() => void run([...PROMO_ASPECTS])}>
                  Download all 3 formats
                </Button>
                {codecOk === false && (
                  <p className="flex items-start gap-2 text-[11px] text-amber-500">
                    <AlertTriangle size={13} className="mt-px shrink-0" />
                    This browser can't encode {format.toUpperCase()} at {size.width}×{size.height} 60 fps. Try another container or a lower resolution.
                  </p>
                )}
                {job?.kind === 'done' && (
                  <div className="space-y-1 text-xs text-emerald-500" aria-live="polite">
                    <p className="flex items-center gap-2">
                      <Check size={14} /> {job.files.length > 1 ? `${job.files.length} videos downloaded` : 'Download started'}
                    </p>
                    {job.files.map((f) => (
                      <p key={f} className="truncate pl-[22px] font-mono text-[10.5px] text-faint" title={f}>
                        {f}
                      </p>
                    ))}
                  </div>
                )}
                {job?.kind === 'error' && (
                  <p className="flex items-start gap-2 text-xs text-red-500">
                    <AlertTriangle size={13} className="mt-px shrink-0" /> {job.message}
                  </p>
                )}
              </>
            )}
          </section>

          <section className="px-4 py-4">
            <h3 className="section-label mb-2">Chapters</h3>
            <Chapters variant={variant} />
          </section>
        </aside>
      </div>
    </div>
  );
}

function Chapters({ variant }: { variant: PromoVariant }) {
  const time = useClock((s) => s.time);
  const set = useClock((s) => s.set);
  const current = chapterAt(variant, time).id;
  return (
    <ol className="space-y-0.5">
      {VARIANTS[variant].chapters.map((s) => {
        const on = s.id === current;
        return (
          <li key={s.id}>
            <button
              type="button"
              onClick={() => set({ time: s.start })}
              className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                on ? 'bg-panel-2 text-fg' : 'text-muted hover:bg-panel-2 hover:text-fg'
              }`}
            >
              <span className={`w-5 font-mono text-[10.5px] ${on ? 'text-accent' : 'text-faint'}`}>
                {s.num ? String(s.num).padStart(2, '0') : '—'}
              </span>
              <span className="flex-1 truncate">{s.label}</span>
              <span className="font-mono text-[10.5px] text-faint">{fmtTime(s.start)}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
