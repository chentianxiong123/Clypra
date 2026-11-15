import React, { useEffect, useState, useRef } from "react";
import { Video } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useProjectStore } from "@/store/projectStore";
import { useSettingsStore } from "@/store/settingsStore";
import type { AspectRatio, Project } from "@/types";
import type { RecentProjectEntry } from "@/core/platform/platform";
import { generateRandomProjectName } from "@/lib/project/projectNameGenerator";
import { MAX_PROJECT_NAME_LENGTH } from "@/types";
import { useUIStore } from "@/store/uiStore";
import { platform } from "@/core/platform";
import { DualRecordService } from "@/services/dualRecordService";
import { useRecordingStore } from "@/store/recordingStore";
import { useCameraStore } from "@/store/cameraStore";
import { CameraRecordingModal } from "@/components/ui/CameraRecordingModal";
import { BcutLaunchWorkspace } from "@/components/launch/BcutLaunchWorkspace";

interface LaunchScreenProps {
  onProjectCreate: (
    name: string,
    aspectRatio: AspectRatio,
    frameRate: 24 | 30 | 60,
    initialClipPaths?: string[],
  ) => void;
  onProjectOpen: (project: RecentProjectEntry) => void;
}

const graphemeSegmenter = new Intl.Segmenter("en", { granularity: "grapheme" });
const countGraphemes = (str: string): number =>
  Array.from(graphemeSegmenter.segment(str)).length;

const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export const LaunchScreen: React.FC<LaunchScreenProps> = ({
  onProjectCreate,
  onProjectOpen,
}) => {
  const { recentProjects, setRecentProjects, deleteProject, renameProject } =
    useProjectStore();
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [projectToRename, setProjectToRename] = useState<Project | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  const [isRecordOpen, setIsRecordOpen] = useState(false);
  const [recordOptions, setRecordOptions] = useState({
    audio: true,
    webcam: true,
    screen: true,
    screenType: "any" as "any" | "entire" | "window",
    resolution: "1080p" as "720p" | "1080p" | "4k",
    frameRate: 30 as 30 | 60,
  });
  // Recording active state lives in the global store so App.tsx can render the
  // floating widget overlay even after navigating away from LaunchScreen.
  const {
    isRecording,
    setIsRecording,
    seconds,
    setSeconds,
    setHasWebcam,
    setRecordingError,
    reset: resetRecording,
  } = useRecordingStore();
  const [previewError, setPreviewError] = useState<string | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const previewScreenVideoRef = useRef<HTMLVideoElement>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [audioDevices, setAudioDevices] = useState<
    { deviceId: string; label: string }[]
  >([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] =
    useState<string>("");
  const [previewKey, setPreviewKey] = useState(0);
  const micLevelRef = useRef<HTMLDivElement>(null);
  const [hasCameraHardware, setHasCameraHardware] = useState<boolean>(true);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);

  // Camera Mode state (standalone camera-only recording)
  const { openCameraModal } = useCameraStore();

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      if (!DualRecordService.getInstance().isRecording()) {
        DualRecordService.getInstance().cleanup();
      }
    };
  }, []);

  // Clean up timer when recording stops externally (screen track ended / recorder error)
  useEffect(() => {
    if (!isRecording && timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [isRecording]);

  // Enumerate audio and video input devices when recording modal is opened
  useEffect(() => {
    if (!isRecordOpen) return;

    const updateDevices = async () => {
      try {
        const audioDevs =
          await DualRecordService.getInstance().enumerateAudioDevices();
        const videoDevs =
          await DualRecordService.getInstance().enumerateVideoDevices();
        setAudioDevices(audioDevs);

        const hasCam = videoDevs.length > 0;
        setHasCameraHardware(hasCam);

        if (audioDevs.length > 0) {
          setSelectedAudioDeviceId((prev) => {
            if (prev && audioDevs.some((d) => d.deviceId === prev)) return prev;
            return audioDevs[0].deviceId;
          });
        } else {
          setSelectedAudioDeviceId("");
        }
      } catch (err) {
        console.error("[LaunchScreen] Enumerate devices failed:", err);
      }
    };

    updateDevices();
    navigator.mediaDevices.addEventListener("devicechange", updateDevices);
    return () => {
      navigator.mediaDevices.removeEventListener("devicechange", updateDevices);
    };
  }, [isRecordOpen]);

  // Coordinated camera, audio, and mic preview initialization
  useEffect(() => {
    if (!isRecordOpen || isRecording) return;

    if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
    if (previewScreenVideoRef.current)
      previewScreenVideoRef.current.srcObject = null;

    // Stop any existing sessions/previews to prevent multi-access conflicts
    DualRecordService.getInstance().stopPreview();
    DualRecordService.getInstance().stopScreenPreview();
    DualRecordService.getInstance().stopMicTest();
    setPreviewError(null);
    setCameraNotice(null);
    if (micLevelRef.current) {
      micLevelRef.current.style.width = "0%";
    }

    let animationFrameId: number;
    let active = true;

    const setupPreviews = async () => {
      try {
        // 1. Initialize camera/microphone preview stream
        const { stream, cameraError } =
          await DualRecordService.getInstance().startPreview(
            { webcam: recordOptions.webcam, audio: recordOptions.audio },
            selectedAudioDeviceId || undefined,
          );

        if (!active) return;

        if (cameraError) {
          setCameraNotice(cameraError);
          setRecordOptions((prev) => ({ ...prev, webcam: false }));
        }

        if (previewVideoRef.current && stream) {
          previewVideoRef.current.srcObject = stream;
        }

        // 2. Coordinated mic testing using the preview stream
        if (recordOptions.audio && stream) {
          await DualRecordService.getInstance().startMicTest(
            selectedAudioDeviceId,
          );
          if (!active) return;

          const pollLevel = () => {
            const level = DualRecordService.getInstance().getMicLevel();
            if (micLevelRef.current) {
              micLevelRef.current.style.width = `${level * 100}%`;
            }
            animationFrameId = requestAnimationFrame(pollLevel);
          };
          pollLevel();
        }
      } catch (err: any) {
        console.error("[LaunchScreen] Camera/microphone setup failed:", err);
        setPreviewError(
          err?.message ||
            "Could not access camera or microphone. Check System Preferences → Privacy.",
        );
      }
    };

    setupPreviews();

    return () => {
      active = false;
      cancelAnimationFrame(animationFrameId);
      if (!DualRecordService.getInstance().isRecording()) {
        if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
        if (previewScreenVideoRef.current)
          previewScreenVideoRef.current.srcObject = null;
        DualRecordService.getInstance().stopPreview();
        DualRecordService.getInstance().stopScreenPreview();
        DualRecordService.getInstance().stopMicTest();
      }
    };
  }, [
    isRecordOpen,
    recordOptions.webcam,
    recordOptions.audio,
    selectedAudioDeviceId,
    isRecording,
    previewKey,
  ]);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60)
      .toString()
      .padStart(2, "0");
    const s = (secs % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  const openRecordModal = () => {
    resetRecording();
    setIsRecordOpen(true);
  };

  const closeRecordModal = () => {
    if (isRecording) return;
    if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
    DualRecordService.getInstance().stopPreview();
    DualRecordService.getInstance().stopMicTest();
    setIsRecordOpen(false);
    setPreviewError(null);
  };

  const startCapture = async () => {
    try {
      setSeconds(0);
      setHasWebcam(recordOptions.webcam);

      // Release preview streams before starting recording streams to avoid hardware device collisions
      if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
      DualRecordService.getInstance().stopPreview();
      DualRecordService.getInstance().stopMicTest();

      // 1. Start recording streams first (must be called within the user gesture callback stack)
      await DualRecordService.getInstance().startRecording(
        {
          ...recordOptions,
          screenType:
            recordOptions.screenType === "any"
              ? undefined
              : recordOptions.screenType,
          audioDeviceId: selectedAudioDeviceId || undefined,
          resolution: recordOptions.resolution,
          frameRate: recordOptions.frameRate,
        },
        // Callback when recording is stopped externally (OS "Stop Sharing", recorder error)
        (reason, error) => {
          console.warn(
            `[LaunchScreen] Recording stopped externally: ${reason}`,
            error,
          );
          setRecordingError(error || "Recording stopped unexpectedly");
        },
      );

      // Detach preview stream from modal video element — App-level widget will re-attach it
      if (previewVideoRef.current) previewVideoRef.current.srcObject = null;
      setIsRecording(true);
      setIsRecordOpen(false);
      timerRef.current = setInterval(() => setSeconds((p) => p + 1), 1000);

      // 2. Save window geometry snapshot and resize window to float layout
      if (isTauri) {
        try {
          const { savePreRecordingWindowGeometry } =
            await import("@/lib/platform/windowState");
          await savePreRecordingWindowGeometry();

          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const { LogicalSize } = await import("@tauri-apps/api/dpi");
          const win = getCurrentWindow();
          if (await win.isMaximized()) {
            await win.unmaximize();
          }
          await win.setMinSize(null);
          await win.setSize(new LogicalSize(320, 420));
          await win.setMinSize(new LogicalSize(320, 420));
          await win.setAlwaysOnTop(true);
        } catch (winErr) {
          console.error("[LaunchScreen] Failed to set window size:", winErr);
        }
      }
    } catch (err: any) {
      console.error("[LaunchScreen] Start recording failed:", err);
      setPreviewError(
        `Failed to start recording: ${err?.message || err || "Check permissions."}`,
      );
      setPreviewKey((k) => k + 1); // Restart preview on cancel
    }
  };

  // stopCapture is handled by FloatingWidget (App.tsx renders FloatingWidget
  // when isRecording is true, replacing LaunchScreen entirely).
  // See FloatingWidget.handleStop for the actual stop logic.

  const menuRef = React.useRef<HTMLDivElement>(null);
  const { toggleSettingsModal } = useUIStore();

  useEffect(() => {
    const loadRecentProjects = async () => {
      try {
        const projects = await platform.getRecentProjects();
        setRecentProjects(projects);
      } catch (error) {
        console.error("Failed to load recent projects:", error);
      }
    };
    loadRecentProjects();
  }, [setRecentProjects]);

  const handleStartNewProject = () => {
    const { defaultFrameRate } = useSettingsStore.getState();
    const existingNames = recentProjects.map((p) => p.name);
    const projectName = generateRandomProjectName(existingNames);
    onProjectCreate(projectName, "16:9", defaultFrameRate);
  };

  const handleDeleteClick = (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setMenuOpen(null);
    setProjectToDelete(project);
  };

  const handleRenameClick = (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setMenuOpen(null);
    setProjectToRename(project);
    setRenameValue(project.name);
  };

  const handleConfirmRename = async () => {
    if (!projectToRename || !renameValue.trim()) return;
    setIsRenaming(true);
    try {
      await renameProject(projectToRename.id, renameValue.trim());
      setProjectToRename(null);
    } catch (error) {
      console.error("Failed to rename project:", error);
    } finally {
      setIsRenaming(false);
    }
  };

  const handleToggleMenu = (e: React.MouseEvent, projectId: string) => {
    e.stopPropagation();
    setMenuOpen((prev) => (prev === projectId ? null : projectId));
  };

  // Close menu when clicking outside
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  const handleConfirmDelete = async () => {
    if (!projectToDelete) return;
    setIsDeleting(true);
    try {
      await deleteProject(projectToDelete.id);
      setProjectToDelete(null);
    } catch (error) {
      console.error("Failed to delete project:", error);
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDate = (dateStr: string | number) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays} days ago`;
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="w-full h-full bg-bg flex flex-col overflow-hidden">
      <BcutLaunchWorkspace
        recentProjects={recentProjects}
        menuOpen={menuOpen}
        menuRef={menuRef}
        onProjectOpen={onProjectOpen}
        onStartNewProject={handleStartNewProject}
        onOpenRecord={openRecordModal}
        onOpenCamera={openCameraModal}
        onOpenTransfer={() => useUIStore.getState().setTransferModal(true)}
        onOpenSettings={toggleSettingsModal}
        onRename={handleRenameClick}
        onDelete={handleDeleteClick}
        onToggleMenu={handleToggleMenu}
      />

      {/* Rename Modal */}
      <Modal
        isOpen={!!projectToRename}
        onClose={() => setProjectToRename(null)}
        title="Rename Project"
      >
        <div className="p-5 space-y-4">
          <div>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleConfirmRename();
              }}
              autoFocus
              className="w-full px-3 py-2 rounded-lg bg-bg border border-border text-sm text-text-primary focus:outline-none focus:border-accent transition-colors"
              placeholder="Project name"
            />
            <div className="flex justify-end mt-1">
              <span
                className={`text-[10px] font-medium ${countGraphemes(renameValue) > MAX_PROJECT_NAME_LENGTH ? "text-danger" : "text-text-muted/60"}`}
              >
                {countGraphemes(renameValue)}/{MAX_PROJECT_NAME_LENGTH}
              </span>
            </div>
          </div>
          <div className="flex gap-3 justify-end pt-2">
            <Button
              variant="ghost"
              onClick={() => setProjectToRename(null)}
              disabled={isRenaming}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              onClick={handleConfirmRename}
              disabled={
                isRenaming ||
                !renameValue.trim() ||
                countGraphemes(renameValue) > MAX_PROJECT_NAME_LENGTH
              }
            >
              {isRenaming ? "Renaming..." : "Rename"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={!!projectToDelete}
        onClose={() => setProjectToDelete(null)}
        title="Delete Project"
      >
        <div className="p-5 space-y-4">
          <p className="text-sm text-text-primary">
            Are you sure you want to delete{" "}
            <strong>{projectToDelete?.name}</strong>?
          </p>
          <p className="text-xs text-text-muted">
            This action cannot be undone. All project data will be permanently
            deleted.
          </p>

          <div className="flex gap-3 justify-end pt-2">
            <Button
              variant="secondary"
              className="cursor-pointer"
              onClick={() => setProjectToDelete(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-danger hover:bg-danger/80 cursor-pointer"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Recording Modal ───────────────────────────────── */}
      {isRecordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4 overflow-y-auto">
          <div
            className="w-full max-w-130 max-h-[88vh] rounded-2xl p-5 shadow-2xl flex flex-col gap-3.5 text-slate-100 border border-white/10 overflow-y-auto"
            style={{
              background:
                "linear-gradient(160deg, var(--clypra-surface-floating) 0%, var(--clypra-surface-app) 100%)",
            }}
          >
            {/* Header */}
            <div className="flex items-center justify-between flex-shrink-0">
              <h3 className="text-base font-bold flex items-center gap-2 text-white">
                <span className="flex items-center justify-center w-7 h-7 rounded-full bg-red-500/15 border border-red-500/30">
                  <Video className="w-3.5 h-3.5 text-red-400" />
                </span>
                Record Screen & Camera
              </h3>
              <button
                onClick={closeRecordModal}
                disabled={isRecording}
                className="text-slate-500 hover:text-slate-300 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                ✕
              </button>
            </div>

            {/* Live Preview */}
            <div className="relative h-36 rounded-xl bg-surface-app border border-text-primary/10 overflow-hidden flex-shrink-0">
              {/* Screen preview (fills the background) */}
              {recordOptions.screen && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-surface-app border border-text-primary/5">
                  <div className="flex flex-col items-center justify-center text-slate-500 gap-2">
                    <span className="text-4xl">🖥️</span>
                    <span className="text-xs font-semibold text-slate-400">
                      Screen Capture Enabled
                    </span>
                    <span className="text-[10px] text-slate-500">
                      System picker will prompt when recording starts
                    </span>
                  </div>
                </div>
              )}

              {/* Webcam preview (floating bubble at the bottom corner if screen is also active, otherwise fills layout) */}
              {recordOptions.webcam && (
                <div
                  className={
                    recordOptions.screen
                      ? "absolute bottom-3 right-3 w-32 aspect-video rounded-lg overflow-hidden border border-white/20 shadow-2xl bg-black"
                      : "w-full h-full"
                  }
                >
                  <video
                    ref={previewVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                </div>
              )}

              {/* Placeholder text if neither is active */}
              {!recordOptions.screen && !recordOptions.webcam && (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 gap-2">
                  <span className="text-3xl">🎙️</span>
                  <span className="text-xs font-medium">
                    Recording Audio Only
                  </span>
                </div>
              )}

              {/* Camera notice banner */}
              {cameraNotice && (
                <div className="absolute top-2 left-2 right-2 z-20 bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] px-3 py-1.5 rounded-lg flex items-center justify-between backdrop-blur-sm">
                  <span>📷 {cameraNotice}</span>
                  <button
                    onClick={() => setCameraNotice(null)}
                    className="text-amber-400 hover:text-amber-200"
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Error banner */}
              {previewError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center px-8 bg-black/80">
                  <span className="text-2xl">⚠️</span>
                  <p className="text-sm text-red-400 leading-relaxed max-w-xs">
                    {previewError}
                  </p>
                </div>
              )}
              {/* REC badge */}
              {isRecording && (
                <div className="absolute top-3 left-3 bg-red-600 text-white text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                  REC {formatTime(seconds)}
                </div>
              )}
            </div>

            {/* Options */}
            <div className="grid grid-cols-3 gap-3">
              {(
                [
                  {
                    key: "screen" as const,
                    label: "Capture Screen",
                    icon: "🖥️",
                  },
                  { key: "webcam" as const, label: "Camera", icon: "📷" },
                  { key: "audio" as const, label: "Microphone", icon: "🎙️" },
                ] as const
              ).map(({ key, label, icon }) => (
                <label
                  key={key}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border select-none transition-all ${
                    recordOptions[key]
                      ? "bg-accent/10 border-accent/40 text-white"
                      : "bg-white/4 border-white/8 text-slate-400 opacity-60"
                  } ${
                    isRecording
                      ? "opacity-40 cursor-not-allowed pointer-events-none"
                      : "cursor-pointer hover:bg-white/8"
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={recordOptions[key]}
                    onChange={(e) =>
                      setRecordOptions({
                        ...recordOptions,
                        [key]: e.target.checked,
                      })
                    }
                    disabled={isRecording}
                  />
                  <span className="text-xl">{icon}</span>
                  <span className="text-xs font-semibold">{label}</span>
                </label>
              ))}
            </div>

            {/* Screen Capture Source selector */}
            {recordOptions.screen && !isRecording && (
              <div className="flex flex-col gap-2 p-3 rounded-xl bg-white/4 border border-white/8 text-slate-300">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Screen Capture Source
                </div>
                <select
                  value={recordOptions.screenType}
                  onChange={(e) =>
                    setRecordOptions({
                      ...recordOptions,
                      screenType: e.target.value as any,
                    })
                  }
                  className="w-full bg-surface-app border border-text-primary/10 rounded-lg px-3 py-1.5 text-xs text-text-primary focus:outline-none focus:border-accent/40 cursor-pointer"
                >
                  <option value="any">
                    Standard System Picker (Let me choose)
                  </option>
                  <option value="entire">优先整个显示器</option>
                  <option value="window">优先应用程序窗口</option>
                </select>
              </div>
            )}

            {/* Quality Presets: Resolution & Frame Rate */}
            {!isRecording && (
              <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-white/4 border border-white/8 text-slate-300">
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Resolution
                  </span>
                  <div className="grid grid-cols-3 gap-1 bg-surface-app p-1 rounded-lg border border-text-primary/10">
                    {(["720p", "1080p", "4k"] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() =>
                          setRecordOptions({
                            ...recordOptions,
                            resolution: res,
                          })
                        }
                        className={`py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                          recordOptions.resolution === res
                            ? "bg-accent text-white shadow-sm"
                            : "text-slate-400 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {res.toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Frame Rate
                  </span>
                  <div className="grid grid-cols-2 gap-1 bg-surface-app p-1 rounded-lg border border-text-primary/10">
                    {([30, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() =>
                          setRecordOptions({ ...recordOptions, frameRate: fps })
                        }
                        className={`py-1 rounded text-[11px] font-bold transition-all cursor-pointer ${
                          recordOptions.frameRate === fps
                            ? "bg-accent text-white shadow-sm"
                            : "text-slate-400 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {fps} 帧/秒
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Mic Testing & Selection */}
            {recordOptions.audio && !isRecording && (
              <div className="flex flex-col gap-2 p-3 rounded-xl bg-white/4 border border-white/8 text-slate-300">
                <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Microphone Source</span>
                  {audioDevices.length > 0 && (
                    <span className="text-emerald-400 font-bold flex items-center gap-1.5 animate-pulse">
                      ● Live Testing
                    </span>
                  )}
                </div>

                {audioDevices.length > 0 ? (
                  <div className="flex flex-col gap-2.5">
                    <select
                      value={selectedAudioDeviceId}
                      onChange={(e) => setSelectedAudioDeviceId(e.target.value)}
                      className="w-full bg-surface-app border border-text-primary/10 rounded-lg px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent/40 cursor-pointer"
                    >
                      {audioDevices.map((d) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label}
                        </option>
                      ))}
                    </select>

                    {/* Live Meter */}
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] text-slate-400 font-medium">
                        Input level:
                      </span>
                      <div className="flex-1 h-2 rounded-full bg-surface-app overflow-hidden flex items-center p-0.5 border border-text-primary/5">
                        <div
                          ref={micLevelRef}
                          className="h-full rounded-full transition-all duration-75"
                          style={{
                            width: "0%",
                            background:
                              "linear-gradient(90deg, var(--clypra-status-success) 0%, var(--clypra-status-success) 70%, var(--clypra-status-warning) 85%, var(--clypra-status-error) 100%)",
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    No microphone devices found.
                  </p>
                )}
              </div>
            )}

            {/* CTA */}
            <div className="pt-1">
              <button
                onClick={startCapture}
                disabled={
                  !recordOptions.screen &&
                  !recordOptions.webcam &&
                  !recordOptions.audio
                }
                className="w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-500 active:bg-red-700 text-white font-bold text-sm flex items-center justify-center gap-2.5 transition-colors shadow-lg shadow-red-900/30 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-red-600"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white" />
                Start Capture
              </button>
              {!recordOptions.screen &&
              !recordOptions.webcam &&
              !recordOptions.audio ? (
                <p className="text-center text-xs text-amber-400/80 mt-3">
                  Enable at least one source to start recording.
                </p>
              ) : (
                <p className="text-center text-xs text-slate-500 mt-3">
                  The recording will automatically open as a new project in the
                  editor.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Camera Recording Modal ──────────────────────────────── */}
      <CameraRecordingModal
        onRecordingComplete={(filePath, aspectRatio) => {
          const { defaultFrameRate } = useSettingsStore.getState();
          onProjectCreate("Camera Recording", aspectRatio, defaultFrameRate, [
            filePath,
          ]);
        }}
      />
    </div>
  );
};
