import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/platform/tauri", () => ({
  isTauriRuntime: vi.fn(() => true),
  hideNativeSurface: vi.fn(() => Promise.resolve()),
  resizeNativeSurface: vi.fn(() => Promise.resolve()),
  probeNativeSurface: vi.fn(() => Promise.resolve(null)),
}));

vi.mock("@/core/playback/playbackTrace", () => ({
  tracePlayback: vi.fn(),
}));

// Override EMBEDDED_PREVIEW_ONLY so the state machine is exercised in tests.
vi.mock("@/lib/platform/nativeCore", () => ({
  EMBEDDED_PREVIEW_ONLY: false,
  NATIVE_PREVIEW_ONLY: false,
}));

import {
  hideNativeSurface,
  isTauriRuntime,
  probeNativeSurface,
  resizeNativeSurface,
} from "@/lib/platform/tauri";
import type { NativeSurfaceProbe } from "@/lib/platform/nativeCore";
import {
  configureNativeSurface,
  enqueueNativeSurfaceOperation,
  presentOnNativeSurface,
  releaseNativeSurface,
  resetGlobalNativeSurfaceCoordinator,
  claimNativeSurfaceReadiness,
  markNativeSurfaceReady,
  failNativeSurfaceReadiness,
  resetNativeSurfaceReadiness,
  isNativeSurfaceReady,
  waitForNativeSurfaceReady,
} from "../nativeSurfaceLifecycle";

describe("nativeSurfaceLifecycle", () => {
  const projectId = "test-project-123";

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    resetNativeSurfaceReadiness(projectId);
  });

  it("should resolve immediately if not in Tauri runtime", async () => {
    vi.mocked(isTauriRuntime).mockReturnValue(false);
    await expect(
      waitForNativeSurfaceReady("non-tauri-project"),
    ).resolves.toBeUndefined();
  });

  it("should resolve successfully when markNativeSurfaceReady is called", async () => {
    const token = claimNativeSurfaceReadiness(projectId);
    expect(isNativeSurfaceReady(projectId)).toBe(false);

    const waitPromise = waitForNativeSurfaceReady(projectId, 1000);
    markNativeSurfaceReady(token);

    await expect(waitPromise).resolves.toBeUndefined();
    expect(isNativeSurfaceReady(projectId)).toBe(true);
  });

  it("should resolve immediately if already ready", async () => {
    const token = claimNativeSurfaceReadiness(projectId);
    markNativeSurfaceReady(token);
    expect(isNativeSurfaceReady(projectId)).toBe(true);

    const startTime = Date.now();
    await waitForNativeSurfaceReady(projectId, 1000);
    expect(Date.now() - startTime).toBeLessThan(100);
  });

  it("should resolve gracefully when readiness times out", async () => {
    claimNativeSurfaceReadiness(projectId);

    // Timeout set to 50ms to verify it does not hang indefinitely
    const startTime = Date.now();
    await expect(
      waitForNativeSurfaceReady(projectId, 50),
    ).resolves.toBeUndefined();
    const elapsed = Date.now() - startTime;
    expect(elapsed).toBeGreaterThanOrEqual(40);
  });

  it("should resolve gracefully if failNativeSurfaceReadiness is called", async () => {
    const token = claimNativeSurfaceReadiness(projectId);

    const waitPromise = waitForNativeSurfaceReady(projectId, 1000);
    failNativeSurfaceReadiness(token, new Error("GPU initialization error"));

    // Should not throw, should resolve gracefully
    await expect(waitPromise).resolves.toBeUndefined();
    expect(isNativeSurfaceReady(projectId)).toBe(false);
  });
});

describe("native surface configuration invalidation", () => {
  const geometry = {
    xPhysical: 10,
    yPhysical: 20,
    widthPhysical: 640,
    heightPhysical: 360,
    devicePixelRatio: 1,
  };
  const probe = { status: "ready" } as NativeSurfaceProbe;
  const deferred = <T,>() => {
    let resolve!: (value: T | PromiseLike<T>) => void;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  };

  beforeEach(async () => {
    await enqueueNativeSurfaceOperation(async () => undefined);
    resetGlobalNativeSurfaceCoordinator();
    vi.clearAllMocks();
    vi.mocked(isTauriRuntime).mockReturnValue(true);
    vi.mocked(probeNativeSurface).mockResolvedValue(probe);
    vi.mocked(resizeNativeSurface).mockResolvedValue(probe);
  });

  it("rejects an in-flight probe after reset instead of restoring ownership", async () => {
    const entered = deferred<void>();
    const pending = deferred<NativeSurfaceProbe>();
    vi.mocked(probeNativeSurface).mockImplementationOnce(() => {
      entered.resolve();
      return pending.promise;
    });
    const configuration = configureNativeSurface("closed-project", geometry);
    const rejected = expect(configuration).rejects.toThrow("superseded");
    await entered.promise;
    resetGlobalNativeSurfaceCoordinator();
    pending.resolve(probe);
    await rejected;
    const present = vi.fn(async () => undefined);
    await expect(
      presentOnNativeSurface("closed-project", present),
    ).rejects.toThrow("not configured");
    expect(present).not.toHaveBeenCalled();
  });

  it("does not reuse revisions across reset while old configuration is queued", async () => {
    const gate = deferred<void>();
    const blocker = enqueueNativeSurfaceOperation(() => gate.promise);
    const oldConfiguration = configureNativeSurface("old-project", geometry);
    const rejected = expect(oldConfiguration).rejects.toThrow("superseded");
    resetGlobalNativeSurfaceCoordinator();
    const freshConfiguration = configureNativeSurface("new-project", geometry);
    gate.resolve();
    await blocker;
    await rejected;
    await expect(freshConfiguration).resolves.toMatchObject({
      ownerProjectId: "new-project",
    });
    expect(probeNativeSurface).toHaveBeenCalledTimes(1);
  });

  it("rejects a pending resize after release and permits a clean reopen", async () => {
    await configureNativeSurface("project", geometry);
    const entered = deferred<void>();
    const pending = deferred<NativeSurfaceProbe>();
    vi.mocked(resizeNativeSurface).mockImplementationOnce(() => {
      entered.resolve();
      return pending.promise;
    });
    const resizing = configureNativeSurface("project", {
      ...geometry,
      widthPhysical: 800,
    });
    const rejected = expect(resizing).rejects.toThrow("superseded");
    await entered.promise;
    const released = releaseNativeSurface("project");
    pending.resolve(probe);
    await rejected;
    await released;
    await expect(configureNativeSurface("project", geometry)).resolves
      .toMatchObject({ ownerProjectId: "project" });
    expect(probeNativeSurface).toHaveBeenCalledTimes(2);
  });

  it("does not let a previous owner cleanup hide the new project", async () => {
    await configureNativeSurface("old-project", geometry);
    await configureNativeSurface("new-project", geometry);
    vi.mocked(hideNativeSurface).mockClear();
    await releaseNativeSurface("old-project");
    expect(hideNativeSurface).not.toHaveBeenCalled();
    const present = vi.fn(async () => "presented");
    await expect(
      presentOnNativeSurface("new-project", present),
    ).resolves.toBe("presented");
  });
});
