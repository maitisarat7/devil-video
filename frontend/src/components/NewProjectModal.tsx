import React, { useState } from "react";
import { Monitor, Smartphone, Sparkles, Square, X } from "lucide-react";
import { CANVAS_SIZE_PRESETS } from "../data/catalog";

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateBlank: (name: string, width: number, height: number) => void;
  onCreateDemo: () => void;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onCreateBlank,
  onCreateDemo,
}) => {
  const [name, setName] = useState("Untitled Project");
  const [selectedPresetId, setSelectedPresetId] = useState("desktop_16_9");
  const [customWidth, setCustomWidth] = useState(1920);
  const [customHeight, setCustomHeight] = useState(1080);

  if (!isOpen) return null;

  const handleSelectPreset = (id: string, w: number, h: number) => {
    setSelectedPresetId(id);
    setCustomWidth(w);
    setCustomHeight(h);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        data-testid="new-project-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-white/10 bg-[#181b22] shadow-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Start New Project — Choose Canvas Size
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Starts with a completely blank timeline ready for uploads or +5s slides.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="block text-xs text-zinc-300">
          Project Name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Untitled Project"
            className="mt-1 w-full bg-[#111317] border border-white/10 focus:border-[#0075ff] rounded-lg px-3 py-2 text-xs text-white outline-none"
          />
        </label>

        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-300">
            What video do you want to make?
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {CANVAS_SIZE_PRESETS.map((preset) => {
              const active = selectedPresetId === preset.id;
              const isPortrait = preset.height > preset.width;
              const isSquare = preset.height === preset.width;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`preset-${preset.id}`}
                  onClick={() =>
                    handleSelectPreset(preset.id, preset.width, preset.height)
                  }
                  className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-1.5 ${
                    active
                      ? "bg-[#0075ff]/20 border-[#0075ff] text-white"
                      : "bg-[#111317] border-white/[0.07] text-zinc-300 hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    {isPortrait ? (
                      <Smartphone className="w-4 h-4 text-sky-400" />
                    ) : isSquare ? (
                      <Square className="w-4 h-4 text-sky-400" />
                    ) : (
                      <Monitor className="w-4 h-4 text-sky-400" />
                    )}
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-sky-300">
                      {preset.ratio}
                    </span>
                  </div>
                  <div>
                    <div className="text-xs font-semibold">{preset.label}</div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {preset.platform}
                    </div>
                    <div className="text-[9px] font-mono text-zinc-500 mt-0.5">
                      {preset.width} × {preset.height}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Dimensions */}
        <div className="grid grid-cols-2 gap-2 text-xs font-mono">
          <label className="bg-[#111317] border border-white/[0.08] rounded-lg px-3 py-1.5 flex items-center justify-between">
            <span className="text-zinc-400">Width</span>
            <input
              type="number"
              min={320}
              max={3840}
              value={customWidth}
              onChange={(e) => {
                setSelectedPresetId("custom");
                setCustomWidth(Math.max(320, Math.min(3840, Number(e.target.value) || 1920)));
              }}
              className="w-16 bg-transparent text-right text-white outline-none"
            />
          </label>
          <label className="bg-[#111317] border border-white/[0.08] rounded-lg px-3 py-1.5 flex items-center justify-between">
            <span className="text-zinc-400">Height</span>
            <input
              type="number"
              min={320}
              max={3840}
              value={customHeight}
              onChange={(e) => {
                setSelectedPresetId("custom");
                setCustomHeight(Math.max(320, Math.min(3840, Number(e.target.value) || 1080)));
              }}
              className="w-16 bg-transparent text-right text-white outline-none"
            />
          </label>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onClose();
              onCreateDemo();
            }}
            className="px-3 py-2 rounded-lg bg-[#232732] hover:bg-[#2d3240] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            Load Demo Instead
          </button>

          <button
            type="button"
            data-testid="confirm-new-blank-project"
            onClick={() => {
              onCreateBlank(name, customWidth, customHeight);
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[#0075ff] hover:bg-[#1a84ff] text-xs font-semibold text-white shadow-lg transition"
          >
            Create Blank Timeline
          </button>
        </div>
      </div>
    </div>
  );
};
