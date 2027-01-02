import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioLibraryItem } from "../api/audioLibraryApi";

const disk = vi.hoisted(() => new Map<string, Uint8Array>());
vi.mock("@tauri-apps/plugin-fs", () => ({
  BaseDirectory: { AppCache: "AppCache" },
  exists: vi.fn(async (path: string) => disk.has(path)),
  mkdir: vi.fn(async () => undefined),
  readFile: vi.fn(async (path: string) => disk.get(path)),
  writeFile: vi.fn(async (path: string, data: Uint8Array) => { disk.set(path, data); }),
  remove: vi.fn(async (path: string) => { disk.delete(path); }),
  readDir: vi.fn(async () => []),
}));
vi.mock("@tauri-apps/api/path", () => ({
  join: vi.fn((...parts: string[]) => parts.join("/")),
  appCacheDir: vi.fn(async () => "/cache"),
}));

const item = {
  id: "recovery", name: "Test signal", duration: 1,
  category: "sound-effects", audioUrl: "http://localhost/test.wav",
} as AudioLibraryItem;

describe("audio cache recovery", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    disk.clear();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(new Uint8Array([1, 2, 3]))));
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("shares concurrent preview and add downloads", async () => {
    const { useAudioLibraryStore } = await import("../store/audioLibraryStore");
    const store = useAudioLibraryStore.getState;
    const results = await Promise.all([store().startDownload(item), store().startDownload(item)]);
    expect(results[0]).toEqual(results[1]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(store().getDownloadState(item.id)?.status).toBe("completed");
  });

  it.each([false, true])("times out a stalled download (body=%s) and allows retry", async (body) => {
    const { useAudioLibraryStore } = await import("../store/audioLibraryStore");
    await useAudioLibraryStore.getState().initializeCache();
    vi.useFakeTimers();
    vi.mocked(fetch).mockImplementationOnce((_url, options) => {
      const signal = options?.signal;
      if (!body) return new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
      });
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          signal?.addEventListener("abort", () => controller.error(new Error("aborted")), { once: true });
        },
      })));
    });
    const store = useAudioLibraryStore.getState;
    const rejected = expect(store().startDownload(item)).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(60_001);
    await rejected;
    expect(store().getDownloadState(item.id)?.status).toBe("error");
    expect(disk.has("audio-library/recovery_Test_signal.wav")).toBe(false);
    vi.useRealTimers();
    await store().startDownload(item);
    expect(store().getDownloadState(item.id)?.status).toBe("completed");
  });

  it("does not restore missing files as downloaded", async () => {
    disk.set("/cache/audio-library/index.json", new TextEncoder().encode(JSON.stringify([
      { id: item.id, localPath: "audio-library/missing.wav" },
    ])));
    const { useAudioLibraryStore } = await import("../store/audioLibraryStore");
    await useAudioLibraryStore.getState().initializeCache();
    expect(useAudioLibraryStore.getState().isDownloaded(item.id)).toBe(false);
  });

  it("reuses existing files without downloading again", async () => {
    const { audioCacheManager } = await import("../cache/audioCache");
    const first = await audioCacheManager.downloadAudio(item);
    expect(await audioCacheManager.downloadAudio(item)).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("restores a downloaded file after module restart without network access", async () => {
    const { audioCacheManager } = await import("../cache/audioCache");
    const first = await audioCacheManager.downloadAudio(item);
    vi.resetModules();
    const restarted = (await import("../cache/audioCache")).audioCacheManager;
    await restarted.initialize();
    expect(restarted.getCached(item.id)).toEqual(first);
    await restarted.ensureDownloaded(item);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("checks the file even when the store says completed", async () => {
    const { useAudioLibraryStore } = await import("../store/audioLibraryStore");
    const store = useAudioLibraryStore.getState;
    const first = await store().startDownload(item);
    disk.delete(first.localPath);
    expect(store().isDownloaded(item.id)).toBe(true);
    await store().startDownload(item);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(disk.has(first.localPath)).toBe(true);
    expect(store().getDownloadState(item.id)?.status).toBe("completed");
  });

  it("also repairs missing files through ensureDownloaded", async () => {
    const { audioCacheManager } = await import("../cache/audioCache");
    const first = await audioCacheManager.downloadAudio(item);
    disk.delete(first.localPath);
    await audioCacheManager.ensureDownloaded(item);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects an empty body instead of caching false success", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(new Uint8Array()));
    const { audioCacheManager } = await import("../cache/audioCache");
    await expect(audioCacheManager.downloadAudio(item)).rejects.toThrow("empty");
    expect(audioCacheManager.isCached(item.id)).toBe(false);
    expect(audioCacheManager.getCacheStats().count).toBe(0);
  });

  it("can retry after a download failure", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error("offline"));
    const { useAudioLibraryStore } = await import("../store/audioLibraryStore");
    const store = useAudioLibraryStore.getState;
    await expect(store().startDownload(item)).rejects.toThrow("offline");
    expect(store().getDownloadState(item.id)?.status).toBe("error");
    await store().startDownload(item);
    expect(store().getDownloadState(item.id)?.status).toBe("completed");
  });
});
