import React, { useState } from "react";
import {
  BookOpen,
  ChevronDown,
  Download,
  FilePlus2,
  Hand,
  HelpCircle,
  Keyboard,
  LayoutDashboard,
  Loader2,
  LogIn,
  LogOut,
  MousePointer2,
  Pencil,
  Redo2,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  UserRound,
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
  onUploadFile?: (file: File) => void;
  onCreateDemo: () => void;
  onRenameProject: (name: string) => void;
  onOpenExportSettings: () => void;
  userProfile?: UserProfile | null;
  rightPanelOpen?: boolean;
  hasSelectedElement?: boolean;
  easyMode?: boolean;
  onToggleEasyMode?: () => void;
  onToggleProperties?: () => void;
  onOpenUserPanel?: () => void;
  onOpenDashboard?: () => void;
  onOpenStories?: () => void;
  onOpenHelp?: () => void;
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
  onCreateDemo,
  onRenameProject,
  onOpenExportSettings,
  userProfile = null,
  rightPanelOpen = false,
  hasSelectedElement = false,
  easyMode = true,
  onToggleEasyMode,
  onToggleProperties,
  onOpenUserPanel,
  onOpenDashboard,
  onOpenStories,
  onOpenHelp,
  onOpenAuth,
  onOpenAdmin,
  onSignOut,
}) => {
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
      className="h-12 shrink-0 border-b border-[#25253d] bg-[#131320] px-2 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-2 relative z-30"
    >
      {/* Left: White Devil Brand (click -> Dashboard) + Undo/Redo + Project Name */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => onOpenDashboard?.()}
          title="Open White Devil Dashboard"
          className="flex items-center gap-2 shrink-0 hover:opacity-90 transition"
        >
          <div
            className="w-8 h-8 rounded-lg bg-white/95 p-0.5 flex items-center justify-center shadow-md shadow-indigo-950/50 shrink-0 overflow-hidden"
          >
            <img
              src="/white-devil-logo.png"
              alt="White Devil"
              className="w-full h-full object-contain"
            />
          </div>
          <span
            data-testid="brand-title"
            className="text-sm font-bold tracking-tight text-white whitespace-nowrap hidden sm:inline"
          >
            White Devil
          </span>
        </button>

        <div className="flex items-center gap-0.5 pl-1 sm:pl-1.5 border-l border-[#25253d]">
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
              className="text-xs font-medium text-zinc-300 hover:text-white truncate max-w-[76px] sm:max-w-[120px] lg:max-w-[180px] px-1 sm:px-1.5 py-1 rounded-md hover:bg-white/5 flex items-center gap-1 sm:gap-1.5 transition"
            >
              <span className="text-zinc-500 hidden lg:inline">Project:</span>
              <span className="truncate text-zinc-100">{project.name}</span>
              <Pencil className="w-3 h-3 text-zinc-500 shrink-0 hidden sm:inline" />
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
            <span className="hidden lg:inline">New</span>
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

      {/* Right: Simple/Pro Mode, Help, Properties, User Profile (-> Dashboard), and Download Video */}
      <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
        {onToggleEasyMode && (
          <button
            type="button"
            data-testid="topbar-mode-toggle"
            onClick={onToggleEasyMode}
            title={easyMode ? "Switch to Pro Tools (Effects, Draw, Mosaic, Transitions)" : "Switch back to Easy Mode"}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 transition shrink-0 ${
              easyMode
                ? "bg-[#06B6D4]/15 hover:bg-[#06B6D4]/25 border-[#06B6D4]/40 text-[#06B6D4]"
                : "bg-[#8B5CF6]/20 hover:bg-[#8B5CF6]/30 border-[#8B5CF6]/50 text-[#c4b5fd]"
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{easyMode ? "Easy Mode" : "Pro Tools"}</span>
          </button>
        )}

        {!easyMode && onOpenStories && (
          <button
            type="button"
            data-testid="topbar-stories-btn"
            onClick={onOpenStories}
            title="Open Stories Organizer"
            className="px-2 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1 transition shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#a29bfe]" />
            <span className="hidden xl:inline">Stories</span>
          </button>
        )}

        {onOpenDashboard && (
          <button
            type="button"
            data-testid="topbar-dashboard-btn"
            onClick={onOpenDashboard}
            title="Open User Dashboard (/dashboard)"
            className="px-2 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1 transition shrink-0"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-[#8B5CF6]" />
            <span className="hidden md:inline">Home</span>
          </button>
        )}

        {onOpenHelp && (
          <button
            type="button"
            data-testid="topbar-help-btn"
            onClick={onOpenHelp}
            title="Open User Guide & Feature Help"
            className="px-2 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-medium text-sky-200 flex items-center gap-1 transition shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-300" />
            <span className="hidden md:inline">Help</span>
          </button>
        )}

        {onToggleProperties && (!easyMode || hasSelectedElement || rightPanelOpen) && (
          <button
            type="button"
            data-testid="topbar-properties-btn"
            onClick={onToggleProperties}
            title={rightPanelOpen ? "Hide Edit Settings" : "Edit Selected Item"}
            className={`relative px-2 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition shrink-0 ${
              rightPanelOpen
                ? "bg-[#6c5ce7]/25 border-[#6c5ce7] text-white"
                : "bg-[#1b1b2e] hover:bg-[#24243e] border-[#2c2c48] text-zinc-200"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#a29bfe]" />
            <span className="hidden lg:inline">Edit</span>
            {hasSelectedElement && !rightPanelOpen && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            )}
          </button>
        )}

        {!easyMode && (
          <>
            <div className="hidden xl:flex items-center bg-[#1b1b2e] border border-[#2c2c48] rounded-lg p-0.5">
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
              className="hidden sm:inline-flex p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 transition"
              title="Keyboard Shortcuts (?)"
            >
              <Keyboard className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {userProfile ? (
          <div className="flex items-center gap-1 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-1.5 py-1 text-[10px]">
            <button
              type="button"
              data-testid="topbar-user-panel-btn"
              onClick={onOpenDashboard ?? onOpenUserPanel}
              title="Open User Dashboard & Account"
              className="flex items-center gap-1.5 text-zinc-200 hover:text-white px-1 rounded transition"
            >
              <span className="w-5 h-5 rounded-md bg-[#8B5CF6]/25 text-[#c4b5fd] flex items-center justify-center shrink-0">
                <UserRound className="w-3 h-3" />
              </span>
              <span className="font-medium max-w-[95px] truncate hidden lg:inline">
                {userProfile.email.split("@")[0]}
              </span>
            </button>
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
          <div className="flex items-center gap-1.5">
            {onOpenAdmin && (
              <button
                type="button"
                data-testid="topbar-admin-btn"
                onClick={onOpenAdmin}
                title="Open Admin Panel (/admin)"
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-medium text-amber-200 flex items-center gap-1.5 transition"
              >
                <Shield className="w-3.5 h-3.5 text-amber-300" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}
            <button
              type="button"
              data-testid="topbar-signin-btn"
              onClick={onOpenAuth}
              title="Sign in to your account"
              className="px-2.5 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
            >
              <LogIn className="w-3.5 h-3.5 text-[#a29bfe]" />
              <span className="hidden sm:inline">Sign In</span>
            </button>
          </div>
        )}

        <button
          type="button"
          data-testid="topbar-export-btn"
          onClick={onOpenExportSettings}
          disabled={!!isBusy}
          className="px-3 sm:px-4 py-1.5 rounded-lg bg-gradient-to-r from-[#8B5CF6] to-[#7c3aed] hover:from-[#9d74ff] hover:to-[#8b5cf6] text-xs font-semibold text-white shadow-md shadow-indigo-950/60 flex items-center gap-1 sm:gap-1.5 transition disabled:opacity-50"
        >
          {isBusy === "export" ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span className="hidden sm:inline">Download</span>
          <ChevronDown className="w-3 h-3 opacity-80 hidden sm:inline" />
        </button>
      </div>
    </header>
  );
};
