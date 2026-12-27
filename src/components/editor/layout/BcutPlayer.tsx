import { useEffect, useState } from "react";
import {
  Maximize,
  Minimize,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Scan,
} from "lucide-react";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { getViewportController } from "@/core/interactions";
import { formatTimecode } from "@/lib/utils/timeFormatting";
import type { AspectRatio } from "@/types";
import { PreviewPanel } from "../preview/PreviewPanel";
import { PreviewZoomControl } from "../preview/PreviewZoomControl";
import {
  type ConnectedProgramTransportProps,
  useAuthoritativeProgramTransportClock,
} from "../preview/NativeProgramPreview";

const ratios: AspectRatio[] = [
  "original",
  "16:9",
  "9:16",
  "1:1",
  "4:5",
  "21:9",
  "4:3",
];

function BcutTransport({
  disabled,
  frameRate,
  duration,
  onStepBack,
  onStepForward,
  onPlayPause,
  previewAspectPreset,
  selectAspectPreset,
}: ConnectedProgramTransportProps) {
  const clock = useAuthoritativeProgramTransportClock();
  const playing = clock.state === "playing";
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const exit = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [expanded]);
  const time = disabled ? 0 : clock.time;
  const end = disabled ? 0 : duration || clock.duration;
  const code = (seconds: number) =>
    formatTimecode(seconds, frameRate).padStart(11, "00:");
  const toggle = expanded ? "退出全屏预览" : "全屏预览";
  return (
    <div
      className="bcut-preview-controls"
      data-expanded={expanded}
      role="group"
      aria-label="播放控制"
    >
      <div className="bcut-timecode">
        <span>{code(time)}</span>
        <span>{code(end)}</span>
      </div>
      <div className="bcut-transport">
        <button
          type="button"
          title="上一帧"
          aria-label="上一帧"
          disabled={disabled}
          onClick={() => onStepBack(time)}
        >
          <SkipBack size={13} fill="currentColor" />
        </button>
        <button
          type="button"
          title={playing ? "暂停" : "播放"}
          aria-label={playing ? "暂停" : "播放"}
          disabled={disabled}
          onClick={onPlayPause}
        >
          {playing ? (
            <Pause size={13} fill="currentColor" />
          ) : (
            <Play size={13} fill="currentColor" />
          )}
        </button>
        <button
          type="button"
          title="下一帧"
          aria-label="下一帧"
          disabled={disabled}
          onClick={() => onStepForward(time)}
        >
          <SkipForward size={13} fill="currentColor" />
        </button>
      </div>
      <div className="bcut-preview-actions">
        <button
          className="bcut-fit"
          type="button"
          title="适配画布"
          aria-label="适配画布"
          onClick={() => getViewportController().reset()}
        >
          <Scan size={14} />
        </button>
        <select
          aria-label="画布比例"
          title="画布比例"
          value={previewAspectPreset}
          onChange={(e) => selectAspectPreset(e.target.value as AspectRatio)}
        >
          {ratios.map((ratio) => (
            <option key={ratio} value={ratio}>
              {ratio === "original" ? "原始" : ratio}
            </option>
          ))}
        </select>
        <PreviewZoomControl />
        <button
          type="button"
          title={toggle}
          aria-label={toggle}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize size={14} /> : <Maximize size={14} />}
        </button>
      </div>
    </div>
  );
}

export function BcutPlayer() {
  return (
    <section className="bcut-center" aria-label="播放器">
      <ErrorBoundary name="Bcut Preview">
        <PreviewPanel transport={BcutTransport} viewportPadding={0} />
      </ErrorBoundary>
    </section>
  );
}
