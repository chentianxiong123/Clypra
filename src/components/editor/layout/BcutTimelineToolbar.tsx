import React, { useState } from "react";
import {
  AudioLines,
  ChevronDown,
  ChevronsLeft,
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
  SlidersHorizontal,
  Undo2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useClipCommands } from "@/core/commands";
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
  const [selectOn, setSelectOn] = useState(true);
  const [previewLineOn, setPreviewLineOn] = useState(true);
  const [adaptiveOn, setAdaptiveOn] = useState(false);
  const [markerOn, setMarkerOn] = useState(false);

  const clock = usePlaybackClock();
  const historyState = useHistoryStore((s) => s.state);
  const undo = useHistoryStore((s) => s.undo);
  const redo = useHistoryStore((s) => s.redo);
  const execute = useHistoryStore((s) => s.execute);
  const snapEnabled = useTimelineStore((s) => s.snapEnabled);
  const toggleSnapEnabled = useTimelineStore((s) => s.toggleSnapEnabled);
  const rippleEditEnabled = useTimelineStore((s) => s.rippleEditEnabled);
  const toggleRippleEdit = useTimelineStore((s) => s.toggleRippleEdit);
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
  const { zoomByStep, applyZoomLevel, fitSequence } = useAnchoredTimelineZoom();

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
          title="选择 / 分割"
          active={selectOn}
          onClick={() => setSelectOn((v) => !v)}
        >
          <MousePointer2 size={13} />
          <ChevronDown size={9} />
        </BcutToolButton>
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
        <BcutDivider />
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
          active={markerOn}
          onClick={() => {
            addMarker(clock.time);
            setMarkerOn(true);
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
          title={snapEnabled ? "关闭自动磁吸" : "打开自动磁吸"}
          active={snapEnabled}
          onClick={toggleSnapEnabled}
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
          title={rippleEditEnabled ? "关闭主轨联动" : "打开主轨联动"}
          active={rippleEditEnabled}
          onClick={toggleRippleEdit}
        >
          <Link2 size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="preview-line"
          title={previewLineOn ? "关闭预览线" : "打开预览线"}
          active={previewLineOn}
          onClick={() => setPreviewLineOn((v) => !v)}
        >
          <Ruler size={13} />
        </BcutToolButton>
        <BcutToolButton
          slot="adaptive"
          title="自适应轨道"
          active={adaptiveOn}
          onClick={() => {
            setAdaptiveOn((v) => !v);
          }}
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

export const BcutTrackControlContent: React.FC = () => {
  const track = useTimelineStore((s) => s.tracks[0]);
  const toggleTrackLock = useTimelineStore((s) => s.toggleTrackLock);
  const toggleTrackVisibility = useTimelineStore((s) => s.toggleTrackVisibility);
  const toggleTrackMute = useTimelineStore((s) => s.toggleTrackMute);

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
      onClick={onClick}
    >
      {children}
    </button>
  );

  return (
    <div className="bcut-shell-track-content">
      {btn("选择 / 分割", <MousePointer2 size={13} />)}
      {btn(
        "锁定轨道",
        <Lock size={13} />,
        track ? () => toggleTrackLock(track.id) : undefined,
        { active: track?.locked, disabled: !track },
      )}
      {btn(
        track?.visible === false ? "显示轨道" : "隐藏轨道",
        <Eye size={13} />,
        track ? () => toggleTrackVisibility(track.id) : undefined,
        { active: track?.visible === false, disabled: !track },
      )}
      {btn(
        track?.muted ? "取消静音" : "静音",
        <VolumeX size={13} />,
        track ? () => toggleTrackMute(track.id) : undefined,
        { active: track?.muted, disabled: !track },
      )}
      {btn("设置（轨道高度、波形图占比）", <SlidersHorizontal size={13} />)}
      <button
        type="button"
        className="bcut-shell-track-collapse"
        title="收起轨道控制"
        aria-label="收起轨道控制"
      >
        <ChevronsLeft size={13} />
      </button>
    </div>
  );
};
