import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BcutPropertiesPanel } from "../BcutPropertiesPanel";

const state = vi.hoisted(() => ({
  clips: [{ id: "audio", kind: "audio", mediaId: "source", volume: 1, width: 0, height: 0, opacity: 1 }],
  execute: vi.fn(),
}));
vi.mock("@/store/uiStore", () => ({
  useUIStore: (select: (s: unknown) => unknown) => select({ selectedClipIds: ["audio"] }),
}));
vi.mock("@/store/timelineStore", () => ({
  useTimelineStore: (select: (s: unknown) => unknown) => select({ clips: state.clips, tracks: [] }),
}));
vi.mock("@/store/projectStore", () => ({
  useProjectStore: (select: (s: unknown) => unknown) => select({ mediaAssets: [{ id: "source", type: "audio" }], project: {} }),
}));
vi.mock("@/store/historyStore", () => ({
  useHistoryStore: (select: (s: unknown) => unknown) => select({ execute: state.execute }),
}));
vi.mock("@/core/commands", () => ({ useClipCommands: () => ({ resolvedCommands: [], executeCommand: vi.fn() }) }));
vi.mock("../../timeline/TrackDisplay", () => ({ useTrackDisplay: () => ({ tools: {} }) }));

describe("audio gain inspector wiring", () => {
  it("commits numeric gain through the original undoable command and ignores empty input", () => {
    render(<BcutPropertiesPanel collapsed={false} tab="audio" onExpand={vi.fn()} />);
    const input = screen.getByRole("spinbutton", { name: "音量数值" });
    fireEvent.change(input, { target: { value: "50" } });
    const command = state.execute.mock.calls[state.execute.mock.calls.length - 1][0];
    const next = command.apply({ clips: state.clips, epoch: 0 });
    expect(next.clips[0].volume).toBe(0.5);
    expect(next.clips[0].audio.muted).toBe(false);
    expect(next.clips[0].audio.gainDb).toBeCloseTo(-6.0206, 4);
    expect(command.invert().apply(next).clips[0].volume).toBe(1);
    state.execute.mockClear();
    fireEvent.change(input, { target: { value: "" } });
    expect(state.execute).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: "250" } });
    expect(state.execute.mock.calls[state.execute.mock.calls.length - 1][0].apply({ clips: state.clips, epoch: 0 }).clips[0].volume).toBe(2);
  });
});
