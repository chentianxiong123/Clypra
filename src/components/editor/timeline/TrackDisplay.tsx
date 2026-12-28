import { createContext, useContext, useState, type ReactNode } from "react";

import { useTimelineStore } from "@/store/timelineStore";
import { resolvePrimaryVideoTrackId } from "@/lib/timeline/trackTypeConfig";

type Display = { height?: number; waveformPercent?: number };
type TrackDisplays = Record<string, Display>;

const TrackDisplayContext = createContext<{
  rows: TrackDisplays;
  update: (id: string, patch: Display) => void;
}>({ rows: {}, update: () => {} });

// Keep view preferences across empty/occupied timeline switches, out of project history.
export function TrackDisplayProvider({ children }: { children: ReactNode }) {
  const mainId = useTimelineStore((s) => resolvePrimaryVideoTrackId(s.tracks, s.mainVideoTrackId));
  const [preferences, setRows] = useState<TrackDisplays>({});
  const rows = mainId && preferences.placeholder
    ? { ...preferences, [mainId]: preferences.placeholder }
    : preferences;
  const update = (id: string, patch: Display) => {
    const key = id === mainId ? "placeholder" : id;
    setRows((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  };
  return (
    <TrackDisplayContext.Provider value={{ rows, update }}>
      {children}
    </TrackDisplayContext.Provider>
  );
}

export const useTrackDisplay = () => useContext(TrackDisplayContext);
