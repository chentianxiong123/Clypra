import { createTextClip } from "@/lib/text/textClip";
import { TRACK_TYPE_CONFIG } from "@/lib/timeline/trackTypeConfig";
import { generateId } from "@/lib/utils/id";
import type { Track } from "@/types";

export function buildStoryline(lines: string[], seconds: number) {
  const track: Track = {
    id: generateId("track"), type: "text", name: "故事线",
    muted: false, locked: false, visible: true, height: TRACK_TYPE_CONFIG.text.height,
  };
  const canvasWidth = 1920;
  const canvasHeight = 1080;
  const clips = lines.map((text, index) => createTextClip({
    trackId: track.id, startTime: index * seconds, duration: seconds,
    text, canvasWidth, canvasHeight, textRole: "title",
    fontSize: Math.max(24, Math.min(84, Math.floor(1680 / Array.from(text).length))),
  }));
  return { tracks: [track], clips, canvasWidth, canvasHeight, duration: lines.length * seconds };
}
