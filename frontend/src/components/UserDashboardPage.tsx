import React, { useMemo, useRef, useState } from "react";
import {
  Bell,
  Clock,
  Film,
  FolderKanban,
  HardDrive,
  HelpCircle,
  Image as ImageIcon,
  LayoutDashboard,
  LayoutTemplate,
  Music,
  Palette,
  PanelLeft,
  PanelRight,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
} from "lucide-react";
import type {
  MediaLibraryItem,
  ProjectHistoryEntry,
  ProjectSummary,
  UserLayoutPreferences,
  UserProfile,
} from "../types/studio";
import { formatTimecode } from "../utils/time";

export type DashboardSectionId =
  | "dashboard"
  | "projects"
  | "editor"
  | "templates"
  | "media"
  | "brand_kit"
  | "trash"
  | "settings";

export const DEFAULT_LAYOUT_PREFS: UserLayoutPreferences = {
  studioPreset: "standard",
  sidebarSide: "left",
  timelineSize: "standard",
  showPropertiesByDefault: false,
  dashboardView: "sidebar",
  dashboardOrder: ["editor", "projects", "media", "history", "account"],
  hiddenDashboardSections: [],
};

export interface DashboardTemplatePreset {
  id: string;
  name: string;
  category: string;
  aspect: string;
  width: number;
  height: number;
  durationLabel: string;
  gradient: string;
}

const VIDEO_TEMPLATES: DashboardTemplatePreset[] = [
  {
    id: "tpl-social-reel",
    name: "Social Hook Reel",
    category: "Short Form • 9:16",
    aspect: "9:16",
    width: 1080,
    height: 1920,
    durationLabel: "00:15",
    gradient: "from-[#8B5CF6]/40 via-[#1b1e29] to-[#06B6D4]/30",
  },
  {
    id: "tpl-yt-explainer",
    name: "YouTube Creator Cut",
    category: "Widescreen • 16:9",
    aspect: "16:9",
    width: 1920,
    height: 1080,
    durationLabel: "00:30",
    gradient: "from-[#06B6D4]/35 via-[#1b1e29] to-[#8B5CF6]/35",
  },
  {
    id: "tpl-square-promo",
    name: "Product Promo Square",
    category: "Feed Post • 1:1",
    aspect: "1:1",
    width: 1080,
    height: 1080,
    durationLabel: "00:15",
    gradient: "from-fuchsia-500/35 via-[#1b1e29] to-[#8B5CF6]/35",
  },
  {
    id: "tpl-story-arc",
    name: "Cinematic Story Beat",
    category: "Storytelling • 16:9",
    aspect: "16:9",
    width: 1280,
    height: 720,
    durationLabel: "00:20",
    gradient: "from-amber-500/30 via-[#1b1e29] to-[#06B6D4]/35",
  },
];

interface BrandKitState {
  brandName: string;
  primaryColor: string;
  accentColor: string;
  defaultFont: string;
  watermarkText: string;
}

const DEFAULT_BRAND_KIT: BrandKitState = {
  brandName: "White Devil",
  primaryColor: "#8B5CF6",
  accentColor: "#06B6D4",
  defaultFont: "Inter",
  watermarkText: "WHITE DEVIL",
};

interface UserDashboardPageProps {
  userProfile: UserProfile | null;
  projects: ProjectSummary[];
  currentProjectId: string;
  mediaLibrary: MediaLibraryItem[];
  history: ProjectHistoryEntry[];
  layoutPrefs: UserLayoutPreferences;
  onChangeLayoutPrefs: (next: UserLayoutPreferences) => void;
  onBackToStudio: () => void;
  onSelectProject: (projectId: string) => void;
  onNewProject: () => void;
  onUseTemplate?: (tpl: DashboardTemplatePreset) => void;
  onUploadVideoFile?: (file: File) => void;
  onAddMediaToProject: (item: MediaLibraryItem) => void;
  onOpenHelp?: () => void;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
  onDeleteAccount?: () => Promise<void>;
  onRefreshHistory?: () => Promise<void>;
}

const SIDEBAR_ITEMS: Array<{
  id: DashboardSectionId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "projects", label: "My Projects", icon: FolderKanban },
  { id: "editor", label: "Video Editor", icon: Film },
  { id: "templates", label: "Templates", icon: LayoutTemplate },
  { id: "media", label: "Media Library", icon: ImageIcon },
  { id: "brand_kit", label: "Brand Kit", icon: Palette },
  { id: "trash", label: "Trash", icon: Trash2 },
  { id: "settings", label: "Settings", icon: Settings },
];

export const UserDashboardPage: React.FC<UserDashboardPageProps> = ({
  userProfile,
  projects,
  currentProjectId,
  mediaLibrary,
  history,
  layoutPrefs,
  onChangeLayoutPrefs,
  onBackToStudio,
  onSelectProject,
  onNewProject,
  onUseTemplate,
  onUploadVideoFile,
  onAddMediaToProject,
  onOpenHelp,
  onOpenAdmin,
  onSignOut,
  onDeleteAccount,
  onRefreshHistory,
}) => {
  const [activeSection, setActiveSection] = useState<DashboardSectionId>("dashboard");
  const [searchQuery, setSearchQuery] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const [trashedIds, setTrashedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem("white_devil_trashed_projects_v1");
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [brandKit, setBrandKit] = useState<BrandKitState>(() => {
    try {
      const raw = window.localStorage.getItem("white_devil_brand_kit_v1");
      return raw ? { ...DEFAULT_BRAND_KIT, ...JSON.parse(raw) } : DEFAULT_BRAND_KIT;
    } catch {
      return DEFAULT_BRAND_KIT;
    }
  });

  const saveTrashed = (next: string[]) => {
    setTrashedIds(next);
    try {
      window.localStorage.setItem("white_devil_trashed_projects_v1", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const updateBrandKit = (patch: Partial<BrandKitState>) => {
    const next = { ...brandKit, ...patch };
    setBrandKit(next);
    try {
      window.localStorage.setItem("white_devil_brand_kit_v1", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const activeProjects = useMemo(
    () => projects.filter((p) => !trashedIds.includes(p.id)),
    [projects, trashedIds]
  );
  const trashedProjects = useMemo(
    () => projects.filter((p) => trashedIds.includes(p.id)),
    [projects, trashedIds]
  );

  const q = searchQuery.trim().toLowerCase();
  const filteredProjects = useMemo(
    () =>
      q
        ? activeProjects.filter((p) => p.name.toLowerCase().includes(q))
        : activeProjects,
    [activeProjects, q]
  );
  const filteredTemplates = useMemo(
    () =>
      q
        ? VIDEO_TEMPLATES.filter(
            (t) =>
              t.name.toLowerCase().includes(q) ||
              t.category.toLowerCase().includes(q)
          )
        : VIDEO_TEMPLATES,
    [q]
  );
  const filteredMedia = useMemo(
    () =>
      q
        ? mediaLibrary.filter((m) => m.name.toLowerCase().includes(q))
        : mediaLibrary,
    [mediaLibrary, q]
  );

  const usedBytes = userProfile?.storage_used_bytes || 0;
  const limitBytes = userProfile?.storage_limit_bytes || 524288000;
  const usedMb = Math.round(usedBytes / (1024 * 1024));
  const limitMb = Math.max(1, Math.round(limitBytes / (1024 * 1024)));
  const availMb = Math.max(0, limitMb - usedMb);
  const storagePct = Math.min(100, Math.round((usedBytes / limitBytes) * 100));

  const renderProjectCard = (p: ProjectSummary, idx: number, inTrash = false) => {
    const gradients = [
      "from-[#8B5CF6]/30 via-[#20232B] to-[#06B6D4]/25",
      "from-[#06B6D4]/30 via-[#20232B] to-indigo-500/25",
      "from-fuchsia-500/25 via-[#20232B] to-[#8B5CF6]/30",
    ];
    return (
      <div
        key={p.id}
        data-testid={`dashboard-project-card-${p.id}`}
        className="group rounded-2xl bg-[#20232B] border border-white/[0.07] hover:border-[#8B5CF6]/60 overflow-hidden transition flex flex-col"
      >
        <button
          type="button"
          onClick={() => {
            if (!inTrash) {
              onSelectProject(p.id);
              onBackToStudio();
            }
          }}
          className={`h-28 w-full bg-gradient-to-br ${gradients[idx % gradients.length]} relative flex items-center justify-center p-3 text-left`}
        >
          <div className="w-10 h-10 rounded-full bg-black/45 border border-white/15 flex items-center justify-center group-hover:scale-105 transition">
            <Play className="w-4 h-4 text-white ml-0.5" />
          </div>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-[10px] font-mono text-zinc-200">
            {formatTimecode(p.duration, false)}
          </span>
          {p.id === currentProjectId && !inTrash && (
            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#8B5CF6] text-[9px] font-semibold text-white">
              Active
            </span>
          )}
        </button>

        <div className="p-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{p.name}</div>
            <div className="text-[11px] text-zinc-400 flex items-center gap-1.5 mt-0.5">
              <Clock className="w-3 h-3 text-[#06B6D4]" />
              <span>{new Date(p.updated_at).toLocaleDateString()}</span>
              <span>• {p.caption_count} captions</span>
            </div>
          </div>

          {inTrash ? (
            <button
              type="button"
              onClick={() => saveTrashed(trashedIds.filter((id) => id !== p.id))}
              className="px-2.5 py-1 rounded-lg bg-[#06B6D4]/20 hover:bg-[#06B6D4]/30 text-[#06B6D4] text-[11px] font-semibold shrink-0"
            >
              Restore
            </button>
          ) : (
            <button
              type="button"
              title="Move to Trash"
              onClick={() => saveTrashed([...trashedIds, p.id])}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-400 hover:bg-white/5 shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="user-dashboard-page"
      style={{ fontFamily: "'Inter', system-ui, sans-serif" }}
      className="h-screen w-screen bg-[#101114] text-zinc-100 flex overflow-hidden"
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && onUploadVideoFile) {
            onUploadVideoFile(f);
            onBackToStudio();
          }
          e.target.value = "";
        }}
      />

      {/* Left Sidebar (#17191F) */}
      <aside className="w-60 shrink-0 bg-[#17191F] border-r border-white/[0.06] flex flex-col justify-between p-4">
        <div className="space-y-6">
          {/* White Devil Brand Logo */}
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-xl bg-white/95 p-0.5 flex items-center justify-center shadow-lg shadow-[#8B5CF6]/20 overflow-hidden shrink-0">
              <img
                src="/white-devil-logo.png"
                alt="White Devil"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white tracking-tight truncate">
                White Devil
              </div>
              <div className="text-[10px] text-[#06B6D4] font-medium">
                Creator Studio
              </div>
            </div>
          </div>

          <nav className="space-y-1">
            {SIDEBAR_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = activeSection === id;
              const badge =
                id === "trash" && trashedProjects.length > 0
                  ? trashedProjects.length
                  : null;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`user-nav-${id}`}
                  onClick={() => {
                    if (id === "editor") {
                      setActiveSection("editor");
                    } else {
                      setActiveSection(id);
                    }
                  }}
                  className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition ${
                    active
                      ? "bg-[#8B5CF6] text-white shadow-md shadow-[#8B5CF6]/25"
                      : "text-zinc-300 hover:bg-[#20232B] hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{label}</span>
                  </span>
                  {badge !== null && (
                    <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Storage Summary Card (#20232B) */}
        <div
          data-testid="dashboard-storage-card"
          className="rounded-2xl bg-[#20232B] border border-white/[0.06] p-3.5 space-y-2"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[#06B6D4]" />
              Storage
            </span>
            <span className="text-[10px] font-mono text-zinc-300">
              {usedMb} / {limitMb} MB
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#101114] overflow-hidden">
            <div
              style={{ width: `${Math.max(4, storagePct)}%` }}
              className="h-full rounded-full bg-gradient-to-r from-[#8B5CF6] to-[#06B6D4]"
            />
          </div>
          <div className="text-[10px] text-zinc-400">
            {availMb} MB available cloud space
          </div>
        </div>
      </aside>

      {/* Main Content Shell (#101114) */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Top Navbar */}
        <header className="h-14 shrink-0 px-6 border-b border-white/[0.06] bg-[#17191F]/80 backdrop-blur flex items-center justify-between gap-4 relative z-20">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              data-testid="dashboard-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects, templates, or media..."
              className="w-full bg-[#101114] border border-white/[0.08] focus:border-[#8B5CF6] rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder:text-zinc-500 outline-none transition"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="dashboard-back-studio-btn"
              onClick={onBackToStudio}
              className="px-3.5 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7c4dff] text-xs font-semibold text-white flex items-center gap-1.5 shadow-md shadow-[#8B5CF6]/25 transition"
            >
              <Film className="w-3.5 h-3.5" />
              Open Video Editor
            </button>

            <div className="relative">
              <button
                type="button"
                data-testid="dashboard-notifications-btn"
                onClick={() => setShowNotifications((v) => !v)}
                title="Notifications"
                className="p-2 rounded-xl bg-[#20232B] hover:bg-[#2a2e38] border border-white/[0.07] text-zinc-300 hover:text-white relative"
              >
                <Bell className="w-4 h-4" />
                <span className="w-2 h-2 rounded-full bg-[#06B6D4] absolute top-1.5 right-1.5" />
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-[#20232B] border border-white/10 shadow-2xl p-3 space-y-2 z-50">
                  <div className="text-xs font-semibold text-white flex items-center justify-between">
                    <span>Notifications</span>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      className="text-[10px] text-zinc-400 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <div className="text-[11px] text-zinc-300 bg-[#17191F] rounded-xl p-2.5">
                    Free Stock Library switched to key-free Archive.org &amp; CC0 clips.
                  </div>
                  <div className="text-[11px] text-zinc-300 bg-[#17191F] rounded-xl p-2.5">
                    {activeProjects.length} active projects ready in White Devil Studio.
                  </div>
                </div>
              )}
            </div>

            {onOpenHelp && (
              <button
                type="button"
                data-testid="dashboard-help-btn"
                onClick={onOpenHelp}
                title="Help & User Guide"
                className="p-2 rounded-xl bg-[#20232B] hover:bg-[#2a2e38] border border-white/[0.07] text-[#06B6D4] hover:text-white"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              data-testid="dashboard-profile-pill"
              onClick={() => setActiveSection("settings")}
              className="pl-2 pr-3 py-1.5 rounded-xl bg-[#20232B] hover:bg-[#2a2e38] border border-white/[0.07] flex items-center gap-2 text-xs"
            >
              <span className="w-6 h-6 rounded-lg bg-[#8B5CF6]/25 text-[#8B5CF6] flex items-center justify-center">
                <UserRound className="w-3.5 h-3.5" />
              </span>
              <span className="max-w-[120px] truncate text-zinc-200 font-medium">
                {userProfile?.email?.split("@")[0] || "Creator"}
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Dashboard Workspace */}
        <main className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
          {activeSection === "dashboard" && (
            <>
              {/* Welcome Section */}
              <section
                data-testid="dashboard-welcome-section"
                className="rounded-2xl bg-gradient-to-r from-[#20232B] via-[#1c1f29] to-[#17191F] border border-white/[0.08] p-6 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8B5CF6]/20 border border-[#8B5CF6]/35 text-[11px] font-medium text-[#c4b5fd]">
                    <Sparkles className="w-3 h-3" /> White Devil Workspace
                  </div>
                  <h1 className="text-xl font-bold text-white tracking-tight">
                    Welcome back{userProfile?.email ? `, ${userProfile.email.split("@")[0]}` : ""}!
                  </h1>
                  <p className="text-xs text-zinc-400">
                    Create videos with multi-track timelines, AI captions, beat sync, and instant MP4 export.
                  </p>
                </div>
                <button
                  type="button"
                  data-testid="dashboard-create-project-btn"
                  onClick={onNewProject}
                  className="px-4 py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7c4dff] text-white text-xs font-semibold flex items-center gap-2 shadow-lg shadow-[#8B5CF6]/25 transition"
                >
                  <Plus className="w-4 h-4" />
                  Create New Project
                </button>
              </section>

              {/* Quick Actions */}
              <section data-testid="dashboard-quick-actions" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  type="button"
                  data-testid="quick-action-upload"
                  onClick={() => uploadInputRef.current?.click()}
                  className="rounded-2xl bg-[#20232B] hover:border-[#06B6D4]/60 border border-white/[0.06] p-4 flex items-center gap-3.5 text-left transition"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#06B6D4]/15 text-[#06B6D4] flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Upload Video</div>
                    <div className="text-[11px] text-zinc-400">Import MP4 clip to timeline</div>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="quick-action-start-editing"
                  onClick={onBackToStudio}
                  className="rounded-2xl bg-[#20232B] hover:border-[#8B5CF6]/60 border border-white/[0.06] p-4 flex items-center gap-3.5 text-left transition"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#8B5CF6]/15 text-[#8B5CF6] flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Start Editing</div>
                    <div className="text-[11px] text-zinc-400">Resume your active timeline</div>
                  </div>
                </button>

                <button
                  type="button"
                  data-testid="quick-action-create-project"
                  onClick={onNewProject}
                  className="rounded-2xl bg-[#20232B] hover:border-[#8B5CF6]/60 border border-white/[0.06] p-4 flex items-center gap-3.5 text-left transition"
                >
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white">Create Project</div>
                    <div className="text-[11px] text-zinc-400">Pick 16:9, 9:16, or 1:1 canvas</div>
                  </div>
                </button>
              </section>

              {/* Recent Projects */}
              <section data-testid="dashboard-recent-projects" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Recent Projects</h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection("projects")}
                    className="text-xs text-[#06B6D4] hover:underline"
                  >
                    View all ({activeProjects.length})
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredProjects.slice(0, 6).map((p, idx) => renderProjectCard(p, idx))}
                </div>
              </section>

              {/* Ready-Made Templates */}
              <section data-testid="dashboard-templates-section" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white">Video Templates</h2>
                  <button
                    type="button"
                    onClick={() => setActiveSection("templates")}
                    className="text-xs text-[#06B6D4] hover:underline"
                  >
                    Explore templates
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {filteredTemplates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`template-card-${tpl.id}`}
                      onClick={() => {
                        if (onUseTemplate) onUseTemplate(tpl);
                        else onNewProject();
                      }}
                      className="rounded-2xl bg-[#20232B] hover:border-[#8B5CF6]/60 border border-white/[0.06] overflow-hidden text-left transition group"
                    >
                      <div className={`h-24 bg-gradient-to-br ${tpl.gradient} p-3 flex flex-col justify-between`}>
                        <span className="self-start px-2 py-0.5 rounded-md bg-black/50 text-[10px] font-mono text-[#06B6D4]">
                          {tpl.aspect}
                        </span>
                        <span className="self-end px-2 py-0.5 rounded-md bg-black/60 text-[10px] font-mono text-zinc-200">
                          {tpl.durationLabel}
                        </span>
                      </div>
                      <div className="p-3">
                        <div className="text-xs font-semibold text-white group-hover:text-[#8B5CF6] transition">
                          {tpl.name}
                        </div>
                        <div className="text-[11px] text-zinc-400">{tpl.category}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}

          {activeSection === "projects" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">
                  My Projects ({filteredProjects.length})
                </h2>
                <button
                  type="button"
                  onClick={onNewProject}
                  className="px-3.5 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7c4dff] text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> New Project
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredProjects.map((p, idx) => renderProjectCard(p, idx))}
              </div>
            </section>
          )}

          {activeSection === "templates" && (
            <section className="space-y-4">
              <h2 className="text-base font-bold text-white">Ready-Made Video Templates</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      if (onUseTemplate) onUseTemplate(tpl);
                      else onNewProject();
                    }}
                    className="rounded-2xl bg-[#20232B] hover:border-[#8B5CF6]/60 border border-white/[0.06] overflow-hidden text-left transition"
                  >
                    <div className={`h-28 bg-gradient-to-br ${tpl.gradient} p-3 flex flex-col justify-between`}>
                      <span className="self-start px-2 py-0.5 rounded-md bg-black/55 text-[10px] font-mono text-[#06B6D4]">
                        {tpl.width}×{tpl.height}
                      </span>
                      <span className="self-end px-2 py-0.5 rounded-md bg-black/60 text-[10px] font-mono text-white">
                        Use Template
                      </span>
                    </div>
                    <div className="p-3.5">
                      <div className="text-xs font-semibold text-white">{tpl.name}</div>
                      <div className="text-[11px] text-zinc-400">{tpl.category}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeSection === "media" && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">
                  Media Library ({filteredMedia.length})
                </h2>
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-[#06B6D4]/20 border border-[#06B6D4]/40 text-[#06B6D4] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" /> Upload Video
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {filteredMedia.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onAddMediaToProject(m);
                      onBackToStudio();
                    }}
                    className="p-2.5 rounded-xl bg-[#20232B] border border-white/[0.06] hover:border-[#8B5CF6] text-left space-y-1.5 transition"
                  >
                    <div className="h-16 rounded-lg bg-[#101114] overflow-hidden flex items-center justify-center">
                      {m.thumbnailUrl || (m.kind === "image" && m.url) ? (
                        <img
                          src={m.thumbnailUrl || m.url}
                          alt={m.name}
                          className="w-full h-full object-cover"
                        />
                      ) : m.kind === "audio" ? (
                        <Music className="w-5 h-5 text-[#06B6D4]" />
                      ) : (
                        <Film className="w-5 h-5 text-[#8B5CF6]" />
                      )}
                    </div>
                    <div className="text-[11px] font-medium text-white truncate">{m.name}</div>
                    <div className="text-[10px] font-mono text-zinc-400">
                      {m.kind.toUpperCase()} • {formatTimecode(m.duration, false)}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {activeSection === "brand_kit" && (
            <section data-testid="dashboard-brand-kit" className="space-y-4 max-w-2xl">
              <h2 className="text-base font-bold text-white">Brand Kit</h2>
              <div className="rounded-2xl bg-[#20232B] border border-white/[0.07] p-5 space-y-4">
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-white p-1.5 flex items-center justify-center overflow-hidden">
                    <img src="/white-devil-logo.png" alt="White Devil Logo" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{brandKit.brandName}</div>
                    <div className="text-xs text-zinc-400">Active brand logo &amp; watermark preset</div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Brand Name</span>
                    <input
                      value={brandKit.brandName}
                      onChange={(e) => updateBrandKit({ brandName: e.target.value })}
                      className="w-full bg-[#101114] border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Watermark Label</span>
                    <input
                      value={brandKit.watermarkText}
                      onChange={(e) => updateBrandKit({ watermarkText: e.target.value })}
                      className="w-full bg-[#101114] border border-white/10 rounded-xl px-3 py-2 text-white outline-none"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Primary Color</span>
                    <input
                      type="color"
                      value={brandKit.primaryColor}
                      onChange={(e) => updateBrandKit({ primaryColor: e.target.value })}
                      className="w-full h-9 rounded-xl bg-[#101114] border border-white/10 px-1 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Accent Color</span>
                    <input
                      type="color"
                      value={brandKit.accentColor}
                      onChange={(e) => updateBrandKit({ accentColor: e.target.value })}
                      className="w-full h-9 rounded-xl bg-[#101114] border border-white/10 px-1 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            </section>
          )}

          {activeSection === "trash" && (
            <section data-testid="dashboard-trash-section" className="space-y-4">
              <h2 className="text-base font-bold text-white">
                Trash ({trashedProjects.length})
              </h2>
              {trashedProjects.length === 0 ? (
                <div className="rounded-2xl bg-[#20232B] border border-white/[0.06] p-8 text-center text-xs text-zinc-400">
                  Trash is empty. Moved projects appear here so you can restore them anytime.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {trashedProjects.map((p, idx) => renderProjectCard(p, idx, true))}
                </div>
              )}
            </section>
          )}

          {(activeSection === "editor" || activeSection === "settings") && (
            <section className="space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-base font-bold text-white">
                    {activeSection === "editor"
                      ? "Video Editor & Panel Layout"
                      : "Settings & Workspace Layout"}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Customize sidebar placement, timeline size, and manage your White Devil account.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeLayoutPrefs(DEFAULT_LAYOUT_PREFS)}
                    className="px-3 py-1.5 rounded-xl bg-[#20232B] hover:bg-[#2a2e38] border border-white/[0.08] text-xs text-zinc-200 flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Layout
                  </button>
                  <button
                    type="button"
                    onClick={onBackToStudio}
                    className="px-3.5 py-1.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7c4dff] text-xs font-semibold text-white"
                  >
                    Launch Studio
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#20232B] border border-white/[0.07] p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">Tools Sidebar Position</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="layout-sidebar-left"
                      onClick={() =>
                        onChangeLayoutPrefs({ ...layoutPrefs, sidebarSide: "left" })
                      }
                      className={`py-2.5 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                        layoutPrefs.sidebarSide === "left"
                          ? "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white"
                          : "bg-[#101114] border-white/[0.08] text-zinc-300"
                      }`}
                    >
                      <PanelLeft className="w-4 h-4" /> Left Rail
                    </button>
                    <button
                      type="button"
                      data-testid="layout-sidebar-right"
                      onClick={() =>
                        onChangeLayoutPrefs({ ...layoutPrefs, sidebarSide: "right" })
                      }
                      className={`py-2.5 px-3 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 ${
                        layoutPrefs.sidebarSide === "right"
                          ? "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white"
                          : "bg-[#101114] border-white/[0.08] text-zinc-300"
                      }`}
                    >
                      <PanelRight className="w-4 h-4" /> Right Side
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#20232B] border border-white/[0.07] p-4 space-y-3">
                  <div className="text-xs font-semibold text-white">Timeline Height</div>
                  <div className="grid grid-cols-3 gap-2">
                    {(["compact", "standard", "expanded"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        data-testid={`layout-timeline-${sz}`}
                        onClick={() =>
                          onChangeLayoutPrefs({ ...layoutPrefs, timelineSize: sz })
                        }
                        className={`py-2.5 px-2 rounded-xl border text-xs font-medium capitalize ${
                          layoutPrefs.timelineSize === sz
                            ? "bg-[#8B5CF6]/25 border-[#8B5CF6] text-white"
                            : "bg-[#101114] border-white/[0.08] text-zinc-300"
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Project History + Account Card */}
              <div className="rounded-2xl bg-[#20232B] border border-white/[0.07] p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {userProfile?.email || "Local Studio Session"}
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      {usedMb} MB used of {limitMb} MB • {history.length} saved versions
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {onRefreshHistory && (
                      <button
                        type="button"
                        onClick={() => void onRefreshHistory()}
                        className="px-2.5 py-1.5 rounded-xl bg-[#101114] text-zinc-300 text-xs"
                      >
                        Sync History
                      </button>
                    )}
                    {userProfile?.role === "admin" && onOpenAdmin && (
                      <button
                        type="button"
                        onClick={onOpenAdmin}
                        className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-medium flex items-center gap-1"
                      >
                        <Shield className="w-3.5 h-3.5" /> Admin
                      </button>
                    )}
                    {onSignOut && userProfile && (
                      <button
                        type="button"
                        onClick={onSignOut}
                        className="px-3 py-1.5 rounded-xl bg-[#101114] hover:bg-black text-zinc-200 text-xs"
                      >
                        Sign Out
                      </button>
                    )}
                  </div>
                </div>

                {onDeleteAccount && userProfile && (
                  <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
                    <span className="text-[11px] text-rose-300">
                      Permanently delete account &amp; stored media
                    </span>
                    {confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void onDeleteAccount()}
                          className="px-3 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-300 text-[11px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="px-3 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px]"
                      >
                        Delete Account
                      </button>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
};
