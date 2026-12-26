import { lazy, Suspense, useEffect, useState } from "react";
import {
  Check,
  CircleUserRound,
  Home,
  Image,
  Keyboard,
  PanelsTopLeft,
  Settings,
  Smartphone,
  SquarePen,
  Upload,
} from "lucide-react";
import { DropdownMenu as Menu } from "radix-ui";
import { platform } from "@/core/platform";
import { hideNativeSurfaceWhenIdle } from "@/core/runtime/nativeSurfaceLifecycle";
import { isMacOSPlatform } from "@/lib/platform/windowPlatform";
import { useProjectStore } from "@/store/projectStore";
import { useSettingsStore } from "@/store/settingsStore";
import { useUIStore } from "@/store/uiStore";
import { MAX_PROJECT_NAME_LENGTH } from "@/types";
import { forceRepaintNativeProgramPreview } from "../preview/NativeProgramPreview";

const ExportDialog = lazy(() =>
  import("@/components/ui/ExportDialog").then((m) => ({
    default: m.ExportDialog,
  })),
);
const ThumbnailWorkspace = lazy(() =>
  import("@/features/creator-thumbnails/ThumbnailWorkspace").then((m) => ({
    default: m.ThumbnailWorkspace,
  })),
);

const layouts = { default: "默认", media: "素材优先" } as const;
export type BcutLayoutMode = keyof typeof layouts;

function DraftTitle() {
  const id = useProjectStore((s) => s.project?.id);
  const name = useProjectStore((s) => s.project?.name);
  const rename = useProjectStore((s) => s.renameProject);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const commit = async (value: string) => {
    setEditing(false);
    const next = value.trim();
    if (!id || !next || next === name) return;
    setSaving(true);
    try {
      await rename(id, next);
    } catch {
      // The store reports persistence errors and keeps the original name.
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="bcut-draft-title">
      {editing ? (
        <input
          autoFocus
          data-handles-escape
          aria-label="草稿名称"
          defaultValue={name}
          maxLength={MAX_PROJECT_NAME_LENGTH}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => void commit(e.currentTarget.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent.isComposing || e.keyCode === 229) return;
            if (e.key === "Escape") e.currentTarget.value = name ?? "";
            if (e.key === "Escape" || e.key === "Enter") e.currentTarget.blur();
          }}
        />
      ) : (
        <button
          type="button"
          disabled={!id || saving}
          aria-label="重命名草稿"
          title={name}
          onClick={() => setEditing(true)}
        >
          <span>{name || "未命名草稿"}</span>
          <SquarePen size={13} />
        </button>
      )}
    </div>
  );
}

interface Props {
  onRequestClose?: () => void;
  mode: BcutLayoutMode;
  onLayoutChange: (mode: BcutLayoutMode) => void;
}

export function BcutTopBar({ onRequestClose, mode, onLayoutChange }: Props) {
  const close = useProjectStore((s) => s.closeProject);
  const back = onRequestClose ?? close;
  const openSettings = useUIStore((s) => s.openSettingsModal);
  const setLayoutPreset = useSettingsStore((s) => s.setLayoutPreset);
  const transfer = useUIStore((s) => s.toggleTransferModal);
  const modalOpen = useUIStore(
    (s) => s.showSettingsModal || s.showTransferModal,
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<"export" | "cover" | null>(null);
  const overlayOpen = menuOpen || modalOpen || dialog !== null;
  useEffect(() => {
    if (overlayOpen) void hideNativeSurfaceWhenIdle().catch(() => undefined);
    else forceRepaintNativeProgramPreview();
  }, [overlayOpen]);

  return (
    <>
      <header
        className="bcut-workbench-topbar"
        data-tauri-drag-region
        data-mac={platform.type === "tauri" && isMacOSPlatform()}
      >
        <button
          type="button"
          className="bcut-brand"
          title="返回首页"
          onClick={() => back()}
        >
          <img src="/clypra.svg" alt="" width={22} height={22} />
          Clypra
        </button>
        <DraftTitle />
        <div className="bcut-top-actions">
          <Menu.Root onOpenChange={setMenuOpen}>
            <Menu.Trigger>
              <PanelsTopLeft size={15} />
              布局
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                className="bcut-top-menu"
                align="start"
                sideOffset={4}
              >
                <Menu.RadioGroup value={mode}>
                  {(Object.keys(layouts) as BcutLayoutMode[]).map((key) => (
                    <Menu.RadioItem
                      key={key}
                      value={key}
                      onSelect={() => onLayoutChange(key)}
                    >
                      <span>
                        <Menu.ItemIndicator>
                          <Check size={13} />
                        </Menu.ItemIndicator>
                      </span>
                      {layouts[key]}
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          {!platform.isCapacitor() && (
            <button type="button" onClick={() => openSettings("shortcuts")}>
              <Keyboard size={15} />
              快捷键
            </button>
          )}
          <button
            type="button"
            className="bcut-export"
            onClick={() => setDialog("export")}
          >
            <Upload size={14} />
            导出
          </button>
          <Menu.Root onOpenChange={setMenuOpen}>
            <Menu.Trigger aria-label="更多选项" title="更多选项">
              <CircleUserRound size={28} />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content
                className="bcut-top-menu"
                align="end"
                sideOffset={6}
              >
                <Menu.Item onSelect={() => openSettings("appearance")}>
                  <Settings size={14} />
                  设置
                </Menu.Item>
                <Menu.Item onSelect={() => transfer()}>
                  <Smartphone size={14} />
                  手机传片
                </Menu.Item>
                <Menu.Item onSelect={() => setDialog("cover")}>
                  <Image size={14} />
                  制作封面
                </Menu.Item>
                <Menu.Separator />
                <Menu.Item onSelect={() => setLayoutPreset("default")}>
                  <PanelsTopLeft size={14} />
                  切换到经典布局
                </Menu.Item>
                <Menu.Item onSelect={() => back()}>
                  <Home size={14} />
                  返回首页
                </Menu.Item>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
        </div>
      </header>
      <Suspense fallback={null}>
        {dialog === "export" && (
          <ExportDialog isOpen onClose={() => setDialog(null)} />
        )}
        {dialog === "cover" && (
          <ThumbnailWorkspace isOpen onClose={() => setDialog(null)} />
        )}
      </Suspense>
    </>
  );
}
