import React from "react";
import {
  ArrowLeftRight,
  Film,
  Music,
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
  onSelectTab: (tab: StudioTab) => void;
}

const RAIL_GROUPS: Array<{
  id: StudioTab;
  matchTabs: StudioTab[];
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "uploads", matchTabs: ["uploads"], label: "Media", icon: Film },
  { id: "stock", matchTabs: ["stock"], label: "Stock", icon: Video },
  { id: "music", matchTabs: ["music", "voiceover"], label: "Audio", icon: Music },
  { id: "text", matchTabs: ["text", "subtitles", "style"], label: "Text", icon: Type },
  { id: "overlays", matchTabs: ["overlays"], label: "Stickers", icon: Star },
  { id: "effects", matchTabs: ["effects", "watermark", "draw"], label: "Effects", icon: Sparkles },
  { id: "transitions", matchTabs: ["transitions"], label: "Transitions", icon: ArrowLeftRight },
  { id: "elements", matchTabs: ["elements"], label: "Elements", icon: Shapes },
  { id: "canvas", matchTabs: ["canvas"], label: "Settings", icon: Settings },
];

export const LeftRail: React.FC<LeftRailProps> = ({
  activeTab,
  inspectorOpen,
  onSelectTab,
}) => {
  return (
    <nav
      data-testid="left-rail"
      className="w-[68px] shrink-0 border-r border-[#25253d] bg-[#12121f] flex flex-col items-center py-2.5 gap-1.5 select-none overflow-y-auto"
    >
      <div className="flex flex-col items-center gap-1 w-full px-1.5">
        {RAIL_GROUPS.map(({ id, matchTabs, label, icon: Icon }) => {
          const isActive = inspectorOpen && matchTabs.includes(activeTab);
          return (
            <button
              key={label}
              type="button"
              data-testid={`rail-tab-${label.toLowerCase()}`}
              onClick={() => onSelectTab(id)}
              className={`w-full py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition ${
                isActive
                  ? "bg-[#6c5ce7]/25 text-white border border-[#6c5ce7]/60 shadow-[inset_0_0_12px_rgba(108,92,231,0.2)]"
                  : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]"
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? "text-[#a29bfe]" : ""}`} />
              <span className="text-[10px] font-medium tracking-tight leading-tight">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
