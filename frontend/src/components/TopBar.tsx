import React, { useRef, useState } from "react";
import {
  ChevronDown,
  FilePlus2,
  Hand,
  Keyboard,
  Loader2,
  LogIn,
  LogOut,
  MousePointer2,
  Pencil,
  Play,
  Redo2,
  Save,
  Shield,
  Sparkles,
  Undo2,
  Upload,
} from "lucide-react";
import type { Project, ProjectSummary, UserProfile } from "../types/studio";
import { formatTimecode } from "../utils/time";

interface TopBarProps {
  project: Project;
  projects: ProjectSummary[];
  isBusy: string | null;
  toolMode: "select" | "hand";
  canUndo: boolean;
  canRedo: boolean;
  onToolModeChange: (mode: "select" | "hand") => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenShortcuts: () => void;
  onSelectProject: (projectId: string) => void;
  onOpenNewProject: () => void;
  onUploadFile: (file: File) => void;
  onCreateDemo: () => void;
  onRenameProject: (name: string) => void;
  onSaveProject: () => void;
  onOpenExportSettings: () => void;
  userProfile?: UserProfile | null;
  onOpenAuth?: () => void;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  project,
  projects,
  isBusy,
  toolMode,
  canUndo,
  canRedo,
  onToolModeChange,
  onUndo,
  onRedo,
  onOpenShortcuts,
  onSelectProject,
  onOpenNewProject,
  onUploadFile,
  onCreateDemo,
  onRenameProject,
  onSaveProject,
  onOpenExportSettings,
  userProfile = null,
  onOpenAuth,
  onOpenAdmin,
  onSignOut,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [showProjectsMenu, setShowProjectsMenu] = useState(false);

  const commitName = () => {
    setEditingName(false);
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== project.name) {
      onRenameProject(trimmed);
    } else {
      setNameDraft(project.name);
    }
  };

  return (
    <header
      data-testid="top-header"
      className="h-12 shrink-0 border-b border-[#25253d] bg-[#131320] px-3.5 flex items-center justify-between gap-2 relative z-30"
    >
      {/* Left: Video Studio Brand + Undo/Redo + Project Name */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          <div
            className="w-7 h-7 rounded-lg bg-gradient-to-br from-[#6c5ce7] to-[#7c3aed] flex items-center justify-center shadow-md shadow-indigo-950/60 shrink-0"
            title="Video Studio"
          >
            <Play className="w-3.5 h-3.5 text-white fill-white ml-0.5" />
          </div>
          <span
            data-testid="brand-title"
            className="text-sm font-bold tracking-tight text-white whitespace-nowrap"
          >
            Video Studio
          </span>
        </div>

        <div className="flex items-center gap-0.5 pl-1.5 border-l border-[#25253d]">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 min-w-0 relative pl-1.5 border-l border-[#25253d]">
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") {
                  setNameDraft(project.name);
                  setEditingName(false);
                }
              }}
              className="bg-[#1b1b2e] border border-[#6c5ce7] rounded-md px-2 py-1 text-xs font-medium text-white outline-none w-44"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(project.name);
                setEditingName(true);
              }}
              title="Click to rename project"
              className="text-xs font-medium text-zinc-300 hover:text-white truncate max-w-[190px] px-1.5 py-1 rounded-md hover:bg-white/5 flex items-center gap-1.5 transition"
            >
              <span className="text-zinc-500">Project:</span>
              <span className="truncate text-zinc-100">{project.name}</span>
              <Pencil className="w-3 h-3 text-zinc-500 shrink-0" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowProjectsMenu((v) => !v)}
            className="p-1 rounded-md hover:bg-white/5 text-zinc-400 hover:text-white transition"
            title="Switch project"
          >
            <ChevronDown className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            data-testid="new-project-btn"
            onClick={onOpenNewProject}
            title="Start a new blank project & choose canvas size"
            className="ml-0.5 px-2 py-1 rounded-md bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-[11px] font-medium text-zinc-200 flex items-center gap-1 transition shrink-0"
          >
            <FilePlus2 className="w-3 h-3 text-[#a29bfe]" />
            <span className="hidden md:inline">New</span>
          </button>

          {showProjectsMenu && (
            <div className="absolute left-0 top-9 w-72 rounded-xl border border-[#2d2d4a] bg-[#161626] shadow-2xl p-2 z-50">
              <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                <span>Projects ({projects.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    setShowProjectsMenu(false);
                    onCreateDemo();
                  }}
                  className="text-[#a29bfe] hover:text-white flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> New Demo
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto mt-1 space-y-1">
                {projects.length === 0 ? (
                  <div className="px-2 py-3 text-xs text-zinc-500 text-center">
                    No saved projects yet.
                  </div>
                ) : (
                  projects.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setShowProjectsMenu(false);
                        onSelectProject(item.id);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                        item.id === project.id
                          ? "bg-[#6c5ce7]/25 text-white border border-[#6c5ce7]/50"
                          : "hover:bg-white/5 text-zinc-300"
                      }`}
                    >
                      <span className="truncate font-medium pr-2">{item.name}</span>
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {formatTimecode(item.duration, false)} • {item.caption_count}c
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Clean Cursor/Shortcuts + Import + Save Project + Purple Export */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center bg-[#1b1b2e] border border-[#2c2c48] rounded-lg p-0.5">
          <button
            type="button"
            onClick={() => onToolModeChange("select")}
            className={`p-1 rounded-md transition ${
              toolMode === "select"
                ? "bg-[#6c5ce7] text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
            title="Select Tool"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToolModeChange("hand")}
            className={`p-1 rounded-md transition ${
              toolMode === "hand"
                ? "bg-[#6c5ce7] text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
            title="Hand Pan Tool"
          >
            <Hand className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
          title="Keyboard Shortcuts (?)"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        {userProfile ? (
          <div className="flex items-center gap-1.5 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1 text-[10px]">
            <span className="text-zinc-200 font-medium max-w-[110px] truncate hidden lg:inline">
              {userProfile.email}
            </span>
            <span
              title="Cloud storage used / limit"
              className="px-1.5 py-0.5 rounded bg-[#252542] font-mono text-[#a29bfe]"
            >
              {(userProfile.storage_used_bytes / (1024 * 1024)).toFixed(0)}/
              {Math.round(userProfile.storage_limit_bytes / (1024 * 1024))}MB
            </span>
            {userProfile.role === "admin" && (
              <button
                type="button"
                data-testid="topbar-admin-btn"
                onClick={onOpenAdmin}
                className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 font-semibold flex items-center gap-1"
              >
                <Shield className="w-3 h-3" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              data-testid="topbar-signout-btn"
              onClick={onSignOut}
              title="Sign Out"
              className="p-0.5 text-zinc-400 hover:text-white"
            >
              <LogOut className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="topbar-signin-btn"
            onClick={onOpenAuth}
            title="Sign in with Supabase Auth"
            className="px-2.5 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
          >
            <LogIn className="w-3.5 h-3.5 text-[#a29bfe]" />
            <span className="hidden sm:inline">Sign In</span>
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadFile(file);
              e.target.value = "";
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={!!isBusy}
          title="Import video file"
          className="px-2.5 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
        >
          <Upload className="w-3.5 h-3.5 text-[#a29bfe]" />
          <span className="hidden sm:inline">Import</span>
        </button>

        <button
          type="button"
          data-testid="save-project-btn"
          onClick={onSaveProject}
          className="px-3 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-100 flex items-center gap-1.5 transition"
        >
          <Save className="w-3.5 h-3.5 text-zinc-300" />
          <span>Save Project</span>
        </button>

        <button
          type="button"
          data-testid="topbar-export-btn"
          onClick={onOpenExportSettings}
          disabled={!!isBusy}
          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#6c5ce7] to-[#7c3aed] hover:from-[#7c6cf0] hover:to-[#8b5cf6] text-xs font-semibold text-white shadow-md shadow-indigo-950/60 flex items-center gap-1.5 transition disabled:opacity-50"
        >
          {isBusy === "export" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          <span>Export</span>
          <ChevronDown className="w-3 h-3 opacity-80" />
        </button>
      </div>
    </header>
  );
};
