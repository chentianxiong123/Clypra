import { afterEach, describe, expect, it, vi } from "vitest";
import { draftScript, cloneVoice } from "../localCreation";
import { buildStoryline } from "../storyline";

afterEach(() => vi.unstubAllGlobals());

describe("首页创作工具", () => {
  it("在同一条文字轨上按顺序创建片段并写入总时长", () => {
    const story = buildStoryline(["开场", "转场", "收尾"], 3);
    expect(story.duration).toBe(9);
    expect(story.clips.map(c => c.startTime)).toEqual([0, 3, 6]);
    expect(story.clips.every(c => c.trackId === story.tracks[0].id && c.duration === 3)).toBe(true);
  });

  it("助手仅请求本机且拒绝重定向和空文案", async () => {
    const post = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ response: " " }) });
    vi.stubGlobal("fetch", post);
    await expect(draftScript(11434, "test", "主题", new AbortController().signal)).rejects.toThrow("未生成文案");
    expect(post).toHaveBeenCalledWith("http://127.0.0.1:11434/api/generate",
      expect.objectContaining({ redirect: "error", credentials: "omit" }));
  });

  it("拒绝将错误页面作为配音下载", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(["error".repeat(20)]) }));
    const sample = new File([new Uint8Array(500)], "sample.wav");
    await expect(cloneVoice(8080, sample, "原文", "配音", new AbortController().signal)).rejects.toThrow("WAV");
  });
});
