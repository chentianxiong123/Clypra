import { describe, expect, it } from "vitest";
import { gradePixels } from "../browserColor";

const neutral = {
  exposure: 0, brightness: 0, contrast: 1, saturation: 1,
  highlights: 0, shadows: 0, temperature: 0, tint: 0,
};

describe("browser media grading", () => {
  it("warms without changing alpha or invisible pixels", () => {
    const pixels = new Uint8ClampedArray([100, 100, 100, 128, 100, 100, 100, 0]);
    gradePixels(pixels, { ...neutral, temperature: 1 });
    expect([...pixels]).toEqual([120, 100, 80, 128, 100, 100, 100, 0]);
  });

  it("uses the original luminance for both tonal masks", () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    gradePixels(pixels, { ...neutral, highlights: -0.8, shadows: 0.2 });
    expect([...pixels]).toEqual([51, 51, 51, 255, 51, 51, 51, 255]);
  });

  it("combines exposure and tint without applying exposure twice", () => {
    const pixels = new Uint8ClampedArray([50, 50, 50, 255]);
    gradePixels(pixels, { ...neutral, tint: 1, exposure: 1 });
    expect([...pixels]).toEqual([110, 90, 110, 255]);
  });
});
