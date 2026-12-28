import { describe, expect, it } from "vitest";
import type { Clip, Track } from "@/types";
import type { Gap } from "@/types/gap";
import { finishMainTrackEdit, TimelineTrimCommand } from "../TimelineTrimCommand";

const track: Track = {
  id: "track-1",
  type: "video",
  name: "Video 1",
  muted: false,
  locked: false,
  visible: true,
  height: 80,
};

const clip = (id: string, startTime: number, duration: number): Clip => ({
  id,
  trackId: track.id,
  mediaId: id,
  startTime,
  duration,
  trimIn: 0,
  trimOut: duration,
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  opacity: 1,
  rotation: 0,
  kind: "video",
});

describe("TimelineTrimCommand", () => {
  it("moves magnetic neighbors and linked captions once, even with a ripple preview", () => {
    const title = { ...track, id: "title" };
    const before = [clip("first", 0, 5), clip("next", 5, 5),
      { ...clip("caption", 6, 1), trackId: title.id }];
    const edited = clip("first", 0, 3);
    const state = { clips: [edited, ...before.slice(1)], tracks: [track, title],
      mainVideoTrackId: track.id, gaps: [], epoch: 1 };
    for (const magnet of [false, true]) {
      for (const linked of [false, true]) {
        const result = finishMainTrackEdit(before, state, edited, { magnet, linked });
        expect(result.clips.map(c => c.startTime)).toEqual([0, magnet ? 3 : 5, magnet && linked ? 4 : 6]);
      }
    }
    const ripple = { ...state, clips: [edited, clip("next", 3, 5), before[2]] };
    const result = finishMainTrackEdit(before, ripple, edited, { magnet: true, linked: true });
    expect(result.clips.map(c => c.startTime)).toEqual([0, 3, 4]);
    const cmd = new TimelineTrimCommand(before, result.clips, [], result.gaps);
    expect(cmd.invert().apply(cmd.apply(state)).clips).toEqual(before);
  });
  it("restores a standard trim as one atomic undo/redo operation", () => {
    const beforeClips = [clip("first", 0, 10), clip("second", 10, 5)];
    const afterClips = [
      { ...beforeClips[0], duration: 8, trimOut: 8 },
      beforeClips[1],
    ];
    const gap: Gap = {
      id: "gap-1",
      trackId: track.id,
      startTime: 8,
      duration: 2,
      type: "auto",
      source: "unknown",
      protected: false,
    };
    const state = { tracks: [track], clips: beforeClips, gaps: [], epoch: 0 };
    const command = new TimelineTrimCommand(beforeClips, afterClips, [], [gap]);

    const trimmed = command.apply(state);
    expect(trimmed.clips).toEqual(afterClips);
    expect(trimmed.gaps).toEqual([gap]);

    const restored = command.invert().apply(trimmed);
    expect(restored.clips).toEqual(beforeClips);
    expect(restored.gaps).toEqual([]);

    const redone = command.apply(restored);
    expect(redone.clips).toEqual(afterClips);
    expect(redone.gaps).toEqual([gap]);
  });

  it("restores downstream ripple positions together with the trimmed clip", () => {
    const beforeClips = [clip("first", 0, 10), clip("second", 10, 5)];
    const afterClips = [
      { ...beforeClips[0], startTime: 2, duration: 8, trimIn: 2 },
      { ...beforeClips[1], startTime: 12 },
    ];
    const state = { tracks: [track], clips: beforeClips, gaps: [], epoch: 0 };
    const command = new TimelineTrimCommand(beforeClips, afterClips, [], []);

    const trimmed = command.apply(state);
    expect(trimmed.clips.map((item) => item.startTime)).toEqual([2, 12]);
    expect(command.invert().apply(trimmed).clips).toEqual(beforeClips);
  });

  it("deeply snapshots nested text and audio metadata", () => {
    const before = clip("nested", 0, 10);
    before.kind = "compound";
    before.compoundChildren = [
      { ...clip("text-child", 0, 10), kind: "text", styleDefinition: { id: "title", version: "2" } } as any,
      { ...clip("audio-child", 0, 10), kind: "audio", audio: { gainDb: -4 } } as any,
    ];
    const after = [{ ...before, duration: 8, trimOut: 8 }];
    const command = new TimelineTrimCommand([before], after, [], []);
    const trimmed = command.apply({ clips: [before], gaps: [], epoch: 0 });
    (trimmed.clips[0].compoundChildren![0] as any).styleDefinition.version = "mutated";
    (trimmed.clips[0].compoundChildren![1] as any).audio.gainDb = 12;

    const restored = command.invert().apply(trimmed);
    const restoredChildren = restored.clips[0].compoundChildren!;
    expect((restoredChildren[0] as any).styleDefinition).toEqual({ id: "title", version: "2" });
    expect((restoredChildren[1] as any).audio.gainDb).toBe(-4);
  });
});
