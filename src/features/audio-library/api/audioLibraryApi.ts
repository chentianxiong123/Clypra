export type AudioLibraryCategory =
  | "music" // Background music and soundtracks
  | "sound-effects" // General sound effects (impacts, whooshes, etc.)
  | "transitions" // Transition sound effects (swooshes, risers, etc.)
  | "ambient" // Atmospheric and background ambience
  | "ui-interface"; // UI sounds (clicks, beeps, notifications)

export interface AudioLibraryItem {
  id: string;
  name: string;
  category: AudioLibraryCategory | string;
  description?: string;
  tags?: string[];
  author: string;
  duration: number;
  bpm?: number;
  loopable?: boolean;
  license: {
    type: "cc0" | "cc-by" | "royalty-free" | "public-domain";
    url?: string;
    attributionRequired: boolean;
  };
  source: {
    provider: string;
    url: string;
  };
  audioUrl: string;
  waveformUrl?: string;
  coverArtUrl?: string;
  isPremium?: boolean;
}

import { getApiHeaders, getApiBaseUrl } from "@/lib/api";

const AUDIO_BASE = import.meta.env.VITE_AUDIO_LIBRARY_API_BASE_URL?.trim();
const BASE = (AUDIO_BASE || getApiBaseUrl()).replace(/\/+$/, "");
const headers = () => AUDIO_BASE ? {} : getApiHeaders();

function resolveItem(item: AudioLibraryItem): AudioLibraryItem {
  const resolve = (url?: string) => url?.trim() ? new URL(url, `${BASE}/`).href : url;
  return {
    ...item,
    audioUrl: resolve(item.audioUrl) || "",
    coverArtUrl: resolve(item.coverArtUrl),
    waveformUrl: resolve(item.waveformUrl),
  };
}

export const AUDIO_LIBRARY_CATEGORIES: AudioLibraryCategory[] = [
  "music",
  "sound-effects",
  "transitions",
  "ambient",
  "ui-interface",
];

export const AudioLibraryApi = {
  async getAudioByCategory(
    category: AudioLibraryCategory,
    signal?: AbortSignal,
  ): Promise<AudioLibraryItem[]> {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    else signal?.addEventListener("abort", cancel, { once: true });
    const timeout = setTimeout(cancel, 15_000);
    try {
      const res = await fetch(`${BASE}/audio/${category}`, {
        headers: headers(),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => res.statusText);
        console.error(
          `[AudioLibraryApi] Failed to load audio category ${category}:`,
          {
            status: res.status,
            statusText: res.statusText,
            error: errorText,
          },
        );
        throw new Error(`HTTP ${res.status}: ${errorText || res.statusText}`);
      }

      const data = await res.json();
      if (!Array.isArray(data)) throw new Error("Invalid audio catalog: expected an array");
      return data.map(resolveItem);
    } catch (error) {
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Network error: ${String(error)}`);
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener("abort", cancel);
    }
  },

  async getAudioAsset(category: string, id: string): Promise<AudioLibraryItem> {
    try {
      const res = await fetch(`${BASE}/audio/${category}/${id}`, {
        headers: headers(),
      });

      if (!res.ok) {
        const errorText = await res.text().catch(() => res.statusText);
        console.error(`[AudioLibraryApi] Failed to load audio asset ${id}:`, {
          status: res.status,
          statusText: res.statusText,
          error: errorText,
        });
        throw new Error(`HTTP ${res.status}: ${errorText || res.statusText}`);
      }

      return resolveItem(await res.json());
    } catch (error) {
      console.error(
        `[AudioLibraryApi] Exception loading audio asset ${id}:`,
        error,
      );
      if (error instanceof Error) {
        throw error;
      }
      throw new Error(`Network error: ${String(error)}`);
    }
  },
};
