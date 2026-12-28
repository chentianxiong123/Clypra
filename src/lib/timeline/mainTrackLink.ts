import type { Clip, Track, Gap } from "@/types";

export interface MainTrackOptions { magnet: boolean; linked: boolean }

// A secondary clip follows the main clip under its start, never a deleted anchor.
// Reject the whole secondary row if a move would overlap another clip or a protected gap.
export function followMainTrack(before: Clip[], after: Clip[], tracks: Track[], gaps: Gap[], mainId: string) {
  const current = new Map(after.map(c => [c.id, c]));
  const original = new Map(before.map(c => [c.id, c]));
  const anchors = before.filter(c => c.trackId === mainId);
  const moves = new Map<string, number>();
  for (const track of tracks) {
    if (track.locked || track.id === mainId) continue;
    const row = after.filter(c => c.trackId === track.id);
    const barriers = gaps.filter(g => g.trackId === track.id && g.protected);
    const proposed = row.map(c => {
      // A manually relocated clip is a collision barrier, not a follower.
      const previous = original.get(c.id);
      if (previous?.trackId !== c.trackId || previous.startTime !== c.startTime) return c;
      const anchor = anchors.find(a => c.startTime >= a.startTime && c.startTime < a.startTime + a.duration);
      const next = anchor && current.get(anchor.id);
      if (!anchor || next?.trackId !== mainId) return c;
      return { ...c, startTime: next.startTime + (c.startTime - anchor.startTime) };
    }).sort((a, b) => a.startTime - b.startTime);
    if (proposed.some((c, i) => (i > 0 && proposed[i-1].startTime + proposed[i-1].duration > c.startTime + 0.0005) ||
      barriers.some(g => c.startTime < g.startTime + g.duration && c.startTime + c.duration > g.startTime))) continue;
    for (const c of proposed) {
      if (Math.abs(c.startTime - current.get(c.id)!.startTime) > 0.0005) moves.set(c.id, c.startTime);
    }
  }
  return moves;
}
