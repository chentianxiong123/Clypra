/**
 * Transitions Tab Component
 * Displays available transitions that can be applied between clips on timeline
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import { Wand2, Star, Plus, AlertCircle, Search } from "lucide-react";
import type { TabProps } from "../types";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useTimelineStore } from "@/store/timelineStore";
import { useUIStore } from "@/store/uiStore";
import { applyBrowserTransition } from "../../preview/browserTransition";
import { TransitionsApi } from "@/features/transitions/api/transitionsApi";
import type { TransitionAsset } from "@/features/transitions/types";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";

// Hardcoded transition categories for instant UI rendering
// Matches GPU transition categories from Transition Lab Console
const TRANSITION_CATEGORIES = [
  { id: "favorites", label: "我的收藏" },
  { id: "recommend", label: "推荐" },
  { id: "essentials", label: "基础" },
  { id: "camera", label: "运镜" },
  { id: "slideshow", label: "幻灯片" },
  { id: "ancient", label: "古风" },
  { id: "game", label: "游戏" },
  { id: "mg", label: "MG转场" },
  { id: "glitch", label: "故障" },
  { id: "style", label: "风格" },
  { id: "flare", label: "炫光" },
  { id: "guochao", label: "国潮" },
] as const;

type TransitionCategory = (typeof TRANSITION_CATEGORIES)[number]["id"];

const FALLBACK_TRANSITIONS: TransitionAsset[] = [
  {
    id: "fallback-fold",
    name: "折叠翻页",
    type: "transition",
    category: "recommend",
    description: "折叠翻页过渡",
    thumbnail: "",
    preview: "",
    renderer: "fold",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-blackout",
    name: "黑场过渡",
    type: "transition",
    category: "recommend",
    description: "黑场过渡",
    thumbnail: "",
    preview: "",
    renderer: "blackout",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-crossfade",
    name: "交叉淡化",
    type: "transition",
    category: "recommend",
    description: "交叉淡化",
    thumbnail: "",
    preview: "",
    renderer: "crossfade",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-blur",
    name: "模糊转场",
    type: "transition",
    category: "recommend",
    description: "模糊转场",
    thumbnail: "",
    preview: "",
    renderer: "blur",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-radial",
    name: "放射转场",
    type: "transition",
    category: "recommend",
    description: "放射转场",
    thumbnail: "",
    preview: "",
    renderer: "radial",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-push",
    name: "推镜转场",
    type: "transition",
    category: "recommend",
    description: "推镜转场",
    thumbnail: "",
    preview: "",
    renderer: "push",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-wobble",
    name: "花式晃动",
    type: "transition",
    category: "recommend",
    description: "花式晃动转场",
    thumbnail: "",
    preview: "",
    renderer: "wobble",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
  {
    id: "fallback-pull",
    name: "推拉晃动",
    type: "transition",
    category: "recommend",
    description: "推拉晃动转场",
    thumbnail: "",
    preview: "",
    renderer: "pull",
    duration: { min: 0.2, max: 1.2, default: 0.5, step: 0.1 },
  },
];

export const TransitionsTab: React.FC<TabProps> = ({ onAddToTimeline }) => {
  const [activeCategory, setActiveCategory] = useState<TransitionCategory>("recommend");
  const [transitions, setTransitions] =
    useState<TransitionAsset[]>(FALLBACK_TRANSITIONS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const favorites = useFavoritesStore(s => s.favorites);
  const { time: playheadTime } = usePlaybackClock();
  // Get selection state from stores
  const selectedClipIds = useUIStore((s) => s.selectedClipIds);
  const tracks = useTimelineStore((s) => s.tracks);
  const clips = useTimelineStore((s) => s.clips);

  // Fetch transitions when category changes
  useEffect(() => {
    let cancelled = false;
    const category = activeCategory === "favorites" ? "recommend" : activeCategory;
    const local = FALLBACK_TRANSITIONS.filter(t => category === "recommend" ||
      (category === "camera" && ["push", "pull", "wobble"].includes(t.renderer)) ||
      (category === "essentials" && ["blackout", "crossfade", "blur"].includes(t.renderer)));
    setTransitions(local);
    setLoading(true);
    setError(null);
    TransitionsApi.getByCategory(category).then(data => {
      if (!cancelled && data.length) setTransitions(activeCategory === "favorites"
        ? [...local, ...data.filter(t => !local.some(item => item.id === t.id))] : data);
    }).catch(() => { /* Keep matching built-in transitions. */ })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [activeCategory]);

  // Filter transitions based on category
  const filteredTransitions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const source = activeCategory === "favorites" ? transitions.filter(t => favorites.includes(t.id)) : transitions;
    if (!query) return source;
    return source.filter(
      (transition) =>
        transition.name.toLowerCase().includes(query) ||
        transition.description?.toLowerCase().includes(query),
    );
  }, [transitions, searchQuery, activeCategory, favorites]);

  // Check if transition can be applied: requires 2 selected clips OR playhead at a cut
  const canApplyTransition = useMemo(() => {
    for (const track of tracks.filter(t => (t.type === "video" || t.type === "text") && !t.locked)) {
      const sorted = clips.filter((clip) => clip.trackId === track.id).sort((a, b) => a.startTime - b.startTime);

      for (let i = 0; i < sorted.length - 1; i++) {
        const left = sorted[i];
        const right = sorted[i + 1];
        const cutTime = left.startTime + left.duration;
        const isAtCut = Math.abs(cutTime - right.startTime) <= 0.001 && Math.abs(playheadTime - cutTime) <= 0.25;

        const selected = selectedClipIds.length === 2 && selectedClipIds.includes(left.id) && selectedClipIds.includes(right.id);
        if (selectedClipIds.length === 2 ? selected && Math.abs(cutTime - right.startTime) <= 0.001 : isAtCut) {
          return true;
        }
      }
    }

    return false;
  }, [selectedClipIds, tracks, clips, playheadTime]);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-surface/5 select-none">
      {/* Header with category tabs */}
      <div className="flex items-center gap-2.5 p-1 border-b border-border/50 shrink-0 bg-surface/10">
        <div className="bcut-skin-categories" style={{ scrollbarWidth: "none" }}>
          {TRANSITION_CATEGORIES.map((category) => (
            <button key={category.id} onClick={() => setActiveCategory(category.id)} className={`px-2 py-1 rounded text-xs font-semibold transition-all cursor-pointer shrink-0 hover:bg-accent/10 hover:text-accent ${activeCategory === category.id ? "bg-accent/10 text-accent" : "text-text-muted"}`}>
              {category.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bcut-catalog-search shrink-0">
        <Search size={11} />
        <input
          type="text"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          placeholder="搜索视频场景/元素"
        />
      </div>

      {/* Content area */}
      <div className="grow overflow-y-auto scrollbar-thin p-1" style={{ scrollbarWidth: "none" }}>
        {error && (
          <div className="mb-3 p-3 rounded-lg border border-red-500/20 bg-red-500/5 text-red-200 flex items-start gap-2.5 text-xs">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">转场加载失败</p>
              <p className="opacity-80 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        {loading && filteredTransitions.length === 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,80px),1fr))] gap-1.5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : filteredTransitions.length === 0 ? (
          <div className="h-40 flex flex-col items-center justify-center text-text-muted gap-1 text-xs">
            <Wand2 className="w-5 h-5" />
            <p>暂无匹配转场</p>
            <p className="opacity-60">换个分类试试</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,80px),1fr))] gap-1.5">
            {filteredTransitions.map((transition) => (
              <TransitionCard key={transition.id} transition={transition} onAddToTimeline={() => onAddToTimeline?.(transition as any, "transitions")} disabled={!canApplyTransition} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const SkeletonCard = () => (
  <div className="w-full aspect-square animate-pulse rounded-xl border border-border/30 bg-surface-raised/40 overflow-hidden flex flex-col justify-between p-1">
    <div className="flex-1 bg-white/5 relative overflow-hidden rounded-lg">
      <div className="absolute right-1 top-1 h-4 w-4 rounded-full bg-white/10" />
    </div>
    <div className="flex items-center justify-between w-full mt-0.5">
      <div className="h-2.5 bg-white/10 rounded w-16" />
      <div className="h-4 w-4 rounded-full bg-white/10" />
    </div>
  </div>
);

function TransitionSample({ renderer, playing }: { renderer: string; playing: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    const { width, height } = ctx.canvas;
    let frame = 0;
    const start = performance.now();
    const draw = (time: number) => {
      const phase = playing ? Math.min(1, ((time - start) % 1550) / 1100) : 0.42;
      const progress = phase * phase * (3 - 2 * phase);
      ctx.clearRect(0, 0, width, height);
      for (const incoming of [false, true]) {
        ctx.save();
        applyBrowserTransition(ctx, { renderer, progress }, incoming);
        ctx.fillStyle = incoming ? "#803652" : "#185667";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = incoming ? "#ffb2c7" : "#a0efff";
        ctx.font = "bold 82px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(incoming ? "B" : "A", width / 2, 88);
        ctx.restore();
      }
      if (playing) frame = requestAnimationFrame(draw);
    };
    draw(start);
    return () => cancelAnimationFrame(frame);
  }, [renderer, playing]);
  return <canvas ref={ref} width={240} height={120} aria-hidden="true" className="absolute inset-0 w-full h-full rounded" />;
}

const TransitionCard: React.FC<{ transition: TransitionAsset; onAddToTimeline: () => void; disabled?: boolean }> = ({ transition, onAddToTimeline, disabled = false }) => {
  const [isHovered, setIsHovered] = useState(false);
  const [imageError, setImageError] = useState(false);
  const saved = useFavoritesStore(s => s.favorites.includes(transition.id));
  const toggleFavorite = useFavoritesStore(s => s.toggleFavorite);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Handle video playback on hover (only if not disabled)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || disabled) return;

    if (isHovered) {
      // Reset to start and play
      video.currentTime = 0;
      const playPromise = video.play();

      if (playPromise !== undefined) {
        playPromise.catch((error) => {
          console.error("Video play failed:", error);
        });
      }
    } else {
      video.pause();
      video.currentTime = 0;
    }
  }, [isHovered, disabled]);

  const handleAddToTimeline = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled) return;
    onAddToTimeline();

  };

  return (
    <div onClick={handleAddToTimeline} onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)} className={`bcut-card-landscape w-full aspect-square bg-surface-raised/40 border border-border/40 rounded-xl relative overflow-hidden flex flex-col justify-between p-1 transition-all duration-300 group shadow-[0_4px_16px_rgba(0,0,0,0.3)] ${disabled ? "cursor-default" : "hover:bg-surface-raised/80 hover:border-accent/40 cursor-pointer"}`}>
      <button type="button" aria-pressed={saved} title={saved ? "取消收藏" : "收藏"}
        className="absolute top-1 right-1 z-20 rounded-full bg-black/60 p-1 text-white cursor-pointer"
        onClick={e => { e.stopPropagation(); toggleFavorite(transition.id); }}>
        <Star size={12} fill={saved ? "#ffd35a" : "none"} />
      </button>
      {/* Preview area - with hover scale animation */}
      <div className={`flex-1 flex items-center justify-center w-full select-none relative overflow-hidden transition-transform duration-500 ease-out ${!disabled && "group-hover:scale-[1.05]"}`}>
        {/* WebM Video Preview (shown on hover) */}
        {transition.preview && !disabled && <video ref={videoRef} src={transition.preview} loop muted playsInline preload="auto" controls={false} disablePictureInPicture style={{ pointerEvents: "none" }} className={`max-w-full max-h-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] select-none transition-opacity duration-300 absolute inset-0 m-auto ${isHovered ? "opacity-100 z-10" : "opacity-0 z-0"}`} />}

        {/* Static Thumbnail */}
        {FALLBACK_TRANSITIONS.includes(transition) ? (
          <TransitionSample renderer={transition.renderer} playing={isHovered} />
        ) : !imageError ? (
          <img src={transition.thumbnail} alt={transition.name} className={`max-w-full max-h-full object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.5)] select-none pointer-events-none transition-opacity duration-300 absolute inset-0 m-auto ${isHovered && !disabled && transition.preview ? "opacity-0 z-0" : "opacity-100 z-10"}`} onError={() => setImageError(true)} />
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 text-text-muted">
            <Wand2 className="w-6 h-6" />
            <span className="text-[9px] font-medium">{transition.name}</span>
          </div>
        )}
      </div>

      {/* Footer - name + apply button, always visible */}
      <div className="flex items-center justify-between w-full mt-0.5 z-10">
        <span className={`text-[11px] font-medium truncate max-w-[65px] ${disabled ? "text-text-muted" : "text-text-muted group-hover:text-text-primary"} transition-colors`}>{transition.name}</span>
        <button onClick={handleAddToTimeline} title={disabled ? "选中相邻片段或定位到剪切点" : "添加转场到时间线"} aria-label="添加转场到时间线" disabled={disabled} className={`w-4 h-4 rounded-full flex items-center justify-center transition-all border ${disabled ? "bg-surface/40 border-border/30 text-text-muted cursor-not-allowed" : "bg-accent hover:bg-accent/85 border-accent text-white cursor-pointer"}`}>
          <Plus className={`w-3 h-3 ${!disabled && "group-hover:scale-110"} transition-transform`} />
        </button>
      </div>
    </div>
  );

};
