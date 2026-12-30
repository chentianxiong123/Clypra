import { useEffect, useRef, useState } from "react";
import {
  MoreHorizontal,
  Plus,
  Video,
  Upload,
  Image as ImageIcon,
  Undo2,
  Redo2,
  LayoutList,
  Scissors,
  Eye,
  X,
} from "lucide-react";
import {
  newStorylineDraft,
  useStorylineStore,
  type StorylineDraft,
  type StorylineShot,
} from "@/store/storylineStore";
import { platform } from "@/core/platform";
import type { SelectedFile } from "@/core/platform";
import { generateId } from "@/lib/utils/id";
import { useProjectStore } from "@/store/projectStore";
import { useSettingsStore } from "@/store/settingsStore";
import { buildStoryline } from "./storyline";
import { createClipFromAsset } from "@/lib/timeline/timelineClip";
import { TRACK_TYPE_CONFIG } from "@/lib/timeline/trackTypeConfig";
import type { Clip, MediaAsset, Track } from "@/types";
import "./storyline-dialog.css";

const STORYLINE_MEME_ASSETS: SelectedFile[] = [
  { name: "OH 震惊", path: "/bcut-assets/meme-oh.jpg", size: 0 },
  { name: "绿幕人物", path: "/bcut-assets/meme-green-screen.jpg", size: 0 },
  { name: "陷入沉思", path: "/bcut-assets/meme-thinking.jpg", size: 0 },
  { name: "海绵宝宝 开心", path: "/bcut-assets/meme-spongebob.jpg", size: 0 },
  { name: "舞台 Live", path: "/bcut-assets/meme-stage.jpg", size: 0 },
  { name: "你现在开心了吧", path: "/bcut-assets/meme-happy-now.jpg", size: 0 },
];

const isImageFile = (file: Pick<SelectedFile, "name" | "path">) =>
  /\.(png|jpe?g|webp)$/i.test(file.name) || /\.(png|jpe?g|webp)$/i.test(file.path);

const STORYLINE_LIBRARY_ASSETS: SelectedFile[] = [
  { name: "黑场（黑色背景）", path: "/bcut-assets/black.png", size: 0 },
  { name: "白场（白色背景）", path: "/bcut-assets/white.png", size: 0 },
  { name: "无信号", path: "/bcut-assets/color-bars.png", size: 0 },
];

async function prepareAsset(file: SelectedFile): Promise<SelectedFile> {
  if (!file.path.startsWith("/bcut-assets/")) return file;
  const response = await fetch(file.path);
  if (!response.ok) throw new Error(`无法载入素材：${file.name}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const filename = file.path.split("/").pop()!;
  return {
    ...file,
    path: platform.isTauri()
      ? await platform.saveRecording(`storyline-${filename}`, bytes)
      : new URL(file.path, window.location.href).href,
    size: bytes.byteLength,
  };
}

type EditorSnapshot = {
  name: string;
  scenes: { id: string; name: string }[];
  shots: StorylineShot[];
  assets: SelectedFile[];
};

function StorylineEditor({
  draft,
  onClose,
  onSave,
  onEdit,
}: {
  draft: StorylineDraft;
  onClose: () => void;
  onSave: (draft: StorylineDraft) => void;
  onEdit: () => void;
}) {
  const initialShots = draft.script
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const [scenes, setScenes] = useState(
    draft.scenes ?? [{ id: "initial", name: "未命名" }],
  );
  const [shots, setShots] = useState<StorylineShot[]>(
    draft.shots ??
      (initialShots.length ? initialShots : ["", ""]).map((description) => ({
        id: generateId("shot"),
        sceneId: "initial",
        description,
        note: "",
      })),
  );
  const [assets, setAssets] = useState<SelectedFile[]>(
    draft.assets ?? draft.shots?.flatMap((shot) => (shot.media ? [shot.media] : [])) ?? [],
  );
  const [activeShot, setActiveShot] = useState(0);
  const [name, setName] = useState(draft.name);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("全部");
  const [assetTab, setAssetTab] = useState<"local" | "library" | "meme">("local");
  const [viewMode, setViewMode] = useState<"standard" | "compact">("standard");
  const [previewShot, setPreviewShot] = useState<StorylineShot | null>(null);
  const projectAssets = useProjectStore((state) => state.mediaAssets);
  const history = useRef<{ past: EditorSnapshot[]; future: EditorSnapshot[] }>({
    past: [],
    future: [],
  });
  const capture = (): EditorSnapshot => ({
    name,
    scenes: scenes.map((scene) => ({ ...scene })),
    shots: shots.map((shot) => ({ ...shot, media: shot.media ? { ...shot.media } : undefined })),
    assets: assets.map((asset) => ({ ...asset })),
  });
  const restore = (state: EditorSnapshot) => {
    setName(state.name);
    setScenes(state.scenes);
    setShots(state.shots);
    setAssets(state.assets);
    setActiveShot((index) => Math.max(0, Math.min(index, state.shots.length - 1)));
  };
  const remember = () => {
    history.current.past.push(capture());
    if (history.current.past.length > 100) history.current.past.shift();
    history.current.future = [];
  };
  const undo = () => {
    const previous = history.current.past.pop();
    if (!previous) return;
    history.current.future.push(capture());
    restore(previous);
  };
  const redo = () => {
    const next = history.current.future.pop();
    if (!next) return;
    history.current.past.push(capture());
    restore(next);
  };
  const snapshot = {
    ...draft,
    name: name.trim() || draft.name,
    scenes,
    shots,
    assets,
    script: shots.map((shot) => shot.description).join("\n"),
  };
  const latest = useRef(snapshot);
  latest.current = snapshot;
  useEffect(
    () => () => onSave({ ...latest.current, updatedAt: Date.now() }),
    [onSave],
  );

  const importAssets = async (shotIndex?: number) => {
    const selected = await platform.openFileDialog({
      multiple: true,
      filters: [
        {
          name: "视频和图片",
          extensions: [
            "mp4",
            "mov",
            "webm",
            "m4v",
            "jpg",
            "jpeg",
            "png",
            "webp",
          ],
        },
      ],
    });
    if (!selected?.length) return;
    remember();
    setAssets((current) => [...current, ...selected]);
    if (shotIndex !== undefined) {
      setActiveShot(shotIndex);
      setShots((current) =>
        current.map((shot, index) =>
          index === shotIndex ? { ...shot, media: selected[0] } : shot,
        ),
      );
    }
  };

  const addShot = (sceneId: string) => {
    remember();
    setShots((current) => [
      ...current,
      { id: generateId("shot"), sceneId, description: "", note: "" },
    ]);
    setActiveShot(shots.length);
  };

  const save = () => {
    onSave({ ...snapshot, updatedAt: Date.now() });
  };
  const selectAsset = async (asset: SelectedFile) => {
    const targetId = shots[activeShot]?.id;
    if (!targetId || busy) return;
    setError("");
    setBusy(true);
    try {
    const selected = await prepareAsset(asset);
    remember();
    setAssets((current) =>
      current.some((item) => item.path === selected.path) ? current : [...current, selected],
    );
    setShots((current) =>
      current.map((shot) =>
        shot.id === targetId ? { ...shot, media: selected } : shot,
      ),
    );
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法载入素材");
    } finally {
      setBusy(false);
    }
  };
  const shownAssets =
    assetTab === "local"
      ? assets
      : assetTab === "library"
        ? [...STORYLINE_LIBRARY_ASSETS, ...projectAssets
            .filter((asset) => asset.type === "video" || asset.type === "image")
            .map(({ path, name, size }) => ({ path, name, size }))]
        : STORYLINE_MEME_ASSETS;
  const edit = async () => {
    setBusy(true);
    setError("");
    try {
      save();
      const orderedShots = scenes.flatMap((scene) => shots.filter((shot) => shot.sceneId === scene.id));
      const lines = orderedShots.map((shot) => shot.description.trim());
      const timeline = buildStoryline(
        lines.map((line) => line || " "),
        draft.seconds,
      );
      timeline.clips = timeline.clips.filter((_, index) =>
        Boolean(lines[index]),
      );
      const mediaAssets: MediaAsset[] = [];
      const videoTrack: Track = {
        id: generateId("track"), type: "video", name: "主轨道",
        muted: false, locked: false, visible: true, height: TRACK_TYPE_CONFIG.video.height,
      };
      const mediaClips: Clip[] = [];
      for (const [index, shot] of orderedShots.entries()) {
        if (!shot.media) continue;
        const file = await prepareAsset(shot.media);
        let asset = mediaAssets.find((item) => item.path === file.path);
        if (!asset) {
          const image = isImageFile(file);
          const metadata = image ? undefined : await platform.getMediaMetadata(file.path);
          let width = metadata?.width;
          let height = metadata?.height;
          if (image) {
            const bitmap = new Image();
            bitmap.src = platform.convertFileSrc(file.path);
            await bitmap.decode();
            width = bitmap.naturalWidth;
            height = bitmap.naturalHeight;
          }
          asset = { ...file, id: generateId("asset"), type: image ? "image" : "video",
            duration: metadata?.duration || draft.seconds, width, height };
          mediaAssets.push(asset);
        }
        const duration = Math.min(asset.duration, draft.seconds);
        mediaClips.push({
          ...createClipFromAsset({ asset, trackId: videoTrack.id, startTime: index * draft.seconds,
            width: timeline.canvasWidth, height: timeline.canvasHeight, fitMode: "contain" }),
          duration, trimIn: 0, trimOut: duration,
        });
      }
      await useProjectStore
        .getState()
        .createProject(
          name.trim() || draft.name,
          "16:9",
          useSettingsStore.getState().defaultFrameRate,
          { ...timeline, tracks: mediaClips.length ? [videoTrack, ...timeline.tracks] : timeline.tracks,
            clips: [...mediaClips, ...timeline.clips] },
        );
      for (const asset of mediaAssets) {
        useProjectStore.getState().addMediaAsset(asset);
      }
      onEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法进入剪辑");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="bcut-storyline-editor"
      role="dialog"
      aria-label="故事线分镜表"
    >
      <header className="bcut-storyline-editor-bar">
        <div className="bcut-storyline-brand">
          <span className="bcut-storyline-brand-mark">必</span>
          <strong>必剪</strong>
        </div>
        <input
          aria-label="故事线名称"
          value={name}
          onChange={(event) => { remember(); setName(event.target.value); }}
        />
        <div className="bcut-storyline-editor-account" aria-label="账号" />
      </header>
      <div className="bcut-storyline-editor-main">
        <aside className="bcut-storyline-assets">
          <nav className="bcut-storyline-asset-tabs" aria-label="素材来源">
            <button className={assetTab === "local" ? "active" : ""} type="button" onClick={() => setAssetTab("local")}>
              <Upload size={17} />
              本地素材
            </button>
            <button className={assetTab === "library" ? "active" : ""} type="button" onClick={() => setAssetTab("library")}>
              <ImageIcon size={17} />
              素材库
            </button>
            <button className={assetTab === "meme" ? "active" : ""} type="button" onClick={() => setAssetTab("meme")}>
              <Video size={17} />
              B站热梗
            </button>
          </nav>
          <div className="bcut-storyline-asset-filter">
            {["全部", "视频", "图片"].map((item) => (
              <button
                key={item}
                className={filter === item ? "active" : ""}
                type="button"
                onClick={() => setFilter(item)}
              >
                {item}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="bcut-storyline-import"
            onClick={() => importAssets()}
          >
            <Plus size={16} />
            <strong>导入素材</strong>
            <span>视频 图片</span>
          </button>
          <div className="bcut-storyline-asset-list">
            {shownAssets
              .filter(
                  (asset) =>
                  filter === "全部" ||
                  (isImageFile(asset)
                    ? filter === "图片"
                    : filter === "视频"),
              )
              .map((asset, index) => (
                <button
                  type="button"
                  key={`${asset.path}-${index}`}
                  title={asset.name}
                  onClick={() => selectAsset(asset)}
                >
                  <Video size={15} />
                  {asset.name}
                </button>
              ))}
            {!shownAssets.length && (
              <p className="bcut-storyline-asset-empty">
                {assetTab === "library" ? "素材库暂无已导入素材" : "暂无本地素材，请先导入"}
              </p>
            )}
          </div>
        </aside>
        <section className={`bcut-storyline-board ${viewMode}`}>
          <header className="bcut-storyline-board-bar">
            <div className="bcut-storyline-history">
              <button type="button" title="撤销" onClick={undo} disabled={!history.current.past.length}>
                <Undo2 size={16} />
              </button>
              <button type="button" title="重做" onClick={redo} disabled={!history.current.future.length}>
                <Redo2 size={16} />
              </button>
              <button type="button" title={viewMode === "standard" ? "切换紧凑视图" : "切换标准视图"} onClick={() => setViewMode((mode) => mode === "standard" ? "compact" : "standard")}>
                <LayoutList size={16} />
              </button>
            </div>
            <strong>故事线分镜表</strong>
            <div className="bcut-storyline-board-actions">
              <button type="button" onClick={() => setPreviewShot(shots[activeShot] ?? null)} title="预览当前镜头">
                <Eye size={14} />
                预览
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy}
                onClick={edit}
              >
                <Scissors size={14} />
                {busy ? "正在打开…" : "去剪辑"}
              </button>
            </div>
          </header>
          <div className="bcut-storyline-board-scroll">
            {error && <p role="alert">{error}</p>}
            {scenes.map((scene, sceneIndex) => (
              <div className="bcut-storyline-scene" key={scene.id}>
                <div className="bcut-storyline-scene-head">
                  <strong>
                    ▴　场景{sceneIndex + 1}：{scene.name}
                  </strong>
                  <span>
                    镜头：
                    {shots.filter((shot) => shot.sceneId === scene.id).length}
                    个　时长：
                    {(
                      shots.filter((shot) => shot.sceneId === scene.id).length *
                      draft.seconds
                    ).toFixed(1)}
                    s
                  </span>
                </div>
                <div className="bcut-storyline-shot-grid">
                  {shots.map(
                    (shot, index) =>
                      shot.sceneId === scene.id && (
                        <article
                          className={`bcut-storyline-shot ${activeShot === index ? "active" : ""}`}
                          key={shot.id}
                          onClick={() => setActiveShot(index)}
                        >
                          <button
                            type="button"
                            className="bcut-storyline-shot-media"
                            onClick={() => importAssets(index)}
                          >
                            {shot.media ? (
                              isImageFile(shot.media) ? (
                                <img
                                  src={platform.convertFileSrc(shot.media.path)}
                                  alt={shot.media.name}
                                />
                              ) : (
                                <video
                                  src={platform.convertFileSrc(shot.media.path)}
                                  preload="metadata"
                                  muted
                                />
                              )
                            ) : (
                              <>
                                <Upload size={16} />
                                <span>
                                  点击添加或
                                  <br />
                                  拖入视频和图片
                                </span>
                              </>
                            )}
                          </button>
                          <div className="bcut-storyline-shot-number">
                            {index + 1}
                          </div>
                          <input
                            aria-label={`分镜${index + 1}描述`}
                            value={shot.description}
                            placeholder="分镜描述"
                            onChange={(event) => {
                              remember();
                              setShots((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? {
                                        ...item,
                                        description: event.target.value,
                                      }
                                    : item,
                                ),
                              );
                            }}
                          />
                          <input
                            aria-label={`分镜${index + 1}备注`}
                            placeholder="备注"
                            value={shot.note}
                            onChange={(event) => {
                              remember();
                              setShots((current) =>
                                current.map((item, itemIndex) =>
                                  itemIndex === index
                                    ? { ...item, note: event.target.value }
                                    : item,
                                ),
                              );
                            }}
                          />
                        </article>
                      ),
                  )}
                  <button
                    type="button"
                    className="bcut-storyline-add-shot"
                    onClick={() => addShot(scene.id)}
                  >
                    <strong>新增镜头</strong>
                    <span>点击新增或者导入素材</span>
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              className="bcut-storyline-add-scene"
              onClick={() => {
                const id = generateId("scene");
                setScenes((current) => [...current, { id, name: "未命名" }]);
                addShot(id);
              }}
            >
              <strong>新增场景</strong>
              <span>点击或拖入素材，系统将自动生成新场景</span>
            </button>
          </div>
        </section>
      </div>
      {previewShot && (
        <div className="bcut-storyline-preview" role="dialog" aria-label="镜头预览">
          <button type="button" className="bcut-storyline-preview-backdrop" aria-label="关闭预览" onClick={() => setPreviewShot(null)} />
          <div className="bcut-storyline-preview-panel">
            <header><strong>镜头预览</strong><button type="button" onClick={() => setPreviewShot(null)} aria-label="关闭预览"><X size={16} /></button></header>
            {previewShot.media ? (
              isImageFile(previewShot.media) ? (
                <img src={platform.convertFileSrc(previewShot.media.path)} alt={previewShot.media.name} />
              ) : (
                <video src={platform.convertFileSrc(previewShot.media.path)} controls autoPlay muted />
              )
            ) : <p>当前镜头还没有素材</p>}
            <span>{previewShot.description || "未填写分镜描述"}</span>
          </div>
        </div>
      )}
      <button
        type="button"
        className="bcut-storyline-editor-close"
        aria-label="关闭故事线"
        title="关闭故事线"
        onClick={onClose}
      >
        <X size={17} />
      </button>
    </div>
  );
}

export function StorylineDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const drafts = useStorylineStore((s) => s.drafts);
  const save = useStorylineStore((s) => s.save);
  const remove = useStorylineStore((s) => s.remove);
  const [editing, setEditing] = useState<StorylineDraft | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!editing) element?.showModal();
    return () => element?.close();
  }, [editing]);

  if (editing)
    return (
      <StorylineEditor
        draft={editing}
        onSave={save}
        onClose={() => setEditing(null)}
        onEdit={onClose}
      />
    );

  return (
    <dialog
      ref={dialog}
      className="bcut-storyline-dialog"
      aria-label="故事线"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
        else setMenu(null);
      }}
    >
      <header className="bcut-storyline-titlebar">
        <button
          type="button"
          className="bcut-storyline-close"
          aria-label="关闭故事线"
          title="关闭故事线"
          onClick={onClose}
        />
      </header>
      <div className="bcut-storyline-body">
        <button
          type="button"
          className="bcut-storyline-new"
          onClick={() => setEditing(newStorylineDraft())}
        >
          <span>
            <Plus size={12} />
          </span>
          新建故事线
        </button>
        <h2>我的故事线（{drafts.length}）</h2>
        <div className="bcut-storyline-grid">
          {drafts.map((draft) => {
            const shots =
              draft.shots?.length ??
              draft.script.split("\n").filter((line) => line.trim()).length;
            const duration = shots * draft.seconds;
            return (
              <article className="bcut-storyline-card" key={draft.id}>
                <button
                  type="button"
                  className="bcut-storyline-open"
                  aria-label={`打开故事线 ${draft.name}`}
                  onClick={() => setEditing(draft)}
                >
                  <div className="bcut-storyline-thumb">
                    <Video size={24} fill="currentColor" />
                    <span>
                      {String(Math.floor(duration / 60)).padStart(2, "0")}:
                      {String(duration % 60).padStart(2, "0")}
                    </span>
                  </div>
                  <strong title={draft.name}>{draft.name}</strong>
                  <div className="bcut-storyline-meta">
                    <time>
                      {new Date(draft.updatedAt).toLocaleDateString("sv-SE")}
                    </time>
                    <span>分镜数{shots}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="bcut-storyline-more"
                  aria-label={`故事线菜单 ${draft.name}`}
                  title="更多"
                  aria-expanded={menu === draft.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    setMenu(menu === draft.id ? null : draft.id);
                    setConfirmDelete(null);
                  }}
                >
                  <MoreHorizontal size={14} />
                </button>
                {menu === draft.id && (
                  <div
                    className="bcut-storyline-menu"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenu(null);
                        setEditing(draft);
                      }}
                    >
                      编辑故事线
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirmDelete === draft.id) {
                          remove(draft.id);
                          setMenu(null);
                          setConfirmDelete(null);
                        } else setConfirmDelete(draft.id);
                      }}
                    >
                      {confirmDelete === draft.id ? "确认删除" : "删除故事线"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
