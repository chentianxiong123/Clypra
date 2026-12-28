import { getFrameStartTime } from "@/lib/utils/frameTime";

type Clock = { readonly time: number; readonly state: string; readonly frameRate: number };

// Keep the visual override scoped to a playback session, outside transport and history.
const previews = new WeakMap<Clock, TimelineHover>();

class TimelineHover {
  private time: number | null = null;
  private listeners = new Set<() => void>();

  constructor(private clock: Clock) {}

  get renderTime() {
    return this.clock.state === "playing" ? this.clock.time : this.time ?? this.clock.time;
  }

  set(time: number | null) {
    if (this.clock.state === "playing") time = null;
    if (time !== null) time = getFrameStartTime(time, this.clock.frameRate);
    if (this.time === time) return;
    this.time = time;
    this.listeners.forEach((schedule) => schedule());
  }

  subscribe(schedule: () => void) {
    this.listeners.add(schedule);
    return () => this.listeners.delete(schedule);
  }
}

export function timelineHover(clock: Clock) {
  let preview = previews.get(clock);
  if (!preview) {
    preview = new TimelineHover(clock);
    previews.set(clock, preview);
  }
  return preview;
}
