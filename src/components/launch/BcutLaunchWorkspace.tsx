import React from "react";
import {
  MoreHorizontal,
  Pencil,
  Trash2,
  Settings,
  Sparkles,
  Video,
  Mic,
  MessageSquare,
  FolderOpen,
} from "lucide-react";
import type { Project } from "@/types";
import type { RecentProjectEntry } from "@/core/platform/platform";
import {
  getProjectThumbnail,
  formatEditorTimecode,
} from "@/lib/media/projectThumbnail";
import { platform } from "@/core/platform";
import "./bcut-home.css";

interface BcutLaunchWorkspaceProps {
  recentProjects: RecentProjectEntry[];
  menuOpen: string | null;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onProjectOpen: (project: RecentProjectEntry) => void;
  onStartNewProject: () => void;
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
  onOpenRecord,
  onOpenCamera,
  onOpenTransfer,
  onOpenSettings,
  onRename,
  onDelete,
  onToggleMenu,
}) => {
  const previewDrafts = recentProjects.slice(0, 3);
  const emptySlots = Math.max(0, 3 - previewDrafts.length);

  return (
    <div className="bcut-home">
      <div className="bcut-home-stage">
        <header className="bcut-home-topbar">
          <div className="bcut-home-traffic" aria-hidden="true">
            <i className="red" />
            <i className="yellow" />
          </div>
          <div className="bcut-home-actions">
            <button
              type="button"
              aria-label="AI 助手"
              title="AI 助手"
              className="bcut-home-action ai"
            >
              <Sparkles size={15} />
            </button>
            {!platform.isCapacitor() && (
              <button
                type="button"
                aria-label="录制屏幕与摄像头"
                title="录制屏幕与摄像头"
                className="bcut-home-action"
                onClick={onOpenRecord}
              >
                <Video size={15} />
              </button>
            )}
            <button
              type="button"
              aria-label="设置"
              title="设置"
              className="bcut-home-action"
              onClick={onOpenSettings}
            >
              <Settings size={15} />
            </button>
          </div>
        </header>

        <main className="bcut-home-main">
          <section className="bcut-promo" aria-label="邀请活动">
            <div className="bcut-promo-logo">
              <span className="bcut-promo-peanut" />
              <span className="bcut-promo-wordmark">
                花生
                <small>邀请奖励</small>
              </span>
            </div>
            <div className="bcut-promo-title">
              每邀请 1 人
              <br />
              最高可得 <span className="gold">39 元</span>
            </div>
            <div className="bcut-promo-sub">邀请新朋友 共同创作</div>
            <div className="bcut-promo-cta">立即参与</div>
            <div className="bcut-promo-mascot">
              <span className="promo-head">
                <i className="cheek cheek-left" />
                <i className="cheek cheek-right" />
              </span>
              <span className="promo-body" />
            </div>
            <div className="bcut-promo-footer">活动规则 · 每人限领 1 次</div>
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
                <button type="button" className="bcut-side-button" title="音色克隆">
                  <Mic size={18} />
                  <span>音色克隆</span>
                </button>
                <button type="button" className="bcut-side-button" title="故事线">
                  <MessageSquare size={18} />
                  <span>故事线</span>
                </button>
              </div>
            </div>

            <div className="bcut-home-tabs">
              <div className="bcut-home-tabs-main">
                <span className="bcut-home-tab active">草稿箱({recentProjects.length})</span>
                <span className="bcut-home-tab">本地作品(0)</span>
              </div>
              <div className="bcut-batch" title="批量处理">
                批量处理
              </div>
            </div>

            <div className="bcut-drafts">
              {previewDrafts.map((entry) => {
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
                previewDrafts.indexOf(entry) % 3 === 1
                  ? "pink"
                  : previewDrafts.indexOf(entry) % 3 === 2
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
          </section>
        </main>

        <div className="bcut-statusbar" aria-hidden="true" />
      </div>
    </div>
  );
};
