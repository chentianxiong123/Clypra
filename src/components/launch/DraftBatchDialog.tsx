import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useProjectStore } from "@/store/projectStore";
import type { RecentProjectEntry } from "@/core/platform/platform";

interface Props {
  projects: RecentProjectEntry[];
  onClose: () => void;
}

export function DraftBatchDialog({ projects, onClose }: Props) {
  const deleteProject = useProjectStore((s) => s.deleteProject);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ready = projects.filter((p) => p.kind === "ready");
  const checked = ready.filter((p) => selected.includes(p.id));
  const all = ready.length > 0 && checked.length === ready.length;

  async function removeSelected() {
    if (busy || !checked.length) return;
    setBusy(true);
    const remaining: string[] = [];
    // Each deletion rewrites the local project index. Keep writes sequential.
    for (const project of checked) {
      try {
        await deleteProject(project.id);
      } catch {
        remaining.push(project.id);
      }
    }
    if (!remaining.length) return onClose();
    setSelected(remaining);
    setFailed(true);
    setConfirming(false);
    setBusy(false);
  }

  return (
    <Modal isOpen title={confirming ? "确认删除草稿" : "批量处理"}
      onClose={() => { if (!busy) onClose(); }}>
      <div className="space-y-4 p-5 text-sm text-text-primary">
        {confirming ? (
          <p>将永久删除 {checked.length} 个草稿，无法撤销。</p>
        ) : (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={all} disabled={!ready.length}
              onChange={() => setSelected(all ? [] : ready.map((p) => p.id))} />
            全选（已选 {checked.length}/{ready.length}）
          </label>
        )}
        {failed && !confirming && <p role="alert">部分草稿删除失败，已保留选中项。</p>}
        <div className="max-h-[40vh] overflow-y-auto">
          {(confirming ? checked : ready).map((project) => (
            <label key={project.id} className="flex items-center gap-2 py-2">
              {!confirming && (
                <input type="checkbox" checked={selected.includes(project.id)}
                  onChange={(event) => setSelected(event.target.checked
                    ? [...selected, project.id] : selected.filter((id) => id !== project.id))} />
              )}
              <span className="truncate" title={project.name}>{project.name}</span>
              <span className="ml-auto shrink-0 text-xs text-text-muted">
                {new Date(project.updatedAt ?? project.createdAt).toLocaleDateString("zh-CN")}
              </span>
            </label>
          ))}
        </div>
        <div className="flex justify-end gap-3">
          <Button variant="secondary" disabled={busy}
            onClick={() => confirming ? setConfirming(false) : onClose()}>
            {confirming ? "返回" : "取消"}
          </Button>
          <Button disabled={!checked.length || busy} className="bg-danger hover:bg-danger/80"
            onClick={() => confirming ? removeSelected() : setConfirming(true)}>
            {busy ? "删除中…" : confirming ? "确认删除" : "删除所选"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
