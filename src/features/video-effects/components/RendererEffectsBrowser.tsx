/**
 * Renderer Effects Browser
 *
 * Browse and apply renderer-based effects from @clypra-studio/engine
 */

import { useState, useEffect, useMemo, useRef } from "react";
import { Download, Plus, Loader2, Search, Smile, Star } from "lucide-react";
import { VideoEffectsApi } from "../api/videoEffectsApi";
import { EFFECTS_REGISTRY, type EffectMetadata } from "@clypra-studio/engine";
import type { EffectRenderer as EffectRendererType } from "@clypra-studio/engine";
import type { TabType } from "@/components/editor/sidebar";
import { useFavoritesStore } from "@/store/favoritesStore";

interface RendererEffectsBrowserProps {
  onEffectSelect?: (effectId: EffectRendererType) => void;
  onAddToTimeline?: (item: any, type: TabType) => void;
  showApplyButton?: boolean;
  showSearch?: boolean;
  selectedCategory?: string;
}

const localCatalog: Record<string, [string, ...string[]]> = {
  shockwave: ["冲击波", "motion", "game"],
  ChromaticAberration: ["色差", "essentials", "cyber"],
  RgbSplit: ["RGB 分离", "motion", "cyber"],
  FilmGrain: ["胶片颗粒", "essentials", "ambient"],
  Scanlines: ["扫描线", "game", "cyber"],
  Pixelate: ["马赛克", "essentials", "game"],
};

const localEffects = Object.values(EFFECTS_REGISTRY).map((effect) => ({
  ...effect,
  name: localCatalog[effect.id]?.[0] ?? effect.name,
  tags: [...effect.tags, effect.name],
}));

export function RendererEffectsBrowser({ onEffectSelect, onAddToTimeline, showApplyButton = true, showSearch = false, selectedCategory = "essentials" }: RendererEffectsBrowserProps) {
  const [remote, setRemote] = useState<Record<string, EffectMetadata[]>>({});
  const [loading, setLoading] = useState(false);
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  const [downloadingPreviews, setDownloadingPreviews] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const { favorites, toggleFavorite } = useFavoritesStore();

  useEffect(() => {
    if (selectedCategory === "favorites") {
      setLoading(false);
      return;
    }
    let current = true;
    setLoading(true);
    VideoEffectsApi.getRendererEffectsByCategory(selectedCategory)
      .then((items) => {
        if (!current || !Array.isArray(items)) return;
        const metadata = items.flatMap((item) => {
          const renderer = EFFECTS_REGISTRY[item.renderer];
          if (!renderer?.id || !item.name) return [];
          return [{
            ...renderer,
            name: item.name,
            description: item.description ?? renderer.description,
            defaultParams: { ...renderer.defaultParams, ...item.params },
            tags: item.tags ?? renderer.tags,
            premium: item.isPremium,
          }];
        });
        setRemote((prev) => ({ ...prev, [selectedCategory]: metadata }));
      })
      .catch(() => { /* Offline: keep the installed renderers available. */ })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [selectedCategory]);

  const effects = useMemo(() => {
    const saved = selectedCategory === "favorites";
    const local = localEffects.filter((effect) => saved || effect.category === selectedCategory ||
      localCatalog[effect.id]?.slice(1).includes(selectedCategory));
    const catalog = saved ? Object.values(remote).flat() : remote[selectedCategory] ?? [];
    const byId = new Map([...local, ...catalog].map((effect) => [effect.id, effect]));
    return [...byId.values()].filter((item) => !saved || favorites.includes(item.id));
  }, [selectedCategory, remote, favorites]);

  const handleDownloadPreview = async (effectId: string) => {
    if (previewUrls[effectId] || downloadingPreviews.has(effectId)) {
      return;
    }

    setDownloadingPreviews((prev) => new Set(prev).add(effectId));

    try {
      const url = await VideoEffectsApi.getEffectPreviewObjectURL(effectId, EFFECTS_REGISTRY[effectId]?.category ?? selectedCategory);
      setPreviewUrls((prev) => ({ ...prev, [effectId]: url }));
    } catch (error) {
      console.error(`Failed to download preview for ${effectId}:`, error);
    } finally {
      setDownloadingPreviews((prev) => {
        const next = new Set(prev);
        next.delete(effectId);
        return next;
      });
    }
  };

  const handleApplyEffect = (effectId: EffectRendererType) => {
    const effect = effects.find((e: EffectMetadata) => e.id === effectId);
    if (onAddToTimeline && effect) {
      onAddToTimeline(
        {
          id: effect.id,
          name: effect.name,
          renderer: effect.id,
          params: effect.defaultParams || {},
        },
        "video-effects",
      );
    }

    if (onEffectSelect) {
      onEffectSelect(effectId);
    }
  };

  const filteredEffects = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return effects;
    return effects.filter((effect: EffectMetadata) => effect.name.toLowerCase().includes(query) || (effect.description && effect.description.toLowerCase().includes(query)) || (effect.tags && effect.tags.some((tag: string) => tag.toLowerCase().includes(query))));
  }, [effects, searchQuery]);

  return (
    <div className="flex flex-col h-full bg-transparent">
      {showSearch && (
        <div className="bcut-catalog-search shrink-0">
          <Search size={11} />
          <input
            type="text"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="搜索视频场景/元素"
          />
        </div>
      )}
      {/* Effects Grid */}
      <div className="flex-1 overflow-y-auto p-1.5 scrollbar-thin">
        {loading && effects.length === 0 ? (
          <div className="flex items-center justify-center gap-2 py-10 text-xs text-text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            加载特效中…
          </div>
        ) : filteredEffects.length === 0 ? (
          <div className="rounded-lg border border-border bg-surface-raised/40 p-4 text-center">
            <Smile className="mx-auto mb-2 h-5 w-5 text-text-muted" />
            <p className="text-xs font-semibold text-text-primary">暂无匹配特效</p>
            <p className="mt-1 text-[11px] leading-relaxed text-text-muted">换个搜索词或分类试试</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(88px,1fr))] gap-1.5">
            {filteredEffects.map((effect: EffectMetadata) => (
              <EffectCard
                key={effect.id}
                effect={effect}
                previewUrl={previewUrls[effect.id]}
                isFavorite={favorites.includes(effect.id)}
                onFavorite={(e: React.MouseEvent) => {
                  e.stopPropagation();
                  toggleFavorite(effect.id);
                }}
                onDownloadPreview={() => handleDownloadPreview(effect.id)}
                onApply={(e: React.MouseEvent) => {
                  e.stopPropagation();
                  handleApplyEffect(effect.id);
                }}
                showApplyButton={showApplyButton}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface EffectCardProps {
  effect: EffectMetadata;
  previewUrl?: string;
  isFavorite: boolean;
  onFavorite: (e: React.MouseEvent) => void;
  onDownloadPreview: () => void;
  onApply: (e: React.MouseEvent) => void;
  showApplyButton: boolean;
}

function EffectCard({ effect, previewUrl, isFavorite, onFavorite, onDownloadPreview, onApply, showApplyButton }: EffectCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      if (isHovered && previewUrl) {
        videoRef.current.play().catch(() => {});
      } else {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
    }
  }, [isHovered, previewUrl]);

  return (
    <div onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)} className="bcut-card-landscape w-full aspect-square bg-surface-raised/40 hover:bg-surface-raised/80 border border-border/40 hover:border-accent/40 rounded-xl relative overflow-hidden flex flex-col justify-between p-1 transition-all duration-300 group cursor-pointer shadow-[0_4px_16px_rgba(0,0,0,0.3)]">
      {/* Favorite Star (hover show or active) */}
      <button aria-label={`收藏：${effect.name}`} aria-pressed={isFavorite} onClick={onFavorite} className={`absolute top-1 right-1 p-1 cursor-pointer rounded-full bg-surface/40 hover:bg-surface/60 border border-border/50 text-text-muted hover:text-text-primary transition-all duration-200 z-10 ${isFavorite ? "opacity-100 text-yellow-400!" : "opacity-0 group-hover:opacity-100 group-hover:translate-y-0 translate-y-2"}`}>
        <Star className={`w-3 h-3 ${isFavorite ? "fill-yellow-400 text-yellow-400!" : ""}`} />
      </button>

      {/* Preview Content: Video on hover, or Category Emoji */}
      <div className="flex-1 flex items-center justify-center w-full select-none relative overflow-hidden rounded-lg">
        {previewUrl ? (
          <video ref={videoRef} src={previewUrl} loop muted playsInline className="w-full h-full object-cover rounded-lg" />
        ) : (
          <div className="flex flex-col items-center justify-center h-full w-full bg-linear-to-br from-accent/10 to-accent/0 text-center rounded-lg p-2">
            <span className="text-4xl filter drop-shadow-[0_4px_8px_rgba(0,0,0,0.3)] group-hover:scale-[1.05] transition-transform duration-300">{getCategoryIcon(effect.category)}</span>
          </div>
        )}

        {/* Hover overlay if not downloaded yet */}
        {!previewUrl && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDownloadPreview();
              }}
              className="p-1.5 bg-white/20 backdrop-blur-sm rounded-full hover:bg-white/30 text-white transition-colors"
              title="下载动效预览"
            >
              <Download size={12} />
            </button>
          </div>
        )}
      </div>

      {/* Footer Info / Apply Button */}
      <div className="flex items-center justify-between w-full mt-0.5 z-10 px-0.5">
        <span className="text-[9px] text-text-muted font-medium group-hover:text-text-primary transition-colors truncate max-w-[65px]" title={effect.name}>
          {effect.name}
        </span>
        {showApplyButton && (
          <button onClick={onApply} title={`添加到时间线：${effect.name}`}
            className="w-4 h-4 shrink-0 rounded-full flex items-center justify-center bg-accent text-white cursor-pointer">
            <Plus size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

function getCategoryIcon(category: string): string {
  const icons: Record<string, string> = {
    camera: "🎥",
    light: "💡",
    blur: "🌫️",
    style: "🎨",
    distortion: "🌀",
    time: "⏱️",
    body: "🧍",
    essentials: "✨",
    glitch: "📺",
    retro: "📼",
    motion: "🌀",
    color: "🎨",
  };
  return icons[category.toLowerCase()] || icons[category] || "✨";
}
