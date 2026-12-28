import { describe, expect, it } from "vitest";
import type { Clip, Track } from "@/types";
import type { Gap } from "@/types/gap";
import { CommandJournal } from "@/core/history/CommandJournal";
import type { Command } from "@/core/history/Command";
import { buildTimelineDragCommand, TimelineDragCommand } from "../TimelineDragCommand";
import { RippleDeleteRangeCommand } from "../RippleDeleteRangeCommand";
import { classifyDropTarget } from "@/lib/timeline/dropTarget";

const track = (id: string, type: Track["type"] = "video"): Track => ({
  id,
  type,
  name: id,
  muted: false,
  locked: false,
  visible: true,
  height: 80,
});

const clip = (id: string, trackId: string, startTime: number, duration: number): Clip => ({
  id,
  trackId,
  startTime,
  duration,
  trimIn: 0,
  trimOut: duration,
  mediaId: "asset",
  x: 0,
  y: 0,
  width: 100,
  height: 100,
  opacity: 1,
  rotation: 0,
  kind: "video",
});

const drag = (overrides: Record<string, unknown> = {}) => ({
  draggingClipId: "middle",
  draggedClipIds: ["middle"],
  originalPlacements: {
    middle: { trackId: "source", startTime: 2, index: 1 },
  },
  originalStartTime: 2,
  offsetX: 200,
  willCreateNewTrack: true,
  newTrackPosition: "above" as const,
  ...overrides,
});

describe("TimelineDragCommand", () => {
  it("follows surviving anchors when a main clip leaves, without moving the dropped clip twice", () => {
    const middle = clip("middle", "source", 2, 2);
    const state = {
      tracks: [track("source"), track("title", "text")],
      clips: [clip("first", "source", 0, 2), middle, clip("last", "source", 4, 2),
        clip("caption", "title", 4.5, 1)],
      gaps: [], mainVideoTrackId: "source", epoch: 0,
    };
    const cmd = buildTimelineDragCommand({ state, clip: middle, trackType: "video",
      tools: { magnet: true, linked: true }, snapEnabled: false,
      currentTime: 0, pixelsPerSecond: 100, drag: drag() })!;
    const result = cmd.apply(state);
    const start = (id: string) => result.clips.find(c => c.id === id)?.startTime;
    expect(start("last")).toBe(2);
    expect(start("caption")).toBe(2.5);
    expect(start("middle")).toBe(4);
    expect(cmd.invert().apply(result).clips).toEqual(state.clips);
  });
  it("keeps main magnet independent of edge snapping", () => {
    const input = {
      region: { type: "after-last" as const, leftClipId: "first", startTime: 2 },
      trackClips: [clip("first", "source", 0, 2)], draggedClipIds: ["middle"],
      pointerTimeSeconds: 7, snapResult: { snapped: false, originalTime: 7 },
      sourceTrackId: "source", targetTrackId: "source",
    };
    expect(classifyDropTarget({ ...input, magneticMain: true })).toEqual({ type: "insert", target: { position: "end" } });
    expect(classifyDropTarget({ ...input, magneticMain: false })).toEqual({ type: "append", startTime: 7 });
  });

  it("moves linked overlays with a main track deletion and undoes both together", () => {
    const state = {
      tracks: [track("source"), track("title", "text"), { ...track("sound", "audio"), locked: true }],
      clips: [clip("first", "source", 0, 2), clip("middle", "source", 2, 3),
        clip("t", "title", 2.5, 1), clip("a", "sound", 2.5, 1)],
      gaps: [], mainVideoTrackId: "source", epoch: 0,
    };
    const command = new RippleDeleteRangeCommand(["first"], { magnet: true, linked: true });
    const result = command.apply(state);
    expect(result.clips.map(c => c.startTime)).toEqual([0, 0.5, 2.5]);
    expect(command.invert().apply(result).clips).toEqual(state.clips);
    const loose = new RippleDeleteRangeCommand(["first"], { magnet: true, linked: false });
    expect(loose.apply(state).clips.map(c => c.startTime)).toEqual([0, 2.5, 2.5]);
  });

  it("keeps a linked row still if following a reordered clip would cause an overlap", () => {
    const middle = clip("middle", "source", 2, 2);
    const state = {
      tracks: [track("source"), track("title", "text")],
      clips: [clip("first", "source", 0, 2), middle, clip("early", "title", 0, 1), clip("late", "title", 2.5, 2)],
      gaps: [], mainVideoTrackId: "source", epoch: 0,
    };
    const cmd = buildTimelineDragCommand({
      state, tools: { magnet: true, linked: true }, clip: middle, snapEnabled: false,
      currentTime: 0, pixelsPerSecond: 100,
      drag: drag({ willCreateNewTrack: false, targetTrackId: "source",
        dropTarget: { type: "insert", target: { position: "start" } },
        placementPreview: { type: "insert", insertionIndex: 0 } }),
    });
    const moved = cmd!.apply(state);
    expect(moved.clips.find(c => c.id === "middle")?.startTime).toBe(0);
    expect(moved.clips.filter(c => c.trackId === "title").map(c => c.startTime)).toEqual([0, 2.5]);
  });
  it("moves a split half to a new track and restores the exact track on undo/redo", () => {
    const source = track("source");
    const unaffected = track("unaffected", "audio");
    const first = clip("first", "source", 0, 2);
    const middle = clip("middle", "source", 2, 2);
    const later = clip("later", "source", 7, 1);
    const state = {
      tracks: [source, unaffected],
      clips: [first, middle, later],
      gaps: [] as Gap[],
      mainVideoTrackId: "source",
      epoch: 10,
    };

    const command = buildTimelineDragCommand({
      state,
      drag: drag(),
      clip: middle,
      trackType: "video",
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
      newTrackInsertIndex: 0,
    });

    expect(command).toBeInstanceOf(TimelineDragCommand);
    const moved = command!.apply(state);
    const newTrack = moved.tracks.find((item) => item.id !== "source" && item.id !== "unaffected")!;
    expect(newTrack.id).toMatch(/^track-/);
    expect(moved.tracks.map((item) => item.id)).toEqual([newTrack.id, "source", "unaffected"]);
    expect(moved.clips.find((item) => item.id === "middle")).toMatchObject({ trackId: newTrack.id, startTime: 4 });
    expect(moved.clips.find((item) => item.id === "later")?.startTime).toBe(5);

    const restored = command!.invert().apply(moved);
    expect(restored.tracks).toEqual([source, unaffected]);
    expect(restored.clips).toEqual(state.clips);
    expect(restored.gaps).toEqual(state.gaps);
    expect(restored.mainVideoTrackId).toBe("source");

    const replayed = command!.apply(restored);
    expect(replayed.tracks.map((item) => item.id)).toEqual(moved.tracks.map((item) => item.id));
    expect(replayed.clips).toEqual(moved.clips);
  });

  it("deeply snapshots nested metadata across drag undo", () => {
    const source = track("source");
    const middle = {
      ...clip("middle", "source", 2, 2),
      kind: "compound",
      compoundChildren: [
        { ...clip("text-child", "source", 2, 2), kind: "text", styleDefinition: { id: "title", version: "2" } } as any,
        { ...clip("audio-child", "source", 2, 2), kind: "audio", audio: { gainDb: -5 } } as any,
      ],
    } as any as Clip;
    const state = {
      tracks: [source],
      clips: [middle],
      gaps: [] as Gap[],
      mainVideoTrackId: "source",
      epoch: 0,
    };
    const command = buildTimelineDragCommand({
      state,
      drag: drag(),
      clip: middle,
      trackType: "video",
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
      newTrackInsertIndex: 0,
    })!;
    const moved = command.apply(state);
    const movedClip = moved.clips.find((item) => item.id === "middle")!;
    (movedClip.compoundChildren![0] as any).styleDefinition.version = "mutated";
    (movedClip.compoundChildren![1] as any).audio.gainDb = 12;

    const restored = command.invert().apply(moved);
    const restoredChildren = restored.clips[0].compoundChildren!;
    expect((restoredChildren[0] as any).styleDefinition).toEqual({ id: "title", version: "2" });
    expect((restoredChildren[1] as any).audio.gainDb).toBe(-5);
  });

  it("serializes and deserializes the exact reversible patch", () => {
    const source = track("source");
    const middle = clip("middle", "source", 2, 2);
    const state = { tracks: [source], clips: [middle], gaps: [] as Gap[], mainVideoTrackId: "source", epoch: 0 };
    const command = buildTimelineDragCommand({
      state,
      drag: drag(),
      clip: middle,
      trackType: "video",
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
      newTrackInsertIndex: 0,
    })!;
    const restored = TimelineDragCommand.fromJSON(command.toJSON());
    expect(restored.apply(state).tracks.map((item) => item.id)).toEqual(command.apply(state).tracks.map((item) => item.id));
  });

  it("does not create a command for a canceled or missing drop target", () => {
    const source = track("source");
    const middle = clip("middle", "source", 2, 2);
    const state = { tracks: [source], clips: [middle], gaps: [] as Gap[], mainVideoTrackId: "source", epoch: 0 };
    expect(buildTimelineDragCommand({
      state,
      drag: drag({ willCreateNewTrack: false, newTrackPosition: null, targetTrackId: null, dropTarget: null, placementPreview: null }),
      clip: middle,
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
    })).toBeNull();
  });

  it("rejects a mixed selection when any source track is locked", () => {
    const source = track("source");
    const lockedSource = { ...track("locked-source"), locked: true };
    const movable = clip("movable", "source", 0, 2);
    const lockedClip = clip("locked", "locked-source", 0, 2);
    const state = {
      tracks: [source, lockedSource],
      clips: [movable, lockedClip],
      gaps: [] as Gap[],
      mainVideoTrackId: "source",
      epoch: 0,
    };

    expect(buildTimelineDragCommand({
      state,
      drag: drag({
        draggingClipId: "movable",
        draggedClipIds: ["movable", "locked"],
        originalPlacements: {
          movable: { trackId: "source", startTime: 0, index: 0 },
          locked: { trackId: "locked-source", startTime: 0, index: 0 },
        },
      }),
      clip: movable,
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
    })).toBeNull();
  });

  it("preserves unrelated empty tracks and supports existing-track moves", () => {
    const source = track("source");
    const target = track("target", "audio");
    const unrelatedEmpty = track("unrelated-empty", "text");
    const first = clip("first", "source", 0, 2);
    const middle = clip("middle", "source", 2, 2);
    const later = clip("later", "source", 7, 1);
    const state = {
      tracks: [source, target, unrelatedEmpty],
      clips: [first, middle, later],
      gaps: [] as Gap[],
      mainVideoTrackId: "source",
      epoch: 0,
    };
    const command = buildTimelineDragCommand({
      state,
      drag: drag({
        willCreateNewTrack: false,
        newTrackPosition: null,
        targetTrackId: "target",
        dropTarget: { type: "gap", startTime: 4 },
        placementPreview: { type: "position", startTime: 4 },
      }),
      clip: middle,
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
    });

    const moved = command!.apply(state);
    expect(moved.tracks.map((item) => item.id)).toEqual(["source", "target", "unrelated-empty"]);
    expect(moved.clips.find((item) => item.id === "middle")).toMatchObject({ trackId: "target", startTime: 4 });
    expect(moved.clips.find((item) => item.id === "later")?.startTime).toBe(5);
  });

  it("does not journal a same-track no-op", () => {
    const source = track("source");
    const first = clip("first", "source", 0, 2);
    const second = clip("second", "source", 2, 2);
    const state = { tracks: [source], clips: [first, second], gaps: [] as Gap[], mainVideoTrackId: "source", epoch: 0 };
    expect(buildTimelineDragCommand({
      state,
      drag: drag({
        draggingClipId: "first",
        draggedClipIds: ["first"],
        originalPlacements: { first: { trackId: "source", startTime: 0, index: 0 } },
        originalStartTime: 0,
        offsetX: 0,
        willCreateNewTrack: false,
        newTrackPosition: null,
        targetTrackId: "source",
        dropTarget: { type: "insert", target: { position: "start" } },
        placementPreview: { type: "insert", insertionIndex: 0, gapStartTime: 0, gapDuration: 2, affectedClipPositions: new Map([["second", 2]]) },
      }),
      clip: first,
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
    })).toBeNull();
  });

  it("is the command surfaced by the first undo after an earlier edit", () => {
    const source = track("source");
    const middle = clip("middle", "source", 2, 2);
    const state = { tracks: [source], clips: [middle], gaps: [] as Gap[], mainVideoTrackId: "source", epoch: 0 };
    const command = buildTimelineDragCommand({
      state,
      drag: drag(),
      clip: middle,
      trackType: "video",
      snapEnabled: false,
      currentTime: 0,
      pixelsPerSecond: 100,
      newTrackInsertIndex: 0,
    })!;
    const prior: Command = {
      id: "prior-edit",
      label: "Split Clip",
      timestamp: 0,
      undoable: true,
      apply: (value) => value,
      invert: () => prior,
    };
    const journal = new CommandJournal({ enableCoalescing: false });
    let current = journal.execute(prior, state);
    current = journal.execute(command, current);
    expect(current.tracks.length).toBe(2);
    expect(journal.getState().undoLabel).toBe("Move Clips");
    current = journal.undo(current);
    expect(current.tracks).toEqual([source]);
    expect(journal.getState().redoLabel).toBe("Move Clips");
  });
});
