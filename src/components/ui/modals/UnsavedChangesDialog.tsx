import React, { useEffect } from "react";
import { Dialog } from "radix-ui";
import "./bcut-transition.css";
import { useI18n } from "@/i18n";

interface UnsavedChangesDialogProps {
  isOpen: boolean;
  projectName: string;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}

export const UnsavedChangesDialog: React.FC<UnsavedChangesDialogProps> = ({
  isOpen,
  projectName,
  isSaving,
  onSave,
  onDiscard,
  onCancel,
}) => {
  const { t } = useI18n();
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (isSaving) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        event.stopPropagation();
        onSave();
      }
    };

    window.addEventListener("keydown", handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
  }, [isOpen, isSaving, onCancel, onSave]);

  if (!isOpen) return null;

  return (
    <Dialog.Root open>
      <Dialog.Portal>
        <Dialog.Overlay
          id="unsaved-changes-dialog-overlay"
          className="bcut-transition-overlay"
        />
        <Dialog.Content className="bcut-transition" aria-busy={isSaving}>
          <Dialog.Title>{t("project.saveBeforeClose")}</Dialog.Title>
          <Dialog.Description>
            <strong>
              "{projectName || t("common.labels.untitledProject")}"
            </strong>
            <br />
            {t("project.closeWarning")}
          </Dialog.Description>
          <footer>
            <button
              id="unsaved-changes-cancel-btn"
              onClick={onCancel}
              disabled={isSaving}
            >
              {t("common.actions.cancel")}
            </button>
            <button
              id="unsaved-changes-discard-btn"
              onClick={onDiscard}
              disabled={isSaving}
            >
              {t("common.actions.dontSave")}
            </button>
            <button
              id="unsaved-changes-save-btn"
              className="primary"
              onClick={onSave}
              disabled={isSaving}
            >
              {t(isSaving ? "common.status.saving" : "common.actions.save")}
            </button>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
};
