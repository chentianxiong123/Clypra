import React, { useState } from "react";
import { ChevronRight } from "lucide-react";
import { useTransportControls } from "@/hooks/usePlaybackClock";
import { useTimelineStore } from "@/store/timelineStore";
import { useProjectStore } from "@/store/projectStore";
import { useUIStore } from "@/store/uiStore";
import { getPlatformType } from "@/core/platform";
import { formatEditorTimecode } from "@/lib/media/projectThumbnail";
import {
  BcutPropertiesPanel,
  type BcutInspectorTab,
} from "./BcutPropertiesPanel";

const DraftInspector: React.FC = () => {
  const [tab, setTab] = useState("草稿参数");
  const name = useProjectStore((s) => s.project?.name);
  const markers = useTimelineStore((s) => s.markers);
  const { seek } = useTransportControls();
  return (
    <>
      <div className="bcut-clip-tabs">
        {["草稿参数", "标记"].map((label) => (
          <button
            key={label}
            type="button"
            aria-pressed={tab === label}
            className={`bcut-clip-tab ${tab === label ? "active" : ""}`}
            onClick={() => setTab(label)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="bcut-properties bcut-draft-details">
        {tab === "草稿参数" ? (
          <dl>
            <dt>草稿名称：</dt>
            <dd>{name}</dd>
            <dt>保存位置：</dt>
            <dd>
              {getPlatformType() === "web" ? "浏览器本地存储" : "本地草稿箱"}
            </dd>
          </dl>
        ) : markers.length ? (
          markers.map((marker) => (
            <button
              type="button"
              key={marker.id}
              onClick={() =>
                seek(marker.time, { source: "bcut-marker", mode: "seek" })
              }
            >
              <span>{formatEditorTimecode(marker.time)}</span>
              {marker.name}
            </button>
          ))
        ) : (
          <div className="bcut-properties-empty-state">暂无标记</div>
        )}
      </div>
    </>
  );
};

export function BcutInspector({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const [inspectorTab, setInspectorTab] = useState<BcutInspectorTab>("basic");
  const selectedId = useUIStore((s) => s.selectedClipIds[0]);
  const selectedClip = useTimelineStore((s) =>
    s.clips.find((c) => c.id === selectedId),
  );
  const tabs = ([
    ["basic", "画面"],
    ["audio", "音频"],
    ["speed", "变速"],
    ["color", "调色"],
    ["info", "片段信息"],
  ] as const).filter(([id]) =>
    selectedClip?.kind !== "audio" || (id !== "basic" && id !== "color"),
  );
  const activeTab = tabs.some(([id]) => id === inspectorTab)
    ? inspectorTab
    : tabs[0][0];
  return (
    <aside className="bcut-right" data-properties-panel aria-label="属性面板">
      {!collapsed && (
        <button
          className="bcut-media-collapse"
          type="button"
          aria-label="收起属性面板"
          title="收起属性面板"
          onClick={onToggle}
        >
          <ChevronRight size={11} />
        </button>
      )}
      {!collapsed && !selectedClip ? (
        <DraftInspector />
      ) : (
        <>
          {!collapsed && (
            <div className="bcut-clip-tabs">
              {tabs.map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={activeTab === id}
                  type="button"
                  className={`bcut-clip-tab ${activeTab === id ? "active" : ""}`}
                  onClick={() => setInspectorTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          <div className="bcut-right-body">
            <BcutPropertiesPanel
              collapsed={collapsed}
              tab={activeTab}
              onExpand={onToggle}
            />
          </div>
        </>
      )}
    </aside>
  );
}
