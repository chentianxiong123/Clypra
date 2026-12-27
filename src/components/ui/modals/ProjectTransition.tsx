import { Dialog } from "radix-ui";
import { AlertCircle, LoaderCircle } from "lucide-react";
import "./bcut-transition.css";

type TransitionProps = {
  title: string;
  detail: string;
  progress?: number;
  action?: string;
  onDismiss?: () => void;
};

export function ProjectTransition({
  title,
  detail,
  progress,
  action = "关闭",
  onDismiss,
}: TransitionProps) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) onDismiss?.();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="bcut-transition-overlay" />
        <Dialog.Content
          className="bcut-transition"
          role={onDismiss ? "alertdialog" : "dialog"}
          aria-busy={!onDismiss}
          onPointerDownOutside={(e) => e.preventDefault()}
        >
          <Dialog.Title>
            {onDismiss ? (
              <AlertCircle size={16} />
            ) : (
              <LoaderCircle size={16} className="motion-safe:animate-spin" />
            )}
            {title}
            {progress !== undefined && <span>{Math.round(progress)}%</span>}
          </Dialog.Title>
          <Dialog.Description>{detail}</Dialog.Description>
          {progress !== undefined && (
            <progress aria-label="项目进度" value={progress} max={100} />
          )}
          {onDismiss && (
            <footer>
              <Dialog.Close className="primary">{action}</Dialog.Close>
            </footer>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
