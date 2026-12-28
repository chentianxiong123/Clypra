import { useEffect, createContext, useContext, useState, type ReactNode } from "react";

import { useTimelineStore } from "@/store/timelineStore";
import { resolvePrimaryVideoTrackId } from "@/lib/timeline/trackTypeConfig";

type Display = { height?: number; waveformPercent?: number };
type TrackDisplays = Record<string, Display>;

const defaults = { split: false, preview: false, magnet: true, linked: false };
export type TimelineTools = typeof defaults;

const TrackDisplayContext = createContext<{
  rows: TrackDisplays;
  tools?: TimelineTools;
  toggle: (key: keyof TimelineTools) => void;
  update: (id: string, patch: Display) => void;
}>({ rows: {}, toggle: () => {}, update: () => {} });

// Keep view preferences across empty/occupied timeline switches, out of project history.
export function TrackDisplayProvider({ children }: { children: ReactNode }) {
  const mainId = useTimelineStore((s) => resolvePrimaryVideoTrackId(s.tracks, s.mainVideoTrackId));
  const [preferences, setRows] = useState<TrackDisplays>({});
  const [tools, setTools] = useState(defaults);
  useEffect(() => {
    if (!tools.split) return;
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTools(current => ({ ...current, split: false }));
    };
    window.addEventListener("keydown", exit, true);
    return () => window.removeEventListener("keydown", exit, true);
  }, [tools.split]);
  const toggle = (key: keyof TimelineTools) =>
    setTools(current => ({ ...current, [key]: !current[key] }));
  const rows = mainId && preferences.placeholder
    ? { ...preferences, [mainId]: preferences.placeholder }
    : preferences;
  const update = (id: string, patch: Display) => {
    const key = id === mainId ? "placeholder" : id;
    setRows((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  };
  return (
    <TrackDisplayContext.Provider value={{ rows, update, tools, toggle }}>
      {children}
    </TrackDisplayContext.Provider>
  );
}

export const useTrackDisplay = () => useContext(TrackDisplayContext);
