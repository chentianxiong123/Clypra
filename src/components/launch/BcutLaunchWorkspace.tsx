import React from "react";
import {
  MoreHorizontal,
  Pencil,
  Trash2,
  CircleUserRound,
  BadgeCheck,
  MessageCircle,
  Sparkles,
  Video,
  FolderOpen,
  Upload,
} from "lucide-react";
import type { Project } from "@/types";
import type { RecentProjectEntry } from "@/core/platform/platform";
import {
  getProjectThumbnail,
  formatEditorTimecode,
} from "@/lib/media/projectThumbnail";
import { platform } from "@/core/platform";
import { isMacOSPlatform } from "@/lib/platform/windowPlatform";
import { useExportHistoryStore } from "@/store/exportHistoryStore";
import { DraftBatchDialog } from "./DraftBatchDialog";
import { CreationDialog, type CreationTool } from "./CreationDialog";
import { FeedbackDialog } from "./FeedbackDialog";
import { StorylineDialog } from "./StorylineDialog";
import "./bcut-home.css";

interface BcutLaunchWorkspaceProps {
  recentProjects: RecentProjectEntry[];
  menuOpen: string | null;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onProjectOpen: (project: RecentProjectEntry) => void;
  onStartNewProject: () => void;
  onImportLocalVideo: () => void;
  onOpenRecord: () => void;
  onOpenCamera: () => void;
  onOpenTransfer: () => void;
  onOpenSettings: () => void;
  onRename: (e: React.MouseEvent, project: Project) => void;
  onDelete: (e: React.MouseEvent, project: Project) => void;
  onToggleMenu: (e: React.MouseEvent, projectId: string) => void;
}

const formatDate = (dateStr: string | number) => {
  const date = new Date(dateStr);
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - date.getTime()) / 86400000);
  if (diffDays === 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays < 7) return `${diffDays} 天前`;
  return date.toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
};

const thumbTone = (ratio: string) => {
  if (ratio === "16:9") return "green";
  if (ratio === "9:16") return "pink";
  return "amber";
};

const projectInitials = (name: string) => {
  const parts = name.trim().split(/\s+/);
  if (!parts[0]) return "PR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const BcutLaunchWorkspace: React.FC<BcutLaunchWorkspaceProps> = ({
  recentProjects,
  menuOpen,
  menuRef,
  onProjectOpen,
  onStartNewProject,
  onImportLocalVideo,
  onOpenRecord,
  onOpenCamera,
  onOpenTransfer,
  onOpenSettings,
  onRename,
  onDelete,
  onToggleMenu,
}) => {
  const [worksOpen, setWorksOpen] = React.useState(false);
  const [tool, setTool] = React.useState<CreationTool | null>(null);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [storylineOpen, setStorylineOpen] = React.useState(false);
  const [helpMenuOpen, setHelpMenuOpen] = React.useState(false);
  const [batchOpen, setBatchOpen] = React.useState(false);
  const [revealError, setRevealError] = React.useState("");
  const history = useExportHistoryStore((s) => s.entries);
  // Re-exporting to the same path overwrites the file; show its newest record.
  const works = history.filter((entry, index) => entry.outputPath &&
    history.findIndex((item) => item.outputPath === entry.outputPath) === index);
  const reveal = async (path: string) => {
    setRevealError("");
    try {
      const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
      await revealItemInDir(path);
    } catch {
      setRevealError("无法定位作品，请检查文件是否已移动或删除。");
    }
  };
  const emptySlots = recentProjects.length === 0 ? 1 : 0;
  const helpMenuItems = [
    "在线教程",
    "常见问题",
    "联系客服",
    "检查更新",
    "官方主页",
    "下载移动端必剪",
    "用户协议",
    "隐私政策",
    "关于",
  ];

  React.useEffect(() => {
    if (!helpMenuOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelpMenuOpen(false);
    };
    const closeOnPointer = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest(".bcut-home-more")) {
        setHelpMenuOpen(false);
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("mousedown", closeOnPointer);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("mousedown", closeOnPointer);
    };
  }, [helpMenuOpen]);

  return (
    <div className="bcut-home">
      <div className="bcut-home-stage">
        <header className="bcut-home-topbar">
          {!(platform.type === "tauri" && isMacOSPlatform()) && (
            <div className="bcut-home-traffic" aria-hidden="true">
              <i className="red" />
              <i className="yellow" />
            </div>
          )}
          <div className="bcut-home-actions">
            <button
              type="button"
              aria-label="账号"
              title="账号"
              onClick={onOpenSettings}
              className="bcut-home-action account"
            >
              <CircleUserRound size={17} />
            </button>
            <div className="bcut-home-more">
              <button
                type="button"
                aria-label="更多菜单"
                title="更多菜单"
                aria-haspopup="menu"
                aria-expanded={helpMenuOpen}
                className="bcut-home-action"
                onClick={() => setHelpMenuOpen((open) => !open)}
              >
                <BadgeCheck size={16} />
              </button>
              {helpMenuOpen && (
                <div className="bcut-home-menu" role="menu" aria-label="更多菜单">
                  {helpMenuItems.map((item) => (
                    <button
                      key={item}
                      type="button"
                      role="menuitem"
                      onClick={() => setHelpMenuOpen(false)}
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              aria-label="意见反馈"
              title="意见反馈"
              className="bcut-home-action"
              onClick={() => setFeedbackOpen(true)}
            >
              <MessageCircle size={17} />
            </button>
          </div>
        </header>

        <main className="bcut-home-main">
          <section className="bcut-promo" aria-label="分镜创作">
            <img
              className="bcut-promo-image"
              src="/bcut-assets/home-promo-reference.png"
              alt="花生视频大赛活动"
            />
          </section>

          <section className="bcut-home-right">
            <div className="bcut-create-row">
              <button
                type="button"
                className="bcut-create-card"
                onClick={onStartNewProject}
              >
                <span className="bcut-create-plus" />
                <span className="bcut-create-label">开始创作</span>
              </button>
              <div className="bcut-side-stack">
                <button type="button" className="bcut-side-button" title="音色克隆" onClick={() => setTool("音色克隆")}>
                  <span className="bcut-side-icon folder-sparkles">
                    <FolderOpen size={18} />
                    <Sparkles size={8} />
                  </span>
                  <span>音色克隆</span>
                </button>
                <button type="button" className="bcut-side-button" title="故事线" onClick={() => setStorylineOpen(true)}>
                  <Video size={18} />
                  <span>故事线</span>
                </button>
              </div>
            </div>

            <div className="bcut-home-tabs">
              <div className="bcut-home-tabs-main">
                <button type="button" className={worksOpen ? "bcut-home-tab" : "bcut-home-tab active"}
                  aria-pressed={!worksOpen} onClick={() => setWorksOpen(false)}>
                  草稿箱({recentProjects.length})
                </button>
                <button type="button" className={worksOpen ? "bcut-home-tab active" : "bcut-home-tab"}
                  aria-pressed={worksOpen} onClick={() => setWorksOpen(true)}>
                  本地作品({works.length})
                </button>
              </div>
              {!worksOpen && (
                <button type="button" className="bcut-batch" title="批量处理"
                  disabled={!recentProjects.some((p) => p.kind === "ready")}
                  onClick={() => setBatchOpen(true)}>
                  批量处理
                </button>
              )}
            </div>
            {batchOpen && <DraftBatchDialog projects={recentProjects} onClose={() => setBatchOpen(false)} />}

            {worksOpen ? (
              <div className="bcut-drafts bcut-works">
                <div className="bcut-local-works-panel">
                  <button
                    type="button"
                    className="bcut-local-upload"
                    aria-label="上传本地视频"
                    title="上传本地视频"
                    onClick={onImportLocalVideo}
                  >
                    <Upload size={22} />
                    <span>点击此处上传</span>
                  </button>
                  <div className="bcut-local-publish">
                    <strong>上传本地视频<br />发布B站</strong>
                    <button type="button" onClick={onImportLocalVideo}>
                      发布本地作品
                    </button>
                  </div>
                </div>
                {revealError && <p role="alert">{revealError}</p>}
                {works.map((work) => (
                  <div className="bcut-work-row" key={work.id}>
                    <Video size={18} />
                    <div>
                      <div className="bcut-draft-name" title={work.outputPath}>
                        {work.outputPath.split(/[\\/]/).pop() || work.projectName}
                      </div>
                      <div className="bcut-draft-meta" title={work.projectName}>
                        {work.projectName} · 导出于{formatDate(work.exportedAt)}
                      </div>
                    </div>
                    {platform.isTauri() && (
                      <button type="button" title="在文件夹中显示" aria-label="在文件夹中显示"
                        onClick={() => reveal(work.outputPath)}>
                        <FolderOpen size={16} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
            <div className="bcut-drafts">
              {recentProjects.map((entry, index) => {
              if (entry.kind === "unreadable") {
                return (
                  <div
                    key={entry.id}
                    className="bcut-draft"
                    role="button"
                    tabIndex={0}
                    onClick={() => onProjectOpen(entry)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onProjectOpen(entry);
                      }
                    }}
                  >
                    <div className="bcut-draft-thumb amber">
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5">
                        <FolderOpen size={20} className="text-black/45" />
                        <span className="rounded bg-black/55 px-1.5 py-0.5 text-[9px] text-white/85">
                          需要恢复
                        </span>
                      </div>
                    </div>
                    <div className="bcut-draft-name">{entry.name || entry.id}</div>
                    <div className="bcut-draft-meta">
                      {entry.backupAvailable
                        ? "已找到可恢复的备份副本"
                        : "原文件未打开"}
                    </div>
                  </div>
                );
              }

              const project = entry;
              const thumbnail = getProjectThumbnail(project);
              const tone =
                index % 3 === 1
                  ? "pink"
                  : index % 3 === 2
                    ? "amber"
                    : thumbTone(project.aspectRatio);

              return (
                <div
                  key={project.id}
                  className="bcut-draft"
                  role="button"
                  tabIndex={0}
                  onClick={() => onProjectOpen(project)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onProjectOpen(project);
                    }
                  }}
                >
                  <div className={`bcut-draft-thumb ${tone}`}>
                    {thumbnail ? (
                      <img src={thumbnail} alt="" draggable={false} />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <span className="rounded-md bg-black/55 px-2 py-1 text-[10px] font-bold tracking-wider text-white/80">
                          {projectInitials(project.name)}
                        </span>
                      </div>
                    )}
                    {project.duration > 0 && (
                      <span className="tc">
                        {formatEditorTimecode(project.duration)}
                      </span>
                    )}
                  </div>
                  <div className="bcut-draft-name">{project.name}</div>
                  <div className="bcut-draft-meta">
                    更新于{formatDate(project.updatedAt ?? project.createdAt)}
                  </div>

                  <button
                    type="button"
                    className="bcut-draft-menu"
                    aria-label="更多选项"
                    title="更多选项"
                    onClick={(e) => onToggleMenu(e, project.id)}
                  >
                    <MoreHorizontal size={13} />
                  </button>
                  {menuOpen === project.id && (
                    <div className="bcut-draft-popover" ref={menuRef}>
                      <button
                        type="button"
                        onClick={(e) => onRename(e, project)}
                      >
                        <Pencil size={13} />
                        重命名
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={(e) => onDelete(e, project)}
                      >
                        <Trash2 size={13} />
                        删除
                      </button>
                    </div>
                  )}
                </div>
              );
              })}

              {Array.from({ length: emptySlots }, (_, index) => (
                <button
                  key={`empty-${index}`}
                  type="button"
                  className="bcut-draft"
                  onClick={onStartNewProject}
                >
                  <div className="bcut-draft-thumb flex items-center justify-center border border-dashed border-white/10 bg-white/2">
                    <span className="text-[10px] text-[#565762]">
                      暂无草稿 · 点击新建
                    </span>
                  </div>
                  <div className="bcut-draft-name text-[#565762]">开始第一个项目</div>
                </button>
              ))}
            </div>
            )}
          </section>
        </main>

        <div className="bcut-statusbar" aria-hidden="true" />
        {tool && <CreationDialog tool={tool} onClose={() => setTool(null)} />}
        {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}
        {storylineOpen && <StorylineDialog onClose={() => setStorylineOpen(false)} />}
      </div>
    </div>
  );
};
