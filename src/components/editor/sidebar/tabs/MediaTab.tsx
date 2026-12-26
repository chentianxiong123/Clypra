import React, { useState, useCallback, useMemo } from "react";
import {
  CloudUpload,
  AlertTriangle,
  ChevronDown,
  Check,
  Plus,
  SlidersHorizontal,
} from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { platform } from "@/core/platform";

import { ContextMenu } from "@/components/ui/ContextMenu";
import { useMediaImport } from "@/hooks/useMediaImport";
import { useFileDrop } from "@/hooks/useFileDrop";
import { useProjectStore } from "@/store/projectStore";
import { useUIStore } from "@/store/uiStore";
import { useTimelineStore } from "@/store/timelineStore";
import { useHistoryStore } from "@/store/historyStore";
import { useSettingsStore } from "@/store/settingsStore";
import { RippleDeleteCommand } from "@/core/history/commands/RippleDeleteCommand";
import { DeleteClipCommand } from "@/core/history/commands/DeleteClipCommand";
import type { VideoMetadata } from "@/types";
import type { MediaTabProps } from "../types";
import { generateId } from "@/lib/utils/id";
import { MediaCard } from "@/components/ui/MediaCard";

const SORT_KEYS = ["导入顺序", "文件类型", "时间长度", "文件名称"] as const;

export const MediaTab: React.FC<MediaTabProps> = ({ onAddToTimeline }) => {
  const [sortKey, setSortKey] = useState<string>(SORT_KEYS[0]);
  const [order, setOrder] = useState("降序");
  const { mediaAssets, removeMediaAsset, addMediaAsset } = useProjectStore();
  const { importMedia, isLoading } = useMediaImport();
  // previewMediaId is used for visual selection state only.
  // Preview rendering is now timeline-driven, not media-selection driven.
  const { setPreviewMedia, previewMediaId } = useUIStore();
  const { clips } = useTimelineStore();
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    mediaId: string;
  } | null>(null);
  const [activeType, setActiveType] = useState<
    "all" | "video" | "audio" | "image"
  >("all");

  // Track which media assets are used in the timeline
  const usedMediaIds = useMemo(() => {
    return new Set(clips.map((clip) => clip.mediaId));
  }, [clips]);

  const filteredAssets = useMemo(() => {
    const assets = mediaAssets.filter(
      (asset) => activeType === "all" || asset.type === activeType,
    );
    const direction = order === "升序" ? 1 : -1;
    if (sortKey === "导入顺序")
      return direction === 1 ? assets : assets.reverse();
    return assets.sort((a, b) => {
      if (sortKey === "时间长度") return direction * (a.duration - b.duration);
      const key = sortKey === "文件类型" ? "type" : "name";
      return (
        direction * a[key].localeCompare(b[key], "zh-CN", { numeric: true })
      );
    });
  }, [mediaAssets, activeType, sortKey, order]);

  const missingAssets = useMemo(() => {
    return mediaAssets.filter((a) => a.isMissing);
  }, [mediaAssets]);

  const getMediaType = (path: string): "video" | "audio" | "image" => {
    const lower = path.toLowerCase();
    if (/\.(mp4|mov|mkv|webm|flv)$/i.test(lower)) return "video";
    if (/\.(mp3|wav|aac|flac|m4a)$/i.test(lower)) return "audio";
    return "image";
  };

  const handleTauriFileDrop = useCallback(
    async (paths: string[]) => {
      const CONCURRENCY_LIMIT = 4;
      let currentIndex = 0;

      const workers = Array.from(
        { length: Math.min(CONCURRENCY_LIMIT, paths.length) },
        async () => {
          while (currentIndex < paths.length) {
            const filePath = paths[currentIndex++];
            try {
              const filename =
                filePath.split("/").pop() ||
                filePath.split("\\").pop() ||
                "Unknown";
              const type = getMediaType(filename);

              // Check if asset already exists
              const currentAssets = useProjectStore.getState().mediaAssets;
              const existingAsset = currentAssets.find(
                (a) => a.path === filePath,
              );
              if (existingAsset) {
                continue;
              }

              // Import new asset
              if (type === "video" || type === "audio") {
                // Phase 1 (Instant): Probe metadata and add asset immediately
                const metadata = await platform.getMediaMetadata(filePath);

                const asset = {
                  id: generateId("asset"),
                  name: filename,
                  path: filePath,
                  type,
                  duration: metadata.duration,
                  width: metadata.width,
                  height: metadata.height,
                  posterFrame: undefined,
                  size: metadata.size || 0,
                };

                addMediaAsset(asset);

                // Phase 2 (Async Background): Extract poster frame without blocking UI
                if (type === "video") {
                  platform
                    .extractPosterFrame(
                      filePath,
                      metadata.duration,
                      window.devicePixelRatio || 1.0,
                    )
                    .then((posterFrame) => {
                      if (posterFrame) {
                        useProjectStore
                          .getState()
                          .updateMediaAsset(asset.id, { posterFrame });
                      }
                    })
                    .catch((err) => {
                      console.warn(
                        `[MediaTab] Failed to extract poster for ${filePath}:`,
                        err,
                      );
                    });

                  void import("@/lib/platform/tauri").then(
                    ({ isTauriRuntime, probeMediaStreams }) => {
                      if (isTauriRuntime()) {
                        void probeMediaStreams(filePath)
                          .then((streams) => {
                            useProjectStore
                              .getState()
                              .updateMediaAsset(asset.id, { streams });
                          })
                          .catch(() => {});
                      }
                    },
                  );

                  const ext = filename.split(".").pop()?.toLowerCase() || "";
                  const needsRemux = [
                    "mkv",
                    "avi",
                    "flv",
                    "wmv",
                    "ts",
                    "mts",
                    "m2ts",
                    "vob",
                    "3gp",
                    "ogv",
                  ].includes(ext);
                  if (needsRemux && platform.getOrCreatePreviewVideo) {
                    platform
                      .getOrCreatePreviewVideo(filePath)
                      .then((previewPath) => {
                        if (previewPath) {
                          useProjectStore
                            .getState()
                            .updateMediaAsset(asset.id, { previewPath });
                        }
                      })
                      .catch((err) => {
                        console.warn(
                          `[MediaTab] Failed to optimize preview for ${filePath}:`,
                          err,
                        );
                      });
                  }
                }
              } else {
                const asset = {
                  id: generateId("asset"),
                  name: filename,
                  path: filePath,
                  type: "image" as const,
                  duration: 0,
                  size: 0,
                  posterFrame: platform.convertFileSrc(filePath),
                };

                addMediaAsset(asset);
              }
            } catch (error) {
              console.error(`[MediaTab] Failed to import ${filePath}:`, error);
              useProjectStore
                .getState()
                .showToast(
                  `Failed to import ${filePath.split("/").pop() || "file"}`,
                  "error",
                );
            }
          }
        },
      );

      await Promise.all(workers);
    },
    [addMediaAsset],
  );

  // Use the file drop hook
  const { containerRef, isDraggingOver } = useFileDrop({
    onDrop: handleTauriFileDrop,
    enabled: true,
  });

  return (
    <div
      ref={containerRef}
      className={`bcut-media-import-root flex-1 flex flex-col overflow-hidden transition-colors duration-200 ${isDraggingOver ? "bg-accent/5" : ""}`}
    >
      <div className="bcut-media-header">
        <div className="bcut-media-tabs" role="tablist" aria-label="素材类型">
          {(["all", "video", "image", "audio"] as const).map((type) => {
            const count =
              type === "all"
                ? mediaAssets.length
                : mediaAssets.filter((asset) => asset.type === type).length;
            const label =
              type === "all"
                ? "全部"
                : type === "video"
                  ? "视频"
                  : type === "audio"
                    ? "音频"
                    : "图片";
            return (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={activeType === type}
                onClick={() => setActiveType(type)}
                className={`bcut-media-tab ${activeType === type ? "active" : ""}`}
              >
                {label}({count})
              </button>
            );
          })}
        </div>
        <div className="bcut-media-actions">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger
              type="button"
              className="bcut-media-action"
              title="排序"
              aria-label="排序"
            >
              <SlidersHorizontal size={12} />
              排序
              <ChevronDown size={11} />
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                className="bcut-sort-menu"
                align="end"
                sideOffset={4}
              >
                <DropdownMenu.RadioGroup
                  value={sortKey}
                  onValueChange={setSortKey}
                >
                  {SORT_KEYS.map((key) => (
                    <DropdownMenu.RadioItem key={key} value={key}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={12} />
                      </DropdownMenu.ItemIndicator>
                      {key}
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
                <DropdownMenu.Separator />
                <DropdownMenu.RadioGroup value={order} onValueChange={setOrder}>
                  {["升序", "降序"].map((value) => (
                    <DropdownMenu.RadioItem key={value} value={value}>
                      <DropdownMenu.ItemIndicator>
                        <Check size={12} />
                      </DropdownMenu.ItemIndicator>
                      {value}
                    </DropdownMenu.RadioItem>
                  ))}
                </DropdownMenu.RadioGroup>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        </div>
      </div>

      {missingAssets.length > 0 && (
        <div data-testid="missing-media-banner" className="bcut-missing-banner">
          <div className="flex items-center gap-1.5 text-[11px] text-red-300">
            <AlertTriangle className="w-3 h-3 text-red-400 shrink-0" />
            <span>{missingAssets.length} 个离线文件</span>
          </div>
          <button
            type="button"
            className="bcut-missing-relink"
            onClick={() => {
              if (missingAssets[0]) {
                void useProjectStore
                  .getState()
                  .promptRelinkMedia(missingAssets[0].id);
              }
            }}
          >
            重新关联
          </button>
        </div>
      )}

      <div className="bcut-media-content flex-1 overflow-y-auto scrollbar-thin">
        <button
          type="button"
          className="bcut-import-tile"
          onClick={importMedia}
          disabled={isLoading}
        >
          <span className="bcut-import-icon">
            <Plus size={13} />
          </span>
          <span className="bcut-import-title">
            {isLoading ? "导入中…" : "导入素材"}
          </span>
          <span className="bcut-import-hint">视频 音频 图片</span>
        </button>
        {mediaAssets.length > 0 &&
          (filteredAssets.length === 0 ? (
            <div className="bcut-media-empty">
              <CloudUpload size={18} className="opacity-50" />
              <span>暂无素材</span>
              <span className="text-text-muted">切换分类查看其它素材</span>
            </div>
          ) : (
            <div className="bcut-media-grid grid grid-cols-2 gap-2 p-1">
              {filteredAssets.map((asset) => (
                <MediaCard
                  key={asset.id}
                  asset={asset}
                  isSelected={previewMediaId === asset.id}
                  isUsedInTimeline={usedMediaIds.has(asset.id)}
                  onClick={() => setPreviewMedia(asset.id)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      mediaId: asset.id,
                    });
                  }}
                  onAddToTimeline={() => onAddToTimeline?.(asset, "media")}
                />
              ))}
            </div>
          ))}
      </div>

      {contextMenu && (
        <ContextMenu
          items={[
            {
              label: "重新关联素材…",
              onClick: () => {
                const targetMediaId = contextMenu.mediaId;
                setContextMenu(null);
                void useProjectStore
                  .getState()
                  .promptRelinkMedia(targetMediaId);
              },
            },
            usedMediaIds.has(contextMenu.mediaId)
              ? {
                  label: "从时间线移除",
                  onClick: () => {
                    const {
                      normalizeTrack,
                      removeEmptyNonMainTracks,
                      withBatch,
                    } = useTimelineStore.getState();
                    const { execute, beginTransaction, commitTransaction } =
                      useHistoryStore.getState();
                    const affectedTracks = new Set<string>();

                    // Find all clips using this media asset
                    const clipsToRemove = clips.filter(
                      (c) => c.mediaId === contextMenu.mediaId,
                    );

                    // Use transaction to group all deletes into a single undo/redo unit
                    beginTransaction("Remove from Timeline");

                    // Remove all clips using this asset
                    const { rippleEditEnabled } = useTimelineStore.getState();
                    clipsToRemove.forEach((clip) => {
                      affectedTracks.add(clip.trackId);
                      // Use ripple delete if ripple mode is enabled, otherwise regular delete
                      if (rippleEditEnabled) {
                        execute(new RippleDeleteCommand(clip.id));
                      } else {
                        execute(new DeleteClipCommand(clip.id));
                      }
                    });

                    commitTransaction();

                    // Remove empty tracks after deletion (not part of undo/redo)
                    withBatch(() => {
                      removeEmptyNonMainTracks(Array.from(affectedTracks));
                    });
                  },
                }
              : {
                  label: "添加到轨道",
                  onClick: () => {
                    const asset = mediaAssets.find(
                      (a) => a.id === contextMenu.mediaId,
                    );
                    if (asset) onAddToTimeline?.(asset, "media");
                  },
                },
            {
              label: "删除",
              onClick: () => removeMediaAsset(contextMenu.mediaId),
              danger: true,
            },
          ]}
          position={{ x: contextMenu.x, y: contextMenu.y }}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
