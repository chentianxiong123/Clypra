/**
 * Export Dialog
 *
 * Premium export modal with multi-phase UX:
 *   Configure → Exporting → Complete → Error
 *
 * Features:
 * - Two-column settings and a compact export status dialog
 * - Visual preset cards with resolution badges and quality tier icons
 * - Project summary with live store data
 * - Estimated file size calculation
 * - FFmpeg availability detection
 * - Tauri save dialog integration
 * - Keyboard accessible (Tab/Arrow navigation, Escape to close)
 *
 * Lazy-loaded to reduce initial bundle size.
 * Uses theme-aware styling (respects user's color theme).
 */

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  AlertCircle,
  Film,
  Clock,
  Monitor,
  HardDrive,
  FolderOpen,
  X,
  Pencil,
  Check,
  Download,
  CheckCircle2,
  Cloud,
  History,
} from "lucide-react";
import { Modal } from "../primitives/Modal";
import { Button } from "../primitives/Button";
import { platform } from "@/core/platform";
import { useProjectStore } from "@/store/projectStore";
import { useTimelineStore } from "@/store/timelineStore";
import { MAX_PROJECT_NAME_LENGTH } from "@/types";
import { toast } from "@/lib/toast";
import { useExportHistoryStore } from "@/store/exportHistoryStore";
import { useI18n } from "@/i18n";
import type {
  MissingAudioAsset,
  MissingImageAsset,
  MissingTextEffect,
} from "@/lib/export/exportPreflight";

// Import extracted components
import { Dialog } from "radix-ui";
import "./bcut-transition.css";
import {
  ExportPresetCard,
  type ExportPreset,
  type PresetConfig,
} from "../cards/ExportPresetCard";
import {
  QUALITY_TIERS,
  resolveExportDimensions,
} from "@/lib/export/exportDimensions";
import { PRESET_CONFIGS, PRESET_ORDER } from "@/lib/export/exportPresets";

// Lazy load video export functionality (code splitting)
const exportVideoModule = () => import("@/lib/export/videoExport");

interface ExportDialogProps {
  isOpen: boolean;
  onClose: () => void;
}

type ExportPhase = "configure" | "exporting" | "complete" | "error" | "blocked-missing-effects";

interface VideoExportProgress {
  currentFrame?: number;
  totalFrames?: number;
  progress: number;
  etaSeconds?: number;
  fps?: number;
  rtf?: number;
  status?: string;
}

interface ExportResult {
  totalFrames: number;
  totalTimeMs: number;
  avgTimePerFrameMs: number;
  outputPath?: string;
  cancelled?: boolean;
  degradedTextEffects?: MissingTextEffect[];
}

function getQualityTierForPreset(presetKey: ExportPreset) {
  if (presetKey.startsWith("720p")) {
    return QUALITY_TIERS[0]; // 720p
  }
  if (
    presetKey.startsWith("1080p") ||
    presetKey.startsWith("prores") ||
    presetKey.startsWith("webm")
  ) {
    return QUALITY_TIERS[1]; // 1080p
  }
  if (presetKey === "gif-animated") {
    return { id: "gif", label: "GIF", longEdge: 480 };
  }
  return QUALITY_TIERS[2]; // 4k
}

// ─── Detail Row ──────────────────────────────────────────────────────────

function DetailRow({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: React.FC<{ className?: string }>;
}) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <div className="flex items-center gap-2 text-text-muted">
        {Icon && <Icon className="w-3.5 h-3.5" />}
        <span className="text-[12px]">{label}</span>
      </div>
      <span className="text-[12px] font-medium text-text-primary">{value}</span>
    </div>
  );
}

// Grapheme counting helper
const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const countGraphemes = (str: string): number => {
  return Array.from(graphemeSegmenter.segment(str)).length;
};

// Clean version helper to format internal FFmpeg runtime strings into consumer-ready versions
function cleanEngineVersion(ver?: string): string {
  if (!ver) return "";
  return ver
    .replace(/^ffmpeg\s+version\s*/i, "")
    .replace(/^ffmpeg\s*/i, "")
    .split(/\s*Copyright/i)[0]
    .replace(/^v/i, "")
    .trim();
}

// ─── Main Export Dialog ──────────────────────────────────────────────────

export const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  onClose,
}) => {
  const { t } = useI18n();
  const { project, mediaAssets, renameProject } = useProjectStore();
  const { clips, tracks, transitions, epoch, getTimelineEndTime } =
    useTimelineStore();
  const exportHistory = useExportHistoryStore((state) => state.entries);
  const addExportHistoryEntry = useExportHistoryStore((state) => state.addEntry);

  // State
  const [preset, setPreset] = useState<ExportPreset>("1080p-fast");
  const [outputPath, set输出Path] = useState<string>("");
  const [phase, setPhase] = useState<ExportPhase>("configure");
  const [progress, setProgress] = useState<VideoExportProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [blockedEffects, setBlockedEffects] = useState<Array<{ clipId: string; clipName: string; styleId: string }>>([]);
  const [blockedImageAssets, setBlockedImageAssets] = useState<MissingImageAsset[]>([]);
  const [blockedAudioAssets, setBlockedAudioAssets] = useState<MissingAudioAsset[]>([]);
  const [ffmpegAvailable, setFfmpegAvailable] = useState<boolean | null>(null);
  const [ffmpegVersion, setFfmpegVersion] = useState<string>("");
  const [mobileExportMode, setMobileExportMode] = useState<"cloud" | "clypra">("cloud");

  // Project Rename State
  const [isEditingName, setIsEditingName] = useState(false);
  const [editNameValue, setEditNameValue] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const isMountedRef = useRef(true);
  const abortControllerRef = useRef<AbortController | null>(null);

  // FIX (BUG-C2): Stores the live cancel function provided by exportVideo() once the
  // FFmpeg session is started. Calling it kills the backend process and stops the
  // frame loop — previously the cancel button only reset the UI without stopping FFmpeg.
  const cancelExportFnRef = useRef<(() => Promise<void>) | null>(null);

  const selectedPreset = PRESET_CONFIGS[preset];
  const recentProjectExports = exportHistory
    .filter((entry) => entry.projectId === project?.id)
    .slice(0, 4);

  const recordCompletedExport = useCallback(
    (completed: {
      outputPath?: string;
      totalFrames: number;
      totalTimeMs: number;
      degradedTextEffects?: MissingTextEffect[];
    }) => {
      if (!project || !completed.outputPath) return;
      addExportHistoryEntry({
        projectId: project.id,
        projectName: project.name,
        outputPath: completed.outputPath,
        exportedAt: Date.now(),
        totalFrames: completed.totalFrames,
        totalTimeMs: completed.totalTimeMs,
        degradedTextEffects: completed.degradedTextEffects ?? [],
      });
    },
    [addExportHistoryEntry, project],
  );

  // Dynamically resolve export dimensions using project aspect ratio and quality tier
  const projectW = project?.canvasWidth || 1920;
  const projectH = project?.canvasHeight || 1080;
  const qualityTier = getQualityTierForPreset(preset);
  const { width: resolvedWidth, height: resolvedHeight } =
    resolveExportDimensions(projectW, projectH, qualityTier);

  // ─── Component Lifecycle & Unmount Teardown ────────────────────────
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      // On unmount (modal close or route change), abort running export & cleanup backend child process
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      if (cancelExportFnRef.current) {
        cancelExportFnRef.current().catch(console.error);
        cancelExportFnRef.current = null;
      }
    };
  }, []);

  // Safe state dispatchers that prevent updates on unmounted components
  const safeSetProgress = useCallback((p: VideoExportProgress | null) => {
    if (isMountedRef.current) setProgress(p);
  }, []);
  const safeSetPhase = useCallback((p: ExportPhase) => {
    if (isMountedRef.current) setPhase(p);
  }, []);
  const safeSetError = useCallback((e: string | null) => {
    if (isMountedRef.current) setError(e);
  }, []);
  const safeSetResult = useCallback((r: ExportResult | null) => {
    if (isMountedRef.current) setResult(r);
  }, []);

  // ─── Reset state on open ───────────────────────────────────────────
  useEffect(() => {
    if (isOpen) {
      setPhase("configure");
      setProgress(null);
      setError(null);
      setResult(null);
      setBlockedEffects([]);
      setBlockedImageAssets([]);
      setBlockedAudioAssets([]);
      setIsEditingName(false);
      setEditNameValue("");
      setIsRenaming(false);
    }
  }, [isOpen]);

  // ─── FFmpeg check ──────────────────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;

    const checkFFmpeg = async () => {
      if (platform.isCapacitor()) {
        setFfmpegAvailable(false);
        return;
      }
      try {
        const module = await exportVideoModule();
        const available = await module.checkFFmpegAvailable();
        setFfmpegAvailable(available);
        if (available) {
          try {
            const version = await module.getFFmpegVersion();
            setFfmpegVersion(version);
          } catch {
            // Version detection is non-critical
          }
        }
      } catch (err) {
        console.error("[ExportDialog] FFmpeg check failed:", err);
        setFfmpegAvailable(false);
      }
    };

    checkFFmpeg();
  }, [isOpen]);

  // ─── Sequence duration (actual authored content) ───────────────────
  const sequenceDuration = getTimelineEndTime();

  // ─── Estimated file size ───────────────────────────────────────────
  const estimatedFileSize = (() => {
    if (sequenceDuration <= 0) return "—";
    const bytes =
      (selectedPreset.estimatedBitrateMbps * 1_000_000 * sequenceDuration) / 8;
    if (bytes < 1_000_000) return `~${(bytes / 1_000).toFixed(0)} KB`;
    if (bytes < 1_000_000_000) return `~${(bytes / 1_000_000).toFixed(1)} MB`;
    return `~${(bytes / 1_000_000_000).toFixed(2)} GB`;
  })();

  // ─── Format helpers ────────────────────────────────────────────────
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatDuration = (seconds: number): string => {
    if (seconds <= 0) return "0:00";
    const hrs = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (hrs > 0)
      return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const formatMs = (ms: number): string => {
    if (ms < 1000) return `${ms.toFixed(0)}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  // ─── Project Rename Handlers ───────────────────────────────────────
  const handleSaveName = useCallback(async () => {
    if (!project) return;
    const trimmed = editNameValue.trim();
    if (!trimmed || trimmed === project.name) {
      setIsEditingName(false);
      return;
    }

    if (countGraphemes(trimmed) > MAX_PROJECT_NAME_LENGTH) {
      return;
    }

    setIsRenaming(true);
    try {
      await renameProject(project.id, trimmed);
      setIsEditingName(false);
    } catch (err) {
      console.error("[ExportDialog] Failed to rename project:", err);
    } finally {
      setIsRenaming(false);
    }
  }, [editNameValue, project, renameProject]);

  const handleCancelRename = useCallback(() => {
    setIsEditingName(false);
  }, []);

  // ─── 输出 path picker ───────────────────────────────────────────
  const handleSelect输出Path = useCallback(async () => {
    try {
      const { save } = await import("@tauri-apps/plugin-dialog");
      const ext = selectedPreset.codecValue === "prores" ? "mov" : "mp4";
      const path = await save({
        defaultPath: `${project?.name || "video"}.${ext}`,
        filters: [{ name: "Video", extensions: [ext] }],
      });
      if (path) set输出Path(path);
    } catch (err) {
      console.error("[ExportDialog] File picker failed:", err);
    }
  }, [project?.name, selectedPreset.codecValue]);

  // ─── Mobile Project Export Handler ──────────────────────────────────
  const handleExportProjectFile = useCallback(async () => {
    if (!project) return;
    try {
      const { toRustProject } = await import("@/types/serialization");
      const { gaps, markers } = useTimelineStore.getState();

      const rustProject = toRustProject(project, {
        tracks,
        clips,
        transitions,
        gaps,
        markers,
        mediaAssets,
      });

      const blob = new Blob([JSON.stringify(rustProject, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${project.name || "video-project"}.clypra`;
      a.click();
      URL.revokeObjectURL(url);

      // Close the modal upon successful export
      onClose();
    } catch (err) {
      console.error("[ExportDialog] Failed to export project file:", err);
    }
  }, [project, tracks, clips, transitions, mediaAssets, onClose]);

  // ─── Mobile Cloud Export Handler ────────────────────────────────────
  const handleCloudExport = useCallback(async () => {
    if (!project) return;
    setPhase("exporting");
    setError(null);
    setResult(null);
    setProgress(null);

    try {
      const { renderViaCloud } = await import("@/lib/export/cloudExport");
      const videoBlob = await renderViaCloud(
        project,
        {
          clips,
          tracks,
          transitions,
          mediaAssets,
          duration: sequenceDuration,
        },
        (progressInfo) => {
          setProgress({
            progress: progressInfo.progress / 100,
            status: progressInfo.status,
          });
        },
      );

      // Save and share on mobile
      const filename = `${project.name || "video-cloud"}-${Date.now()}.mp4`;
      const sharedPath = await platform.saveAndShareVideo(videoBlob, filename);

      const cloudResult = {
        outputPath: sharedPath,
        totalFrames: Math.round(sequenceDuration * (project?.frameRate ?? 30)),
        totalTimeMs: 0,
        avgTimePerFrameMs: 0,
        cancelled: false,
      };
      setPhase("complete");
      setResult(cloudResult);
      recordCompletedExport(cloudResult);
    } catch (err: any) {
      console.error("[ExportDialog] Cloud render failed:", err);
      setError(err?.message || "Cloud rendering failed.");
      setPhase("error");
    }
  }, [project, clips, tracks, transitions, mediaAssets, sequenceDuration, recordCompletedExport]);

  // ─── Mobile capabilities check ─────────────────────────────────────
  useEffect(() => {
    if (!isOpen) return;

    if (platform.isCapacitor()) {
      const checkMobileCapabilities = async () => {
        try {
          const { isCloudRenderAvailable } = await import("@/lib/export/cloudExport");
          const cloudAvailable = await isCloudRenderAvailable();
          if (cloudAvailable) {
            setMobileExportMode("cloud");
          } else {
            setMobileExportMode("clypra");
          }
        } catch (err) {
          console.error("[ExportDialog] Capability check failed:", err);
          setMobileExportMode("clypra");
        }
      };
      checkMobileCapabilities();
    }
  }, [isOpen]);

  // ─── Export handler ────────────────────────────────────────────────
  const handleExport = useCallback(async (forceWithBaseTypography: boolean = false) => {
    if (!outputPath || !project) return;

    safeSetPhase("exporting");
    safeSetError(null);
    safeSetResult(null);
    safeSetProgress(null);
    cancelExportFnRef.current = null; // clear any stale cancel fn from previous export

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // 1. Analyze the native zero-copy path only in Tauri. Browser and mobile
      // exports must use their platform-specific compatibility path; invoking a
      // Tauri IPC command there would turn a valid export into a false failure.
      if (platform.isTauri()) {
        const { analyzeNativeTimelineExport, runNativeTimelineExport } =
          await import("@/lib/export/nativeTimelineExport");
        const eligibility = analyzeNativeTimelineExport({
          clips,
          tracks,
          transitions,
          assets: mediaAssets,
          project,
          startTime: 0,
          endTime: sequenceDuration,
          outputPath,
          width: resolvedWidth,
          height: resolvedHeight,
          frameRate: project.frameRate,
          codec: selectedPreset.codecValue as any,
          preset: selectedPreset.preset,
          crf: selectedPreset.crf,
          pixelFormat: selectedPreset.pixelFormat as any,
        });

        if (eligibility.eligible) {
          console.log(
            "[ExportDialog] Fast-Path: Native Hardware Acceleration activated!",
            eligibility.plan,
          );
          const nativeResult = await runNativeTimelineExport(eligibility.plan, {
            signal: controller.signal,
            onProgress: (p) => {
              if (controller.signal.aborted) return;
              safeSetProgress({
                currentFrame: p.currentFrame,
                totalFrames: p.totalFrames,
                progress: p.progress,
                fps: p.fps,
                rtf: p.rtf,
                etaSeconds: p.etaSeconds,
              });
            },
            onSessionReady: (cancel) => {
              if (!controller.signal.aborted) cancelExportFnRef.current = cancel;
            },
          });

          if (!isMountedRef.current || controller.signal.aborted) return;

          if (!nativeResult.cancelled) {
            const completedResult = {
              totalFrames: nativeResult.completedFrames,
              totalTimeMs: nativeResult.totalTimeMs,
              avgTimePerFrameMs:
                nativeResult.totalTimeMs > 0 && nativeResult.completedFrames > 0
                  ? nativeResult.totalTimeMs / nativeResult.completedFrames
                  : 0,
              outputPath,
            };
            safeSetResult(completedResult);
            recordCompletedExport(completedResult);
            safeSetPhase("complete");
            return;
          } else {
            safeSetPhase("configure");
            return;
          }
        }
      }

      // 2. Fallback to Compositor export for complex layers / overlays
      const { exportVideo } = await exportVideoModule();

      const exportResult = await exportVideo({
        clips,
        tracks,
        transitions,
        assets: mediaAssets,
        project,
        epoch,
        startTime: 0,
        endTime: sequenceDuration,
        outputPath,
        width: resolvedWidth,
        height: resolvedHeight,
        // FIX (BUG-5): Explicitly pass frameRate from project settings
        // so the user knows exactly what fps the export uses
        frameRate: project.frameRate,
        codec: selectedPreset.codecValue as any,
        preset: selectedPreset.preset,
        crf: selectedPreset.crf,
        pixelFormat: selectedPreset.pixelFormat as any,
        signal: controller.signal,
        forceExportWithBaseTypography: forceWithBaseTypography,
        directGpuPipe: platform.isTauri(),
        onProgress: (p) => {
          if (!controller.signal.aborted) safeSetProgress(p);
        },
        // FIX (BUG-C2): Receive the live cancel function as soon as FFmpeg starts.
        // Storing it in a ref lets handleCancelExport call it at any time.
        onSessionReady: (cancel) => {
          if (!controller.signal.aborted) cancelExportFnRef.current = cancel;
        },
      });

      if (!isMountedRef.current || controller.signal.aborted) return;

      if (!exportResult.cancelled) {
        const completedResult = {
          totalFrames: exportResult.totalFrames,
          totalTimeMs: exportResult.totalTimeMs,
          avgTimePerFrameMs: exportResult.avgTimePerFrameMs,
          outputPath,
          degradedTextEffects: exportResult.degradedTextEffects,
        };
        safeSetResult(completedResult);
        recordCompletedExport(completedResult);
        safeSetPhase("complete");
      } else {
        safeSetPhase("configure");
        toast.info("已取消导出");
      }
    } catch (err: any) {
      if (!isMountedRef.current || controller.signal.aborted) return;
      if (err?.name === "ExportBlockedError" || err?.missingEffects) {
        setBlockedEffects(err.missingEffects || []);
        setBlockedImageAssets(err.missingImageAssets || []);
        setBlockedAudioAssets(err.missingAudioAssets || []);
        safeSetPhase("blocked-missing-effects");
        return;
      }
      const msg = err instanceof Error ? err.message : "导出失败";
      safeSetError(msg);
      safeSetPhase("error");
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        cancelExportFnRef.current = null;
      }
    }
  }, [
    outputPath,
    project,
    clips,
    tracks,
    transitions,
    mediaAssets,
    epoch,
    selectedPreset,
    sequenceDuration,
    resolvedWidth,
    resolvedHeight,
    safeSetPhase,
    safeSetError,
    safeSetResult,
    safeSetProgress,
    recordCompletedExport,
  ]);

  // FIX (BUG-C2): Actually cancel the backend FFmpeg session and stop the frame loop.
  // Previously this only reset the UI; FFmpeg kept running and writing output.
  const handleCancelExport = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    const cancel = cancelExportFnRef.current;
    cancelExportFnRef.current = null;
    if (cancel) await cancel().catch(() => {});
    safeSetPhase("configure");
    safeSetProgress(null);
    toast.info("已取消导出");
  }, [safeSetPhase, safeSetProgress]);

  // ─── Reveal in Finder ──────────────────────────────────────────────
  const handleRevealInFinder = useCallback(async () => {
    if (!outputPath) return;
    try {
      const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
      await revealItemInDir(outputPath);
    } catch (err) {
      console.error("[ExportDialog] Reveal in finder failed:", err);
      toast.error("无法打开导出文件夹");
    }
  }, [outputPath]);

  // ─── Reset for another export ──────────────────────────────────────
  const handleExportAnother = useCallback(() => {
    setPhase("configure");
    setProgress(null);
    setResult(null);
    setError(null);
    set输出Path("");
  }, []);

  // ─── Truncated path display ────────────────────────────────────────
  const displayPath = outputPath
    ? outputPath.length > 45
      ? "…" + outputPath.slice(-42)
      : outputPath
    : "";

  // ─── Can export check ─────────────────────────────────────────────
  const canExport =
    ffmpegAvailable === true &&
    outputPath.length > 0 &&
    sequenceDuration > 0 &&
    phase === "configure";

  if (phase !== "configure") {
    const busy = phase === "exporting";
    const blocked = phase === "blocked-missing-effects";
    const missingMedia =
      blockedImageAssets.length > 0 || blockedAudioAssets.length > 0;
    const percent = Math.round((progress?.progress ?? 0) * 100);
    const title = {
      exporting: "正在导出视频",
      complete: "导出完成",
      error: "导出失败",
      "blocked-missing-effects": missingMedia ? "缺少媒体文件" : "缺少文字特效",
    }[phase];
    return (
      <Dialog.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open && !busy) onClose();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="bcut-transition-overlay" />
          <Dialog.Content
            className="bcut-transition bcut-export-status"
            onPointerDownOutside={(event) => event.preventDefault()}
          >
            <Dialog.Title>
              {busy ? (
                <Film size={16} />
              ) : phase === "complete" ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              {title}
              {busy && <span>{percent}%</span>}
            </Dialog.Title>
            <Dialog.Description>{project?.name}</Dialog.Description>
            {busy && (
              <>
                <progress aria-label="导出进度" value={percent} max={100} />
                {progress?.status && <p>{progress.status}</p>}
                <dl>
                  {progress?.currentFrame !== undefined &&
                    progress.totalFrames !== undefined && (
                      <>
                        <dt>已渲染帧</dt>
                        <dd>
                          {progress.currentFrame} / {progress.totalFrames}
                        </dd>
                      </>
                    )}
                  {progress?.fps !== undefined && (
                    <>
                      <dt>渲染速度</dt>
                      <dd>
                        {progress.fps.toFixed(1)} 帧/秒
                        {progress.rtf !== undefined &&
                          " · " + progress.rtf.toFixed(2) + " 倍速"}
                      </dd>
                    </>
                  )}
                  {progress?.etaSeconds !== undefined && (
                    <>
                      <dt>预计剩余</dt>
                      <dd>{formatTime(progress.etaSeconds)}</dd>
                    </>
                  )}
                </dl>
                <footer>
                  <button onClick={handleCancelExport}>取消导出</button>
                </footer>
              </>
            )}
            {phase === "complete" && result && (
              <>
                <dl>
                  <dt>保存位置</dt>
                  <dd>{result.outputPath || outputPath}</dd>
                  <dt>已渲染帧</dt>
                  <dd>{result.totalFrames} 帧</dd>
                  {result.totalTimeMs > 0 && (
                    <>
                      <dt>渲染耗时</dt>
                      <dd>{formatMs(result.totalTimeMs)}</dd>
                    </>
                  )}
                  {result.avgTimePerFrameMs > 0 && (
                    <>
                      <dt>平均速度</dt>
                      <dd>
                        {(1000 / result.avgTimePerFrameMs).toFixed(1)} 帧/秒
                      </dd>
                    </>
                  )}
                </dl>
                {!!result.degradedTextEffects?.length && (
                  <>
                    <p>以下特效未缓存，已使用基础排版并记入导出历史：</p>
                    <ul>
                      {result.degradedTextEffects.map((item) => (
                        <li key={item.clipId + item.styleId}>
                          {item.clipName || item.clipId} · {item.styleId}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <footer>
                  {!platform.isCapacitor() && (
                    <button onClick={handleRevealInFinder}>
                      在文件夹中显示
                    </button>
                  )}
                  <button onClick={handleExportAnother}>再次导出</button>
                  <button className="primary" onClick={onClose}>
                    完成
                  </button>
                </footer>
              </>
            )}
            {phase === "error" && (
              <>
                <p role="alert">{error || "视频渲染或编码失败"}</p>
                <footer>
                  <button onClick={onClose}>关闭</button>
                  <button
                    className="primary"
                    onClick={() => safeSetPhase("configure")}
                  >
                    返回导出设置
                  </button>
                </footer>
              </>
            )}
            {blocked && (
              <>
                <p>
                  {missingMedia
                    ? "请先恢复缺失的素材，再重新导出。"
                    : "请恢复以下特效，或改用基础排版导出。"}
                </p>
                <ul>
                  {blockedEffects.map((item) => (
                    <li key={item.clipId + item.styleId}>
                      {item.clipName} · 文字特效：{item.styleId}
                    </li>
                  ))}
                  {blockedImageAssets.map((item) => (
                    <li key={item.clipId + item.assetId}>
                      {item.clipName} · 图片：{item.assetId}
                    </li>
                  ))}
                  {blockedAudioAssets.map((item) => (
                    <li key={item.clipId + item.assetId}>
                      {item.clipName} · 音频：{item.assetId}
                    </li>
                  ))}
                </ul>
                <footer>
                  <button onClick={() => safeSetPhase("configure")}>
                    返回设置
                  </button>
                  {!missingMedia && blockedEffects.length > 0 && (
                    <button onClick={() => handleExport(true)}>
                      使用基础排版导出
                    </button>
                  )}
                  <button
                    className="primary"
                    onClick={() => handleExport(false)}
                  >
                    重试
                  </button>
                </footer>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t("export.video")}
      size="lg"
    >
      <div className="flex flex-col md:flex-row min-h-[400px]">
        {/* ─── Left Sidebar: Preset Cards ─────────────────────────── */}
        <div className="w-full md:w-[200px] shrink-0 border-b md:border-b-0 md:border-r border-white/6 p-3 flex flex-row md:flex-col gap-2 overflow-x-auto scrollbar-none items-center md:items-stretch">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted px-0.5 hidden md:block">
            {t("export.preset")}
          </div>

          {PRESET_ORDER.map((key) => {
            const tier = getQualityTierForPreset(key);
            const resolved = resolveExportDimensions(projectW, projectH, tier);
            const dynamicConfig = {
              ...PRESET_CONFIGS[key],
              resolution: `${resolved.width}×${resolved.height}`,
            };
            return (
              <ExportPresetCard
                key={key}
                presetKey={key}
                config={dynamicConfig}
                selected={preset === key}
                disabled={false}
                onSelect={() => setPreset(key)}
              />
            );
          })}

          {/* Media Engine status — bottom of sidebar */}
          {!platform.isCapacitor() && (
            <div className="hidden md:block mt-auto pt-3 border-t border-white/6">
              {ffmpegAvailable === null && (
                <div className="flex items-center gap-2 px-1">
                  <div className="w-2 h-2 rounded-full bg-text-muted/30 animate-pulse" />
                  <span className="text-[10px] text-text-muted">
                    正在检查导出引擎…
                  </span>
                </div>
              )}
              {ffmpegAvailable === true && (
                <div className="flex items-center gap-2 px-1">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_4px_--theme(--color-emerald-500/50)]" />
                  <span
                    className="text-[10px] text-text-muted truncate"
                    title={
                      cleanEngineVersion(ffmpegVersion)
                        ? `Clypra 媒体引擎（内置 · v${cleanEngineVersion(ffmpegVersion)})`
                        : "Clypra 媒体引擎（内置)"
                    }
                  >
                    {cleanEngineVersion(ffmpegVersion)
                      ? `导出引擎就绪（v${cleanEngineVersion(ffmpegVersion)}）`
                      : "导出引擎就绪"}
                  </span>
                </div>
              )}
              {ffmpegAvailable === false && (
                <div className="flex items-start gap-2 px-1">
                  <div className="w-2 h-2 rounded-full bg-destructive mt-0.5 shrink-0" />
                  <div>
                    <span className="text-[10px] font-medium text-destructive block">
                      导出引擎不可用
                    </span>
                    <span className="text-[9px] text-text-muted leading-tight block mt-0.5">
                      请重启 Clypra
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ─── Right Panel ────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* ═══ PHASE: Configure ═══ */}
          {phase === "configure" && (
            <>
              <div className="flex-1 p-5 space-y-5 overflow-y-auto">
                {/* Project Summary */}
                {project && (
                  <section>
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2.5">
                      Project
                    </h3>
                    <div className="rounded-lg border border-white/6 bg-white/2 p-3 space-y-0.5">
                      <div className="flex items-center justify-between py-1.5 min-h-[32px]">
                        <div className="flex items-center gap-2 text-text-muted">
                          <Film className="w-3.5 h-3.5" />
                          <span className="text-[12px]">名称</span>
                        </div>
                        {isEditingName ? (
                          <div className="flex items-center gap-1.5 flex-1 justify-end pl-4">
                            <input
                              type="text"
                              value={editNameValue}
                              onChange={(e) => setEditNameValue(e.target.value)}
                              onBlur={handleSaveName}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") handleSaveName();
                                if (e.key === "Escape") handleCancelRename();
                              }}
                              autoFocus
                              disabled={isRenaming}
                              maxLength={MAX_PROJECT_NAME_LENGTH}
                              className="w-full max-w-[180px] px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[12px] text-text-primary text-right focus:outline-none focus:border-accent focus:bg-white/8 transition-all"
                            />
                            <button
                              onClick={handleSaveName}
                              disabled={
                                isRenaming ||
                                !editNameValue.trim() ||
                                countGraphemes(editNameValue) >
                                  MAX_PROJECT_NAME_LENGTH
                              }
                              className="text-accent hover:text-accent-soft disabled:opacity-30 disabled:cursor-not-allowed p-1 rounded hover:bg-white/5 cursor-pointer flex items-center justify-center shrink-0"
                              title="保存名称"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={handleCancelRename}
                              disabled={isRenaming}
                              className="text-text-muted hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed p-1 rounded hover:bg-white/5 cursor-pointer flex items-center justify-center shrink-0"
                              title="取消"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => {
                              setEditNameValue(project.name);
                              setIsEditingName(true);
                            }}
                            className="group flex items-center gap-1.5 hover:text-accent text-[12px] font-medium text-text-primary transition-colors cursor-pointer text-right max-w-[240px] truncate"
                            title="点击重命名项目"
                          >
                            <span className="truncate">{project.name}</span>
                            <Pencil className="w-3.5 h-3.5 text-text-muted group-hover:text-accent opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        )}
                      </div>
                      <DetailRow
                        label="Duration"
                        value={formatDuration(sequenceDuration)}
                        icon={Clock}
                      />
                      <DetailRow
                        label="Canvas"
                        value={`${project.canvasWidth}×${project.canvasHeight}`}
                        icon={Monitor}
                      />
                      <DetailRow
                        label="Frame Rate"
                        value={`${project.frameRate} fps`}
                      />
                    </div>
                  </section>
                )}

                {/* Export Details */}
                <section>
                  <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2.5">
                    {t("export.settings")}
                  </h3>
                  <div className="rounded-lg border border-white/6 bg-white/2 p-3 space-y-0.5">
                    <DetailRow
                      label="Resolution"
                      value={`${resolvedWidth}×${resolvedHeight}`}
                      icon={Monitor}
                    />
                    <DetailRow
                      label="Codec"
                      value={selectedPreset.codecLabel}
                    />
                    <DetailRow
                      label="质量档位"
                      value={`CRF ${selectedPreset.crf} / ${selectedPreset.preset === "fast" ? "快速" : selectedPreset.preset === "slow" ? "高质" : "均衡"}`}
                    />
                    <DetailRow
                      label="Pixel Format"
                      value={selectedPreset.pixelFormat}
                    />
                    {/* FIX (BUG-5): Show the frame rate that will be used in the export */}
                    <DetailRow
                      label="Frame Rate"
                      value={`${project?.frameRate || 30} fps`}
                    />
                    <DetailRow
                      label={t("export.fileSize")}
                      value={estimatedFileSize}
                      icon={HardDrive}
                    />
                  </div>
                </section>

                {/* 输出/Sharing section */}
                {platform.isCapacitor() ? (
                  <section>
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2.5">
                      Mobile Export
                    </h3>
                    {mobileExportMode === "cloud" && (
                      <div className="rounded-lg border border-accent/20 bg-accent/2 p-4 flex gap-3 items-start">
                        <Cloud className="w-5 h-5 text-accent shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-semibold text-text-primary mb-1">
                            Cloud Rendering Fallback
                          </h4>
                          <p className="text-[11px] text-text-muted leading-relaxed">
                            On-device hardware encoding is unsupported or
                            disabled. We will render your project securely on
                            our Cloud Render Worker service and download the
                            finished MP4 video.
                          </p>
                        </div>
                      </div>
                    )}
                    {mobileExportMode === "clypra" && (
                      <div className="rounded-lg border border-amber-500/20 bg-amber-500/2 p-4 flex gap-3 items-start">
                        <Download className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <h4 className="text-xs font-semibold text-text-primary mb-1">
                            Project File Export Fallback
                          </h4>
                          <p className="text-[11px] text-text-muted leading-relaxed">
                            On-device encoding and Cloud Rendering are currently
                            unavailable. You can export the project metadata
                            file (.clypra) and open it on Clypra Desktop to
                            render it at full quality.
                          </p>
                        </div>
                      </div>
                    )}
                  </section>
                ) : (
                  <section>
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2.5">
                      输出
                    </h3>
                    <div className="flex items-center gap-2">
                      <div
                        className={`flex-1 flex items-center gap-2 px-3 py-2 rounded-lg border text-[12px] min-w-0 ${outputPath ? "border-white/8 bg-white/2 text-text-primary" : "border-white/6 bg-white/1 text-text-muted"}`}
                      >
                        <FolderOpen className="w-3.5 h-3.5 shrink-0 text-text-muted" />
                        <span className="truncate">
                          {displayPath || "尚未选择输出文件…"}
                        </span>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={handleSelect输出Path}
                        className="shrink-0 text-[12px]"
                      >
                        浏览…
                      </Button>
                    </div>
                  </section>
                )}

                {recentProjectExports.length > 0 && (
                  <section>
                    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-text-muted mb-2.5 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      最近导出
                    </h3>
                    <div className="rounded-lg border border-white/6 bg-white/2 divide-y divide-white/6">
                      {recentProjectExports.map((entry) => (
                        <div key={entry.id} className="px-3 py-2.5 text-[11px]">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-medium text-text-primary truncate" title={entry.outputPath}>
                              {entry.outputPath.split("/").pop() || entry.outputPath}
                            </span>
                            <span className="text-text-muted shrink-0">
                              {new Date(entry.exportedAt).toLocaleDateString()}
                            </span>
                          </div>
                          <div className="mt-1 text-text-muted">
                            {entry.degradedTextEffects.length > 0
                              ? `已使用基础排版（${entry.degradedTextEffects.length} 个特效）`
                              : `${entry.totalFrames.toLocaleString()} 帧`}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Empty timeline warning */}
                {sequenceDuration <= 0 && (
                  <div className="flex items-start gap-3 p-3 bg-amber-500/8 border border-amber-500/20 rounded-lg">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-medium text-amber-400">
                        {t("export.noContent")}
                      </p>
                      <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                        {t("export.addClipsPrompt")}
                      </p>
                    </div>
                  </div>
                )}

                {/* FFmpeg Warning (inline, only if missing and not on Capacitor) */}
                {ffmpegAvailable === false && !platform.isCapacitor() && (
                  <div className="flex items-start gap-3 p-3 bg-destructive/8 border border-destructive/20 rounded-lg">
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[12px] font-medium text-destructive">
                        导出引擎不可用
                      </p>
                      <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
                        无法初始化视频导出引擎。请重启 Clypra；若问题仍然存在，请联系支持。
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3 border-t border-white/6 flex items-center justify-end gap-2">
                <Button variant="ghost" onClick={onClose}>
                  {t("common.actions.cancel")}
                </Button>
                {platform.isCapacitor() ? (
                  <Button
                    variant="default"
                    onClick={
                      mobileExportMode === "cloud" ? handleCloudExport : handleExportProjectFile
                    }
                    disabled={sequenceDuration <= 0}
                    className="min-w-[150px]"
                    style={{
                      background:
                        sequenceDuration > 0
                          ? "linear-gradient(135deg, var(--color-accent), var(--color-accent-soft))"
                          : undefined,
                    }}
                  >
                    {mobileExportMode === "cloud" ? "Cloud Render Video" : "Export Project File"}
                  </Button>
                ) : (
                  <Button
                    variant="default"
                    onClick={() => handleExport(false)}
                    disabled={!canExport}
                    className="min-w-[100px]"
                    style={{
                      background: canExport
                        ? "linear-gradient(135deg, var(--color-accent), var(--color-accent-soft))"
                        : undefined,
                    }}
                  >
                    {t("common.actions.export")}
                  </Button>
                )}
              </div>
            </>
          )}

        </div>
      </div>
    </Modal>
  );
};
