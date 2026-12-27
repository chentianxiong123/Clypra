import {
  PlatformInterface,
  VideoMetadata,
  SelectedFile,
  ProjectSaveResult,
  RecentProjectEntry,
} from "../platform";
import { fromRustProject } from "@/types/serialization";

const PROJECTS_KEY = "clypra_web_projects";
const projectPayloadKey = (id: string) => `clypra_web_project_${id}`;

const DEMO_PROJECTS = [
  {
    id: "demo-travel",
    name: "旅行碎片 vlog",
    created_at: Date.now() - 1000 * 60 * 60 * 30,
    modified_at: Date.now() - 1000 * 60 * 60 * 6,
    aspect_ratio: "16:9",
    canvas_width: 1920,
    canvas_height: 1080,
    frame_rate: 30,
    duration: 186,
  },
  {
    id: "demo-dance",
    name: "舞蹈翻跳 60fps",
    created_at: Date.now() - 1000 * 60 * 60 * 74,
    modified_at: Date.now() - 1000 * 60 * 60 * 26,
    aspect_ratio: "9:16",
    canvas_width: 1080,
    canvas_height: 1920,
    frame_rate: 60,
    duration: 47,
  },
  {
    id: "demo-food",
    name: "深夜食堂 探店",
    created_at: Date.now() - 1000 * 60 * 60 * 120,
    modified_at: Date.now() - 1000 * 60 * 60 * 12,
    aspect_ratio: "16:9",
    canvas_width: 1920,
    canvas_height: 1080,
    frame_rate: 24,
    duration: 312,
  },
] as const;

const readStoredProjects = (): any[] => {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const writeStoredProjects = (projects: any[]) => {
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
};

const queryHasDemo = (): boolean => {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).has("demo");
};

export class WebPlatformAdapter implements PlatformInterface {
  type = "web" as const;

  isTauri() {
    return false;
  }

  isCapacitor() {
    return false;
  }

  convertFileSrc(path: string): string {
    return path;
  }

  async saveAndShareVideo(blob: Blob, filename: string): Promise<string> {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    return url;
  }

  async appDataDir(): Promise<string> {
    return "web://projects";
  }

  async appCacheDir(): Promise<string> {
    return "web://cache";
  }

  async joinPaths(...paths: string[]): Promise<string> {
    return paths.filter(Boolean).join("/");
  }

  async fileExists(path: string): Promise<boolean> {
    if (!path) return false;
    return (
      path.startsWith("blob:") ||
      path.startsWith("data:") ||
      path.startsWith("http:") ||
      path.startsWith("https:")
    );
  }

  async openFileDialog(options: {
    multiple?: boolean;
    directory?: boolean;
    filters?: { name: string; extensions: string[] }[];
  }): Promise<SelectedFile[] | null> {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = !!options.multiple;

      if (options.filters && options.filters.length > 0) {
        const exts = options.filters.flatMap((f) => f.extensions);
        input.accept = exts.map((ext) => `.${ext}`).join(",");
      }

      input.onchange = () => {
        if (!input.files || input.files.length === 0) {
          resolve(null);
          return;
        }
        const files: SelectedFile[] = [];
        for (let i = 0; i < input.files.length; i++) {
          const file = input.files[i];
          files.push({
            path: URL.createObjectURL(file),
            name: file.name,
            size: file.size,
          });
        }
        resolve(files);
      };

      input.oncancel = () => resolve(null);
      input.onerror = () => resolve(null);
      input.click();
    });
  }

  private entryFromPayload(payload: any): RecentProjectEntry {
    const project =
      payload.created_at !== undefined || payload.modified_at !== undefined
        ? fromRustProject(payload)
        : payload;
    return {
      ...project,
      kind: "ready",
      path: `projects/${payload.id}.json`,
      backupPath: `projects/${payload.id}.json.bak`,
      backupAvailable: false,
    };
  }

  async getRecentProjects(): Promise<RecentProjectEntry[]> {
    const stored = readStoredProjects();
    const demo = queryHasDemo() ? DEMO_PROJECTS : [];
    const merged = [...demo, ...stored].filter(
      (project, index, all) =>
        all.findIndex((candidate) => candidate.id === project.id) === index,
    );
    return merged
      .map((payload) => this.entryFromPayload(payload))
      .sort((a, b) =>
        a.kind === "ready" && b.kind === "ready"
          ? b.updatedAt - a.updatedAt
          : 0,
      );
  }

  async loadProject(path: string): Promise<string> {
    const id =
      path.replace(/\\/g, "/").split("/").pop()?.replace(/\.json$/, "") ?? "";
    const payload = localStorage.getItem(projectPayloadKey(id));
    if (!payload) {
      throw new Error(`Web preview has no saved project for ${id || path}`);
    }
    return payload;
  }

  async saveProject(payload: string): Promise<ProjectSaveResult> {
    const project = JSON.parse(payload);
    if (!project?.id) throw new Error("Project payload is missing an id");

    localStorage.setItem(projectPayloadKey(project.id), payload);
    writeStoredProjects([
      project,
      ...readStoredProjects().filter((p: any) => p.id !== project.id),
    ]);

    return {
      projectId: project.id,
      bytesWritten: new TextEncoder().encode(payload).byteLength,
      modifiedAt: project.modified_at ?? project.updatedAt ?? Date.now(),
      verified: true,
      verification: {
        primaryReadback: true,
        backupRotated: false,
      },
    };
  }

  async deleteProject(projectId: string): Promise<void> {
    localStorage.removeItem(projectPayloadKey(projectId));
    writeStoredProjects(
      readStoredProjects().filter((p: any) => p.id !== projectId),
    );
  }

  async renameProject(projectId: string, newName: string): Promise<void> {
    const content = await this.loadProject(`projects/${projectId}.json`);
    const project = JSON.parse(content);
    project.name = newName;
    project.modified_at = Date.now();
    await this.saveProject(JSON.stringify(project));
  }

  async getMediaMetadata(path: string): Promise<VideoMetadata> {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.src = this.convertFileSrc(path);
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = () => {
        resolve({
          duration: video.duration,
          width: video.videoWidth,
          height: video.videoHeight,
          fps: 30,
        });
      };

      video.onerror = () => reject(new Error("Failed to load video metadata"));
    });
  }

  async extractPosterFrame(path: string, duration: number, dpr: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const video = document.createElement("video");
      video.src = this.convertFileSrc(path);
      video.crossOrigin = "anonymous";
      video.muted = true;
      video.playsInline = true;

      video.onloadedmetadata = () => {
        video.currentTime = duration > 0 ? Math.min(0.1, duration / 2) : 0;
      };
      video.onseeked = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = video.videoWidth * (dpr || 1);
          canvas.height = video.videoHeight * (dpr || 1);
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            reject(new Error("Canvas context creation failed"));
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.7));
        } catch (e) {
          reject(e);
        }
      };

      video.onerror = () =>
        reject(new Error("Failed to load video frame for poster extraction"));
    });
  }

  async extractAudioArtwork(_path: string): Promise<string | undefined> {
    return undefined;
  }

  async saveRecording(_fileName: string, _data: Uint8Array): Promise<string> {
    throw new Error(
      "Screen/camera recording is not supported in the browser preview lane.",
    );
  }
}
