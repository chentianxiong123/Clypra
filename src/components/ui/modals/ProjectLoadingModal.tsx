import {
  useProjectStore,
  type ProjectInitializationPhase,
} from "@/store/projectStore";
import { ProjectTransition } from "./ProjectTransition";

const titles: Record<ProjectInitializationPhase, string> = {
  preparing: "正在准备项目",
  "loading-assets": "正在加载素材",
  "hydrating-timeline": "正在加载时间线",
  "warming-text": "正在加载字体",
  "starting-preview": "正在启动预览",
  "verifying-media": "正在检查素材",
  closing: "正在关闭项目",
  error: "打开项目失败",
};

export function ProjectLoadingModal() {
  const state = useProjectStore((s) => s.projectInitialization);
  const clear = useProjectStore((s) => s.clearProjectInitialization);
  if (!state) return null;
  const failed = state.phase === "error";
  return (
    <ProjectTransition
      title={titles[state.phase]}
      detail={failed ? state.error || state.projectName : state.projectName}
      progress={failed ? undefined : state.progress}
      onDismiss={failed ? clear : undefined}
    />
  );
}
