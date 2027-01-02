import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BcutInspector } from "../BcutInspector";

const state = vi.hoisted(() => ({ kind: "audio", selected: "clip" }));
vi.mock("@/store/timelineStore", () => ({
  useTimelineStore: (select: (s: unknown) => unknown) =>
    select({ clips: [{ id: "clip", kind: state.kind }], markers: [] }),
}));
vi.mock("@/store/uiStore", () => ({
  useUIStore: (select: (s: unknown) => unknown) =>
    select({ selectedClipIds: [state.selected] }),
}));
vi.mock("@/store/projectStore", () => ({
  useProjectStore: (select: (s: unknown) => unknown) =>
    select({ project: { name: "Draft" } }),
}));
vi.mock("@/hooks/usePlaybackClock", () => ({
  useTransportControls: () => ({ seek: vi.fn() }),
}));
vi.mock("@/core/platform", () => ({ getPlatformType: () => "web" }));
vi.mock("../BcutPropertiesPanel", () => ({
  BcutPropertiesPanel: ({ tab }: { tab: string }) => <div data-testid="panel">{tab}</div>,
}));

describe("Bcut inspector clip context", () => {
  beforeEach(() => { state.kind = "audio"; state.selected = "clip"; });

  it("opens audio controls without visual-only tabs for audio clips", () => {
    render(<BcutInspector collapsed={false} onToggle={vi.fn()} />);
    expect(screen.getByTestId("panel").textContent).toBe("audio");
    expect(screen.getByRole("button", { name: "音频" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "画面" })).toBeNull();
    expect(screen.queryByRole("button", { name: "调色" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "变速" }));
    expect(screen.getByTestId("panel").textContent).toBe("speed");
  });

  it("falls back from color to audio and preserves compatible tabs", () => {
    state.kind = "video";
    const view = render(<BcutInspector collapsed={false} onToggle={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "调色" }));
    state.kind = "audio";
    view.rerender(<BcutInspector collapsed={false} onToggle={vi.fn()} />);
    expect(screen.getByTestId("panel").textContent).toBe("audio");
    fireEvent.click(screen.getByRole("button", { name: "片段信息" }));
    state.kind = "video";
    view.rerender(<BcutInspector collapsed={false} onToggle={vi.fn()} />);
    expect(screen.getByTestId("panel").textContent).toBe("info");
    expect(screen.getByRole("button", { name: "画面" })).toBeTruthy();
  });

  it("shows draft details without selection", () => {
    state.selected = "";
    render(<BcutInspector collapsed={false} onToggle={vi.fn()} />);
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.queryByTestId("panel")).toBeNull();
  });
});
