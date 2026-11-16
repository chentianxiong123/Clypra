/**
 * Main Effects Panel Component
 * Video Effects (renderer-based) and Body Effects only
 */

import { useState } from "react";
import { EffectPicker } from "./EffectPicker";
import { RendererEffectsBrowser } from "./RendererEffectsBrowser";
import type { EffectPreset } from "../types";
import type { EffectRenderer as EffectRendererType } from "@clypra-studio/engine";
import type { TabType } from "@/components/editor/sidebar";

const VIDEO_EFFECT_CATEGORIES = [
  { id: "essentials", name: "基础" },
  { id: "glitch", name: "故障" },
  { id: "retro", name: "复古" },
  { id: "light", name: "光效" },
  { id: "motion", name: "动感" },
  { id: "color", name: "调色" },
];

const BODY_EFFECT_CATEGORIES = [
  { id: "all", name: "全部" },
  { id: "trending", name: "热门" },
  { id: "motion", name: "动作" },
  { id: "aura", name: "光环" },
  { id: "wings", name: "翅膀" },
  { id: "energy", name: "能量" },
  { id: "fun", name: "趣味" },
];

const BCUT_EFFECT_CATEGORIES = [
  { id: "favorites", name: "我的收藏" },
  { id: "essentials", name: "基础" },
  { id: "ambient", name: "氛围" },
  { id: "game", name: "游戏" },
  { id: "motion", name: "动感" },
  { id: "dream", name: "梦幻" },
  { id: "emotion", name: "情绪" },
  { id: "meme", name: "热梗" },
  { id: "anime", name: "动漫" },
  { id: "light", name: "光影" },
  { id: "split", name: "分屏" },
  { id: "cyber", name: "赛博朋克" },
  { id: "nature", name: "自然" },
  { id: "guofeng", name: "国风" },
  { id: "retro", name: "复古" },
  { id: "frame", name: "边框" },
  { id: "festival", name: "节日" },
];

type EffectTab = "video" | "body";

export interface EffectsPanelProps {
  onAddToTimeline?: (item: any, type: TabType) => void;
  variant?: "bcut";
}

export function EffectsPanel({ onAddToTimeline, variant }: EffectsPanelProps) {
  const [activeTab, setActiveTab] = useState<EffectTab>("video");
  const [selectedCategory, setSelectedCategory] = useState<string>("essentials");

  const handleTabChange = (tab: EffectTab) => {
    setActiveTab(tab);
    // Set default category based on tab
    if (tab === "video") {
      setSelectedCategory("essentials");
    } else if (tab === "body") {
      setSelectedCategory("trending");
    }
  };

  const handleEffectSelect = (effect: EffectPreset) => {
    if (onAddToTimeline) {
      onAddToTimeline(effect, "body-effects");
    }
  };

  const handleRendererEffectSelect = (_effectId: EffectRendererType) => {
    // Effect selected
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-surface/5 select-none">
      {/* Top Header Control Navigation Row */}
      <div className="flex items-center gap-1.5 p-1 border-b border-border/50 shrink-0 bg-surface/10">
        {/* Video/Body Tabs */}
        {variant !== "bcut" && (
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => handleTabChange("video")} className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${activeTab === "video" ? "bg-accent text-white" : "text-text-muted hover:text-text-primary hover:bg-surface-raised/40"}`}>
              视频特效
            </button>
            <button onClick={() => handleTabChange("body")} className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${activeTab === "body" ? "bg-accent text-white" : "text-text-muted hover:text-text-primary hover:bg-surface-raised/40"}`}>
              人物特效
            </button>
          </div>
        )}

        {variant !== "bcut" && <div className="w-[2px] h-full bg-accent" />}

        {/* Category Pills - Scrollable */}
        <div className="bcut-skin-categories" style={{ scrollbarWidth: "none" }}>
          {variant === "bcut" &&
            BCUT_EFFECT_CATEGORIES.map((cat) => (
              <button key={cat.id} onClick={() => setSelectedCategory(cat.id)} className={`shrink-0 cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold transition-colors flex items-center hover:bg-accent/10 hover:text-accent ${selectedCategory === cat.id ? "bg-accent/10 text-accent" : "text-text-muted"}`}>
                <span>{cat.name}</span>
              </button>
            ))}
          {variant !== "bcut" &&
            activeTab === "video" &&
            VIDEO_EFFECT_CATEGORIES.map((cat) => (
              <button key={cat.id} onClick={() => setSelectedCategory(cat.id)} className={`shrink-0 cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold transition-colors flex items-center hover:bg-accent/10 hover:text-accent ${selectedCategory === cat.id ? "bg-accent/10 text-accent" : "text-text-muted"}`}>
                <span>{cat.name}</span>
              </button>
            ))}
          {variant !== "bcut" &&
            activeTab === "body" &&
            BODY_EFFECT_CATEGORIES.map((cat) => (
              <button key={cat.id} onClick={() => setSelectedCategory(cat.id)} className={`shrink-0 cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold transition-colors flex items-center hover:bg-accent/10 hover:text-accent ${selectedCategory === cat.id ? "bg-accent/10 text-accent" : "text-text-muted"}`}>
                <span>{cat.name}</span>
              </button>
            ))}
        </div>
      </div>

      {/* Tab Content */}
      <div className="grow overflow-y-auto scrollbar-thin">
        {variant === "bcut" && (
          <RendererEffectsBrowser
            onEffectSelect={handleRendererEffectSelect}
            onAddToTimeline={onAddToTimeline}
            showApplyButton={true}
            showSearch={true}
            selectedCategory={selectedCategory}
          />
        )}
        {variant !== "bcut" && activeTab === "video" && (
          <RendererEffectsBrowser
            onEffectSelect={handleRendererEffectSelect}
            onAddToTimeline={onAddToTimeline}
            showApplyButton={true}
            selectedCategory={selectedCategory}
          />
        )}
        {variant !== "bcut" && activeTab === "body" && (
          <EffectPicker selectedCategory={selectedCategory} onSelect={handleEffectSelect} />
        )}
      </div>
    </div>
  );
}
