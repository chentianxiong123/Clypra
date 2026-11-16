import React from "react";
import { Ruler } from "lucide-react";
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
];

export const BcutEmptyTimeline: React.FC = () => (
  <div className="bcut-empty-timeline">
    <BcutTimelineToolbar />
    <div className="bcut-empty-stage">
      <div className="bcut-empty-ruler">
        <div className="bcut-ruler-labels">
          {RULER_LABELS.map((label) => (
            <span key={label}>{label}</span>
          ))}
        </div>
      </div>
      <div className="bcut-empty-gap" aria-hidden="true" />
      <div className="bcut-empty-row">
        <div className="bcut-empty-track-controls">
          <BcutTrackControlContent />
        </div>
        <div className="bcut-empty-track-lane">
          <span className="bcut-empty-lane-hint">拖拽素材到这里</span>
        </div>
      </div>
      <div className="bcut-empty-spacer" aria-hidden="true" />
      <div className="bcut-empty-footer">
        <span>00:00:00:00</span>
        <span>
          <Ruler size={11} />
          1920 × 1080 · 30fps
        </span>
      </div>
      <EmptyTimelineDropZone />
    </div>
  </div>
);
