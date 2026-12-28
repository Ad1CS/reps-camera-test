// Turns recordings into finished MP4 files, on the phone. Uses the browser's own video encoder.
import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output } from './vendor/mediabunny.min.mjs';
import { drawOverlay } from './overlay.js';

const MP4 = 'video/mp4';
const open = blob => new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
export const canExport = () => 'VideoEncoder' in window && 'VideoDecoder' in window;

/** Browsers record in a loose streaming format. This rewrites it as a normal MP4 that seeks and shares well, without re-encoding. */
export async function tidy(blob) {
  const input = open(blob);
  try {
    const target = new BufferTarget();
    const conversion = await Conversion.init({ input, output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }), showWarnings: false });
    if (!conversion.isValid || conversion.discardedTracks.length) return blob;
    await conversion.execute();
    return new Blob([target.buffer], { type: MP4 });
  } catch (error) {
    console.warn('Keeping the original recording', error);
    return blob;
  } finally {
    input.dispose();
  }
}

export async function inspect(blob) {
  const input = open(blob);
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new Error('The recording has no picture.');
    return { duration: await input.computeDuration(), width: await track.getDisplayWidth(), height: await track.getDisplayHeight() };
  } finally {
    input.dispose();
  }
}

/** A small still from the video, for the list. */
export async function thumbnail(blob, time) {
  const input = open(blob);
  try {
    const sink = new CanvasSink(await input.getPrimaryVideoTrack(), { width: 240 });
    const frame = await sink.getCanvas(time) ?? await sink.getCanvas(0);
    const canvas = document.createElement('canvas');
    canvas.width = frame.canvas.width;
    canvas.height = frame.canvas.height;
    canvas.getContext('2d').drawImage(frame.canvas, 0, 0);
    return await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  } finally {
    input.dispose();
  }
}

/** Renders the overlay into every frame between the trim points. Returns { done, cancel }. */
export function makeVideo(blob, set, onProgress) {
  let conversion, cancelled = false;
  const work = async () => {
    // The typeface has to be ready, or the first frames would use a fallback.
    await Promise.all(['850 40px Archivo', '780 40px Archivo', '650 40px Archivo'].map(font => document.fonts.load(font)));
    const input = open(blob);
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { alpha: false });
      const target = new BufferTarget();
      const { start, end } = set.trim;
      conversion = await Conversion.init({
        input,
        output: new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target }),
        trim: { start, end },
        showWarnings: false,
        video: {
          codec: 'avc',
          bitrate: 9_000_000,
          forceTranscode: true,
          allowTransformationMetadata: false,
          process: sample => {
            if (canvas.width !== sample.displayWidth || canvas.height !== sample.displayHeight) {
              canvas.width = sample.displayWidth;
              canvas.height = sample.displayHeight;
            }
            sample.draw(ctx, 0, 0, canvas.width, canvas.height);
            drawOverlay(ctx, canvas.width, canvas.height, set, start + sample.timestamp);
            return canvas;
          },
        },
      });
      if (!conversion.isValid) {
        throw new Error('This browser can’t encode the video. Update iOS, or share the original recording.');
      }
      conversion.onProgress = onProgress;
      if (cancelled) return null;
      await conversion.execute();
      return new File([target.buffer], fileName(set), { type: MP4 });
    } catch (error) {
      if (cancelled) return null;
      throw error;
    } finally {
      input.dispose();
    }
  };
  return { done: work(), cancel: () => { cancelled = true; return conversion?.cancel(); } };
}

export function fileName(set) {
  const day = new Date(set.createdAt);
  const date = [day.getFullYear(), day.getMonth() + 1, day.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  return `reps-${set.exercise ?? 'set'}-${date}.mp4`;
}
