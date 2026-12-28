async function post(port: number, path: string, body: unknown, signal: AbortSignal) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("端口无效");
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: "POST", signal, redirect: "error", credentials: "omit",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`本机服务返回 ${response.status}，请检查模型和端口。`);
  return response;
}

export async function draftScript(port: number, model: string, prompt: string, signal: AbortSignal) {
  const response = await post(port, "/api/generate", {
    model, prompt, stream: false,
    system: "你是短视频编剧。按需求创作中文分镜文案，每行一个镜头，单行不超过30字。只输出文案，不加序号、解释和格式标记。",
  }, signal);
  const data = await response.json();
  if (typeof data.response !== "string" || !data.response.trim()) throw new Error("未生成文案");
  return data.response.trim();
}

export async function cloneVoice(port: number, file: File, transcript: string, text: string, signal: AbortSignal) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new Error("请选择 10 MB 以内的非空参考音频");
  const audio = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error("参考音频读取失败"));
    reader.readAsDataURL(file);
  });
  const response = await post(port, "/v1/tts", {
    text, format: "wav", streaming: false, references: [{ audio, text: transcript }],
  }, signal);
  const blob = await response.blob();
  const header = await blob.slice(0, 12).text();
  if (blob.size <= 44 || !header.startsWith("RIFF") || !header.endsWith("WAVE")) {
    throw new Error("本机服务未返回有效的 WAV 音频");
  }
  return blob.slice(0, blob.size, "audio/wav");
}
