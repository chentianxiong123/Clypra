import React, { useEffect, useState } from "react";
import {
  Flame,
  FolderOpen,
  Library,
  Music2,
  Type,
  RefreshCw,
  Play,
  Pause,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { TopBar } from "../TopBar";
import { Sidebar as MediaPanel } from "../sidebar";
import { PreviewPanel } from "../preview/PreviewPanel";
import { Timeline } from "../timeline/Timeline";
import { CurveEditorModal } from "../curves/CurveEditorModal";
import { ErrorBoundary } from "@/components/ErrorBoundary";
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

const SafeMediaPanel: React.FC<
  React.ComponentProps<typeof MediaPanel>
> = (props) => (
  <ErrorBoundary name="Bcut Media Panel">
    <MediaPanel {...props} />
  </ErrorBoundary>
);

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
  { id: "media", label: "本地素材", icon: FolderOpen, tab: "media" as const },
  { id: "library", label: "素材库", icon: Library, tab: "effects" as const },
  { id: "meme", label: "B站热梗", icon: Flame, tab: null },
  { id: "audio", label: "音频", icon: Music2, tab: "audio" as const },
  { id: "text", label: "文本", icon: Type, tab: "text" as const },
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
            {RAIL_ITEMS.map((item) => {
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
          </nav>

          <div className="bcut-media-body">
            <div className="bcut-panel-titlebar">
              <span className="bcut-panel-title">
                {activeRailItem?.label ?? "B站热梗"}
              </span>
              <span className="bcut-tiny-control inline-flex items-center gap-1">
                <RefreshCw size={10} />
                刷新
              </span>
            </div>
            {activeRail === "meme" ? (
              <MemePanel />
            ) : (
              <SafeMediaPanel
                key={activeRail}
                onAddToTimeline={onAddToTimeline}
                initialTab={(activeRailItem?.tab ?? "media") as any}
                width={sidebarCollapsed ? 44 : undefined}
                collapsed={sidebarCollapsed}
                onToggleCollapse={onToggleSidebar}
                textInitialSection={
                  activeRail === "text" ? textPanelSection : undefined
                }
              />
            )}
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
