import type { Clip } from "@/types";
import type { Gap } from "@/types/gap";
import type { Command } from "../Command";
import { generateCommandId } from "../Command";
import { followMainTrack, type MainTrackOptions } from "@/lib/timeline/mainTrackLink";
import { resolvePrimaryVideoTrackId } from "@/lib/timeline/trackTypeConfig";
import { syncGapsForTracks, type TimelineDragState } from "./TimelineDragCommand";

// Derive positions from the gesture snapshot so an existing ripple preview
// isn't applied a second time when the pointer is released.
export function finishMainTrackEdit(
  before: Clip[], state: TimelineDragState, edited: Clip, tools?: MainTrackOptions,
) {
  const mainId = resolvePrimaryVideoTrackId(state.tracks, state.mainVideoTrackId);
  const original = before.find(c => c.id === edited.id);
  if (!tools || edited.trackId !== mainId || !original) return state;

  let clips = state.clips;
  const affected = new Set<string>();
  const end = original.startTime + original.duration;
  const delta = edited.startTime + edited.duration - end;
  if (tools.magnet && Math.abs(delta) > 0.0005) {
    const starts = new Map(before.filter(c => c.trackId === mainId && c.id !== edited.id &&
      c.startTime >= end - 0.0005).map(c => [c.id, c.startTime + delta]));
    const blocked = state.gaps.some(g => g.trackId === mainId && g.protected && g.startTime + g.duration > end);
    if (starts.size && !blocked) {
      clips = clips.map(c => starts.has(c.id) ? { ...c, startTime: starts.get(c.id)! } : c);
      affected.add(mainId);
    }
  }
  if (tools.linked) {
    const moves = followMainTrack(before, clips, state.tracks, state.gaps, mainId);
    if (moves.size) clips = clips.map(c => {
      const startTime = moves.get(c.id);
      if (startTime === undefined) return c;
      affected.add(c.trackId);
      return { ...c, startTime };
    });
  }
  if (!affected.size) return state;
  return { clips, gaps: syncGapsForTracks(state, clips, state.tracks, affected) };
}

interface TimelineState {
  clips: Clip[];
  gaps: Gap[];
  epoch: number;
}

function cloneClipSnapshot(clip: Clip): Clip {
  if (typeof structuredClone === "function") return structuredClone(clip);
  return JSON.parse(JSON.stringify(clip)) as Clip;
}

function cloneClips(clips: Clip[]): Clip[] {
  return clips.map(cloneClipSnapshot);
}

function cloneGaps(gaps: Gap[]): Gap[] {
  return gaps.map((gap) => ({
    ...gap,
    metadata: gap.metadata ? { ...gap.metadata } : gap.metadata,
  }));
}

/** Atomic history entry for a completed standard or ripple trim gesture. */
export class TimelineTrimCommand implements Command {
  readonly id = generateCommandId();
  readonly timestamp = Date.now();
  readonly undoable = true;

  private readonly beforeClips: Clip[];
  private readonly afterClips: Clip[];
  private readonly beforeGaps: Gap[];
  private readonly afterGaps: Gap[];

  constructor(
    beforeClips: Clip[],
    afterClips: Clip[],
    beforeGaps: Gap[],
    afterGaps: Gap[],
    readonly label = "Trim Clip",
  ) {
    this.beforeClips = cloneClips(beforeClips);
    this.afterClips = cloneClips(afterClips);
    this.beforeGaps = cloneGaps(beforeGaps);
    this.afterGaps = cloneGaps(afterGaps);
  }

  apply(state: TimelineState): TimelineState {
    return {
      ...state,
      clips: cloneClips(this.afterClips),
      gaps: cloneGaps(this.afterGaps),
      epoch: state.epoch + 1,
    };
  }

  invert(): TimelineTrimCommand {
    return new TimelineTrimCommand(
      this.afterClips,
      this.beforeClips,
      this.afterGaps,
      this.beforeGaps,
      this.label,
    );
  }

  toJSON(): Record<string, unknown> {
    return {
      type: "TimelineTrim",
      label: this.label,
      beforeClips: this.beforeClips,
      afterClips: this.afterClips,
      beforeGaps: this.beforeGaps,
      afterGaps: this.afterGaps,
    };
  }

  static fromJSON(data: Record<string, any>): TimelineTrimCommand {
    return new TimelineTrimCommand(
      data.beforeClips ?? [],
      data.afterClips ?? [],
      data.beforeGaps ?? [],
      data.afterGaps ?? [],
      data.label,
    );
  }
}
