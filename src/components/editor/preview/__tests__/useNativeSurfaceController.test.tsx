import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlaybackClock } from "@/core/playback/PlaybackClock";
import { useNativeSurfaceController } from "../useNativeSurfaceController";

const mocks = vi.hoisted(() => ({
  geometry: vi.fn(),
  configure: vi.fn(),
  release: vi.fn(),
  ready: vi.fn(),
  wakeup: vi.fn(() => () => undefined),
}));

vi.mock("@/lib/platform/nativeCore", () => ({ EMBEDDED_PREVIEW_ONLY: false }));
vi.mock("@/lib/platform/tauri", () => ({
  isTauriRuntime: () => true,
  markGpuAwaited: async () => undefined,
  getNativeGpuStatus: async () => ({ state: "ready" }),
  listenForGpuReady: async () => () => undefined,
  listenForGpuFailed: async () => () => undefined,
  onNativePreviewWindowMoved: async () => () => undefined,
  getNativePreviewSurfaceGeometry: mocks.geometry,
}));
vi.mock("@/core/runtime/nativeSurfaceLifecycle", () => ({
  claimNativeSurfaceReadiness: () => "test-token",
  configureNativeSurface: mocks.configure,
  failNativeSurfaceReadiness: vi.fn(),
  isNativeSurfaceRequestSuperseded: () => false,
  markNativeSurfaceReady: vi.fn(),
  releaseNativeSurface: mocks.release,
  releaseNativeSurfaceReadiness: vi.fn(),
}));
vi.mock("@/core/runtime/AppLifecycleCoordinator", () => ({
  appLifecycleCoordinator: { onForegroundWakeup: mocks.wakeup },
}));
vi.mock("@/core/playback/playbackTrace", () => ({ tracePlayback: vi.fn() }));

const clock = {
  state: "paused",
  subscribe: () => () => undefined,
} as unknown as PlaybackClock;

function Preview() {
  const surface = useNativeSurfaceController({
    projectId: "test-project",
    clock,
    viewportReady: true,
    onSurfaceReady: mocks.ready,
  });
  return (
    <section data-testid="layout">
      <div data-testid="container">
        <div data-testid="target" ref={surface.targetCallback} />
      </div>
    </section>
  );
}

describe("native surface layout observation", () => {
  let observed: Set<Element>;
  let notifyResize: (element: Element) => void;
  let disconnect: () => void;
  let geometry: {
    xPhysical: number;
    yPhysical: number;
    widthPhysical: number;
    heightPhysical: number;
    devicePixelRatio: number;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    observed = new Set();
    disconnect = vi.fn(() => observed.clear());
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: ResizeObserverCallback) {
        notifyResize = (element) => {
          if (observed.has(element)) {
            callback([{ target: element } as ResizeObserverEntry], this as unknown as ResizeObserver);
          }
        };
      }
      observe(element: Element) { observed.add(element); }
      disconnect() { disconnect(); }
    });
    geometry = {
      xPhysical: 676,
      yPhysical: 109,
      widthPhysical: 570,
      heightPhysical: 322,
      devicePixelRatio: 1,
    };
    mocks.geometry.mockImplementation(async () => ({ ...geometry }));
    mocks.configure.mockResolvedValue(undefined);
    mocks.release.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("syncs horizontal and vertical movement when only an ancestor resizes", async () => {
    const view = render(<Preview />);
    await waitFor(() => expect(mocks.configure).toHaveBeenCalledTimes(1));
    const layout = view.getByTestId("layout");
    expect(observed.has(view.getByTestId("target"))).toBe(true);
    expect(observed.has(view.getByTestId("container"))).toBe(true);
    expect(observed.has(layout)).toBe(true);
    vi.useFakeTimers();

    geometry.xPhysical += 144;
    await act(async () => {
      notifyResize(layout);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(mocks.configure).toHaveBeenLastCalledWith("test-project", geometry);
    expect(mocks.configure).toHaveBeenCalledTimes(2);

    geometry.yPhysical += 40;
    await act(async () => {
      notifyResize(layout);
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(mocks.configure).toHaveBeenLastCalledWith("test-project", geometry);
    expect(mocks.configure).toHaveBeenCalledTimes(3);
  });

  it("coalesces ancestor notifications and skips unchanged geometry", async () => {
    const view = render(<Preview />);
    await waitFor(() => expect(mocks.configure).toHaveBeenCalledTimes(1));
    vi.useFakeTimers();
    mocks.geometry.mockClear();
    await act(async () => {
      notifyResize(view.getByTestId("container"));
      notifyResize(view.getByTestId("layout"));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(mocks.geometry).toHaveBeenCalledTimes(1);
    expect(mocks.configure).toHaveBeenCalledTimes(1);
  });

  it("disconnects ancestors and cancels queued synchronization on unmount", async () => {
    const view = render(<Preview />);
    await waitFor(() => expect(mocks.configure).toHaveBeenCalledTimes(1));
    vi.useFakeTimers();
    geometry.xPhysical += 144;
    act(() => notifyResize(view.getByTestId("layout")));
    view.unmount();
    await act(async () => { await vi.advanceTimersByTimeAsync(150); });
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(observed.size).toBe(0);
    expect(mocks.configure).toHaveBeenCalledTimes(1);
    expect(mocks.release).toHaveBeenCalledWith("test-project");
  });
});
