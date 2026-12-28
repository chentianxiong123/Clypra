import { Popover } from "radix-ui";
import { useTrackDisplay } from "../timeline/TrackDisplay";
import React, { useState } from "react";
import {
  AudioLines,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Film,
  Type,
  Sparkles,
  Sticker,
  Layers,
  SlidersHorizontal,
  EyeOff,
  Unlock,
  MoreHorizontal,
  Trash2,
  Volume2,
  CircleDot,
  Eye,
  FlipHorizontal2,
  Link2,
  Lock,
  Magnet,
  MapPin,
  Maximize2,
  MousePointer2,
  Pause,
  Redo2,
  Repeat,
  Ruler,
  ScissorsLineDashed,
  Undo2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { EditingActions } from "@/core/interactions";
import { useSplitMode } from "@/hooks/timeline/useSplitMode";
import { useClipCommands } from "@/core/commands";
import { toggleTrackPropertyWithHistory } from "@/core/history/trackPropertyActions";
import type { Track } from "@/types";
import { TransformClipCommand } from "@/core/history/commands";
import { useAnchoredTimelineZoom } from "@/hooks";
import { usePlaybackClock } from "@/hooks/usePlaybackClock";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { useTimelineStore } from "@/store/timelineStore";
import { useUIStore } from "@/store/uiStore";
import {
  clampTimelineZoom,
  getTimelineZoomMax,
  TIMELINE_ZOOM_MIN,
  TIMELINE_ZOOM_STEP,
} from "@/lib/timeline/timelineZoom";

const BcutToolButton: React.FC<{
  title: string;
  slot: string;
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  wide?: boolean;
}> = ({ title, slot, children, active, disabled, onClick, wide }) => (
  <button
    type="button"
    data-bcut-slot={slot}
    className={`bcut-shell-tool-btn ${wide ? "bcut-shell-tool-wide" : ""} ${
      active ? "active" : ""
    }`}
    title={title}
    aria-label={title}
    aria-pressed={active}
    disabled={disabled}
    onClick={onClick}
  >
    {children}
  </button>
);

const BcutDivider: React.FC<{ slot?: string }> = ({ slot }) => (
  <span className="bcut-shell-tool-divider" data-bcut-slot={slot ?? "divider"} />
);

interface BcutTimelineToolbarProps {
  captioningActive?: boolean;
  onOpenCaptioning?: () => void;
}

export const BcutTimelineToolbar: React.FC<BcutTimelineToolbarProps> = ({
  captioningActive = false,
  onOpenCaptioning,
}) => {
  const { tools, toggle } = useTrackDisplay();
  const split = !!tools?.split;
  useSplitMode({ enabled: split });

  const clock = usePlaybackClock();
  const historyState = useHistoryStore((s) => s.state);
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);
  const execute = useHistoryStore((s) => s.execute);
  const snapEnabled = useTimelineStore((s) => s.snapEnabled);
  const toggleSnapEnabled = useTimelineStore((s) => s.toggleSnapEnabled);
  const markers = useTimelineStore((s) => s.markers);
  const zoomLevel = useTimelineStore((s) => s.zoomLevel);
  const setZoom = useTimelineStore((s) => s.setZoom);
  const addMarker = useTimelineStore((s) => s.addMarker);
  const clips = useTimelineStore((s) => s.clips);
  const selectedClipId = useUIStore((s) => s.selectedClipIds[0]);
  const frameRate = useProjectStore((s) => s.project?.frameRate ?? 30);
  const {
    resolvedCommands: clipCommands,
    executeCommand: executeClipCommand,
  } = useClipCommands(null);
  const { zoomByStep, fitSequence } = useAnchoredTimelineZoom();

  const maxZoom = getTimelineZoomMax(frameRate);
  const zoomPercent = Math.round(zoomLevel * 100);
  const selectedClip = clips.find((clip) => clip.id === selectedClipId);
  const isCommandEnabled = (id: string) =>
    clipCommands.find((item) => item.command.id === id)?.isEnabled ?? false;
  const isCommandVisible = (id: string) =>
    clipCommands.find((item) => item.command.id === id)?.isVisible ?? false;
  const selectedClipIsFrozen =
    selectedClip?.playbackMapping?.kind === "freeze";
  const selectedClipIsReversed =
    selectedClip?.playbackMapping?.kind === "reverse";
  const mirrorHorizontal = () => {
    if (!selectedClip) return;
    execute(
      new TransformClipCommand(
        selectedClip.id,
        { width: selectedClip.width },
        { width: -selectedClip.width },
      ),
    );
  };

  return (
    <div className="bcut-shell-toolbar" role="toolbar" aria-label="时间线工具栏">
      <div className="bcut-shell-tool-left">
        <BcutToolButton
          slot="select"
          wide
          title={split ? "切换到选择模式" : "切换到分割模式"}
          active={split}
          onClick={() => toggle("split")}
        >
          {split ? <ScissorsLineDashed size={13} /> : <MousePointer2 size={13} />}
          <ChevronDown size={9} />
        </BcutToolButton>
        <BcutDivider />
        <BcutToolButton
          slot="undo"
          title="撤销"
          disabled={!historyState.canUndo}
          onClick={undo}
        >
          <Undo2 size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="redo"
          title="重做"
          disabled={!historyState.canRedo}
          onClick={redo}
        >
          <Redo2 size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="delete"
          title="删除片段"
          disabled={!isCommandEnabled("clip.delete")}
          onClick={() => EditingActions.deleteSelection(useUIStore.getState().selectedClipIds, false, tools)}
        >
          <Trash2 size={14} />
        </BcutToolButton>
        <BcutToolButton
          slot="split"
          title="分割"
          disabled={!isCommandEnabled("clip.splitAllAtPlayhead")}
          onClick={() => executeClipCommand("clip.splitAllAtPlayhead")}
        >
          <ScissorsLineDashed size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="freeze"
          title={selectedClipIsFrozen ? "取消定格" : "定格"}
          active={selectedClipIsFrozen}
          disabled={!isCommandVisible("clip.freezeFrame") || !isCommandEnabled("clip.freezeFrame")}
          onClick={() => executeClipCommand("clip.freezeFrame")}
        >
          <Pause size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="reverse"
          title={selectedClipIsReversed ? "取消倒放" : "倒放"}
          active={selectedClipIsReversed}
          disabled={!isCommandVisible("clip.reverseClip") || !isCommandEnabled("clip.reverseClip")}
          onClick={() => executeClipCommand("clip.reverseClip")}
        >
          <Repeat size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="mirror"
          title="水平镜像"
          active={(selectedClip?.width ?? 0) < 0}
          disabled={!selectedClip || selectedClip.kind === "audio" || selectedClip.kind === "text"}
          onClick={mirrorHorizontal}
        >
          <FlipHorizontal2 size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="marker"
          title="添加标记"
          active={markers.some(marker => Math.abs(marker.time - clock.time) < 0.5 / frameRate)}
          onClick={() => {
            addMarker(clock.time);
          }}
        >
          <MapPin size={13} />
        </BcutToolButton>
      </div>

      <button
        type="button"
        className={`bcut-shell-tool-center ${captioningActive ? "active" : ""}`}
        title="语音转文字"
        aria-label="语音转文字"
        aria-pressed={captioningActive}
        onClick={onOpenCaptioning}
      >
        <span className="bcut-shell-tool-center-icon">
          <AudioLines size={13} />
        </span>
        <span className="bcut-shell-tool-center-label">语音转文字</span>
      </button>

      <div className="bcut-shell-tool-right">
        <BcutToolButton
          slot="snap"
          title={tools?.magnet ? "关闭自动磁吸" : "打开自动磁吸"}
          active={tools?.magnet}
          onClick={() => toggle("magnet")}
        >
          <Magnet size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="adsorb"
          title={snapEnabled ? "关闭自动吸附" : "打开自动吸附"}
          active={snapEnabled}
          onClick={toggleSnapEnabled}
        >
          <CircleDot size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="link"
          title={tools?.linked ? "关闭主轨联动" : "打开主轨联动"}
          active={tools?.linked}
          onClick={() => toggle("linked")}
        >
          <Link2 size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="preview-line"
          title={tools?.preview ? "关闭预览线" : "打开预览线"}
          active={tools?.preview}
          onClick={() => toggle("preview")}
        >
          <Ruler size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="adaptive"
          title="自适应轨道"
          disabled={!clips.length}
          onClick={fitSequence}
        >
          <Maximize2 size={13} />
        </BcutToolButton>
        <BcutDivider slot="divider-right" />
        <BcutToolButton slot="zoom-out" title="轨道缩小" onClick={() => zoomByStep(-1)}>
          <ZoomOut size={13} />
        </BcutToolButton>
        <input
          type="range"
          data-bcut-slot="zoom-rail"
          className="bcut-shell-zoom-range"
          aria-label="轨道滑杆"
          min={TIMELINE_ZOOM_MIN}
          max={maxZoom}
          step={TIMELINE_ZOOM_STEP}
          value={zoomLevel}
          onChange={(e) =>
            setZoom(clampTimelineZoom(Number(e.target.value), frameRate))
          }
        />
        <BcutToolButton slot="zoom-in" title="轨道放大" onClick={() => zoomByStep(1)}>
          <ZoomIn size={13} />
        </BcutToolButton>
        <span className="bcut-shell-zoom-value">{zoomPercent}%</span>
      </div>
    </div>
  );
};

const trackKinds = {
  video: [Film, "视频轨道"], audio: [AudioLines, "音频轨道"], text: [Type, "文本轨道"],
  sticker: [Sticker, "贴纸轨道"], filter: [SlidersHorizontal, "滤镜轨道"],
  "video-effect": [Sparkles, "特效轨道"], "body-effect": [Sparkles, "人物特效轨道"],
  "animated-overlay": [Layers, "动画轨道"],
} as const;

export const BcutTrackControlContent: React.FC<{track?: Track}> = ({track}) => {
  const [collapsed, setCollapsed] = useState(false);
  const { rows, update } = useTrackDisplay();
  const id = track?.id ?? "placeholder";
  const height = rows[id]?.height ?? track?.height ?? 58;
  const audioOnly = track?.type === "audio";
  const waveform = rows[id]?.waveformPercent ?? (audioOnly ? 65 : Math.round(1600 / height));
  const [Icon, label] = trackKinds[track?.type ?? "video"];
  const hasAudio = track?.type === "video" || track?.type === "audio";

  const btn = (
    title: string,
    children: React.ReactNode,
    onClick?: () => void,
    options?: { active?: boolean; disabled?: boolean },
  ) => (
    <button
      type="button"
      className={`bcut-shell-track-btn ${options?.active ? "active" : ""}`}
      title={title}
      aria-label={title}
      aria-pressed={options?.active}
      disabled={options?.disabled}
      onClick={event => { event.stopPropagation(); onClick?.(); }}
    >
      {children}
    </button>
  );

  return (
    <div className="bcut-shell-track-content" data-collapsed={collapsed}>
      <span className="bcut-shell-track-kind" title={label}><Icon size={18} /></span>
      {btn(
        track?.locked ? "解锁轨道" : "锁定轨道",
        track?.locked ? <Unlock size={13}/> : <Lock size={13} />,
        track ? () => toggleTrackPropertyWithHistory(track.id, "locked") : undefined,
        { active: track?.locked, disabled: !track },
      )}
      {btn(
        track?.visible === false ? "显示轨道" : "隐藏轨道",
        track?.visible === false ? <EyeOff size={13}/> : <Eye size={13} />,
        track ? () => toggleTrackPropertyWithHistory(track.id, "visible") : undefined,
        { active: track?.visible === false, disabled: !track },
      )}
      {btn(
        track?.muted ? "取消静音" : "静音",
        track?.muted ? <VolumeX size={13} /> : <Volume2 size={13} />,
        track ? () => toggleTrackPropertyWithHistory(track.id, "muted") : undefined,
        { active: track?.muted, disabled: !hasAudio || track?.locked },
      )}
      <Popover.Root>
        <Popover.Trigger asChild>
          <button type="button" className="bcut-shell-track-btn"
            title="设置（轨道高度、波形图占比）" aria-label="轨道设置"
            onClick={(event) => event.stopPropagation()}>
            <MoreHorizontal size={13} />
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content side="top" sideOffset={6} collisionPadding={8}
            className="bcut-track-settings" aria-label="轨道设置"
            data-timeline-interactive="true" onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}>
            <label>
              轨道高度 <output>{height}px</output>
              <input type="range" aria-label="轨道高度" min={track?.type === "video" || !track ? 52 : 28}
                max={160} value={height} onChange={(e) => update(id, { height: e.target.valueAsNumber })} />
            </label>
            {(hasAudio || !track) && (
              <label>
                波形图占比 <output>{waveform}%</output>
                <input type="range" aria-label="波形图占比" min={10} max={audioOnly ? 100 : 45}
                  value={waveform} onChange={(e) => update(id, { waveformPercent: e.target.valueAsNumber })} />
              </label>
            )}
            <button type="button" onClick={() => update(id, { height: undefined, waveformPercent: undefined })}>
              恢复默认
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <button
        type="button"
        className="bcut-shell-track-collapse"
        title={collapsed ? "展开轨道控制" : "收起轨道控制"}
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(value => !value)}
      >
        {collapsed ? <ChevronRight size={11} /> : <ChevronLeft size={11} />}
      </button>
    </div>
  );
};
