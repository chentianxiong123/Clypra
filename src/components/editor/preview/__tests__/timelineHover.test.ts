import { describe, expect, it, vi } from "vitest";
import { timelineHover } from "../timelineHover";

describe("timeline hover preview", () => {
  it("coalesces moves within a frame and restores the live clock on leave", () => {
    const clock = { time: 1, state: "paused", frameRate: 25 };
    const preview = timelineHover(clock);
    const schedule = vi.fn();
    const unsubscribe = preview.subscribe(schedule);
    timelineHover(clock).set(0);
    preview.set(0.039);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(preview.renderTime).toBe(0);
    expect(clock.time).toBe(1);
    clock.time = 2;
    preview.set(null);
    expect(preview.renderTime).toBe(2);
    unsubscribe();
    preview.set(3);
    expect(schedule).toHaveBeenCalledTimes(2);
  });

  it("does not override playback or another session", () => {
    const clock = { time: 0, state: "stopped", frameRate: 30 };
    const preview = timelineHover(clock);
    preview.set(4.51);
    expect(preview.renderTime).toBe(4.5);
    expect(timelineHover({ ...clock }).renderTime).toBe(0);
    clock.state = "playing";
    expect(preview.renderTime).toBe(0);
    preview.set(5);
    clock.state = "paused";
    expect(preview.renderTime).toBe(0);
  });
});
