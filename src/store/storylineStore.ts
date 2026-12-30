import { create } from "zustand";
import { persist } from "zustand/middleware";
import { generateId } from "@/lib/utils/id";

export interface StorylineShot {
  id: string;
  sceneId: string;
  description: string;
  note: string;
  media?: { path: string; name: string; size: number };
}

export interface StorylineDraft {
  id: string;
  name: string;
  script: string;
  seconds: number;
  updatedAt: number;
  shots?: StorylineShot[];
  scenes?: { id: string; name: string }[];
  assets?: { path: string; name: string; size: number }[];
}

interface StorylineState {
  drafts: StorylineDraft[];
  save: (draft: StorylineDraft) => void;
  remove: (id: string) => void;
}

export const newStorylineDraft = (): StorylineDraft => ({
  id: generateId("storyline"),
  name: new Date()
    .toISOString()
    .replace(/[-:TZ.]/g, "")
    .slice(0, 14),
  script: "",
  seconds: 5,
  updatedAt: Date.now(),
});

export const useStorylineStore = create<StorylineState>()(
  persist(
    (set) => ({
      drafts: [],
      save: (draft) =>
        set((state) => ({
          drafts: [
            draft,
            ...state.drafts.filter((item) => item.id !== draft.id),
          ],
        })),
      remove: (id) =>
        set((state) => ({
          drafts: state.drafts.filter((item) => item.id !== id),
        })),
    }),
    { name: "bcut-storylines" },
  ),
);
