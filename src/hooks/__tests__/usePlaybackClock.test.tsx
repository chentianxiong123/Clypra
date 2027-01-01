import { act, renderHook } from "@testing-library/react";
import { useLayoutEffect, type PropsWithChildren } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  state: { time: 0, duration: 10, state: "paused", speed: 1, frameRate: 30 },
  listeners: new Set<(state: any) => void>(),
}));
vi.mock("../../core/playback", () => {
  const clock = {
    getState: () => ({ ...fixture.state }),
    subscribe: (listener: (state: any) => void) => {
      fixture.listeners.add(listener);
      return () => fixture.listeners.delete(listener);
    },
  };
  return { getPlaybackClock: () => clock };
});
vi.mock("@/core/runtime/ProjectSession", () => ({ getActiveSessionOrNull: () => null }));
vi.mock("@/hooks/useAudioSyncEngine", () => ({ resumeGlobalAudioEngine: vi.fn() }));
vi.mock("@/lib/platform/tauri", () => ({ isTauriRuntime: () => false }));
vi.mock("@/core/interactions", () => ({ getPreviewInteractionCoordinator: vi.fn() }));

import { usePlaybackClock, usePlaybackStatus } from "../usePlaybackClock";

function HydrateBeforeSubscription({ children }: PropsWithChildren) {
  useLayoutEffect(() => { fixture.state = { ...fixture.state, duration: 4 }; }, []);
  return children;
}

beforeEach(() => {
  fixture.listeners.clear();
  fixture.state = { time: 0, duration: 10, state: "paused", speed: 1, frameRate: 30 };
});

describe("playback UI subscriptions", () => {
  it("refreshes discrete status after hydration before subscription", () => {
    const { result, unmount } = renderHook(() => usePlaybackStatus(), { wrapper: HydrateBeforeSubscription });
    expect(result.current.duration).toBe(4);
    act(() => {
      fixture.state = { ...fixture.state, state: "playing", duration: 6 };
      fixture.listeners.forEach(listener => listener({ ...fixture.state }));
    });
    expect(result.current).toEqual({ state: "playing", isPlaying: true, duration: 6 });
    unmount();
    expect(fixture.listeners.size).toBe(0);
  });

  it("refreshes full clock snapshot after hydration before subscription", () => {
    const { result, unmount } = renderHook(() => usePlaybackClock(), { wrapper: HydrateBeforeSubscription });
    expect(result.current.duration).toBe(4);
    act(() => {
      fixture.state = { ...fixture.state, time: 2 };
      fixture.listeners.forEach(listener => listener({ ...fixture.state }));
    });
    expect(result.current.time).toBe(2);
    unmount();
    expect(fixture.listeners.size).toBe(0);
  });
});
