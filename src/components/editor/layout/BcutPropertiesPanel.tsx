import React, { useEffect, useState } from "react";
import { ChevronLeft, VolumeX, RotateCcw } from "lucide-react";
import { useClipCommands } from "@/core/commands";
import { clipHasAudio } from "@/core/media/mediaAudioDetection";
import { TransformClipCommand } from "@/core/history/commands";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { useTimelineStore } from "@/store/timelineStore";
import { useUIStore } from "@/store/uiStore";
import type { Clip } from "@/types";
import { useTrackDisplay } from "../timeline/TrackDisplay";

export type BcutInspectorTab =
  | "basic"
  | "audio"
  | "speed"
  | "color"
  | "info";

interface BcutPropertiesPanelProps {
  collapsed: boolean;
  tab: BcutInspectorTab;
  onExpand: () => void;
}

const KIND_LABELS: Record<string, string> = {
  video: "视频",
  audio: "音频",
  image: "图片",
  text: "文本",
  "text-template": "文本模板",
  sticker: "贴纸",
  filter: "滤镜",
  "video-effect": "视频特效",
};

const COLOR_FIELDS: Array<{ key: string; label: string; min: number; max: number }> = [
  { key: "temperature", label: "色温", min: -100, max: 100 },
  { key: "tint", label: "色调", min: -100, max: 100 },
  { key: "saturation", label: "饱和度", min: -100, max: 100 },
  { key: "exposure", label: "曝光", min: -100, max: 100 },
  { key: "contrast", label: "对比度", min: -100, max: 100 },
  { key: "highlights", label: "高光", min: -100, max: 100 },
  { key: "shadows", label: "阴影", min: -100, max: 100 },
];

const RangeRow: React.FC<{
  label: string;
  value: number;
  min?: number;
  max?: number;
  suffix?: string;
  editable?: boolean;
  onChange: (value: number) => void;
}> = ({ label, value, min = 0, max = 100, suffix = "%", editable = false, onChange }) => (
  <div className="bcut-property-slider-row">
    <span>{label}</span>
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
    {editable ? (
      <label className="bcut-property-range-value">
        <input
          type="number"
          aria-label={`${label}数值`}
          min={min}
          max={max}
          value={Math.round(value)}
          onChange={(e) => {
            const next = e.target.valueAsNumber;
            if (Number.isFinite(next)) onChange(Math.max(min, Math.min(max, next)));
          }}
        />
        <span>{suffix}</span>
      </label>
    ) : <b>
      {Math.round(value)}
      {suffix}
    </b>}
  </div>
);

export const BcutPropertiesPanel: React.FC<BcutPropertiesPanelProps> = ({
  collapsed,
  tab,
  onExpand,
}) => {
  const selectedClipIds = useUIStore((s) => s.selectedClipIds);
  const clips = useTimelineStore((s) => s.clips);
  const tracks = useTimelineStore((s) => s.tracks);
  const mediaAssets = useProjectStore((s) => s.mediaAssets);
  const project = useProjectStore((s) => s.project);
  const execute = useHistoryStore((s) => s.execute);
  const { resolvedCommands, executeCommand } = useClipCommands(null);
  const { tools } = useTrackDisplay();

  const clip = clips.find((c) => c.id === selectedClipIds[0]) ?? null;
  const asset = mediaAssets.find((a) => a.id === clip?.mediaId);
  const track = tracks.find((t) => t.id === clip?.trackId);
  const [sizeAnchor, setSizeAnchor] = useState<{
    id: string;
    width: number;
    height: number;
  }>({ id: "", width: 1, height: 1 });

  useEffect(() => {
    if (clip && clip.id !== sizeAnchor.id) {
      setSizeAnchor({
        id: clip.id,
        width: Math.max(1, Math.abs(clip.width)),
        height: Math.max(1, Math.abs(clip.height)),
      });
    }
  }, [clip?.id, sizeAnchor.id]);

  if (collapsed) {
    return (
      <div className="bcut-properties-collapsed">
        <button
          type="button"
          aria-label="展开属性面板"
          title="展开属性面板"
          onClick={onExpand}
        >
          <ChevronLeft size={13} />
        </button>
        <span>{clip ? "片段属性" : "草稿参数"}</span>
      </div>
    );
  }

  if (!clip) {
    return (
      <div className="bcut-properties bcut-properties-empty-state">
        选中时间线片段后显示属性
      </div>
    );
  }

  const isFlippedH = clip.width < 0;
  const isFlippedV = clip.height < 0;
  const opacityPercent =
    clip.opacity > 1 ? Math.round(clip.opacity) : Math.round(clip.opacity * 100);
  const volumePercent = Math.round((clip.volume ?? 1) * 100);
  const scalePercent =
    sizeAnchor.id === clip.id
      ? Math.round((Math.abs(clip.width) / sizeAnchor.width) * 100)
      : 100;
  const mapping = clip.playbackMapping;
  const speedLabel =
    mapping?.kind === "freeze"
      ? "定格"
      : mapping?.kind === "reverse"
        ? "倒放"
        : `${(mapping?.kind === "normal" ? mapping.speed : clip.speed ?? 1) * 1}×`;
  const adjustments = (clip.adjustments ?? {}) as Record<string, number>;
  const adjustmentRange = (key: string) => key === "exposure" ? 3 : 1;
  const adjustmentValue = (key: string) => {
    const value = adjustments[key] ?? 0;
    const range = adjustmentRange(key);
    // Older drafts can contain slider percentages instead of native units.
    return Math.abs(value) > range ? value : Math.round(value * 100 / range);
  };
  const hasAudio = clipHasAudio(clip, asset);

  const commit = (fields: Record<string, unknown>) => {
    const oldValues: Record<string, unknown> = {};
    const clipRecord = clip as unknown as Record<string, unknown>;
    for (const key of Object.keys(fields)) {
      oldValues[key] = clipRecord[key];
    }
    execute(
      new TransformClipCommand(
        clip.id,
        oldValues as Partial<Clip>,
        fields as Partial<Clip>,
      ),
    );
  };

  const commitAdjustment = (key: string, value: number) => {
    commit({
      adjustments: { ...adjustments, [key]: value * adjustmentRange(key) / 100 },
    });
  };

  const applyScale = (percent: number) => {
    const base = sizeAnchor.id === clip.id ? sizeAnchor : undefined;
    const width = base
      ? Math.max(1, Math.round((base.width * percent) / 100))
      : Math.max(1, Math.round(Math.abs(clip.width)));
    const height = base
      ? Math.max(1, Math.round((base.height * percent) / 100))
      : Math.max(1, Math.round(Math.abs(clip.height)));
    commit({
      width: isFlippedH ? -width : width,
      height: isFlippedV ? -height : height,
    });
  };

  const commandEnabled = (id: string) =>
    resolvedCommands.find((item) => item.command.id === id)?.isEnabled ?? false;

  return (
    <div className="bcut-properties">
      {tab === "basic" && (
        <>
          <RangeRow
            label="不透明度"
            value={opacityPercent}
            onChange={(v) => commit({ opacity: v / 100 })}
          />
          <RangeRow
            label="缩放"
            value={scalePercent}
            min={10}
            max={400}
            onChange={applyScale}
          />
          <div className="bcut-property-coord-grid">
            <label>
              <span>X</span>
              <input
                type="number"
                value={Math.round(clip.x)}
                onChange={(e) => commit({ x: Number(e.target.value) })}
              />
            </label>
            <label>
              <span>Y</span>
              <input
                type="number"
                value={Math.round(clip.y)}
                onChange={(e) => commit({ y: Number(e.target.value) })}
              />
            </label>
          </div>
          <div className="bcut-property-slider-row">
            <span>旋转</span>
            <input
              type="range"
              aria-label="旋转"
              min={-180}
              max={180}
              value={Math.round(clip.rotation)}
              onChange={(e) => commit({ rotation: Number(e.target.value) })}
            />
            <b>{Math.round(clip.rotation)}°</b>
          </div>
          <div className="bcut-property-row">
            <span>镜像</span>
            <span className="bcut-mirror-options">
              <button
                type="button"
                className={`bcut-mirror-option ${!isFlippedH && !isFlippedV ? "active" : ""}`}
                onClick={() =>
                  commit({
                    width: Math.abs(clip.width),
                    height: Math.abs(clip.height),
                  })
                }
              >
                无
              </button>
              <button
                type="button"
                className={`bcut-mirror-option ${isFlippedH ? "active" : ""}`}
                onClick={() => commit({ width: -clip.width })}
              >
                水平
              </button>
              <button
                type="button"
                className={`bcut-mirror-option ${isFlippedV ? "active" : ""}`}
                onClick={() => commit({ height: -clip.height })}
              >
                垂直
              </button>
            </span>
          </div>
          <div className="bcut-property-section-gap" />
          <div className="bcut-property-section-label">画面裁切</div>
          <div className="bcut-property-reason-row">
            画布中 {Math.round(clip.x)} / {Math.round(clip.y)}
          </div>
          <button
            type="button"
            className="bcut-modify-button"
            onClick={() =>
              commit({
                fitMode: "contain",
                width: Math.abs(sizeAnchor.width),
                height: Math.abs(sizeAnchor.height),
              })
            }
          >
            重置原始尺寸
          </button>
        </>
      )}

      {tab === "audio" && (
        <>
          {hasAudio ? (
            <>
              <RangeRow
                label="音量"
                value={volumePercent}
                min={0}
                max={200}
                onChange={(v) => commit({ volume: v / 100 })}
                editable
              />
              <div className="bcut-property-button-group">
                <button
                  type="button"
                  className={`bcut-property-action ${clip.volume === 0 ? "active" : ""}`}
                  onClick={() => executeCommand("clip.toggleMute")}
                  disabled={!commandEnabled("clip.toggleMute")}
                >
                  <VolumeX size={11} />
                  {clip.volume === 0 ? "取消静音" : "静音"}
                </button>
                <button
                  type="button"
                  className="bcut-property-action"
                  onClick={() => executeCommand("clip.resetAudioGain")}
                  disabled={!commandEnabled("clip.resetAudioGain")}
                >
                  <RotateCcw size={11} />
                  重置音量
                </button>
              </div>
            </>
          ) : (
            <div className="bcut-property-note">这个片段没有可用音频。</div>
          )}
        </>
      )}

      {tab === "speed" && (
        <>
          <div className="bcut-property-reason-row">当前速度：{speedLabel}</div>
          <div className="bcut-property-button-group">
            {(["clip.setSpeedHalf", "clip.setSpeedNormal", "clip.setSpeed2x"] as const).map(
              (commandId) => (
                <button
                  key={commandId}
                  type="button"
                  className="bcut-property-action"
                  onClick={() => executeCommand(commandId, tools)}
                  disabled={!commandEnabled(commandId)}
                >
                  {commandId === "clip.setSpeedHalf"
                    ? "0.5×"
                    : commandId === "clip.setSpeedNormal"
                      ? "1×"
                      : "2×"}
                </button>
              ),
            )}
          </div>
          <div className="bcut-property-button-group">
            <button
              type="button"
              className={`bcut-property-action ${mapping?.kind === "freeze" ? "active" : ""}`}
              onClick={() => executeCommand("clip.freezeFrame")}
              disabled={!commandEnabled("clip.freezeFrame")}
            >
              定格
            </button>
            <button
              type="button"
              className={`bcut-property-action ${mapping?.kind === "reverse" ? "active" : ""}`}
              onClick={() => executeCommand("clip.reverseClip")}
              disabled={!commandEnabled("clip.reverseClip")}
            >
              倒放
            </button>
          </div>
        </>
      )}

      {tab === "color" && (
        <>
          {COLOR_FIELDS.map((field) => (
            <RangeRow
              key={field.key}
              label={field.label}
              value={adjustmentValue(field.key)}
              min={field.min}
              max={field.max}
              onChange={(v) => commitAdjustment(field.key, v)}
            />
          ))}
          <button
            type="button"
            className="bcut-property-action"
            onClick={() => commit({ adjustments: undefined })}
          >
            重置调色
          </button>
        </>
      )}

      {tab === "info" && (
        <div className="bcut-property-info">
          <div>
            <span>名称</span>
            <b>{clip.name || asset?.name || "未命名片段"}</b>
          </div>
          <div>
            <span>类型</span>
            <b>{asset?.type ? KIND_LABELS[asset.type] ?? asset.type : KIND_LABELS[clip.kind ?? ""] ?? "片段"}</b>
          </div>
          <div>
            <span>轨道</span>
            <b>{track ? `${track.name}（${track.type}）` : clip.trackId}</b>
          </div>
          <div>
            <span>时长</span>
            <b>{clip.duration.toFixed(2)}s</b>
          </div>
          <div>
            <span>入点 / 出点</span>
            <b>
              {clip.trimIn.toFixed(2)} / {clip.trimOut.toFixed(2)}
            </b>
          </div>
          <div>
            <span>源尺寸</span>
            <b>
              {asset?.width || project?.canvasWidth || 1920} ×{" "}
              {asset?.height || project?.canvasHeight || 1080}
            </b>
          </div>
          <div>
            <span>源文件</span>
            <b className="bcut-property-path">
              {asset?.path || clip.mediaId}
            </b>
          </div>
        </div>
      )}
    </div>
  );
};
