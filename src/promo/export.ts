import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  WebMOutputFormat,
  type AudioCodec,
} from 'mediabunny';
import { ExportCanceled, findCodec, type ExportFormat } from '@/export/exporter';
import { buildSoundtrack, sliceBuffer, type SoundOptions } from './audio';
import { promoSize } from './layout';
import { PromoRenderer } from './renderer';
import { loadPromoResources } from './resources';
import { PROMO_FPS, VARIANTS, type PromoAspect, type PromoVariant } from './timeline';

export interface PromoExportOptions {
  variant: PromoVariant;
  aspect: PromoAspect;
  format: ExportFormat;
  short: number;
  /** Titles and captions; without them the editor frame is centred. */
  text: boolean;
  /** Soundtrack layers (only used by variants with audio). */
  sound?: SoundOptions;
  signal: AbortSignal;
  onProgress(fraction: number): void;
}

export function promoFileName(
  variant: PromoVariant,
  aspect: PromoAspect,
  short: number,
  format: ExportFormat,
  text = true,
  sound?: SoundOptions,
) {
  const { width, height } = promoSize(aspect, short);
  let audio = '';
  if (VARIANTS[variant].audio && sound) {
    if (!sound.sfx && !sound.voice) audio = '-silent';
    else if (!sound.voice) audio = '-no-voice';
    else if (!sound.sfx) audio = '-voice-only';
  }
  return `gerakinaja-${VARIANTS[variant].file}-${aspect.replace(':', 'x')}${text ? '' : '-no-text'}${audio}-${width}x${height}-60fps.${format}`;
}

/** Renders every frame of the chosen variant (45 s or 30 s × 60 fps) deterministically and encodes them with WebCodecs (plus the soundtrack, if any). */
export async function exportPromo(opts: PromoExportOptions): Promise<Blob> {
  const { width, height } = promoSize(opts.aspect, opts.short);
  const codec = await findCodec(opts.format, width, height, PROMO_FPS);
  if (!codec) throw new Error(`This browser cannot encode ${opts.format.toUpperCase()} at ${width}×${height} 60 fps.`);

  // Soundtrack (launch film): rendered offline, then muxed alongside the video.
  const audio = VARIANTS[opts.variant].audio && opts.sound ? await buildSoundtrack(opts.sound) : null;
  let audioCodec: AudioCodec | null = null;
  if (audio) {
    const candidates: AudioCodec[] = opts.format === 'mp4' ? ['aac', 'opus'] : ['opus', 'vorbis'];
    audioCodec = await getFirstEncodableAudioCodec(candidates, {
      numberOfChannels: audio.numberOfChannels,
      sampleRate: audio.sampleRate,
      quality: QUALITY_HIGH,
    });
    if (!audioCodec) throw new Error(`This browser cannot encode audio for ${opts.format.toUpperCase()}. Turn sound off or try the other container.`);
  }

  const res = await loadPromoResources();
  const renderer = new PromoRenderer(res, opts.aspect, width, height, undefined, opts.text, opts.variant);
  const target = new BufferTarget();
  const output = new Output({
    format: opts.format === 'mp4' ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(),
    target,
  });
  const source = new CanvasSource(renderer.canvas, { codec, quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(source, { frameRate: PROMO_FPS });
  const audioSource = audio && audioCodec ? new AudioBufferSource({ codec: audioCodec, quality: QUALITY_HIGH }) : null;
  if (audioSource) output.addAudioTrack(audioSource);

  try {
    await output.start();
    const frames = VARIANTS[opts.variant].frames;
    const dt = 1 / PROMO_FPS;
    const duration = frames * dt;
    let audioSent = 0;
    // Feed audio in 1 s chunks, staying ahead of the video so the muxer can interleave.
    const feedAudio = async (until: number) => {
      if (!audio || !audioSource) return;
      const end = Math.min(duration, until);
      while (audioSent < end - 1e-6) {
        const next = Math.min(end, audioSent + 1);
        await audioSource.add(sliceBuffer(audio, audioSent, next));
        audioSent = next;
      }
    };
    for (let i = 0; i < frames; i++) {
      if (opts.signal.aborted) throw new ExportCanceled();
      await feedAudio(Math.ceil(i * dt) + 1);
      renderer.render(i * dt);
      await source.add(i * dt, dt);
      opts.onProgress((i + 1) / frames);
      if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0));
    }
    await feedAudio(duration);
    if (opts.signal.aborted) throw new ExportCanceled();
    await output.finalize();
    return new Blob([target.buffer!], { type: opts.format === 'mp4' ? 'video/mp4' : 'video/webm' });
  } catch (e) {
    if (output.state !== 'finalized' && output.state !== 'canceled') await output.cancel().catch(() => {});
    throw e;
  } finally {
    renderer.dispose();
  }
}
