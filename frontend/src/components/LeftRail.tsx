import React from "react";
import {
  ArrowLeftRight,
  Film,
  Music,
  Plus,
  Settings,
  Shapes,
  Sparkles,
  Star,
  Type,
  Video,
} from "lucide-react";

export type StudioTab =
  | "uploads"
  | "stock"
  | "canvas"
  | "text"
  | "style"
  | "elements"
  | "effects"
  | "draw"
  | "overlays"
  | "watermark"
  | "transitions"
  | "voiceover"
  | "music"
  | "subtitles";

interface LeftRailProps {
  activeTab: StudioTab;
  inspectorOpen: boolean;
  easyMode?: boolean;
  onToggleEasyMode?: () => void;
  onSelectTab: (tab: StudioTab) => void;
}

const RAIL_GROUPS: Array<{
  id: StudioTab;
  matchTabs: StudioTab[];
  label: string;
  easyLabel: string;
  easyVisible: boolean;
  testKey: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "uploads", matchTabs: ["uploads"], label: "Media", easyLabel: "Media", easyVisible: true, testKey: "media", icon: Film },
  { id: "stock", matchTabs: ["stock"], label: "Stock", easyLabel: "Stock", easyVisible: true, testKey: "stock", icon: Video },
  { id: "music", matchTabs: ["music", "voiceover"], label: "Audio", easyLabel: "Audio", easyVisible: true, testKey: "audio", icon: Music },
  { id: "text", matchTabs: ["text", "subtitles", "style"], label: "Text", easyLabel: "Text", easyVisible: true, testKey: "text", icon: Type },
  { id: "overlays", matchTabs: ["overlays"], label: "Stickers", easyLabel: "Stickers", easyVisible: true, testKey: "stickers", icon: Star },
  { id: "effects", matchTabs: ["effects", "watermark", "draw"], label: "Effects", easyLabel: "Effects", easyVisible: false, testKey: "effects", icon: Sparkles },
  { id: "transitions", matchTabs: ["transitions"], label: "Transitions", easyLabel: "Transitions", easyVisible: false, testKey: "transitions", icon: ArrowLeftRight },
  { id: "elements", matchTabs: ["elements"], label: "Elements", easyLabel: "Shapes", easyVisible: false, testKey: "elements", icon: Shapes },
  { id: "canvas", matchTabs: ["canvas"], label: "Settings", easyLabel: "Canvas", easyVisible: false, testKey: "settings", icon: Settings },
];

export const LeftRail: React.FC<LeftRailProps> = ({
  activeTab,
  inspectorOpen,
  easyMode = true,
  onToggleEasyMode,
  onSelectTab,
}) => {
  const visibleGroups = easyMode
    ? RAIL_GROUPS.filter((g) => g.easyVisible)
    : RAIL_GROUPS;

  return (
    <nav
      data-testid="left-rail"
      className="w-[64px] sm:w-[74px] shrink-0 border-r border-[#25253d] bg-[#12121f] flex flex-col items-center justify-between py-2.5 gap-1.5 select-none overflow-y-auto z-40"
    >
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        {visibleGroups.map(({ id, matchTabs, label, easyLabel, testKey, icon: Icon }) => {
          const isActive = inspectorOpen && matchTabs.includes(activeTab);
          return (
            <button
              key={testKey}
              type="button"
              data-testid={`rail-tab-${testKey}`}
              onClick={() => onSelectTab(id)}
              className={`w-full py-2.5 rounded-xl flex flex-col items-center justify-center gap-1 transition ${
                isActive
                  ? "bg-[#8B5CF6]/25 text-white border border-[#8B5CF6]/65 shadow-[inset_0_0_12px_rgba(139,92,246,0.25)]"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? "text-[#a78bfa]" : ""}`} />
              <span className="text-[10px] font-medium tracking-tight leading-tight">
                {easyMode ? easyLabel : label}
              </span>
            </button>
          );
        })}
      </div>

      {onToggleEasyMode && (
        <div className="w-full px-1.5 pt-2 border-t border-white/[0.06]">
          <button
            type="button"
            data-testid="rail-more-tools-btn"
            onClick={onToggleEasyMode}
            className="w-full py-2 rounded-xl bg-[#1b1b2e] hover:bg-[#25253e] border border-[#2c2c48] text-zinc-300 hover:text-white flex flex-col items-center justify-center gap-0.5 transition"
          >
            <Plus className="w-3.5 h-3.5 text-[#06B6D4]" />
            <span className="text-[9px] font-medium leading-tight">
              {easyMode ? "Pro Tools" : "Simple"}
            </span>
          </button>
        </div>
      )}
    </nav>
  );
};
