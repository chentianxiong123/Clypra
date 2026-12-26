import React, { useEffect, useState } from "react";
import {
  Flame,
  Filter,
  FolderUp,
  Film,
  ChevronDown,
  ChevronRight,
  ArrowDown,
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
import { BcutTopBar, type BcutLayoutMode } from "./BcutTopBar";
import { useAddToTimeline } from "@/hooks/useAddToTimeline";
import { usePanelResize } from "@/hooks/usePanelResize";
import { useSettingsStore } from "@/store/settingsStore";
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
import { getPlatformType } from "@/core/platform";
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

interface BcutWorkbenchLayoutProps {
  onRequestClose?: () => void;
  width: number;
  height: number;
}

const SafePreviewPanel: React.FC<React.ComponentProps<typeof PreviewPanel>> = (
  props,
) => (
  <ErrorBoundary name="Bcut Program Preview">
    <PreviewPanel {...props} />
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
  "王者荣耀",
  "游戏",
  "鬼畜",
  "夏日",
  "动物圈",
  "自然",
  "娱乐",
  "知识",
  "人文空镜",
  "足球盛宴",
  "图片库",
  "假日",
  "运动",
  "配音专辑",
  "歌曲MV",
  "同心抗疫",
  "虚拟UP主",
  "学院素材",
  "秋日",
  "冬日",
  "春日",
];

const LIBRARY_CARDS = [
  {
    name: "黑场（黑色背景）",
    thumb: "/bcut-assets/black.png",
    tags: ["背景", "UP必备"],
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
    tags: card.name.includes("绿幕") ? ["绿幕", "热梗"] : ["热梗"],
  })),
];

const BcutLibraryPanel: React.FC = () => {
  const [query, setQuery] = React.useState("");
  const [activeCategory, setActiveCategory] = React.useState("热门");
  const [expanded, setExpanded] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const cards = LIBRARY_CARDS.filter(
    (card) =>
      (activeCategory === "热门" ||
        activeCategory === "图片库" ||
        card.tags.includes(activeCategory)) &&
      [card.name, ...card.tags].some((text) =>
        text.toLowerCase().includes(normalizedQuery),
      ),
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
      <div className="bcut-library-categories">
        <div className="bcut-category-row" data-expanded={expanded}>
          {LIBRARY_CATEGORIES.map((category) => (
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
      <div className="bcut-library-grid">
        {!cards.length && (
          <span className="bcut-library-empty">
            {normalizedQuery ? "未找到匹配素材" : "暂无素材"}
          </span>
        )}
        {cards.map((card) => (
          <a
            className="bcut-library-card"
            key={card.thumb}
            href={card.thumb}
            download={`${card.name}.${card.thumb.split(".").pop()}`}
            title={`下载图片：${card.name}`}
          >
            <img src={card.thumb} alt="" loading="lazy" />
            <ArrowDown size={16} />
            <span>{card.name}</span>
          </a>
        ))}
      </div>
    </div>
  );
};

const DraftInspector: React.FC = () => {
  const [tab, setTab] = useState("草稿参数");
  const name = useProjectStore((s) => s.project?.name);
  const markers = useTimelineStore((s) => s.markers);
  const { seek } = useTransportControls();
  return (
    <>
      <div className="bcut-clip-tabs">
        {["草稿参数", "标记"].map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === label}
            className={`bcut-clip-tab ${tab === label ? "active" : ""}`}
            onClick={() => setTab(label)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="bcut-properties-mock bcut-draft-details">
        {tab === "草稿参数" ? (
          <dl>
            <dt>草稿名称：</dt>
            <dd>{name}</dd>
            <dt>保存位置：</dt>
            <dd>
              {getPlatformType() === "web" ? "浏览器本地存储" : "本地草稿箱"}
            </dd>
          </dl>
        ) : markers.length ? (
          markers.map((marker) => (
            <button
              type="button"
              key={marker.id}
              onClick={() =>
                seek(marker.time, { source: "bcut-marker", mode: "seek" })
              }
            >
              <span>{formatEditorTimecode(marker.time)}</span>
              {marker.name}
            </button>
          ))
        ) : (
          <div className="bcut-properties-empty-state">暂无标记</div>
        )}
      </div>
    </>
  );
};

export const BcutWorkbenchLayout: React.FC<BcutWorkbenchLayoutProps> = ({
  onRequestClose,
  width,
  height,
}) => {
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
  const [inspectorTab, setInspectorTab] = useState<BcutInspectorTab>("basic");
  const [textPanelSection, setTextPanelSection] =
    useState<TextTabSection>("effects");
  const [railExpanded, setRailExpanded] = useState(false);
  const clock = usePlaybackClock();
  const { isPlaying } = usePlaybackStatus();
  const transport = useTransportControls();
  const clips = useTimelineStore((s) => s.clips);
  const selectedId = useUIStore((s) => s.selectedClipIds[0]);
  const hasSelection = clips.some((clip) => clip.id === selectedId);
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
                  <MemePanel />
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
                  transport.seek(Math.max(0, clock.time - 5), {
                    source: "bcut-skip-back",
                    mode: "seek",
                  })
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
                  transport.seek(Math.min(clock.duration, clock.time + 5), {
                    source: "bcut-skip-forward",
                    mode: "seek",
                  })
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
            onPointerDown={properties.handlePointerDown}
            onDoubleClick={properties.handleDoubleClick}
            className={`absolute z-20 h-full w-1 cursor-col-resize transition-colors ${
              properties.isDragging ? "bg-[#e05d85]" : "hover:bg-[#e05d85]/60"
            }`}
            style={{ right: properties.size - 2 }}
            title="调整属性面板宽度"
          />
        )}

        <aside className="bcut-right">
          {!propertiesCollapsed && (
            <button
              className="bcut-media-collapse"
              type="button"
              title="收起属性面板"
              onClick={onToggleProperties}
            >
              <ChevronRight size={11} />
            </button>
          )}
          {!propertiesCollapsed && !hasSelection ? (
            <DraftInspector />
          ) : (
            <>
              {!propertiesCollapsed && (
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
              )}
              <div className="bcut-right-body">
                <BcutPropertiesPanel
                  collapsed={propertiesCollapsed}
                  tab={inspectorTab}
                  onExpand={onToggleProperties}
                />
              </div>
            </>
          )}
        </aside>
      </div>

      <div
        className="h-px w-full shrink-0 cursor-row-resize bg-transparent transition-colors hover:bg-[#e05d85]/60"
        onPointerDown={timeline.handlePointerDown}
        onDoubleClick={timeline.handleDoubleClick}
        title="调整时间线高度"
        style={{ background: timeline.isDragging ? "#e05d85" : undefined }}
      />
      <div className="bcut-timeline-shell" style={{ height: timeline.size }}>
        {clips.length > 0 ? (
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
      </div>

      <CurveEditorModal />
    </div>
  );
};
