import { beforeEach, describe, expect, it } from "vitest";
import { useTimelineStore } from "../timelineStore";
import { useProjectStore } from "../projectStore";

const trackId = "track-ripple-trim";

describe("Timeline Store - Ripple Trim", () => {
  beforeEach(() => {
    useProjectStore.setState({ mediaAssets: [] });
    useTimelineStore.getState().hydrateFromProject({
      tracks: [
        {
          id: trackId,
          type: "video",
          name: "Video 1",
          height: 68,
          visible: true,
          muted: false,
          locked: false,
        },
      ],
      clips: [
        {
          id: "clip-a",
          trackId,
          mediaId: "media-a",
          startTime: 0,
          duration: 10,
          trimIn: 0,
          trimOut: 10,
        },
        {
          id: "clip-b",
          trackId,
          mediaId: "media-b",
          startTime: 10,
          duration: 5,
          trimIn: 0,
          trimOut: 5,
        },
      ],
      transitions: [],
      gaps: [],
    } as any);
  });

  it("keeps the timeline anchored when ripple-trimming the left edge", () => {
    const store = useTimelineStore.getState();
    store.rippleTrimClip("clip-a", "left", 2);
    useTimelineStore.getState().detectAndSyncGaps(trackId);

    const { clips, gaps } = useTimelineStore.getState();
    const clipA = clips.find((clip) => clip.id === "clip-a")!;
    const clipB = clips.find((clip) => clip.id === "clip-b")!;

    expect(clipA).toMatchObject({
      startTime: 0,
      duration: 8,
      trimIn: 2,
      trimOut: 10,
    });
    expect(clipB.startTime).toBe(8);
    expect(gaps.filter((gap) => gap.trackId === trackId)).toHaveLength(0);
  });

  it.each([
    { speed: 2, side: "left" as const, reverse: false, duration: 3, trimIn: 2, trimOut: 8 },
    { speed: 2, side: "right" as const, reverse: false, duration: 5, trimIn: 0, trimOut: 10 },
    { speed: 0.5, side: "left" as const, reverse: false, duration: 15, trimIn: 0.5, trimOut: 8 },
    { speed: 0.5, side: "right" as const, reverse: false, duration: 17, trimIn: 0, trimOut: 8.5 },
    { speed: 2, side: "left" as const, reverse: true, duration: 3, trimIn: 0, trimOut: 6 },
    { speed: 2, side: "right" as const, reverse: true, duration: 3, trimIn: 2, trimOut: 8 },
  ])("preserves source range and downstream placement at $speed, $side, reverse=$reverse", ({ speed, side, reverse, ...expected }) => {
    const original = useTimelineStore.getState().clips;
    useTimelineStore.setState({ clips: [
      { ...original[0], duration: 8 / speed, trimOut: 8,
        speed: 1, playbackMapping: { kind: reverse ? "reverse" : "normal", speed } },
      { ...original[1], startTime: 8 / speed },
    ] });
    const delta = reverse && side === "right" ? -1 : 1;
    useTimelineStore.getState().rippleTrimClip("clip-a", side, delta);
    const [first, next] = useTimelineStore.getState().clips;
    expect(first).toMatchObject({ startTime: 0, ...expected });
    expect(first.trimOut - first.trimIn).toBeCloseTo(first.duration * speed);
    expect(next.startTime).toBeCloseTo(first.duration);
  });

  it("clamps a slowed clip to its media end without changing its timeline duration to source duration", () => {
    const original = useTimelineStore.getState().clips;
    useProjectStore.setState({ mediaAssets: [{ id: "media-a", type: "video", duration: 10 }] as any });
    useTimelineStore.setState({ clips: [
      { ...original[0], duration: 20, speed: 0.5 },
      { ...original[1], startTime: 20 },
    ] });
    useTimelineStore.getState().rippleTrimClip("clip-a", "right", 4);
    expect(useTimelineStore.getState().clips[0]).toMatchObject({ duration: 20, trimOut: 10 });
    expect(useTimelineStore.getState().clips[1].startTime).toBe(20);
  });
});
