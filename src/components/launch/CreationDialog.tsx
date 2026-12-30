import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useSettingsStore } from "@/store/settingsStore";
import { useProjectStore } from "@/store/projectStore";
import { useUIStore } from "@/store/uiStore";
import { buildStoryline } from "./storyline";
import { cloneVoice, draftScript } from "./localCreation";
import type { StorylineDraft } from "@/store/storylineStore";

export type CreationTool = "故事线" | "AI 助手" | "音色克隆";
const field = "mt-1 w-full rounded border border-white/15 bg-black/20 px-3 py-2 text-sm focus:border-white/50";

export function CreationDialog({ tool, onClose, draft, onSaveDraft }: {
  tool: CreationTool; onClose: () => void; draft?: StorylineDraft;
  onSaveDraft?: (draft: StorylineDraft) => void;
}) {
  const voice = tool === "音色克隆";
  const assistant = tool === "AI 助手";
  const [port, setPort] = useState(voice ? "8080" : "11434");
  const [model, setModel] = useState("");
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File>();
  const [authorized, setAuthorized] = useState(false);
  const [audio, setAudio] = useState("");
  const [name, setName] = useState(draft?.name ?? "");
  const [script, setScript] = useState(draft?.script ?? "");
  const [seconds, setSeconds] = useState(draft?.seconds ?? 3);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  const lines = script.split("\n").map(line => line.trim()).filter(Boolean);
  const oversized = lines.length > 200 || lines.some(line => Array.from(line).length > 70);
  const service = voice ? "Fish Speech" : "Ollama";
  const saveDraft = () => {
    if (draft && onSaveDraft) onSaveDraft({ ...draft, name: name.trim() || draft.name, script, seconds, updatedAt: Date.now() });
  };

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);

  async function generate() {
    if (busy) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 120000);
    setBusy(true);
    setError("");
    try {
      if (voice) {
        if (!file || !authorized) return;
        const result = await cloneVoice(Number(port), file, input.trim(), script.trim(), controller.signal);
        if (!controller.signal.aborted) setAudio(URL.createObjectURL(result));
      } else {
        setScript(await draftScript(Number(port), model.trim(), input.trim(), controller.signal));
      }
    } catch (err) {
      setError(controller.signal.aborted ? "已取消生成或请求超时" :
        err instanceof TypeError ? "无法连接本机 " + service + "，请检查服务、端口和跨域设置。" :
        err instanceof Error ? err.message : "生成失败");
    } finally {
      clearTimeout(timer);
      request.current = null;
      setBusy(false);
    }
  }

  async function create() {
    if (busy || !lines.length || oversized) return;
    setBusy(true);
    try {
      const timeline = buildStoryline(lines, seconds);
      saveDraft();
      useUIStore.getState().exitSourceMode();
      await useProjectStore.getState().createProject(
        name.trim() || lines[0], "16:9", useSettingsStore.getState().defaultFrameRate, timeline,
      );
      onClose();
    } catch {
      setError("故事线创建失败");
      setBusy(false);
    }
  }

  return (
    <Modal isOpen title={tool} onClose={onClose}>
      <div className="max-h-[76vh] space-y-4 overflow-y-auto p-5 text-sm text-text-primary">
        {draft && <label className="block">故事线名称
          <input className={field} value={name} maxLength={100} disabled={busy} onChange={e => setName(e.target.value)} />
        </label>}
        {(assistant || voice) && <fieldset disabled={busy} className="space-y-3">
          <div className="flex gap-3">
            <label className="flex-1">本机 {service} 端口
              <input className={field} type="number" min={1} max={65535} value={port} onChange={e => setPort(e.target.value)} />
            </label>
            {assistant && <label className="flex-1">模型名称
              <input className={field} value={model} onChange={e => setModel(e.target.value)} />
            </label>}
          </div>
          {voice && <>
            <label className="block">参考音频（最多 10 MB）
              <input className={field} type="file" accept="audio/*" onChange={e => {
                setFile(e.target.files?.[0]); setAuthorized(false); setAudio("");
              }} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={authorized} onChange={e => setAuthorized(e.target.checked)} />
              这是我本人或已获授权的音色
            </label>
          </>}
          <label className="block">{voice ? "参考音频原文" : "创作需求"}
            <textarea className={field} rows={2} value={input} onChange={e => setInput(e.target.value)} />
          </label>
        </fieldset>}
        <label className="block">
          {voice ? "配音文案" : "分镜文案（每行一个镜头）"}
          <textarea className={field} rows={voice ? 3 : 5} value={script} disabled={busy} onChange={e => setScript(e.target.value)} />
        </label>
        {!voice && <label className="flex items-center justify-between gap-3">单镜时长
          <input type="range" min={1} max={15} value={seconds} onChange={e => setSeconds(Number(e.target.value))} />
          {seconds} 秒 · 共 {lines.length} 镜 / {lines.length * seconds} 秒
        </label>}
        {audio && <div className="flex items-center gap-3">
          <audio controls src={audio} className="min-w-0 flex-1" />
          <a download="配音.wav" href={audio}>下载配音</a>
        </div>}
        {!voice && oversized && <p role="alert">最多 200 镜，每镜不超过 70 字，请拆分文案。</p>}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-end gap-3">
          {draft && <Button variant="secondary" disabled={busy || oversized} onClick={() => {
            try { saveDraft(); onClose(); } catch { setError("故事线保存失败，请检查本地存储空间"); }
          }}>保存故事线</Button>}
          {busy && request.current && <Button variant="secondary" onClick={() => request.current?.abort()}>取消生成</Button>}
          {(voice || assistant) && <Button variant={voice ? "default" : "secondary"} onClick={generate}
            disabled={busy || !input.trim() || (voice ? !file || !authorized || !script.trim() : !model.trim())}>
            {busy ? "处理中…" : voice ? "生成配音" : "生成分镜"}
          </Button>}
          {!voice && <Button disabled={busy || !lines.length || oversized} onClick={create}>创建故事线</Button>}
        </div>
      </div>
    </Modal>
  );
}
