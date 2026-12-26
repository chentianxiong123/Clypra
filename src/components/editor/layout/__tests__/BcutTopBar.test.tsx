import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useGlobalSelectionDeselect } from "@/hooks/useGlobalSelectionDeselect";
import { useUIStore } from "@/store/uiStore";
import { BcutTopBar } from "../BcutTopBar";

const rename = vi.hoisted(() => vi.fn());
vi.mock("@/store/projectStore", () => ({
  useProjectStore: (select: (state: unknown) => unknown) =>
    select({
      project: { id: "draft", name: "Original" },
      renameProject: rename,
    }),
}));
vi.mock("../../preview/NativeProgramPreview", () => ({
  forceRepaintNativeProgramPreview: vi.fn(),
}));
vi.mock("@/core/runtime/nativeSurfaceLifecycle", () => ({
  hideNativeSurfaceWhenIdle: vi.fn().mockResolvedValue(undefined),
}));

function Workbench() {
  useGlobalSelectionDeselect();
  return <BcutTopBar mode="default" onLayoutChange={vi.fn()} />;
}

describe("Bcut top bar", () => {
  it("lets Escape cancel before the global blur handler and commits only after composition", () => {
    render(<Workbench />);
    const edit = () => {
      fireEvent.click(screen.getByRole("button", { name: "重命名草稿" }));
      const input = screen.getByRole("textbox", { name: "草稿名称" });
      fireEvent.change(input, { target: { value: "  新草稿  " } });
      return input;
    };
    fireEvent.keyDown(edit(), { key: "Escape" });
    expect(rename).not.toHaveBeenCalled();
    const input = edit();
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(rename).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(rename).toHaveBeenCalledExactlyOnceWith("draft", "新草稿");
  });

  it("requests the shortcuts tab directly", () => {
    render(<Workbench />);
    fireEvent.click(screen.getByRole("button", { name: "快捷键" }));
    expect(useUIStore.getState()).toMatchObject({
      showSettingsModal: true,
      settingsInitialTab: "shortcuts",
    });
  });
});
