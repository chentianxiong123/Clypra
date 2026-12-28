import type { EvaluatedTransition } from "@/core/evaluation/types";

// The evaluator has already eased progress. Transform only the active pair,
// inside the caller's per-layer save/restore, before clip-local transforms.
export function applyBrowserTransition(
  ctx: CanvasRenderingContext2D,
  transition: Pick<EvaluatedTransition, "renderer" | "progress"> & Partial<Pick<EvaluatedTransition, "type">>,
  incoming: boolean,
) {
  const { width, height } = ctx.canvas;
  const p = Math.min(1, Math.max(0, transition.progress));
  if (p === 0 || p === 1) {
    if (incoming !== (p === 1)) ctx.globalAlpha = 0;
    return;
  }
  const peak = Math.sin(Math.PI * p);
  const zoom = (scale: number, angle = 0, offset = 0) => {
    ctx.translate(width / 2 + width * offset, height / 2);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    ctx.translate(-width / 2, -height / 2);
  };
  const filter = (value: string) => {
    ctx.filter = ctx.filter && ctx.filter !== "none" ? ctx.filter + " " + value : value;
  };
  switch (transition.renderer ?? transition.type) {
    case "blackout":
      if (incoming) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, p * 2);
        ctx.globalCompositeOperation = "source-over";
        ctx.filter = "none";
        ctx.fillStyle = "black";
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        ctx.globalAlpha *= Math.max(0, p * 2 - 1);
      }
      return;
    case "radial":
    case "circle_expand":
      if (incoming) {
        ctx.beginPath();
        ctx.arc(width / 2, height / 2, Math.hypot(width, height) * p / 2, 0, Math.PI * 2);
        ctx.clip();
      }
      return;
    case "fold": {
      // Both pages meet at a moving crease, including the midpoint.
      const scale = incoming ? p : 1 - p;
      if (incoming) ctx.translate(width * (1 - p), 0);
      ctx.scale(scale, 1);
      filter(`brightness(${0.45 + 0.55 * scale})`);
      return;
    }
    case "blur":
    case "blur_fade":
      zoom(1 + 0.09 * peak);
      filter(`blur(${peak * Math.min(width, height) * 0.018}px)`);
      break;
    case "push":
    case "zoom_in":
      if (!incoming) zoom(1 + 0.85 * p);
      break;
    case "pull":
    case "zoom_out":
      if (incoming) zoom(1 + 0.85 * (1 - p), 0, 0.025 * peak * Math.sin(4 * Math.PI * p));
      break;
    case "wobble":
      zoom(1 + 0.22 * peak, 0.075 * peak * Math.sin(5 * Math.PI * p),
        0.04 * peak * Math.cos(5 * Math.PI * p));
      break;
  }
  // Source-over attenuates the outgoing picture already.
  if (incoming) ctx.globalAlpha *= p;
}
