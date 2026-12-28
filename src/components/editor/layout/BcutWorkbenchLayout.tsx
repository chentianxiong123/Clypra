import React, { useState } from "react";
import {
  Flame,
  Star,
  Filter,
  FolderUp,
  Film,
  ChevronDown,
  ChevronRight,
  ArrowDown,
  Plus,
  Music2,
  Search,
  Shuffle,
  Smile,
  Type,
  Wand2,
  MoreHorizontal,
  ChevronLeft,
} from "lucide-react";
import { BcutTopBar, type BcutLayoutMode } from "./BcutTopBar";
import { TimelinePlacementEngine } from "@/lib/timeline/placementEngine";
import { platform } from "@/core/platform";
import { DEFAULT_STILL_DURATION_SECONDS } from "@/constants/config";
import { useAddToTimeline } from "@/hooks/useAddToTimeline";
import { usePanelResize } from "@/hooks/usePanelResize";
import { useFavoritesStore } from "@/store/favoritesStore";
import { useSettingsStore } from "@/store/settingsStore";
import { BcutPlayer } from "./BcutPlayer";
import { TrackDisplayProvider } from "../timeline/TrackDisplay";
import { Timeline } from "../timeline/Timeline";
import { CurveEditorModal } from "../curves/CurveEditorModal";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { MediaTab } from "../sidebar/tabs/MediaTab";
import { AudioTab } from "../sidebar/tabs/AudioTab";
import { TextTab } from "../sidebar/tabs/TextTab";
import { StickersTab } from "../sidebar/tabs/StickersTab";
import { TransitionsTab } from "../sidebar/tabs/TransitionsTab";
import { FiltersTab } from "../sidebar/tabs/FiltersTab";
import { EffectsPanel } from "@/features/video-effects/components/EffectsPanel";
import { usePlaybackStatus } from "@/hooks/usePlaybackClock";
import { useTimelineStore } from "@/store/timelineStore";
import { useProjectStore } from "@/store/projectStore";
import { BcutEmptyTimeline } from "./BcutEmptyTimeline";
import { BcutInspector } from "./BcutInspector";
import {
  BcutTimelineToolbar,
  BcutTrackControlContent,
} from "./BcutTimelineToolbar";
import type { TextTabSection } from "../sidebar/types";
import "./bcut-workbench.css";

interface BcutWorkbenchLayoutProps {
  onRequestClose?: () => void;
  width: number;
  height: number;
}

function formatMockDuration(seconds?: number): string {
  if (!seconds || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const ms = String(minutes).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  return hours > 0 ? `${hours}:${ms}:${ss}` : `${Number(ms)}:${ss}`;
}

const BcutTimelineStatusBar: React.FC = () => {
  const clock = usePlaybackStatus();
  const frameRate = useProjectStore((s) => s.project?.frameRate ?? 30);
  const addTrack = useTimelineStore((s) => s.addTrack);
  const duration = formatMockDuration(clock.duration);
  return (
    <div className="bcut-timeline-statusbar">
      <button
        type="button"
        className="bcut-statusbar-action"
        onClick={() => addTrack("video")}
      >
        添加轨道
      </button>
      <span>{`时间线整区 · ${frameRate}fps · ${duration}`}</span>
    </div>
  );
};

const RAIL_ITEMS = [
  { id: "media", label: "本地素材", icon: FolderUp },
  { id: "library", label: "素材库", icon: Film },
  { id: "meme", label: "B站热梗", icon: Flame },
  { id: "audio", label: "音频", icon: Music2 },
  { id: "text", label: "文本", icon: Type },
  { id: "stickers", label: "贴纸", icon: Smile },
  { id: "effects", label: "特效", icon: Wand2 },
  { id: "transitions", label: "转场", icon: Shuffle },
  { id: "filters", label: "滤镜", icon: Filter },
] as const;

const MEME_CARDS = [
  { name: "OH 震惊", thumb: "/bcut-assets/meme-oh.jpg", tags: ["搞笑","迷惑"] },
  { name: "绿幕人物", thumb: "/bcut-assets/meme-green-screen.jpg", tags: ["搞笑"] },
  { name: "陷入沉思", thumb: "/bcut-assets/meme-thinking.jpg", tags: ["迷惑","无奈"] },
  { name: "海绵宝宝 开心", thumb: "/bcut-assets/meme-spongebob.jpg", tags: ["搞笑","快乐"] },
  { name: "舞台 Live", thumb: "/bcut-assets/meme-stage.jpg", tags: ["快乐"] },
  { name: "你现在开心了吧", thumb: "/bcut-assets/meme-happy-now.jpg", tags: ["搞笑","无奈","不屑"] },
];

const LIBRARY_CARDS = [
  {
    name: "黑场（黑色背景）",
    thumb: "/bcut-assets/black.png",
    tags: ["背景", "UP必备", "热门"],
  },
  {
    name: "白场（白色背景）",
    thumb: "/bcut-assets/white.png",
    tags: ["背景", "UP必备"],
  },
  {
    name: "无信号",
    thumb: "/bcut-assets/color-bars.png",
    tags: ["背景", "UP必备", "片头片尾"],
  },
  ...MEME_CARDS.map((card) => ({
    ...card,
    tags: card.name.includes("绿幕") ? ["绿幕", "热梗", "热门"] : [...card.tags, "热梗"],
  })),
];

const BcutLibraryPanel = ({ meme = false }: { meme?: boolean }) => {
  const [pending, setPending] = useState("");
  const addImage = async (card: { name: string; thumb: string }) => {
    if (pending) return;
    const projectId = useProjectStore.getState().project?.id;
    if (!projectId) return;
    setPending(card.thumb);
    try {
      const id = "catalog-" + card.thumb.split("/").pop();
      let asset = useProjectStore.getState().mediaAssets.find(a => a.id === id);
      if (!asset) {
        const image = new Image();
        image.src = card.thumb;
        await image.decode();
        const response = await fetch(card.thumb);
        if (!response.ok) throw new Error("图片不存在");
        const bytes = new Uint8Array(await response.arrayBuffer());
        const path = platform.isTauri() ? await platform.saveRecording(id, bytes) : image.src;
        if (useProjectStore.getState().project?.id !== projectId) return;
        asset = { id, path, size: bytes.length, name: card.name, type: "image", width: image.naturalWidth,
          height: image.naturalHeight, duration: DEFAULT_STILL_DURATION_SECONDS,
          posterFrame: platform.convertFileSrc(path) };
        useProjectStore.getState().addMediaAsset(asset);
      }
      const timeline = useTimelineStore.getState();
      const primary = timeline.mainVideoTrackId;
      const end = timeline.clips.reduce((time, c) => c.trackId === primary
        ? Math.max(time, c.startTime + c.duration) : time, 0);
      const result = await TimelinePlacementEngine.addToTimeline({ item: asset, type: "media", playheadTime: end });
      if (!result.success) throw new Error(result.error);
    } catch {
      useProjectStore.getState().showToast("无法载入素材图片", "error");
    } finally {
      setPending("");
    }
  };
  const favorites = useFavoritesStore((s) => s.favorites);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const catalog = meme ? MEME_CARDS : LIBRARY_CARDS;
  const categories = Array.from(new Set([
    "我的收藏", "热门", ...catalog.flatMap((card) => card.tags),
    ...(meme ? [] : ["图片库"]),
  ]));
  const [query, setQuery] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState(meme ? "搞笑" : "热门");
  const [expanded, setExpanded] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const cards = catalog.filter(
    (card) =>
      ((activeCategory === "我的收藏" && favorites.includes(card.thumb)) ||
        (activeCategory === "热门" && (meme || !!normalizedQuery)) ||
        activeCategory === "图片库" ||
        card.tags.includes(activeCategory)) &&
      [card.name, ...card.tags].some((text) =>
        text.toLowerCase().includes(normalizedQuery),
      ),
  );

  return (
    <div className={meme ? "bcut-meme-panel" : "bcut-library-panel"}>
      <label className="bcut-library-search">
        <Search size={11} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索视频场景/元素"
        />
      </label>
      <div className="bcut-library-categories">
        <div className="bcut-category-row" data-expanded={expanded}>
          {categories.map((category) => (
            <button
              type="button"
              key={category}
              aria-pressed={activeCategory === category}
              className={activeCategory === category ? "active" : ""}
              onClick={() => setActiveCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="bcut-category-toggle"
          aria-expanded={expanded}
          title={expanded ? "收起分类" : "展开分类"}
          onClick={() => setExpanded(!expanded)}
        >
          <ChevronDown size={12} />
        </button>
      </div>
      <div className={meme ? "bcut-meme-grid" : "bcut-library-grid"}>
        {!cards.length && (
          <span className="bcut-library-empty">
            {normalizedQuery ? "未找到匹配素材" : activeCategory === "我的收藏" ? "暂无收藏" : "暂无素材"}
          </span>
        )}
        {cards.map((card) => {
          const saved = favorites.includes(card.thumb);
          const action = saved ? "取消收藏" : "收藏";
          return (
            <div key={card.thumb} className="bcut-resource">
              <a
                className={meme ? "bcut-meme-card" : "bcut-library-card"}
                href={card.thumb}
                download={`${card.name}.${card.thumb.split(".").pop()}`}
                title={`下载图片：${card.name}`}
              >
                {meme ? (
                  <>
                    <div className="bcut-meme-thumb">
                      <img src={card.thumb} alt="" loading="lazy" />
                      <ArrowDown size={14} />
                    </div>
                    <div className="bcut-meme-name">{card.name}</div>
                  </>
                ) : (
                  <>
                    <img src={card.thumb} alt="" loading="lazy" />
                    <ArrowDown size={16} />
                    <span>{card.name}</span>
                  </>
                )}
              </a>
              <button type="button" className="bcut-resource-add"
                disabled={!!pending} title={`添加图片到时间线：${card.name}`}
                onClick={() => addImage(card)}>
                <Plus size={14} />
              </button>
              <button
                type="button"
                className="bcut-resource-star"
                title={action}
                aria-label={`${action}：${card.name}`}
                aria-pressed={saved}
                onClick={() => toggleFavorite(card.thumb)}
              >
                <Star size={13} fill={saved ? "currentColor" : "none"} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const BcutWorkbenchLayout: React.FC<BcutWorkbenchLayoutProps> = ({
  onRequestClose,
  width,
  height,
}) => {
  const projectId = useProjectStore((s) => s.project?.id);
  const onAddToTimeline = useAddToTimeline();
  const [mode, setMode] = useState<BcutLayoutMode>("default");
  const mediaFirst = mode === "media";
  const sidebarCollapsed = useSettingsStore((s) => s.sidebarCollapsed);
  const propertiesCollapsed = useSettingsStore(
    (s) => s.propertiesPanelCollapsed,
  );
  const setSidebarCollapsed = useSettingsStore((s) => s.setSidebarCollapsed);
  const setPropertiesCollapsed = useSettingsStore(
    (s) => s.setPropertiesPanelCollapsed,
  );
  const onToggleSidebar = () => setSidebarCollapsed(!sidebarCollapsed);
  const onToggleProperties = () => setPropertiesCollapsed(!propertiesCollapsed);

  // Reserve preview space even with both panels dragged to their limits.
  const panelMax = Math.round(Math.min(width * 0.4, (width - 240) / 2));
  const sidebar = usePanelResize({
    initial: Math.round(
      Math.min(
        panelMax,
        mediaFirst ? width * 0.36 : Math.max(240, Math.min(width * 0.253, 486)),
      ),
    ),
    min: 220,
    max: panelMax,
    direction: "horizontal",
  });
  const properties = usePanelResize({
    initial: Math.round(
      Math.max(240, Math.min(width * (mediaFirst ? 0.21 : 0.256), 491)),
    ),
    min: 220,
    max: panelMax,
    direction: "horizontal-reverse",
  });
  const timeline = usePanelResize({
    initial: Math.round(height * (mediaFirst ? 0.4 : 0.521)),
    min: 160,
    max: height * 0.65,
    direction: "vertical",
  });
  const changeLayout = (next: BcutLayoutMode) => {
    setMode(next);
    sidebar.resetToDefault();
    properties.resetToDefault();
    timeline.resetToDefault();
    setSidebarCollapsed(false);
    setPropertiesCollapsed(false);
  };
  const [activeRail, setActiveRail] = useState("media");
  const [textPanelSection, setTextPanelSection] =
    useState<TextTabSection>("effects");
  const [railExpanded, setRailExpanded] = useState(false);
  const hasClips = useTimelineStore((s) => s.clips.length > 0);
  const activeRailItem = RAIL_ITEMS.find((item) => item.id === activeRail);
  const captioningActive =
    activeRail === "text" && textPanelSection === "captions";
  const openCaptioning = () => {
    setActiveRail("text");
    setTextPanelSection("captions");
    if (sidebarCollapsed) onToggleSidebar();
  };

  return (
    <div className="bcut-workbench">
      <BcutTopBar
        onRequestClose={onRequestClose}
        mode={mode}
        onLayoutChange={changeLayout}
      />

      <div
        className="bcut-workbench-body"
        style={{
          gridTemplateColumns: `${sidebarCollapsed ? 44 : sidebar.size}px minmax(0, 1fr) ${propertiesCollapsed ? 44 : properties.size}px`,
        }}
      >
        <aside className="bcut-left">
          <nav
            className="bcut-rail"
            aria-label="素材导航"
            hidden={sidebarCollapsed}
          >
            {RAIL_ITEMS.slice(0, 5).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`bcut-rail-item ${activeRail === item.id ? "active" : ""}`}
                  onClick={() => {
                    setActiveRail(item.id);
                    if (item.id === "text") {
                      setTextPanelSection("effects");
                    }
                  }}
                >
                  <span className="bcut-rail-icon">
                    <Icon size={18} />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
            {railExpanded &&
              RAIL_ITEMS.slice(5).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`bcut-rail-item ${activeRail === item.id ? "active" : ""}`}
                    onClick={() => {
                      setActiveRail(item.id);
                      setRailExpanded(false);
                      if (item.id === "text") {
                        setTextPanelSection("effects");
                      }
                    }}
                  >
                    <span className="bcut-rail-icon">
                      <Icon size={18} />
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            <button
              type="button"
              className={`bcut-rail-more ${
                railExpanded ||
                RAIL_ITEMS.slice(5).some((item) => item.id === activeRail)
                  ? "active"
                  : ""
              }`}
              onClick={() => setRailExpanded((expanded) => !expanded)}
              title={railExpanded ? "收起更多面板" : "更多面板"}
              aria-label={railExpanded ? "收起更多面板" : "更多面板"}
            >
              <span className="bcut-rail-icon">
                <MoreHorizontal size={18} />
              </span>
            </button>
          </nav>

          {sidebarCollapsed ? (
            <button
              className="bcut-media-collapse"
              type="button"
              title="展开媒体面板"
              onClick={onToggleSidebar}
            >
              <ChevronRight size={11} />
            </button>
          ) : (
            <div className="bcut-media-body">
              {activeRail !== "media" &&
                activeRail !== "audio" &&
                activeRail !== "text" && (
                  <div className="bcut-panel-titlebar">
                    <span className="bcut-panel-title">
                      {activeRailItem?.label ?? "B站热梗"}
                    </span>
                  </div>
                )}
              {activeRail === "meme" ? (
                <div className="bcut-panel-skin bcut-panel-meme">
                  <BcutLibraryPanel meme />
                </div>
              ) : (
                <ErrorBoundary name="Bcut Catalog Panel">
                  <div className={`bcut-panel-skin bcut-panel-${activeRail}`}>
                    {activeRail === "media" && (
                      <MediaTab key="media" onAddToTimeline={onAddToTimeline} />
                    )}
                    {activeRail === "library" && (
                      <BcutLibraryPanel key="library" />
                    )}
                    {activeRail === "audio" && (
                      <AudioTab key="audio" onAddToTimeline={onAddToTimeline} />
                    )}
                    {activeRail === "text" && (
                      <TextTab
                        key="text"
                        onAddToTimeline={onAddToTimeline}
                        initialSection={textPanelSection}
                        variant="bcut"
                      />
                    )}
                    {activeRail === "stickers" && (
                      <StickersTab
                        key="stickers"
                        onAddToTimeline={onAddToTimeline}
                      />
                    )}
                    {activeRail === "effects" && (
                      <EffectsPanel
                        key="effects"
                        onAddToTimeline={onAddToTimeline}
                        variant="bcut"
                      />
                    )}
                    {activeRail === "transitions" && (
                      <TransitionsTab
                        key="transitions"
                        onAddToTimeline={onAddToTimeline}
                      />
                    )}
                    {activeRail === "filters" && (
                      <FiltersTab
                        key="filters"
                        onAddToTimeline={onAddToTimeline}
                      />
                    )}
                  </div>
                </ErrorBoundary>
              )}
              <button
                type="button"
                className="bcut-media-collapse"
                onClick={onToggleSidebar}
                title="收起媒体面板"
                aria-label="收起媒体面板"
              >
                <ChevronLeft size={11} />
              </button>
            </div>
          )}
        </aside>

        {!sidebarCollapsed && (
          <div
            onPointerDown={sidebar.handlePointerDown}
            onDoubleClick={sidebar.handleDoubleClick}
            className={`absolute z-20 h-full w-1 cursor-col-resize transition-colors ${
              sidebar.isDragging ? "bg-[#e05d85]" : "hover:bg-[#e05d85]/60"
            }`}
            style={{ left: sidebar.size - 2 }}
            title="调整素材面板宽度"
          />
        )}

        <BcutPlayer />

        {!propertiesCollapsed && (
          <div
            data-panel-resizer
            onPointerDown={properties.handlePointerDown}
            onDoubleClick={properties.handleDoubleClick}
            className={`absolute z-20 h-full w-1 cursor-col-resize transition-colors ${
              properties.isDragging ? "bg-[#e05d85]" : "hover:bg-[#e05d85]/60"
            }`}
            style={{ right: properties.size - 2 }}
            title="调整属性面板宽度"
          />
        )}

        <BcutInspector
          collapsed={propertiesCollapsed}
          onToggle={onToggleProperties}
        />
      </div>

      <div
        className="h-px w-full shrink-0 cursor-row-resize bg-transparent transition-colors hover:bg-[#e05d85]/60"
        onPointerDown={timeline.handlePointerDown}
        onDoubleClick={timeline.handleDoubleClick}
        title="调整时间线高度"
        style={{ background: timeline.isDragging ? "#e05d85" : undefined }}
      />
      <div className="bcut-timeline-shell" style={{ height: timeline.size }}>
        <TrackDisplayProvider key={projectId}>
        {hasClips ? (
          <div className="bcut-real-timeline">
            <div className="bcut-real-timeline-stage">
              <ErrorBoundary name="Bcut Timeline">
                <Timeline
                  fillViewport
                  toolbar={
                    <BcutTimelineToolbar
                      captioningActive={captioningActive}
                      onOpenCaptioning={openCaptioning}
                    />
                  }
                  renderTrackControls={(track) => (
                    <BcutTrackControlContent track={track} />
                  )}
                />
              </ErrorBoundary>
            </div>
            <BcutTimelineStatusBar />
          </div>
        ) : (
          <BcutEmptyTimeline
            captioningActive={captioningActive}
            onOpenCaptioning={openCaptioning}
          />
        )}
        </TrackDisplayProvider>
      </div>

      <CurveEditorModal />
    </div>
  );
};
