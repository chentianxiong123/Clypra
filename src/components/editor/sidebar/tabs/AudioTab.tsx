import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle,
  Download,
  Loader2,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/Tooltip";
import { NetworkError } from "@/components/ui/NetworkError";
import {
  AUDIO_LIBRARY_CATEGORIES,
  AudioLibraryApi,
  type AudioLibraryCategory,
  type AudioLibraryItem,
} from "@/features/audio-library/api/audioLibraryApi";
import { useAudioLibraryStore } from "@/features/audio-library/store/audioLibraryStore";
import { useUIStore } from "@/store/uiStore";
import type { TabProps } from "../types";
import type { MediaAsset } from "@/types";
import { platform } from "@/core/platform";

const AUDIO_CATEGORY_LABELS: Record<string, string> = {
  music: "音乐",
  "sound-effects": "音效",
  transitions: "转场音",
  ambient: "氛围",
  "ui-interface": "界面音",
};

const MOCK_AUDIO_ITEMS: AudioLibraryItem[] = [
  {
    id: "mock-sfx-studio",
    name: "活全家片头",
    category: "sound-effects",
    author: "必剪音效",
    duration: 8,
    tags: ["片头", "综艺"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-sfx-roar",
    name: "目力先辈咆哮",
    category: "sound-effects",
    author: "必剪音效",
    duration: 13,
    tags: ["鬼畜", "咆哮"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-sfx-bruh",
    name: "Bruh",
    category: "sound-effects",
    author: "必剪音效",
    duration: 4,
    tags: ["热梗", "梗音"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-sfx-laugh",
    name: "综艺爆笑音效",
    category: "sound-effects",
    author: "必剪音效",
    duration: 6,
    tags: ["综艺", "笑声"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-music-1",
    name: "轻快 Vlog 开场",
    category: "music",
    author: "必剪音乐",
    duration: 32,
    tags: ["Vlog", "轻快"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-music-2",
    name: "卡点鼓组",
    category: "music",
    author: "必剪音乐",
    duration: 45,
    tags: ["卡点", "鼓组"],
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-transition-1",
    name: "Whoosh 转场",
    category: "transitions",
    author: "必剪音效",
    duration: 2,
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-ambient-1",
    name: "城市氛围底噪",
    category: "ambient",
    author: "必剪音效",
    duration: 60,
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
  {
    id: "mock-ui-1",
    name: "界面点击",
    category: "ui-interface",
    author: "必剪音效",
    duration: 1,
    license: { type: "royalty-free", attributionRequired: false },
    source: { provider: "本地演示", url: "" },
    audioUrl: "",
  },
];

const mockAudioForCategory = (category: AudioLibraryCategory) =>
  MOCK_AUDIO_ITEMS.filter((item) => item.category === category);

export const AudioTab: React.FC<TabProps> = ({ onAddToTimeline }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] =
    useState<AudioLibraryCategory>("sound-effects");
  const [libraryMode, setLibraryMode] = useState<"music" | "sound-effects">(
    "sound-effects",
  );
  const [items, setItems] = useState<AudioLibraryItem[]>(() =>
    mockAudioForCategory("sound-effects"),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isNetworkError, setIsNetworkError] = useState(false);

  const fetchAudio = () => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setIsNetworkError(false);
    setItems(mockAudioForCategory(activeCategory));

    AudioLibraryApi.getAudioByCategory(activeCategory)
      .then((nextItems: AudioLibraryItem[]) => {
        if (!cancelled) setItems(nextItems);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const errorMessage =
            err instanceof Error ? err.message : "Failed to load audio library";
          console.warn("[AudioTab] Using local demo audio:", errorMessage);
          setItems(mockAudioForCategory(activeCategory));
          setError(null);
          setIsNetworkError(false);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  };

  useEffect(() => {
    const cleanup = fetchAudio();
    return cleanup;
  }, [activeCategory]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.author.toLowerCase().includes(query) ||
        item.tags?.some((tag) => tag.toLowerCase().includes(query)),
    );
  }, [items, searchQuery]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-transparent">
      <div className="bcut-audio-header">
        <div className="bcut-audio-tabs" role="tablist">
          {(
            [
              ["sound-effects", "音效"],
              ["music", "音乐库"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              role="tab"
              aria-selected={libraryMode === mode}
              onClick={() => {
                setLibraryMode(mode);
                setActiveCategory(mode);
              }}
              className={`bcut-audio-tab ${libraryMode === mode ? "active" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="bcut-audio-search">
        <Search size={11} />
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder={libraryMode === "music" ? "搜索音乐" : "搜索视频场景 / 元素"}
        />
      </div>

      <div className="bcut-audio-categories">
        {AUDIO_LIBRARY_CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setActiveCategory(category)}
            className={`${activeCategory === category ? "active" : ""}`}
          >
            {AUDIO_CATEGORY_LABELS[category] ?? category}
          </button>
        ))}
      </div>

      <div className="bcut-audio-list">
        {loading && filteredItems.length === 0 && (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            加载音频库…
          </div>
        )}

        {!loading && error && isNetworkError && (
          <NetworkError
            message="No internet connection."
            onRetry={fetchAudio}
          />
        )}

        {!loading && error && !isNetworkError && (
          <div className="rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300 flex items-start gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {!loading && !error && filteredItems.length === 0 && (
          <div className="rounded-lg border border-border bg-surface-raised/40 p-4 text-center">
            <Music2 className="mx-auto mb-2 h-5 w-5 text-text-muted" />
            <p className="text-xs font-semibold text-text-primary">
              暂无可用音频
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-text-muted">
              音频素材上线后会显示在这里
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          filteredItems.map((item) => (
            <AudioItem
              key={item.id}
              item={item}
              onAddToTimeline={onAddToTimeline}
            />
          ))}
      </div>
    </div>
  );
};

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(safeSeconds / 60);
  const remainder = safeSeconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
};

interface AudioItemProps {
  item: AudioLibraryItem;
  onAddToTimeline?: (item: any, type: any) => void;
}

const AudioItem: React.FC<AudioItemProps> = ({ item, onAddToTimeline }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [imageError, setImageError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { getDownloadState, startDownload, isDownloaded } =
    useAudioLibraryStore();
  const { previewAsset } = useUIStore();
  // addMediaAsset removed from here - only used when adding to timeline
  const downloadState = getDownloadState(item.id);
  const isDownloadedFlag = isDownloaded(item.id);

  // Handle inline play (stream from URL)
  const handleInlinePlay = (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering preview
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
      return;
    }
    audio.currentTime = 0;
    void audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => setIsPlaying(false));
  };

  // Handle preview (download first, then open SourcePreview)
  const handlePreview = async () => {
    try {
      // Download if not already cached
      const cachedFile = await startDownload(item);

      // Convert relative cache path to absolute path for the webview
      // cachedFile.localPath is relative to AppCache (e.g., "audio-library/filename.wav")
      const appCache = await platform.appCacheDir();
      const absolutePath = await platform.joinPaths(
        appCache,
        cachedFile.localPath,
      );

      // Create MediaAsset from cached file
      const mediaAsset: MediaAsset = {
        id: `audio-library-${item.id}`,
        name: item.name || "Library Audio",
        path: absolutePath, // Use absolute path for media playback
        type: "audio",
        duration: cachedFile.metadata.duration || item.duration,
        size: cachedFile.size,
        coverArt: item.coverArtUrl,
      };

      // Preview does NOT add to project store - only adding to timeline does that
      // Open in SourcePreview
      previewAsset(mediaAsset);
    } catch (error) {
      console.error("[AudioItem] Preview failed:", error);
    }
  };

  // Handle add to timeline (download first, then add)
  const handleAddToTimeline = async (e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent triggering preview
    try {
      await startDownload(item);
      // Call parent handler with item
      onAddToTimeline?.(item, "audio");
    } catch (error) {
      console.error("[AudioItem] Add to timeline failed:", error);
    }
  };

  const isDownloading = downloadState?.status === "downloading";

  return (
    <div
      onClick={handlePreview}
      className="bcut-audio-item group flex items-center gap-3 p-1 bg-surface-raised/40 hover:bg-surface-raised/60 rounded-lg transition-colors cursor-pointer"
    >
      {/* Hidden audio element for inline streaming */}
      <audio
        ref={audioRef}
        src={item.audioUrl}
        preload="none"
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        className="hidden"
      />

      {/* Cover Art with Play Overlay */}
      <button
        onClick={handleInlinePlay}
        disabled={isDownloading}
        className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0 bg-surface-raised border border-white/10 disabled:opacity-50 disabled:cursor-not-allowed group/cover"
      >
        {item.coverArtUrl && !imageError ? (
          <img
            src={item.coverArtUrl}
            alt={item.name}
            className="w-full h-full object-cover"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-linear-to-br from-accent/20 to-accent/10">
            <img
              src="/clypra.svg"
              alt="Clypra"
              className="w-8 h-8 object-contain opacity-60"
            />
          </div>
        )}
        {/* Play/Pause Overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover/cover:bg-black/60 transition-colors flex items-center justify-center">
          {isPlaying ? (
            <Pause className="w-5 h-5 text-white opacity-0 group-hover/cover:opacity-100 transition-opacity" />
          ) : (
            <Play className="w-5 h-5 text-white opacity-0 group-hover/cover:opacity-100 transition-opacity" />
          )}
        </div>
        {/* Download Progress Indicator */}
        {isDownloading && (
          <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
            <Download className="w-4 h-4 text-accent animate-pulse" />
          </div>
        )}
      </button>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <h4 className="text-sm font-medium text-text-primary truncate mb-0.5">
          {item.name}
        </h4>
        <div className="flex items-center gap-1.5 text-xs text-text-muted">
          <span className="truncate">{item.author}</span>
          <span>•</span>
          <span className="shrink-0">{formatDuration(item.duration)}</span>
        </div>
        {/* Status Indicators */}
        {(isDownloadedFlag || downloadState) && (
          <div className="flex items-center gap-1.5 mt-1">
            {isDownloadedFlag && !isDownloading && (
              <span className="flex items-center gap-1 text-[10px] text-green-400/80">
                <CheckCircle className="w-3 h-3" />
                已缓存
              </span>
            )}
            {isDownloading && (
              <span className="flex items-center gap-1 text-[10px] text-accent">
                <Download className="w-3 h-3" />
                {downloadState.progress}%
              </span>
            )}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={handleAddToTimeline}
              disabled={isDownloading}
              className="w-9 h-9 flex items-center justify-center hover:bg-white/10 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isDownloading ? (
                <Download className="w-4 h-4 text-accent animate-pulse" />
              ) : (
                <Plus className="w-4 h-4 text-text-primary" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent side="top">
            <p>{isDownloadedFlag ? "添加到时间线" : "下载并添加"}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  );
};
