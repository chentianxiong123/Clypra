import { beforeEach, describe, expect, it, vi } from "vitest";
import { clipCommands } from "../clipCommands";
import type { ClipCommandContext } from "../types";
import { clipboardService } from "@/core/clipboard/clipboardService";
import { useTimelineStore } from "@/store/timelineStore";
import { useHistoryStore } from "@/store/historyStore";
import { useUIStore } from "@/store/uiStore";
import type { Clip, Track } from "@/types";

vi.mock("@/lib/toast", () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/hooks/usePlaybackClock", () => ({
  getPlaybackClock: () => ({ time: 5 }),
}));

describe("clipCommands registry", () => {
  const sampleTracks: Track[] = [
    { id: "track-v1", type: "video", name: "Video 1", muted: false, locked: false, visible: true, height: 68 },
    { id: "track-v2-locked", type: "video", name: "Video 2 (Locked)", muted: false, locked: true, visible: true, height: 68 },
  ];

  const sampleClips: Clip[] = [
    {
      id: "clip-1",
      trackId: "track-v1",
      mediaId: "asset-1",
      startTime: 2,
      duration: 10, // 2s to 12s
      trimIn: 0,
      trimOut: 10,
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      opacity: 1,
      rotation: 0,
      volume: 1.0,
    },
    {
      id: "clip-2",
      trackId: "track-v1",
      startTime: 15,
      duration: 5, // 15s to 20s
      trimIn: 0,
      trimOut: 5,
      mediaId: "asset-2",
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      opacity: 1,
      rotation: 0,
      volume: 1.0,
    },
    {
      id: "clip-locked",
      trackId: "track-v2-locked",
      startTime: 0,
      duration: 10,
      trimIn: 0,
      trimOut: 10,
      mediaId: "asset-3",
      x: 0,
      y: 0,
      width: 1920,
      height: 1080,
      opacity: 1,
      rotation: 0,
      volume: 1.0,
    },
  ];

  beforeEach(() => {
    clipboardService.clear();
    useTimelineStore.setState({
      tracks: sampleTracks,
      clips: sampleClips,
      gaps: [],
      transitions: [],
      mainVideoTrackId: "track-v1",
      epoch: 0,
      zoomLevel: 1,
      scrollLeft: 0,
      viewportWidth: 1200,
      pixelsPerSecond: 100,
      rippleEditEnabled: false,
      snapEnabled: true,
      snapGuides: [],
    });
    useUIStore.setState({
      selectedClipIds: ["clip-1"],
      selectedGapId: null,
      selectedTrackId: null,
    });
  });

  it("retimes a main clip, downstream video and linked title atomically, rejecting blocked expansion", () => {
    const tracks = [...sampleTracks, { ...sampleTracks[0], id: "title", type: "text" as const }];
    const clips: Clip[] = [
      { ...sampleClips[0], kind: "video" }, sampleClips[1],
      { ...sampleClips[2], trackId: "title", kind: "text", startTime: 16 },
    ];
    useTimelineStore.setState({ clips, tracks });
    const run = (id: string, magnet: boolean) => clipCommands.find(c => c.id === id)!.execute({
      clips, tracks, mainTrack: { magnet, linked: true }, selectedClipIds: ["clip-1"],
      clickedClipId: null, playheadTime: 0,
    });
    run("clip.setSpeedHalf", false);
    expect(useTimelineStore.getState().clips).toEqual(clips);
    run("clip.setSpeed2x", true);
    expect(useTimelineStore.getState().clips.map(c => [c.startTime, c.duration])).toEqual([
      [2, 5], [10, 5], [11, 10],
    ]);
    useHistoryStore.getState().undo();
    expect(useTimelineStore.getState().clips).toEqual(clips);
  });

  it("reverses only unlocked media in a mixed selection with atomic undo and redo", () => {
    const clips: Clip[] = [
      { ...sampleClips[0], kind: "video", speed: 2, playbackMapping: { kind: "normal", speed: 2 } },
      { ...sampleClips[1], kind: "audio" },
      { ...sampleClips[2], kind: "video" },
      { ...sampleClips[1], id: "title", kind: "text" },
    ];
    useTimelineStore.setState({ clips });
    useHistoryStore.getState().clear();
    const command = clipCommands.find((c) => c.id === "clip.reverseClip")!;
    const ctx: ClipCommandContext = {
      clips, tracks: sampleTracks, selectedClipIds: clips.map((c) => c.id),
      clickedClipId: null, playheadTime: 5,
    };
    expect(command.isEnabled(ctx)).toBe(true);
    command.execute(ctx);
    const reversed = useTimelineStore.getState().clips;
    expect(reversed[0].playbackMapping).toEqual({ kind: "reverse", speed: 2 });
    expect(reversed[1].playbackMapping).toEqual({ kind: "reverse", speed: 1 });
    expect(reversed.slice(2)).toEqual(clips.slice(2));
    expect(reversed.map((c) => [c.startTime, c.duration, c.trimIn, c.trimOut]))
      .toEqual(clips.map((c) => [c.startTime, c.duration, c.trimIn, c.trimOut]));
    useHistoryStore.getState().undo();
    expect(useTimelineStore.getState().clips).toEqual(clips);
    useHistoryStore.getState().redo();
    expect(useTimelineStore.getState().clips).toEqual(reversed);
    command.execute({ ...ctx, clips: reversed });
    expect(useTimelineStore.getState().clips[0].playbackMapping).toEqual({ kind: "normal", speed: 2 });
    expect(useTimelineStore.getState().clips[1].playbackMapping).toEqual({ kind: "normal", speed: 1 });
  });

  it("does not enable or execute reverse for locked media mixed with editable text", () => {
    const clips: Clip[] = [
      { ...sampleClips[2], kind: "video" },
      { ...sampleClips[0], kind: "text" },
    ];
    useTimelineStore.setState({ clips });
    useHistoryStore.getState().clear();
    const command = clipCommands.find((c) => c.id === "clip.reverseClip")!;
    const ctx: ClipCommandContext = {
      clips, tracks: sampleTracks, selectedClipIds: clips.map((c) => c.id),
      clickedClipId: null, playheadTime: 5,
    };
    expect(command.isEnabled(ctx)).toBe(false);
    command.execute(ctx);
    expect(useTimelineStore.getState().clips).toEqual(clips);
  });

  describe.each([false, true])("speed selection protection with workbench=%s", (workbench) => {
    it.each([
      ["clip.setSpeedHalf", 0.5],
      ["clip.setSpeedNormal", 1],
      ["clip.setSpeed2x", 2],
    ] as const)("%s changes only editable media and supports batch undo/redo", (id, speed) => {
      const tracks: Track[] = [
        ...sampleTracks,
        { ...sampleTracks[0], id: "audio", type: "audio" },
        { ...sampleTracks[0], id: "text", type: "text" },
      ];
      const clips: Clip[] = [
        { ...sampleClips[0], kind: "video", speed: 1.5, duration: 10 / 1.5, playbackMapping: { kind: "normal", speed: 1.5 } },
        { ...sampleClips[1], kind: "audio", trackId: "audio", startTime: 0 },
        { ...sampleClips[2], kind: "video" },
        { ...sampleClips[1], id: "title", kind: "text", trackId: "text" },
      ];
      useTimelineStore.setState({ clips, tracks });
      useHistoryStore.getState().clear();
      const command = clipCommands.find((c) => c.id === id)!;
      const ctx: ClipCommandContext = {
        clips, tracks, selectedClipIds: clips.map((c) => c.id), clickedClipId: null, playheadTime: 5,
        ...(workbench ? { mainTrack: { magnet: false, linked: false } } : {}),
      };
      expect(command.isEnabled(ctx)).toBe(true);
      command.execute(ctx);
      const changed = useTimelineStore.getState().clips;
      for (const clip of changed.slice(0, 2)) {
        expect(clip.speed).toBe(speed);
        expect(clip.duration).toBeCloseTo((clip.trimOut - clip.trimIn) / speed);
        expect(clip.playbackMapping).toEqual({ kind: "normal", speed });
      }
      expect(changed.slice(2)).toEqual(clips.slice(2));
      useHistoryStore.getState().undo();
      expect(useTimelineStore.getState().clips).toEqual(clips);
      useHistoryStore.getState().redo();
      expect(useTimelineStore.getState().clips).toEqual(changed);
    });

    it.each(["clip.setSpeedHalf", "clip.setSpeedNormal", "clip.setSpeed2x"])("%s rechecks a track locked after the menu opened", (id) => {
      const clips: Clip[] = [{ ...sampleClips[0], kind: "video" }];
      const tracks = sampleTracks.map((track) => ({ ...track, locked: true }));
      useTimelineStore.setState({ clips, tracks });
      useHistoryStore.getState().clear();
      const ctx: ClipCommandContext = {
        clips, tracks: sampleTracks, selectedClipIds: [clips[0].id], clickedClipId: null, playheadTime: 5,
        ...(workbench ? { mainTrack: { magnet: false, linked: false } } : {}),
      };
      const command = clipCommands.find((c) => c.id === id)!;
      expect(command.isEnabled(ctx)).toBe(true);
      expect(command.isEnabled({ ...ctx, tracks })).toBe(false);
      command.execute(ctx);
      expect(useTimelineStore.getState().clips).toEqual(clips);
    });
  });

  it("evaluates clip.splitAtPlayhead correctly when playhead is inside vs outside clip", () => {
    const splitCmd = clipCommands.find((c) => c.id === "clip.splitAtPlayhead")!;
    expect(splitCmd).toBeDefined();

    // Playhead at 5s is inside clip-1 (2s..12s)
    const ctxInside: ClipCommandContext = {
      selectedClipIds: ["clip-1"],
      clickedClipId: "clip-1",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(splitCmd.isEnabled(ctxInside)).toBe(true);

    // Playhead at 14s is outside clip-1 (2s..12s) and clip-2 (15s..20s)
    const ctxOutside: ClipCommandContext = {
      selectedClipIds: ["clip-1"],
      clickedClipId: "clip-1",
      playheadTime: 14,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(splitCmd.isEnabled(ctxOutside)).toBe(false);
    expect(splitCmd.disabledReason?.(ctxOutside)).toBe("Playhead is outside clip bounds");

    // Clip on locked track
    const ctxLocked: ClipCommandContext = {
      selectedClipIds: ["clip-locked"],
      clickedClipId: "clip-locked",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(splitCmd.isEnabled(ctxLocked)).toBe(false);
    expect(splitCmd.disabledReason?.(ctxLocked)).toBe("Clip is on a locked track");
  });

  it("keeps Split All enabled when an unselected clip is under the playhead", () => {
    const splitAllCmd = clipCommands.find((c) => c.id === "clip.splitAllAtPlayhead")!;
    const ctx: ClipCommandContext = {
      selectedClipIds: ["clip-2"],
      clickedClipId: "clip-2",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };

    expect(splitAllCmd.isVisible(ctx)).toBe(true);
    expect(splitAllCmd.isEnabled(ctx)).toBe(true);
  });

  it("evaluates clip.swap correctly: only enabled when exactly 2 clips are selected", () => {
    const swapCmd = clipCommands.find((c) => c.id === "clip.swap")!;
    expect(swapCmd).toBeDefined();

    const ctxOne: ClipCommandContext = {
      selectedClipIds: ["clip-1"],
      clickedClipId: "clip-1",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(swapCmd.isVisible(ctxOne)).toBe(false);
    expect(swapCmd.isEnabled(ctxOne)).toBe(false);

    const ctxTwo: ClipCommandContext = {
      selectedClipIds: ["clip-1", "clip-2"],
      clickedClipId: "clip-1",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(swapCmd.isVisible(ctxTwo)).toBe(true);
    expect(swapCmd.isEnabled(ctxTwo)).toBe(true);

    const ctxThree: ClipCommandContext = {
      selectedClipIds: ["clip-1", "clip-2", "clip-locked"],
      clickedClipId: "clip-1",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };
    expect(swapCmd.isVisible(ctxThree)).toBe(false);
    expect(swapCmd.isEnabled(ctxThree)).toBe(false);
  });

  it("evaluates clip.toggleMute and resets volume", () => {
    const muteCmd = clipCommands.find((c) => c.id === "clip.toggleMute")!;
    const ctx: ClipCommandContext = {
      selectedClipIds: ["clip-1"],
      clickedClipId: "clip-1",
      playheadTime: 5,
      clips: sampleClips,
      tracks: sampleTracks,
    };

    muteCmd.execute(ctx);
    const mutedClip = useTimelineStore.getState().clips.find((c) => c.id === "clip-1")!;
    expect(mutedClip.volume).toBe(0);

    muteCmd.execute(ctx);
    const unmutedClip = useTimelineStore.getState().clips.find((c) => c.id === "clip-1")!;
    expect(unmutedClip.volume).toBe(1.0);
  });

  it("handles copy, cut, paste, duplicate round-trip via clipboardService", () => {
    expect(clipboardService.hasClips()).toBe(false);

    // Copy clip-1
    clipboardService.copyClips(["clip-1"]);
    expect(clipboardService.hasClips()).toBe(true);
    expect(clipboardService.getClipCount()).toBe(1);

    // Paste at 25s
    const pastedIds = clipboardService.pasteClips(25, "track-v1");
    expect(pastedIds.length).toBe(1);
    const pasted = useTimelineStore.getState().clips.find((c) => c.id === pastedIds[0])!;
    expect(pasted).toBeDefined();
    expect(pasted.startTime).toBe(25);
    expect(pasted.duration).toBe(10);

    // Duplicate clip-2
    const dupIds = clipboardService.duplicateClips(["clip-2"]);
    expect(dupIds.length).toBe(1);
    const duplicated = useTimelineStore.getState().clips.find((c) => c.id === dupIds[0])!;
    expect(duplicated).toBeDefined();
    expect(duplicated.startTime).toBe(20); // clip-2 start (15) + duration (5) = 20
  });

  it("preserves full clip metadata through copy/paste and duplicate", () => {
    const audioTrack: Track = { id: "track-a1", type: "audio", name: "Audio", muted: false, locked: false, visible: true, height: 52 };
    const detachedAudio: Clip & { futureMetadata?: { preserve: boolean } } = {
      ...sampleClips[0],
      id: "detached-audio",
      trackId: audioTrack.id,
      kind: "audio",
      audioPath: "/media/source.mp4",
      detachedFromClipId: "clip-1",
      futureMetadata: { preserve: true },
    };
    const compound: Clip = {
      ...sampleClips[0],
      id: "compound-1",
      kind: "compound",
      mediaId: "compound-compound-1",
      name: "Compound (2 clips)",
      compoundPreview: "data:image/png;base64,preview",
      compoundChildren: [
        { ...sampleClips[0], id: "child-1", startTime: 0, duration: 2 },
        { ...sampleClips[1], id: "child-2", startTime: 4, duration: 1 },
      ],
    };

    useTimelineStore.setState({
      tracks: [...sampleTracks, audioTrack],
      clips: [detachedAudio, compound],
    });

    clipboardService.copyClips([detachedAudio.id]);
    const pastedAudioId = clipboardService.pasteClips(25, audioTrack.id)[0];
    const pastedAudio = useTimelineStore.getState().clips.find((clip) => clip.id === pastedAudioId) as Clip & { futureMetadata?: { preserve: boolean } };
    expect(pastedAudio).toMatchObject({
      kind: "audio",
      audioPath: "/media/source.mp4",
      detachedFromClipId: "clip-1",
      futureMetadata: { preserve: true },
    });

    clipboardService.copyClips([compound.id]);
    const pastedCompoundId = clipboardService.pasteClips(40, "track-v1")[0];
    const pastedCompound = useTimelineStore.getState().clips.find((clip) => clip.id === pastedCompoundId)!;
    expect(pastedCompound).toMatchObject({
      kind: "compound",
      compoundPreview: "data:image/png;base64,preview",
    });
    expect(pastedCompound.compoundChildren?.map((child) => child.id)).toEqual(["child-1", "child-2"]);

    const duplicatedAudioId = clipboardService.duplicateClips([detachedAudio.id])[0];
    const duplicatedAudio = useTimelineStore.getState().clips.find((clip) => clip.id === duplicatedAudioId)!;
    expect(duplicatedAudio).toMatchObject({
      kind: "audio",
      audioPath: "/media/source.mp4",
      detachedFromClipId: "clip-1",
      futureMetadata: { preserve: true },
    });
  });

  it("regenerates every ID in a duplicated compound clip tree", () => {
    const compound: Clip = {
      ...sampleClips[0],
      id: "compound-source",
      kind: "compound",
      compoundChildren: [
        { ...sampleClips[0], id: "child-source-1", startTime: 0, duration: 2 },
        {
          ...sampleClips[1],
          id: "child-source-2",
          startTime: 2,
          duration: 1,
          compoundChildren: [{ ...sampleClips[1], id: "grandchild-source", startTime: 0, duration: 0.5 }],
        },
      ],
    };
    useTimelineStore.setState({ clips: [compound] });

    const duplicatedId = clipboardService.duplicateClips([compound.id])[0];
    const duplicated = useTimelineStore.getState().clips.find((clip) => clip.id === duplicatedId)!;
    const sourceIds = [compound.id, "child-source-1", "child-source-2", "grandchild-source"];
    const duplicatedTreeIds = [
      duplicated.id,
      ...(duplicated.compoundChildren ?? []).flatMap((child) => [child.id, ...(child.compoundChildren ?? []).map((grandchild) => grandchild.id)]),
    ];

    expect(duplicated.kind).toBe("compound");
    expect(new Set(duplicatedTreeIds).size).toBe(duplicatedTreeIds.length);
    expect(duplicatedTreeIds.every((id) => !sourceIds.includes(id))).toBe(true);
  });
});
