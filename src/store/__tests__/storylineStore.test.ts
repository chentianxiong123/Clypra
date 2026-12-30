import { beforeEach, describe, expect, it } from "vitest";
import { newStorylineDraft, useStorylineStore } from "../storylineStore";

describe("storyline drafts", () => {
  beforeEach(() => {
    localStorage.clear();
    useStorylineStore.setState({ drafts: [] });
  });

  it("restores saved script and timing after rehydration", async () => {
    const draft = { ...newStorylineDraft(), name: "开场", script: "镜头一\n镜头二", seconds: 5 };
    useStorylineStore.getState().save(draft);
    const stored = localStorage.getItem("bcut-storylines");
    useStorylineStore.setState({ drafts: [] });
    localStorage.setItem("bcut-storylines", stored!);
    await useStorylineStore.persist.rehydrate();
    expect(useStorylineStore.getState().drafts).toEqual([draft]);
  });

  it("updates one draft without duplication and preserves others when deleting", () => {
    const first = newStorylineDraft();
    const second = newStorylineDraft();
    useStorylineStore.getState().save(first);
    useStorylineStore.getState().save(second);
    const edited = { ...first, name: "已修改", script: "新的分镜" };
    useStorylineStore.getState().save(edited);
    expect(useStorylineStore.getState().drafts).toEqual([edited, second]);
    useStorylineStore.getState().remove(first.id);
    expect(useStorylineStore.getState().drafts).toEqual([second]);
    expect(JSON.parse(localStorage.getItem("bcut-storylines")!).state.drafts).toEqual([second]);
  });
});
