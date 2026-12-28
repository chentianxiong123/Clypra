import type { NativeColorGradeSnapshot } from "@/lib/platform/nativeCore";

type ToneGrade = Pick<NativeColorGradeSnapshot,
  "highlights" | "shadows" | "temperature" | "tint" | "exposure" | "brightness" | "contrast" | "saturation">;

function smoothstep(t: number) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

const clamp = (x: number) => Math.max(0, Math.min(255, x));

// Keep the tonal masks and white balance in sync with multi_track_blend.wgsl.
export function gradePixels(data: Uint8ClampedArray, g: ToneGrade) {
  const gain = 2 ** g.exposure;
  const offset = 255 * g.brightness;
  const red = (1 + g.temperature * 0.2) * (1 + g.tint * 0.1);
  const green = 1 - g.tint * 0.1;
  const blue = (1 - g.temperature * 0.2) * (1 + g.tint * 0.1);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let r = data[i] * gain + offset;
    let b = data[i + 2] * gain + offset;
    let greenValue = data[i + 1] * gain + offset;
    const luma = 0.2126 * r + 0.7152 * greenValue + 0.0722 * b;
    if (g.highlights) {
      const shift = 255 * g.highlights * smoothstep((luma - 102) / 153);
      r = clamp(r + shift);
      greenValue = clamp(greenValue + shift);
      b = clamp(b + shift);
    }
    if (g.shadows) {
      const shift = 255 * g.shadows * (1 - smoothstep(luma / 153));
      r = clamp(r + shift);
      greenValue = clamp(greenValue + shift);
      b = clamp(b + shift);
    }
    r = clamp((r - 127.5) * g.contrast + 127.5);
    greenValue = clamp((greenValue - 127.5) * g.contrast + 127.5);
    b = clamp((b - 127.5) * g.contrast + 127.5);
    const gray = (0.2126 * r + 0.7152 * greenValue + 0.0722 * b) * (1 - g.saturation);
    data[i] = (gray + r * g.saturation) * red;
    data[i + 1] = (gray + greenValue * g.saturation) * green;
    data[i + 2] = (gray + b * g.saturation) * blue;
  }
}

let scratch: CanvasRenderingContext2D | null = null;

// Process only the source layer, never the already composited background or text.
export function gradeSource(source: CanvasImageSource, width: number, height: number, grade: ToneGrade) {
  scratch ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  if (!scratch) return null;
  const canvas = scratch.canvas;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  scratch.clearRect(0, 0, width, height);
  scratch.drawImage(source, 0, 0, width, height);
  try {
    const frame = scratch.getImageData(0, 0, width, height);
    gradePixels(frame.data, grade);
    scratch.putImageData(frame, 0, 0);
    return canvas;
  } catch (error) {
    if (!(error instanceof DOMException && error.name === "SecurityError")) throw error;
    scratch = null;
    return null;
  }
}
