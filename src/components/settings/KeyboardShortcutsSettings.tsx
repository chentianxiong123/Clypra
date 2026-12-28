import React, { useState, useCallback } from "react";
import { RotateCcw, Search, AlertTriangle } from "lucide-react";
import { useShortcutStore, formatBinding, getShortcutCategories, buildInitialShortcuts, type KeyBinding, PRESET_NAME_MAP, type ShortcutPreset } from "@/store/shortcutStore";

const ACTION_LABELS: Record<string, string> = {
  "Add New Track": "添加轨道",
  "Add Timeline Marker": "添加时间线标记",
  "Clear Selection": "清除选择",
  "Copy Selected Clips": "复制所选片段",
  "Delete Left of Playhead": "删除播放头左侧",
  "Delete Right of Playhead": "删除播放头右侧",
  "Deselect All Clips": "取消全选片段",
  "Duplicate Selected Clips": "快速复制片段",
  "Exit Source Mode": "退出源素材模式",
  "Group Selected Clips": "组合所选片段",
  "Mark In Point (Source)": "源素材入点",
  "Mark Out Point (Source)": "源素材出点",
  "Nudge Left 1 Frame": "向左微移 1 帧",
  "Nudge Left 10 Frames": "向左微移 10 帧",
  "Nudge Right 1 Frame": "向右微移 1 帧",
  "Nudge Right 10 Frames": "向右微移 10 帧",
  "Pack Track (Remove Gaps)": "打包轨道（移除空隙）",
  "Paste Clips": "粘贴片段",
  Pause: "暂停",
  "Play / Pause": "播放 / 暂停",
  Redo: "重做",
  "Redo (Alt)": "重做（Alt）",
  "Roll Cut Point (Hold N + Arrow)": "滚动剪切点（按住 N + 方向键）",
  "Select All Clips": "全选片段",
  "Select Clip on Track Above": "选择上方轨道片段",
  "Select Clip on Track Below": "选择下方轨道片段",
  "Shuttle Forward (1x / 2x / 4x)": "快进（1x / 2x / 4x）",
  "Shuttle Reverse / Slow Down": "快退 / 慢放",
  "Slide Clip (Hold U + Arrow)": "滑动片段（按住 U + 方向键）",
  "Slip Clip (Hold Y + Arrow)": "滑移片段（按住 Y + 方向键）",
  "Split All at Playhead": "在播放头全部分割",
  "Split Selected at Playhead": "分割所选片段",
  "Split at Playhead": "在播放头分割",
  "Step Back One Frame": "后退一帧",
  "Step Forward One Frame": "前进一帧",
  "Swap Clips": "交换片段",
  "Toggle Ripple Edit": "切换波纹编辑",
  "Toggle Track Lock": "切换轨道锁定",
  "Toggle Track Mute": "切换轨道静音",
  "Toggle Track Visibility": "切换轨道可见",
  Undo: "撤销",
  "Zoom In Timeline": "时间线放大",
  "Zoom Out Timeline": "时间线缩小",
};

const CATEGORY_LABELS: Record<string, string> = {
  Edit: "编辑",
  Nudge: "微移",
  Navigation: "导航",
  "Source Mode": "源素材",
  Timeline: "时间线",
  Track: "轨道",
  Transport: "播放",
};

// ─── Capture Input ─────────────────────────────────────────────────────────

interface CaptureInputProps {
  onCapture: (binding: KeyBinding) => void;
  onCancel: () => void;
}

function CaptureInput({ onCapture, onCancel }: CaptureInputProps) {
  const [captured, setCaptured] = useState<KeyBinding | null>(null);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      e.preventDefault();
      e.stopPropagation();

      // Ignore bare modifier presses
      if (["Control", "Meta", "Shift", "Alt"].includes(e.key)) return;
      if (e.key === "Escape") {
        onCancel();
        return;
      }

      const binding: KeyBinding = {
        key: e.key === " " ? "Space" : e.key,
        ctrl: e.ctrlKey || e.metaKey || undefined,
        shift: e.shiftKey || undefined,
        alt: e.altKey || undefined,
      };

      // Clean up undefined
      if (!binding.ctrl) delete binding.ctrl;
      if (!binding.shift) delete binding.shift;
      if (!binding.alt) delete binding.alt;

      setCaptured(binding);
      onCapture(binding);
    },
    [onCapture, onCancel]
  );

  return (
    <input
      autoFocus
      data-handles-escape
      readOnly
      onKeyDown={handleKeyDown}
      onBlur={onCancel}
      value={captured ? formatBinding(captured) : ""}
      placeholder="按下键盘…"
      className="w-full px-2 py-1 text-[11px] font-mono rounded-md bg-accent/10 border border-accent/50 text-accent placeholder:text-accent/50 focus:outline-none focus:border-accent text-center cursor-pointer"
    />
  );
}

// ─── Single shortcut row ───────────────────────────────────────────────────

interface ShortcutRowProps {
  id: string;
  label: string;
  binding: KeyBinding;
  defaultBinding: KeyBinding;
  conflictWith: string | null;
  onEdit: (id: string) => void;
  onReset: (id: string) => void;
  isEditing: boolean;
  onCapture: (id: string, binding: KeyBinding) => void;
  onCancelEdit: () => void;
}

function ShortcutRow({
  id,
  label,
  binding,
  defaultBinding,
  conflictWith,
  onEdit,
  onReset,
  isEditing,
  onCapture,
  onCancelEdit,
}: ShortcutRowProps) {
  const isModified = formatBinding(binding) !== formatBinding(defaultBinding);

  const name = ACTION_LABELS[label] ?? label;
  return (
    <div className="shortcut-row">
      <span className="text-right">
        {name}
        {conflictWith && <AlertTriangle aria-label="冲突" className="inline ml-1 size-3 text-amber-400" />}
      </span>
      <div className="shortcut-field">
        {isEditing ? (
          <CaptureInput onCapture={(b) => onCapture(id, b)} onCancel={onCancelEdit} />
        ) : (
          <button aria-label={name} title="重新绑定" onClick={() => onEdit(id)}>
            {formatBinding(binding).split(" ").join(" + ")}
          </button>
        )}
        {isModified && !isEditing && (
          <button title="恢复默认" aria-label={name + "恢复默认"} onClick={() => onReset(id)}>
            <RotateCcw size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

export function KeyboardShortcutsSettings({ onClose }: { onClose?: () => void }) {
  const saved = useShortcutStore();
  const [shortcuts, setShortcuts] = useState(saved.shortcuts);
  const [activePreset, setPreset] = useState(saved.activePreset);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const categories = getShortcutCategories();
  const [active, setActive] = useState(categories[0]);
  const list = React.useRef<HTMLDivElement>(null);
  const dirty = saved.shortcuts !== shortcuts;

  // Build conflict map: for each action id, which other action has the same binding?
  const conflictMap = React.useMemo(() => {
    const bindingIndex: Record<string, string> = {};
    const result: Record<string, string | null> = {};

    for (const action of Object.values(shortcuts)) {
      const key = formatBinding(action.binding);
      if (bindingIndex[key] && bindingIndex[key] !== action.id) {
        // Both sides conflict
        result[action.id] = bindingIndex[key];
        result[bindingIndex[key]] = action.id;
      } else {
        bindingIndex[key] = action.id;
        if (result[action.id] === undefined) result[action.id] = null;
      }
    }

    return result;
  }, [shortcuts]);

  function update(id: string, binding: KeyBinding) {
    setShortcuts(prev => ({ ...prev, [id]: { ...prev[id], binding } }));
    setEditingId(null);
  }

  function selectPreset(preset: ShortcutPreset) {
    setPreset(preset);
    setShortcuts(buildInitialShortcuts(preset));
  }

  const query = searchQuery.trim().toLowerCase();
  const matches = Object.values(shortcuts).filter(action => !query ||
    [action.label, ACTION_LABELS[action.label], formatBinding(action.binding)]
      .some(value => value?.toLowerCase().includes(query)));

  return (
    <div className={onClose ? "shortcut-editor standalone" : "shortcut-editor"}>
      <nav aria-label="快捷键分类">
        <select aria-label="快捷键方案" title={PRESET_NAME_MAP[activePreset]} value={activePreset} onChange={e => selectPreset(e.target.value as ShortcutPreset)}>
          <option value="clypra">Clypra 默认</option>
          <option value="premiere">Premiere Pro</option>
          <option value="finalcut">Final Cut Pro</option>
          <option value="davinci">DaVinci</option>
        </select>
        {categories.map(category => (
          <button key={category} aria-pressed={!query && active === category} onClick={() => {
            setSearchQuery("");
            setActive(category);
            requestAnimationFrame(() => {
              const panel = list.current;
              const section = panel?.querySelector<HTMLElement>('[data-category="' + category + '"]');
              if (panel && section) panel.scrollTop = section.offsetTop;
            });
          }}>{CATEGORY_LABELS[category] ?? category}</button>
        ))}
      </nav>
      <div ref={list} className="shortcut-list" onScroll={event => {
        if (query) return;
        const panel = event.currentTarget;
        const sections = Array.from(panel.querySelectorAll<HTMLElement>("[data-category]"));
        const current = sections.reverse().find(section => section.offsetTop <= panel.scrollTop + 1);
        if (current?.dataset.category) setActive(current.dataset.category);
      }}>
        {!matches.length && <p className="text-center py-6">没有匹配的快捷键</p>}
        {categories.map(category => {
          const actions = matches.filter(action => action.category === category);
          return actions.length ? (
            <section key={category} data-category={category}>
              <h4>{CATEGORY_LABELS[category] ?? category}</h4>
              {actions.map(action => (
                <ShortcutRow key={action.id} {...action} conflictWith={conflictMap[action.id] ?? null}
                  isEditing={editingId === action.id} onEdit={setEditingId} onCancelEdit={() => setEditingId(null)}
                  onCapture={update} onReset={id => update(id, shortcuts[id].defaultBinding)} />
              ))}
            </section>
          ) : null;
        })}
      </div>
      <footer>
        <label className="relative mr-auto min-w-0">
          <Search className="absolute left-2 top-2 size-3.5" />
          <input type="search" aria-label="搜索快捷键" placeholder="搜索快捷键…" value={searchQuery}
            onChange={e => { setSearchQuery(e.target.value); if (list.current) list.current.scrollTop = 0; }} />
        </label>
        <button title="全部重置" aria-label="全部重置" onClick={() => selectPreset("clypra")}><RotateCcw size={14} /></button>
        <button onClick={() => {
          if (onClose) return onClose();
          setPreset(saved.activePreset);
          setShortcuts(saved.shortcuts);
        }}>取消</button>
        <button onClick={() => {
          if (dirty) useShortcutStore.setState({ shortcuts, activePreset });
          onClose?.();
        }}>确认</button>
      </footer>
    </div>
  );
}
