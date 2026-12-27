import { ProjectTransition } from "./ProjectTransition";

interface ClosingProjectModalProps {
  projectName: string;
  error: string | null;
  onComplete: () => void;
}

export function ClosingProjectModal({
  projectName,
  error,
  onComplete,
}: ClosingProjectModalProps) {
  return (
    <ProjectTransition
      title={error ? "关闭项目失败" : "正在保存并返回首页"}
      detail={error ?? projectName}
      onDismiss={error ? onComplete : undefined}
    />
  );
}
