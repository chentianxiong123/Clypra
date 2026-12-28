import React from "react";
import { useTrackDisplay } from "../timeline/TrackDisplay";
import { Film } from "lucide-react";
import { useTimelineStore } from "@/store/timelineStore";
import { useTimelineTauriDrop } from "@/hooks/timeline/useTimelineTauriDrop";
import { EmptyTimelineDropZone } from "../timeline/EmptyTimelineDropZone";
import {
  BcutTimelineToolbar,
  BcutTrackControlContent,
} from "./BcutTimelineToolbar";

const RULER_LABELS = [
  "00:00",
  "00:20",
  "00:40",
  "01:00",
  "01:20",
  "01:40",
  "02:00",
  "02:20",
  "02:40",
  "03:00",
  "03:20",
];

export const BcutEmptyTimeline: React.FC<
  React.ComponentProps<typeof BcutTimelineToolbar>
> = (props) => {
  const { rows } = useTrackDisplay();
  const tracks = useTimelineStore((s) => s.tracks);
  const stage = React.useRef<HTMLDivElement>(null);
  useTimelineTauriDrop(stage);
  return (
    <div className="bcut-empty-timeline">
      <BcutTimelineToolbar {...props} />
      <div className="bcut-empty-stage" ref={stage}>
        <div className="bcut-empty-ruler">
          <div className="bcut-ruler-labels">
            {RULER_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </div>
        <div className="bcut-empty-gap" aria-hidden="true" />
        {(tracks.length ? tracks : [undefined]).map((track, index) => (
          <div className="bcut-empty-row" key={track?.id ?? "placeholder"} style={{ flexBasis: rows[track?.id ?? "placeholder"]?.height }}>
            <div className="bcut-empty-track-controls">
              <BcutTrackControlContent track={track && { ...track, height: 58 }} />
            </div>
            <div className="bcut-empty-track-lane">
              {index === 0 && (
                <span className="bcut-empty-lane-hint">
                  <Film size={20} />
                  拖拽素材到这里，开始你的创作吧
                </span>
              )}
            </div>
          </div>
        ))}
        <div className="bcut-empty-spacer" aria-hidden="true" />
        <EmptyTimelineDropZone />
      </div>
    </div>
  );
};
