import React from "react";
import {
  Clapperboard,
  Eraser,
  Frame,
  Layers,
  LayoutTemplate,
  Mic,
  Music,
  Pencil,
  Plus,
  Shapes,
  Subtitles,
  Type,
  UploadCloud,
} from "lucide-react";

export type StudioTab =
  | "uploads"
  | "templates"
  | "canvas"
  | "style"
  | "elements"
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
  onQuickUpload: () => void;
}

const RAIL_ITEMS: Array<{
  id: StudioTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "uploads", label: "Uploads", icon: UploadCloud },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "canvas", label: "Canvas", icon: Frame },
  { id: "style", label: "Text", icon: Type },
  { id: "elements", label: "Elements", icon: Shapes },
  { id: "draw", label: "Draw", icon: Pencil },
  { id: "overlays", label: "Overlays", icon: Layers },
  { id: "watermark", label: "WM Cut", icon: Eraser },
  { id: "transitions", label: "FX", icon: Clapperboard },
  { id: "voiceover", label: "Voice", icon: Mic },
  { id: "music", label: "Music", icon: Music },
  { id: "subtitles", label: "Subtitles", icon: Subtitles },
];

export const LeftRail: React.FC<LeftRailProps> = ({
  activeTab,
  inspectorOpen,
  onSelectTab,
  onQuickUpload,
}) => {
  return (
    <nav className="w-[64px] shrink-0 border-r border-white/[0.07] bg-[#14161b] flex flex-col items-center py-2.5 gap-1.5 select-none overflow-y-auto">
      <button
        type="button"
        onClick={onQuickUpload}
        title="Upload local video"
        className="w-9 h-9 shrink-0 rounded-full bg-[#242833] hover:bg-[#2f3544] border border-white/10 text-zinc-200 flex items-center justify-center mb-1 transition shadow"
      >
        <Plus className="w-4 h-4" />
      </button>

      <div className="flex flex-col items-center gap-1 w-full px-1.5">
        {RAIL_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = inspectorOpen && activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`w-full py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition ${
                isActive
                  ? "bg-[#232732] text-white shadow-inner border border-white/[0.08]"
                  : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="text-[9px] font-medium tracking-tight leading-tight">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
