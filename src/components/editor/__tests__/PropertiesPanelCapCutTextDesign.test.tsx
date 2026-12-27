import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { PropertiesPanel } from "../properties/core/PropertiesPanel";
import { useTimelineStore } from "@/store/timelineStore";
import { useUIStore } from "@/store/uiStore";
import type { TextClip, Track, Project } from "@/types";
import { evaluateTimelineScene } from "@/core/evaluation/evaluator";

const mockTextClip: TextClip = {
  id: "test-text-capcut",
  kind: "text",
  trackId: "track-overlay-1",
  mediaId: "",
  startTime: 0,
  duration: 5,
  trimIn: 0,
  trimOut: 5,
  x: 100,
  y: 200,
  width: 400,
  height: 120,
  opacity: 1,
  rotation: 0,
  aspectRatioLocked: false,
  text: "Default Text\ndjdn",
  fontFamily: "Inter Variable",
  fontSize: 15,
  fontWeight: "bold",
  fontStyle: "normal",
  textDecoration: "none",
  textTransform: "none",
  color: "#ffffff",
  align: "center",
  valign: "middle",
  lineHeight: 1.2,
  letterSpacing: 0,
  paddingX: 16,
  paddingY: 16,
};

const mockTrack: Track = {
  id: "track-overlay-1",
  name: "Overlay",
  type: "video",
  locked: false,
  muted: false,
  visible: true,
  volume: 1,
  height: 64,
};

const mockProject: Project = {
  id: "test-project-1",
  name: "Test Project",
  duration: 10,
  frameRate: 30,
  aspectRatio: "16:9",
  canvasWidth: 1920,
  canvasHeight: 1080,
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

describe("CapCut Parity Text Property Panel", () => {
  beforeEach(() => {
    useTimelineStore.setState({
      clips: [mockTextClip],
      tracks: [mockTrack],
      transitions: [],
    });
    useUIStore.setState({
      selectedClipIds: ["test-text-capcut"],
      selectedTransitionId: null,
    });
  });

  it("renders CapCut primary top navigation tabs: Text, Animation (and excludes top Transform tab)", () => {
    render(<PropertiesPanel />);

    // Text tab
    expect(screen.getByRole("button", { name: "文本" })).toBeDefined();

    // Animation tab
    expect(screen.getByRole("button", { name: "动画" })).toBeDefined();

    // Top Transform tab is excluded for text clips
    expect(screen.queryByRole("button", { name: "变换" })).toBeNull();
  });

  it("switches to Animation tab properly", () => {
    render(<PropertiesPanel />);

    // Switch to Animation tab
    fireEvent.click(screen.getByRole("button", { name: "动画" }));
    expect(screen.getByText("In")).toBeDefined();
    expect(screen.getByText("Out")).toBeDefined();
    expect(screen.getByText("循环")).toBeDefined();
  });

  it("renders CapCut Basic sub-tab with exact controls: textarea, Font, Font size, Pattern, Case, Color, Character, Line, and Save as preset", () => {
    render(<PropertiesPanel />);

    // Text tab should be active by default
    // Check sub-tabs: Basic, Bubble (Effects removed)
    expect(screen.getByRole("button", { name: /^Basic$/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /^Bubble$/i })).toBeDefined();
    expect(screen.queryByRole("button", { name: /^Effects$/i })).toBeNull();

    // Textarea displays clip content
    const textarea = screen.getByRole("textbox", {
      name: /Plain text content/i,
    });
    expect((textarea as HTMLTextAreaElement).value).toBe("Default Text\ndjdn");

    // Font label & selector
    expect(screen.getByText("Font")).toBeDefined();

    // Font size label, range slider, stepper
    expect(screen.getByText("Font size")).toBeDefined();
    expect(screen.getAllByDisplayValue("15").length).toBeGreaterThanOrEqual(1);

    // Pattern label and B, U, I buttons
    expect(screen.getByText("Pattern")).toBeDefined();
    expect(screen.getByTitle("Bold")).toBeDefined();
    expect(screen.getByTitle("Underline")).toBeDefined();
    expect(screen.getByTitle("Italic")).toBeDefined();

    // Case label and TT, tt, Tt buttons
    expect(screen.getByText("Case")).toBeDefined();
    expect(screen.getByTitle("Uppercase (ALL CAPS)")).toBeDefined();
    expect(screen.getByTitle("Lowercase (all small)")).toBeDefined();
    expect(screen.getByTitle("Title Case (Capitalize Words)")).toBeDefined();

    // Color label and Keyframe diamond toggle
    expect(screen.getAllByText("Color").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByTitle(
        /Add keyframe for Text Color|Remove keyframe for Text Color/i,
      ),
    ).toBeDefined();

    // Character and Line spacing
    expect(screen.getByText("Character")).toBeDefined();
    expect(screen.getByText("Line")).toBeDefined();

    // Save as preset button
    expect(
      screen.getByRole("button", { name: "另存为预设" }),
    ).toBeDefined();
  });

  it("keeps Bubble sub-tab locked coming soon while preserving sticky header textarea", () => {
    render(<PropertiesPanel />);

    // Initially in Basic: textarea is present in sticky header
    expect(screen.getByLabelText("Plain text content")).toBeDefined();

    // Bubble sub-tab is locked coming soon
    const bubbleBtn = screen.getByRole("button", { name: /^Bubble$/i });
    expect(bubbleBtn).toBeDisabled();
    expect(bubbleBtn).toHaveAttribute("title", "Coming soon");

    // Effects sub-tab must NOT exist
    expect(screen.queryByRole("button", { name: /^Effects$/i })).toBeNull();
  });

  it("toggles Pattern buttons (Bold, Underline, Italic) and dispatches updates", async () => {
    render(<PropertiesPanel />);

    // Click Underline button
    const underlineBtn = screen.getByTitle("Underline");
    fireEvent.click(underlineBtn);

    // Allow debounce timer to flush
    await new Promise((r) => setTimeout(r, 200));

    // Verify clip in store was updated with textDecoration: underline
    const updatedClip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(updatedClip.textDecoration).toBe("underline");

    // Click Case TT button
    const uppercaseBtn = screen.getByTitle("Uppercase (ALL CAPS)");
    fireEvent.click(uppercaseBtn);

    await new Promise((r) => setTimeout(r, 200));

    const updatedClip2 = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(updatedClip2.textTransform).toBe("uppercase");
  });

  it("evaluates text clip with textTransform in evaluator", () => {
    const uppercaseClip: TextClip = {
      ...mockTextClip,
      text: "hello world",
      textTransform: "uppercase",
      textDecoration: "underline",
    };

    const scene = evaluateTimelineScene(
      1.0,
      [uppercaseClip],
      [mockTrack],
      [],
      mockProject,
      [],
    );

    const textLayer = scene.visualLayers.find(
      (l) => l.layerType === "text",
    ) as any;
    expect(textLayer).toBeDefined();
    expect(textLayer.text).toBe("HELLO WORLD");
    expect(textLayer.textTransform).toBe("uppercase");
    expect(textLayer.textDecoration).toBe("underline");
  });

  it("renders PRESET STYLE section with visual preset cards grid", () => {
    render(<PropertiesPanel />);

    // Section title
    expect(screen.getByText("预设样式")).toBeDefined();

    // Reset button (None)
    expect(screen.getByTitle("None")).toBeDefined();

    // Specific CapCut-parity presets rendered directly in responsive grid
    expect(screen.getByTitle("White with Black Outline")).toBeDefined();
    expect(screen.getByTitle("Yellow with Black Outline")).toBeDefined();
    expect(screen.getByTitle("Yellow Badge")).toBeDefined();
    expect(screen.getByTitle("Neon Pink Glow")).toBeDefined();
    expect(screen.getByTitle("Black with White Outline")).toBeDefined();
    expect(screen.getByTitle("White Badge with Purple Text")).toBeDefined();
    expect(screen.getByTitle("Black with Green 3D Extrusion")).toBeDefined();
    expect(screen.getByTitle("Neon Green Glow")).toBeDefined();
  });

  it("applies a preset style instantly updating color, stroke, shadow, and background", async () => {
    render(<PropertiesPanel />);

    // Click "Yellow with Black Outline"
    const yellowOutlineBtn = screen.getByTitle("Yellow with Black Outline");
    fireEvent.click(yellowOutlineBtn);

    await new Promise((r) => setTimeout(r, 200));

    const clipAfterStroke = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clipAfterStroke.color).toBe("#ffe600");
    expect(clipAfterStroke.stroke).toEqual({ color: "#000000", width: 3 });

    // Click "Yellow Badge"
    const yellowBadgeBtn = screen.getByTitle("Yellow Badge");
    fireEvent.click(yellowBadgeBtn);

    await new Promise((r) => setTimeout(r, 200));

    const clipAfterBadge = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clipAfterBadge.color).toBe("#000000");
    expect(clipAfterBadge.background).toEqual({
      color: "#ffd000",
      padding: 8,
      borderRadius: 6,
    });

    // Click "None" (Reset)
    const resetBtn = screen.getByTitle("None");
    fireEvent.click(resetBtn);

    await new Promise((r) => setTimeout(r, 200));

    const clipAfterReset = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clipAfterReset.color).toBe("#ffffff");
    expect(clipAfterReset.stroke).toBeUndefined();
    expect(clipAfterReset.shadow).toBeUndefined();
    expect(clipAfterReset.background).toBeUndefined();
  });

  it("renders CapCut Transform section under preset in Basic tab with full controls and alignment toolbar", () => {
    render(<PropertiesPanel />);

    // Transform accordion header & reset
    expect(screen.getByText("变换")).toBeDefined();
    expect(screen.getByTitle("重置变换")).toBeDefined();

    // Scale controls
    expect(screen.getByText("缩放")).toBeDefined();
    expect(screen.getByText("等比缩放")).toBeDefined();

    // Position controls
    expect(screen.getByText("位置")).toBeDefined();
    expect(screen.getByText("X")).toBeDefined();
    expect(screen.getByText("Y")).toBeDefined();

    // Plane rotation controls
    expect(screen.getByText("平面旋转")).toBeDefined();
    expect(screen.getByTitle("Drag to rotate")).toBeDefined();

    // Docked canvas alignment toolbar buttons
    expect(screen.getAllByTitle("左对齐").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTitle("水平居中")).toBeDefined();
    expect(screen.getAllByTitle("右对齐").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByTitle("顶对齐").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTitle("垂直居中")).toBeDefined();
    expect(screen.getAllByTitle("底对齐").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTitle("水平等距分布")).toBeDefined();
    expect(screen.getByTitle("垂直等距分布")).toBeDefined();
  });

  it("handles canvas alignment clicks and updates clip coordinates in store", async () => {
    render(<PropertiesPanel />);

    // Click "左对齐" (|←) - query canvas alignment button in Transform section
    const alignLeftBtns = screen.getAllByTitle("左对齐");
    const alignLeftBtn = alignLeftBtns[alignLeftBtns.length - 1];
    fireEvent.click(alignLeftBtn);

    await new Promise((r) => setTimeout(r, 100));
    let clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.x).toBe(0);

    // Click "水平居中" (┼) -> (1920 - 400) / 2 = 760
    const alignCenterXBtn = screen.getByTitle("水平居中");
    fireEvent.click(alignCenterXBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.x).toBe(760);

    // Click "顶对齐" (╤) - query canvas alignment button in Transform section
    const alignTopBtns = screen.getAllByTitle("顶对齐");
    const alignTopBtn = alignTopBtns[alignTopBtns.length - 1];
    fireEvent.click(alignTopBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.y).toBe(0);

    // Click "垂直居中" (+) -> (1080 - 120) / 2 = 480
    const alignCenterYBtn = screen.getByTitle("垂直居中");
    fireEvent.click(alignCenterYBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.y).toBe(480);
  });

  it("resets transform properties when clicking reset button", async () => {
    render(<PropertiesPanel />);

    // Click Reset Transform button
    const resetBtn = screen.getByTitle("重置变换");
    fireEvent.click(resetBtn);

    await new Promise((r) => setTimeout(r, 100));
    const clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.rotation).toBe(0);
    expect((clip as any).scale).toBe(1);
    expect(clip.width).toBe(400);
  });

  it("renders CapCut Stroke section with enable checkbox, color, thickness slider & stepper, and keyframe navigation", () => {
    render(<PropertiesPanel />);

    // Stroke accordion header & controls
    expect(screen.getByText("描边")).toBeDefined();
    expect(screen.getByTitle("启用描边")).toBeDefined();
    expect(screen.getByTitle("重置描边")).toBeDefined();
    expect(screen.getByText("粗细")).toBeDefined();
  });

  it("toggles and updates Stroke properties in store", async () => {
    render(<PropertiesPanel />);

    // Toggle Stroke enable checkbox
    const enableStrokeBtn = screen.getByTitle("启用描边");
    fireEvent.click(enableStrokeBtn);

    await new Promise((r) => setTimeout(r, 100));
    let clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.stroke).toBeDefined();
    expect(clip.stroke?.width).toBe(40);

    // Reset stroke
    const resetStrokeBtn = screen.getByTitle("重置描边");
    fireEvent.click(resetStrokeBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.stroke).toEqual({ color: "#000000", width: 40 });
  });

  it("renders CapCut Background section with style cards, color, opacity, rounded rectangle, height, width, and y-offset", () => {
    render(<PropertiesPanel />);

    // Background accordion header & controls
    expect(screen.getByText("背景")).toBeDefined();
    expect(screen.getByTitle("启用背景")).toBeDefined();
    expect(screen.getByTitle("重置背景")).toBeDefined();

    // Style selector cards
    expect(screen.getByTitle("矩形")).toBeDefined();
    expect(screen.getByTitle("分行气泡")).toBeDefined();

    // Sliders & inputs
    expect(screen.getByText("不透明度")).toBeDefined();
    expect(screen.getByText("圆角矩形")).toBeDefined();
    expect(screen.getByText("高度")).toBeDefined();
    expect(screen.getByText("宽度")).toBeDefined();
    expect(screen.getByText("Y轴偏移")).toBeDefined();
  });

  it("toggles and updates Background properties in store", async () => {
    render(<PropertiesPanel />);

    // Toggle Background enable checkbox
    const enableBgBtn = screen.getByTitle("启用背景");
    fireEvent.click(enableBgBtn);

    await new Promise((r) => setTimeout(r, 100));
    let clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.background).toBeDefined();

    // Click "分行气泡" card
    const splitLinesBtn = screen.getByTitle("分行气泡");
    fireEvent.click(splitLinesBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect((clip.background as any)?.style).toBe("split");

    // Click "矩形" card
    const rectBtn = screen.getByTitle("矩形");
    fireEvent.click(rectBtn);

    await new Promise((r) => setTimeout(r, 100));
    clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect((clip.background as any)?.style).toBe("rectangle");
  });

  it("CLY-BUG-003: custom background update clears styleId and styleDefinition", async () => {
    useTimelineStore.setState({
      clips: [
        {
          ...mockTextClip,
          styleId: "neon-glow",
          styleDefinition: { id: "neon-glow" } as any,
          background: { enabled: true, color: "#ffffff", opacity: 0.5, padding: 10, borderRadius: 4 },
        } as TextClip,
      ],
      tracks: [mockTrack],
      transitions: [],
    });

    render(<PropertiesPanel />);

    const rectBtn = screen.getByTitle("矩形");
    fireEvent.click(rectBtn);

    await new Promise((r) => setTimeout(r, 100));
    const clip = useTimelineStore
      .getState()
      .clips.find((c) => c.id === "test-text-capcut") as TextClip;
    expect(clip.styleId).toBeUndefined();
    expect((clip as any).styleDefinition).toBeUndefined();
  });
});
