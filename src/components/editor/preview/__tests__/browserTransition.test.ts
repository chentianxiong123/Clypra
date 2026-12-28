import { describe, expect, it, vi } from "vitest";
import type { EvaluatedTransition } from "@/core/evaluation/types";
import { applyBrowserTransition } from "../browserTransition";

function render(renderer: string, incoming: boolean, progress = 0.5) {
  const ctx = {
    canvas: { width: 800, height: 600 }, globalAlpha: 1, filter: "contrast(1.2)",
    save: vi.fn(), restore: vi.fn(), fillRect: vi.fn(), translate: vi.fn(),
    rotate: vi.fn(), scale: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), clip: vi.fn(),
  };
  applyBrowserTransition(ctx as unknown as CanvasRenderingContext2D,
    { renderer, progress } as EvaluatedTransition, incoming);
  return ctx;
}

describe("browser transition frames", () => {
  it.each(["fold", "blackout", "crossfade", "blur", "radial", "push", "wobble", "pull"])(
    "%s preserves the endpoints", renderer => {
      for (const p of [0, 1]) {
        const visible = render(renderer, p === 1, p);
        expect(visible.globalAlpha).toBe(1);
        expect(visible.scale).not.toHaveBeenCalled();
        expect(visible.filter).toBe("contrast(1.2)");
        expect(render(renderer, p === 0, p).globalAlpha).toBe(0);
      }
    });
  it("reveals the new frame at full opacity inside the iris", () => {
    const frame = render("radial", true);
    expect(frame.arc).toHaveBeenCalledWith(400, 300, 250, 0, 2 * Math.PI);
    expect(frame.clip).toHaveBeenCalled();
    expect(frame.globalAlpha).toBe(1);
  });
  it("keeps both pages at the fold and composes blur with grading", () => {
    expect(render("fold", false).scale).toHaveBeenCalledWith(0.5, 1);
    expect(render("fold", true).translate).toHaveBeenCalledWith(400, 0);
    expect(render("blur", true).filter).toContain("contrast(1.2) blur(");
  });
  it("zooms opposite layers for push and pull", () => {
    expect(render("push", false).scale).toHaveBeenCalledWith(1.425, 1.425);
    expect(render("push", true).scale).not.toHaveBeenCalled();
    expect(render("pull", true).scale).toHaveBeenCalledWith(1.425, 1.425);
    expect(render("pull", false).scale).not.toHaveBeenCalled();
  });
});
