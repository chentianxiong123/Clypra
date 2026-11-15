import React, { useState } from "react";
import {
  Flame,
  FolderOpen,
  Library,
  Music2,
  Type,
  RefreshCw,
  Play,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { TopBar } from "../TopBar";
import { Sidebar as MediaPanel } from "../sidebar";
import { PreviewPanel } from "../preview/PreviewPanel";
import { PropertiesPanel } from "../properties/core/PropertiesPanel";
import { Timeline } from "../timeline/Timeline";
import { CurveEditorModal } from "../curves/CurveEditorModal";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useTimelineStore } from "@/store/timelineStore";
import { useProjectStore } from "@/store/projectStore";
import { formatEditorTimecode } from "@/lib/media/projectThumbnail";
import { BcutEmptyTimeline } from "./BcutEmptyTimeline";
import {
  BcutTimelineToolbar,
  BcutTrackControlContent,
} from "./BcutTimelineToolbar";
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

const SafePropertiesPanel: React.FC<
  React.ComponentProps<typeof PropertiesPanel>
> = (props) => (
  <ErrorBoundary name="Bcut Properties Inspector">
    <PropertiesPanel {...props} />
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

const BcutTimelineStatusBar: React.FC = () => {
  const clock = usePlaybackClock();
  const frameRate = useProjectStore((s) => s.project?.frameRate ?? 30);
  const aspectRatio =
    useProjectStore((s) => s.project?.aspectRatio) ?? "16:9";
  const time = formatEditorTimecode(clock.time);
  const duration = formatEditorTimecode(clock.duration);
  const resolution = `${aspectRatio} · ${frameRate}fps`;
  return (
    <div className="bcut-timeline-statusbar">
      <span>{`${time} / ${duration}`}</span>
      <span>{resolution}</span>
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
  { name: "孙悟空 变装", tone: "green" },
  { name: "摆手三连", tone: "photo" },
  { name: "啊哈哈哈哈哈", tone: "pale" },
  { name: "震惊猫猫", tone: "" },
  { name: "大运赛场名场面", tone: "photo" },
  { name: "开饭了开饭了", tone: "green" },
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
          <div className={`bcut-meme-thumb ${card.tone}`} />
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
  const clock = usePlaybackClock();
  const tracks = useTimelineStore((s) => s.tracks);
  const hasTracks = tracks.length > 0;
  const activeRailItem = RAIL_ITEMS.find((item) => item.id === activeRail);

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
                  onClick={() => setActiveRail(item.id)}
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
              <SkipBack size={12} />
              <Play size={12} />
              <SkipForward size={12} />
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
            {["画面", "音频", "变速", "调色", "片段信息"].map((tab, index) => (
              <span
                key={tab}
                className={`bcut-clip-tab ${index === 0 ? "active" : ""}`}
              >
                {tab}
              </span>
            ))}
          </div>
          <div className="bcut-right-body">
            <SafePropertiesPanel
              fillWidth={!propertiesCollapsed}
              width={propertiesCollapsed ? 44 : undefined}
              collapsed={propertiesCollapsed}
              onToggleCollapse={onToggleProperties}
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
            <BcutTimelineToolbar />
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
