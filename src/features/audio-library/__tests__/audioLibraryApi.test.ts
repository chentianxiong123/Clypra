import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioLibraryApi } from "../api/audioLibraryApi";

vi.mock("@/lib/api", () => ({
  getApiBaseUrl: () => "http://127.0.0.1:8089",
  getApiHeaders: () => ({}),
}));

describe("audio library request lifecycle", () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("uses an independent catalog and resolves relative media without upstream credentials", async () => {
    vi.stubEnv("VITE_AUDIO_LIBRARY_API_BASE_URL", "http://127.0.0.1:8099/");
    vi.resetModules();
    const { AudioLibraryApi: local } = await import("../api/audioLibraryApi");
    const item = { id: "tone", audioUrl: "/files/tone.wav", coverArtUrl: "covers/tone.png" };
    const fetcher = vi.fn(async () => new Response(JSON.stringify([item])));
    vi.stubGlobal("fetch", fetcher);
    const result = await local.getAudioByCategory("sound-effects");
    expect(fetcher).toHaveBeenCalledWith("http://127.0.0.1:8099/audio/sound-effects", expect.objectContaining({ headers: {} }));
    expect(result[0].audioUrl).toBe("http://127.0.0.1:8099/files/tone.wav");
    expect(result[0].coverArtUrl).toBe("http://127.0.0.1:8099/covers/tone.png");
    fetcher.mockImplementation(async () => new Response(JSON.stringify(item)));
    expect((await local.getAudioAsset("sound-effects", "tone")).audioUrl).toBe(result[0].audioUrl);
  });

  it("rejects a private paginated API response instead of treating it as a catalog", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ items: [] }))));
    await expect(AudioLibraryApi.getAudioByCategory("music")).rejects.toThrow("expected an array");
  });

  function pendingFetch() {
    const fetcher = vi.fn((_url: string, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      const signal = init!.signal!;
      const abort = () => reject(signal.reason);
      if (signal.aborted) abort();
      else signal.addEventListener("abort", abort, { once: true });
    }));
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  }

  it("cancels an obsolete category request", async () => {
    pendingFetch();
    const controller = new AbortController();
    const request = AudioLibraryApi.getAudioByCategory("sound-effects", controller.signal);
    const result = expect(request).rejects.toThrow();
    controller.abort();
    await result;
  });

  it("sets a 15 second deadline and propagates its abort", async () => {
    vi.useFakeTimers();
    pendingFetch();
    const request = AudioLibraryApi.getAudioByCategory("sound-effects");
    const result = expect(request).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("returns catalog data without changing the contract", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("[]", { headers: { "Content-Type": "application/json" } })));
    await expect(AudioLibraryApi.getAudioByCategory("sound-effects")).resolves.toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
