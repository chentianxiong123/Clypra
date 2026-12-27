import type { RecoverySnapshot } from "@/core/runtime/CrashRecoveryService";
import { Dialog } from "radix-ui";
import "./bcut-transition.css";

interface CrashRecoveryDialogProps {
  isOpen: boolean;
  snapshot: RecoverySnapshot | null;
  isRestoring: boolean;
  onRestore: () => void;
  onDiscard: () => void;
}

export const CrashRecoveryDialog: React.FC<CrashRecoveryDialogProps> = ({
  isOpen,
  snapshot,
  isRestoring,
  onRestore,
  onDiscard,
}) => {
  if (!isOpen || !snapshot) return null;

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay
          id="crash-recovery-dialog-overlay"
          className="bcut-transition-overlay"
        />
        <Dialog.Content className="bcut-transition" aria-busy={isRestoring}>
          <Dialog.Title>恢复上次未保存的草稿？</Dialog.Title>
          <Dialog.Description>
            <strong>{snapshot.project.name}</strong>
            <br />
            上次保存：{new Date(snapshot.savedAt).toLocaleString("zh-CN")}
          </Dialog.Description>
          <footer>
            <button
              id="crash-recovery-restore-btn"
              className="primary"
              onClick={onRestore}
              disabled={isRestoring}
            >
              {isRestoring ? "正在恢复…" : "恢复草稿"}
            </button>
            <button
              id="crash-recovery-discard-btn"
              onClick={onDiscard}
              disabled={isRestoring}
            >
              放弃恢复
            </button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
