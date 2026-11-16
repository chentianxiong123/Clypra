import React, { useEffect, useState } from "react";
import {
  Flame,
  Filter,
  FolderOpen,
  Library,
  Music2,
  Search,
  Shuffle,
  Smile,
  Type,
  Wand2,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  MoreHorizontal,
  ChevronLeft,
} from "lucide-react";
import { TopBar } from "../TopBar";
import { PreviewPanel } from "../preview/PreviewPanel";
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
import {
  usePlaybackClock,
  usePlaybackStatus,
  useTransportControls,
} from "@/hooks/usePlaybackClock";
import { useTimelineStore } from "@/store/timelineStore";
import { useProjectStore } from "@/store/projectStore";
import { useUIStore } from "@/store/uiStore";
import { formatEditorTimecode } from "@/lib/media/projectThumbnail";
import { BcutEmptyTimeline } from "./BcutEmptyTimeline";
import {
  BcutPropertiesPanel,
  type BcutInspectorTab,
} from "./BcutPropertiesPanel";
import {
  BcutTimelineToolbar,
  BcutTrackControlContent,
} from "./BcutTimelineToolbar";
import type { TextTabSection } from "../sidebar/types";
import "./bcut-workbench.css";

type PointerHandler = (e: React.PointerEvent) => void;

interface BcutWorkbenchLayoutProps {
  onRequestClose?: () => void;
  onAddToTimeline: (item: any, type: string) => Promise<void>;
  sidebarWidth: number;
  propertiesWidth: number;
  timelineHeight: number;
  sidebarCollapsed: boolean;
  propertiesCollapsed: boolean;
  onToggleSidebar: () => void;
  onToggleProperties: () => void;
  onSidebarResizerPointerDown: PointerHandler;
  onSidebarDoubleClick: () => void;
  onPropertiesResizerPointerDown: PointerHandler;
  onPropertiesDoubleClick: () => void;
  onTimelineResizerPointerDown: PointerHandler;
  onTimelineDoubleClick: () => void;
  isSidebarDragging: boolean;
  isPropertiesDragging: boolean;
  isTimelineDragging: boolean;
}

const SafePreviewPanel: React.FC<React.ComponentProps<typeof PreviewPanel>> = (
  props,
) => (
  <ErrorBoundary name="Bcut Program Preview">
    <PreviewPanel {...props} />
  </ErrorBoundary>
);

const SafeTimeline: React.FC = () => (
  <ErrorBoundary name="Bcut Timeline">
    <Timeline />
  </ErrorBoundary>
);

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
  const clock = usePlaybackClock();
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
  { id: "media", label: "本地素材", icon: FolderOpen },
  { id: "library", label: "素材库", icon: Library },
  { id: "meme", label: "B站热梗", icon: Flame },
  { id: "audio", label: "音频", icon: Music2 },
  { id: "text", label: "文本", icon: Type },
  { id: "stickers", label: "贴纸", icon: Smile },
  { id: "effects", label: "特效", icon: Wand2 },
  { id: "transitions", label: "转场", icon: Shuffle },
  { id: "filters", label: "滤镜", icon: Filter },
] as const;

const MEME_CARDS = [
  { name: "OH 震惊", thumb: "/bcut-assets/meme-oh.jpg" },
  { name: "绿幕人物", thumb: "/bcut-assets/meme-green-screen.jpg" },
  { name: "陷入沉思", thumb: "/bcut-assets/meme-thinking.jpg" },
  { name: "海绵宝宝 开心", thumb: "/bcut-assets/meme-spongebob.jpg" },
  { name: "舞台 Live", thumb: "/bcut-assets/meme-stage.jpg" },
  { name: "你现在开心了吧", thumb: "/bcut-assets/meme-happy-now.jpg" },
];

const MemePanel: React.FC = () => (
  <div className="bcut-meme-panel">
    <div className="bcut-search-box">搜索视频场景 / 元素</div>
    <div className="bcut-category-row">
      <span>我的收藏</span>
      <span>热门</span>
      <span className="active">搞笑</span>
      <span>快乐</span>
      <span>恼怒</span>
      <span>悲伤</span>
      <span>迷惑</span>
      <span>无奈</span>
      <span>不屑</span>
    </div>
    <div className="bcut-meme-grid">
      {MEME_CARDS.map((card) => (
        <button type="button" className="bcut-meme-card" key={card.name}>
          <div className="bcut-meme-thumb">
            <img src={card.thumb} alt={card.name} loading="lazy" />
          </div>
          <div className="bcut-meme-name">{card.name}</div>
        </button>
      ))}
    </div>
  </div>
);

const LIBRARY_CATEGORIES = [
  "我的收藏",
  "热门",
  "UP必备",
  "一键三连",
  "热梗",
  "动漫",
  "英雄联盟",
  "节日氛围",
  "背景",
  "影视",
  "片头片尾",
  "校园",
  "绿幕",
  "原神",
];

const BcutLibraryPanel: React.FC = () => {
  const [query, setQuery] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState("热门");
  const normalizedQuery = query.trim().toLowerCase();
  const cards = MEME_CARDS.filter((card) =>
    normalizedQuery
      ? card.name.toLowerCase().includes(normalizedQuery)
      : true,
  );

  return (
    <div className="bcut-library-panel">
      <label className="bcut-library-search">
        <Search size={11} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索视频场景/元素"
        />
      </label>
      <div className="bcut-category-row">
        {LIBRARY_CATEGORIES.map((category) => (
          <button
            type="button"
            key={category}
            className={activeCategory === category ? "active" : ""}
            onClick={() => setActiveCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>
      <div className="bcut-library-grid">
        {cards.map((card) => (
          <button
            type="button"
            className="bcut-library-card"
            key={`${activeCategory}-${card.name}`}
            onClick={() =>
              useProjectStore
                .getState()
                .showToast("素材库接口待接入，当前使用本地封面 mock")
            }
          >
            <img src={card.thumb} alt={card.name} loading="lazy" />
            <span>{card.name}</span>
          </button>
        ))}
      </div>
    </div>
  );
};

export const BcutWorkbenchLayout: React.FC<BcutWorkbenchLayoutProps> = ({
  onRequestClose,
  onAddToTimeline,
  sidebarWidth,
  propertiesWidth,
  timelineHeight,
  sidebarCollapsed,
  propertiesCollapsed,
  onToggleSidebar,
  onToggleProperties,
  onSidebarResizerPointerDown,
  onSidebarDoubleClick,
  onPropertiesResizerPointerDown,
  onPropertiesDoubleClick,
  onTimelineResizerPointerDown,
  onTimelineDoubleClick,
  isSidebarDragging,
  isPropertiesDragging,
  isTimelineDragging,
}) => {
  const [activeRail, setActiveRail] = useState("meme");
  const [inspectorTab, setInspectorTab] =
    useState<BcutInspectorTab>("basic");
  const [textPanelSection, setTextPanelSection] =
    useState<TextTabSection>("effects");
  const [railExpanded, setRailExpanded] = useState(false);
  const clock = usePlaybackClock();
  const { isPlaying } = usePlaybackStatus();
  const transport = useTransportControls();
  const tracks = useTimelineStore((s) => s.tracks);
  const clips = useTimelineStore((s) => s.clips);
  const hasTracks = tracks.length > 0;
  const activeRailItem = RAIL_ITEMS.find((item) => item.id === activeRail);
  const captioningActive =
    activeRail === "text" && textPanelSection === "captions";
  const openCaptioning = () => {
    setActiveRail("text");
    setTextPanelSection("captions");
    if (sidebarCollapsed) onToggleSidebar();
  };

  // Bcut opens with the first clip selected so the inspector shows the
  // clip property page instead of the empty project details fallback.
  // ProjectSession clears selection asynchronously during hydration, so a
  // short poll keeps the initial clip selected once the timeline is ready.
  useEffect(() => {
    const trySelect = () => {
      const timeline = useTimelineStore.getState();
      if (timeline.clips.length === 0) return;
      const ui = useUIStore.getState();
      if (ui.selectedClipIds.length > 0) return;
      ui.selectClip(timeline.clips[0].id);
    };
    trySelect();
    const timer = window.setInterval(trySelect, 250);
    const stop = window.setTimeout(() => window.clearInterval(timer), 8000);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(stop);
    };
  }, []);

  return (
    <div className="bcut-workbench">
      <div className="bcut-workbench-topbar">
        <TopBar onRequestClose={onRequestClose} />
      </div>

      <div
        className="bcut-workbench-body"
        style={{
          gridTemplateColumns: `${sidebarCollapsed ? 44 : sidebarWidth}px minmax(0, 1fr) ${propertiesCollapsed ? 44 : propertiesWidth}px`,
        }}
      >
        <aside className="bcut-left">
          <nav className="bcut-rail" aria-label="Media navigation">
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
                    <Icon size={12} />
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
                      <Icon size={12} />
                    </span>
                    <span>{item.label}</span>
                  </button>
                );
              })}
            <button
              type="button"
              className={`bcut-rail-more ${
                railExpanded || RAIL_ITEMS.slice(5).some((item) => item.id === activeRail)
                  ? "active"
                  : ""
              }`}
              onClick={() => setRailExpanded((expanded) => !expanded)}
              title={railExpanded ? "收起更多面板" : "更多面板"}
              aria-label={railExpanded ? "收起更多面板" : "更多面板"}
            >
              <span className="bcut-rail-icon">
                <MoreHorizontal size={13} />
              </span>
            </button>
          </nav>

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
                <MemePanel />
              </div>
            ) : (
              <ErrorBoundary name="Bcut Catalog Panel">
                <div className={`bcut-panel-skin bcut-panel-${activeRail}`}>
                  {activeRail === "media" && (
                    <MediaTab
                      key="media"
                      onAddToTimeline={onAddToTimeline}
                    />
                  )}
                  {activeRail === "library" && <BcutLibraryPanel key="library" />}
                  {activeRail === "audio" && (
                    <AudioTab
                      key="audio"
                      onAddToTimeline={onAddToTimeline}
                    />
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
        </aside>

        {!sidebarCollapsed && (
          <div
            onPointerDown={onSidebarResizerPointerDown}
            onDoubleClick={onSidebarDoubleClick}
            className={`absolute z-20 h-full w-1 cursor-col-resize transition-colors ${
              isSidebarDragging ? "bg-[#e05d85]" : "hover:bg-[#e05d85]/60"
            }`}
            style={{ left: sidebarWidth - 2 }}
            title="Drag to resize media panel"
          />
        )}

        <section className="bcut-center">
          <div className="bcut-preview-stage">
            <div className="bcut-preview-frame">
              <SafePreviewPanel />
            </div>
          </div>
          <div className="bcut-preview-controls">
            <span className="font-mono">
              {formatEditorTimecode(clock.time)} |{" "}
              {formatEditorTimecode(clock.duration)}
            </span>
            <div className="bcut-transport">
              <button
                type="button"
                title="后退 5 秒"
                aria-label="后退 5 秒"
                onClick={() =>
                  transport.seek(
                    Math.max(0, clock.time - 5),
                    { source: "bcut-skip-back", mode: "seek" },
                  )
                }
              >
                <SkipBack size={12} />
              </button>
              <button
                type="button"
                title={isPlaying ? "暂停" : "播放"}
                aria-label={isPlaying ? "暂停" : "播放"}
                className={isPlaying ? "active" : ""}
                onClick={transport.togglePlayback}
              >
                {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              </button>
              <button
                type="button"
                title="前进 5 秒"
                aria-label="前进 5 秒"
                onClick={() =>
                  transport.seek(
                    Math.min(clock.duration, clock.time + 5),
                    { source: "bcut-skip-forward", mode: "seek" },
                  )
                }
              >
                <SkipForward size={12} />
              </button>
            </div>
            <span className="bcut-preview-actions">原始 &nbsp; 适配</span>
          </div>
        </section>

        {!propertiesCollapsed && (
          <div
            onPointerDown={onPropertiesResizerPointerDown}
            onDoubleClick={onPropertiesDoubleClick}
            className={`absolute z-20 h-full w-1 cursor-col-resize transition-colors ${
              isPropertiesDragging ? "bg-[#e05d85]" : "hover:bg-[#e05d85]/60"
            }`}
            style={{ right: propertiesWidth - 2 }}
            title="Drag to resize properties panel"
          />
        )}

        <aside className="bcut-right">
          <div className="bcut-clip-tabs">
            {(
              [
                ["basic", "画面"],
                ["audio", "音频"],
                ["speed", "变速"],
                ["color", "调色"],
                ["info", "片段信息"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`bcut-clip-tab ${inspectorTab === id ? "active" : ""}`}
                onClick={() => setInspectorTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="bcut-right-body">
            <BcutPropertiesPanel
              collapsed={propertiesCollapsed}
              tab={inspectorTab}
              onExpand={onToggleProperties}
            />
          </div>
        </aside>
      </div>

      <div
        className="h-px w-full shrink-0 cursor-row-resize bg-transparent transition-colors hover:bg-[#e05d85]/60"
        onPointerDown={onTimelineResizerPointerDown}
        onDoubleClick={onTimelineDoubleClick}
        title="Drag to resize timeline"
        style={{ background: isTimelineDragging ? "#e05d85" : undefined }}
      />
      <div className="bcut-timeline-shell" style={{ height: timelineHeight }}>
        {hasTracks ? (
          <div className="bcut-real-timeline">
            <BcutTimelineToolbar
              captioningActive={captioningActive}
              onOpenCaptioning={openCaptioning}
            />
            <div className="bcut-real-timeline-stage">
              <SafeTimeline />
            </div>
            <BcutTrackControlContent />
            <BcutTimelineStatusBar />
          </div>
        ) : (
          <BcutEmptyTimeline />
        )}
      </div>

      <CurveEditorModal />
    </div>
  );
};
