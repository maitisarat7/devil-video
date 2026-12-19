import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Ban,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cloud,
  Database,
  ExternalLink,
  Film,
  FolderKanban,
  HardDrive,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  Volume2,
} from "lucide-react";
import {
  claimAdminAccess,
  cleanupOrphanAssets,
  deleteAdminAsset,
  fetchAdminAssets,
  fetchAdminOverview,
  updateAdminFeatureFlags,
  updateAdminUser,
} from "../api/client";
import type {
  AdminOverviewResponse,
  FeatureFlagsConfig,
  MediaAssetRecord,
  UserProfile,
} from "../types/studio";

interface AdminPageProps {
  userProfile: UserProfile | null;
  featureFlags: FeatureFlagsConfig;
  backendOnline?: boolean;
  localProjectsCount?: number;
  onNavigateStudio: () => void;
  onOpenAuth: () => void;
  onEnableLocalAdmin?: () => void;
  onProfilePromoted?: (profile: UserProfile) => void;
  onFeatureFlagsUpdated: (flags: FeatureFlagsConfig) => void;
  onToast: (kind: "error" | "success", msg: string) => void;
}

const TEN_GB_BYTES = 10 * 1024 * 1024 * 1024;
const FIFTY_MB_BYTES = 50 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0.0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  userProfile,
  featureFlags,
  backendOnline = true,
  localProjectsCount = 1,
  onNavigateStudio,
  onOpenAuth,
  onEnableLocalAdmin,
  onProfilePromoted,
  onFeatureFlagsUpdated,
  onToast,
}) => {
  const isAdmin = userProfile?.role === "admin" && !userProfile.is_banned;
  const isLocalAdmin = userProfile?.id === "local-admin" || !backendOnline;

  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [activeSection, setActiveSection] = useState<
    "analytics" | "users" | "media" | "storage" | "flags"
  >("analytics");
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [assetFilter, setAssetFilter] = useState<"all" | "large" | "orphan">("all");
  const [assetSort, setAssetSort] = useState<"size_desc" | "newest">("size_desc");
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
    if (isLocalAdmin) {
      const localAdminUser: UserProfile = userProfile ?? {
        id: "local-admin",
        email: "admin@local.studio",
        role: "admin",
        storage_used_bytes: 0,
        storage_limit_bytes: 524288000,
        is_banned: false,
      };
      const localOv: AdminOverviewResponse = {
        total_users: 1,
        total_projects: localProjectsCount,
        total_assets: 0,
        total_storage_used_bytes: localAdminUser.storage_used_bytes,
        r2_global_quota_bytes: TEN_GB_BYTES,
        feature_flags: featureFlags,
        users: [localAdminUser],
      };
      setOverview((prev) => prev ?? localOv);
      setQuotaDrafts((prev) =>
        Object.keys(prev).length > 0
          ? prev
          : {
              [localAdminUser.id]: String(
                Math.round(localAdminUser.storage_limit_bytes / (1024 * 1024))
              ),
            }
      );
      return;
    }
    setLoading(true);
    try {
      const [ov, asList] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminAssets(assetSort),
      ]);
      setOverview(ov);
      setAssets(asList);
      if (ov.feature_flags) {
        onFeatureFlagsUpdated(ov.feature_flags);
      }
      const drafts: Record<string, string> = {};
      ov.users.forEach((u) => {
        drafts[u.id] = String(Math.round(u.storage_limit_bytes / (1024 * 1024)));
      });
      setQuotaDrafts(drafts);
    } catch (err) {
      onToast("error", (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [
    assetSort,
    featureFlags,
    isAdmin,
    isLocalAdmin,
    localProjectsCount,
    onFeatureFlagsUpdated,
    onToast,
    userProfile,
  ]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const userMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    (overview?.users ?? []).forEach((u) => map.set(u.id, u));
    return map;
  }, [overview?.users]);

  const orphanOrBannedAssetIds = useMemo(() => {
    const set = new Set<string>();
    assets.forEach((a) => {
      const owner = userMap.get(a.user_id);
      if (!owner || owner.is_banned) {
        set.add(a.id);
      }
    });
    return set;
  }, [assets, userMap]);

  if (!isAdmin) {
    return (
      <div
        data-testid="admin-access-denied"
        className="h-screen w-screen bg-[#0d0d16] text-zinc-100 flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full rounded-2xl border border-[#2d2d4a] bg-[#141422] p-6 text-center space-y-4 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-white">
              Admin Access Required (/admin)
            </h1>
            <p className="text-xs text-zinc-400 leading-relaxed">
              This route is protected and only opens when{" "}
              <code className="font-mono text-[#a29bfe]">profile.role === &apos;admin&apos;</code>{" "}
              (backed by FastAPI <code className="font-mono text-[#a29bfe]">require_admin</code>).
            </p>
            <div className="text-[11px] font-mono text-zinc-500 pt-1">
              Current session: {userProfile ? `${userProfile.email} (${userProfile.role})` : "Guest (Not signed in)"}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="admin-back-studio-btn"
              onClick={onNavigateStudio}
              className="px-3.5 py-2 rounded-xl bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Studio</span>
            </button>
            {userProfile && backendOnline && (
              <button
                type="button"
                data-testid="admin-claim-btn"
                disabled={claiming}
                onClick={async () => {
                  setClaiming(true);
                  try {
                    const promoted = await claimAdminAccess();
                    onProfilePromoted?.(promoted);
                    onToast("success", `Admin role granted to ${promoted.email}`);
                  } catch (err) {
                    onToast("error", (err as Error).message);
                  } finally {
                    setClaiming(false);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition shadow disabled:opacity-60"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{claiming ? "Claiming..." : "Claim Admin Access"}</span>
              </button>
            )}
            {!backendOnline && onEnableLocalAdmin && (
              <button
                type="button"
                data-testid="admin-local-enter-btn"
                onClick={onEnableLocalAdmin}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5 transition shadow"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>Enable Local Studio Admin</span>
              </button>
            )}
            <button
              type="button"
              data-testid="admin-signin-btn"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center gap-1.5 transition shadow"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{userProfile ? "Switch Account" : "Sign In"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleToggleBan = async (u: UserProfile) => {
    if (isLocalAdmin) {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) =>
                item.id === u.id ? { ...item, is_banned: !u.is_banned } : item
              ),
            }
          : prev
      );
      onToast("success", `${u.email} ${!u.is_banned ? "banned" : "unbanned"} (local).`);
      return;
    }
    try {
      const updated = await updateAdminUser(u.id, { is_banned: !u.is_banned });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) => (item.id === u.id ? updated : item)),
            }
          : prev
      );
      onToast("success", `${updated.email} ${updated.is_banned ? "banned" : "unbanned"}.`);
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleRoleChange = async (u: UserProfile, role: "user" | "admin") => {
    if (isLocalAdmin) {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) => (item.id === u.id ? { ...item, role } : item)),
            }
          : prev
      );
      onToast("success", `Updated ${u.email} role to ${role} (local).`);
      return;
    }
    try {
      const updated = await updateAdminUser(u.id, { role });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) => (item.id === u.id ? updated : item)),
            }
          : prev
      );
      onToast("success", `Updated ${updated.email} role to ${role}.`);
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleQuotaSave = async (u: UserProfile, overrideMb?: number) => {
    const mb = Math.max(50, overrideMb ?? (Number(quotaDrafts[u.id]) || 500));
    setQuotaDrafts((prev) => ({ ...prev, [u.id]: String(mb) }));
    if (isLocalAdmin) {
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) =>
                item.id === u.id
                  ? { ...item, storage_limit_bytes: Math.round(mb * 1024 * 1024) }
                  : item
              ),
            }
          : prev
      );
      onToast("success", `Set ${u.email} quota to ${mb} MB (local).`);
      return;
    }
    try {
      const updated = await updateAdminUser(u.id, {
        storage_limit_bytes: Math.round(mb * 1024 * 1024),
      });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) => (item.id === u.id ? updated : item)),
            }
          : prev
      );
      onToast("success", `Set ${updated.email} quota to ${mb} MB.`);
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleCleanupOrphans = async () => {
    try {
      const res = await cleanupOrphanAssets();
      onToast(
        "success",
        `Cleaned ${res.deleted_count} banned/orphan R2 files (${formatBytes(res.freed_bytes)} freed).`
      );
      void loadAdminData();
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleDeleteAsset = async (asset: MediaAssetRecord) => {
    try {
      await deleteAdminAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      onToast("success", `Deleted ${asset.r2_key}`);
      void loadAdminData();
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleToggleFlag = async (key: keyof FeatureFlagsConfig) => {
    const nextLocal: FeatureFlagsConfig = {
      ...featureFlags,
      [key]: !featureFlags[key],
    };
    if (isLocalAdmin) {
      onFeatureFlagsUpdated(nextLocal);
      onToast("success", "Updated studio feature flag (local).");
      return;
    }
    try {
      const nextFlags = await updateAdminFeatureFlags({ [key]: !featureFlags[key] });
      onFeatureFlagsUpdated(nextFlags);
      onToast("success", "Updated global free-tier capability flag.");
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const globalQuotaBytes = overview?.r2_global_quota_bytes || TEN_GB_BYTES;
  const totalUsedBytes = overview?.total_storage_used_bytes || 0;
  const globalPct = Math.min(100, Math.round((totalUsedBytes / globalQuotaBytes) * 100));

  const filteredUsers = (overview?.users ?? []).filter((u) =>
    !userSearch.trim()
      ? true
      : u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
        u.id.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredAssets = assets.filter((a) => {
    if (assetFilter === "large") return a.file_size_bytes >= FIFTY_MB_BYTES;
    if (assetFilter === "orphan") return orphanOrBannedAssetIds.has(a.id);
    return true;
  });

  // Comparative chart datasets (compare all platform metrics, user quotas, and media breakdown)
  const usersList = overview?.users ?? [];
  const adminUsersCount = usersList.filter((u) => u.role === "admin").length;
  const standardUsersCount = Math.max(0, usersList.length - adminUsersCount);
  const activeUsersCount = usersList.filter((u) => !u.is_banned).length;
  const bannedUsersCount = usersList.filter((u) => u.is_banned).length;
  const enabledFlagsCount = [
    featureFlags.free_user_whisper_enabled,
    featureFlags.free_user_tts_enabled,
    featureFlags.free_user_server_export_enabled,
  ].filter(Boolean).length;

  const platformCompareMetrics = [
    {
      label: "Active Users",
      value: activeUsersCount,
      color: "from-[#6c5ce7] to-[#a29bfe]",
      textColor: "text-[#a29bfe]",
    },
    {
      label: "Admins",
      value: adminUsersCount,
      color: "from-amber-500 to-amber-300",
      textColor: "text-amber-300",
    },
    {
      label: "Projects",
      value: overview?.total_projects ?? localProjectsCount,
      color: "from-sky-500 to-cyan-300",
      textColor: "text-sky-300",
    },
    {
      label: "Media Files",
      value: overview?.total_assets ?? assets.length,
      color: "from-emerald-500 to-teal-300",
      textColor: "text-emerald-300",
    },
    {
      label: "AI Flags ON",
      value: enabledFlagsCount,
      color: "from-fuchsia-500 to-pink-400",
      textColor: "text-pink-300",
    },
    {
      label: "Banned / Flagged",
      value: bannedUsersCount + orphanOrBannedAssetIds.size,
      color: "from-rose-500 to-orange-400",
      textColor: "text-rose-300",
    },
  ];
  const maxCompareVal = Math.max(1, ...platformCompareMetrics.map((m) => m.value));

  const mediaBreakdown = useMemo(() => {
    let videoBytes = 0;
    let imageBytes = 0;
    let audioBytes = 0;
    let otherBytes = 0;
    assets.forEach((a) => {
      if (a.mime_type.startsWith("video/")) videoBytes += a.file_size_bytes;
      else if (a.mime_type.startsWith("image/")) imageBytes += a.file_size_bytes;
      else if (a.mime_type.startsWith("audio/")) audioBytes += a.file_size_bytes;
      else otherBytes += a.file_size_bytes;
    });
    const usedTotal = Math.max(
      1,
      videoBytes + imageBytes + audioBytes + otherBytes || totalUsedBytes || 1
    );
    const items = [
      { label: "Video Clips", bytes: videoBytes, color: "#6c5ce7" },
      { label: "Images", bytes: imageBytes, color: "#38bdf8" },
      { label: "Audio / TTS", bytes: audioBytes, color: "#10b981" },
      {
        label: "Other / System",
        bytes: otherBytes + (videoBytes + imageBytes + audioBytes === 0 ? totalUsedBytes : 0),
        color: "#f59e0b",
      },
    ];
    let offset = 0;
    const radius = 36;
    const circumference = 2 * Math.PI * radius;
    const slices = items.map((item) => {
      const ratio = item.bytes / usedTotal;
      const dash = ratio * circumference;
      const slice = { ...item, pct: Math.round(ratio * 100), dash, offset };
      offset += dash;
      return slice;
    });
    return { slices, circumference, radius };
  }, [assets, totalUsedBytes]);

  const navItems = [
    { id: "users", label: "User Management", icon: Users, badge: usersList.length },
    { id: "media", label: "Media Management", icon: HardDrive, badge: assets.length },
    { id: "storage", label: "Storage Management", icon: Database, badge: `${globalPct}%` },
    { id: "flags", label: "Feature Flags", icon: Sliders, badge: `${enabledFlagsCount}/3` },
    { id: "analytics", label: "Analytics", icon: BarChart3, badge: null },
  ] as const;

  const resourceLinks = [
    {
      label: "White Devil Editor",
      desc: "Return to timeline workspace",
      icon: Film,
      onClick: onNavigateStudio,
      href: null as string | null,
    },
    {
      label: "FastAPI API Docs",
      desc: "Swagger / OpenAPI reference",
      icon: BookOpen,
      onClick: null,
      href: "/api/capabilities",
    },
    {
      label: "Database API",
      desc: "Check backend availability",
      icon: Database,
      onClick: null,
      href: "/api/health",
    },
    {
      label: "Cloudflare R2",
      desc: "Object storage & buckets",
      icon: Cloud,
      onClick: null,
      href: "https://dash.cloudflare.com",
    },
    {
      label: "Run System Sync",
      desc: "Refresh usage & diagnostics",
      icon: Activity,
      onClick: () => void loadAdminData(),
      href: null as string | null,
    },
  ];

  const showAll = activeSection === "analytics";

  return (
    <div
      data-testid="admin-page-dashboard"
      className="min-h-dvh md:h-dvh w-full bg-[#0b0b14] text-zinc-100 flex flex-col md:flex-row md:overflow-hidden"
    >
      {/* Left Admin Sidebar (responsive stacked drawer/bar on mobile, 256px sidebar on md+) */}
      <aside
        data-testid="admin-sidebar"
        className="w-full md:w-64 shrink-0 border-b md:border-b-0 md:border-r border-[#23233a] bg-[#11111d] flex flex-col justify-between md:min-h-0"
      >
        <div className="flex flex-col md:min-h-0 md:overflow-y-auto p-3 sm:p-3.5 space-y-3 sm:space-y-5">
          {/* Brand Header */}
          <div className="flex items-center gap-2.5 px-1.5 pt-0.5">
            <div className="w-8 h-8 rounded-xl bg-white/95 p-0.5 flex items-center justify-center shadow-lg shadow-[#8B5CF6]/20 overflow-hidden">
              <img src="/white-devil-logo.png" alt="White Devil" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                White Devil Admin
              </div>
              <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isLocalAdmin ? "bg-amber-400" : "bg-emerald-400"
                  }`}
                />
                <span>{isLocalAdmin ? "Local Admin Mode" : "Database Connected"}</span>
              </div>
            </div>
          </div>

          {/* Primary Navigation */}
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-1 gap-1">
            <div className="hidden md:block px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
              Workspace
            </div>
            {navItems.map(({ id, label, icon: Icon, badge }) => {
              const active = activeSection === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`admin-nav-${id}`}
                  onClick={() => setActiveSection(id)}
                  className={`w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-between transition ${
                    active
                      ? "bg-[#6c5ce7]/20 text-white border border-[#6c5ce7]/45 shadow-sm"
                      : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? "text-[#a29bfe]" : "text-zinc-500"
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>
                  {badge !== null && (
                    <span className="px-1.5 py-0.5 rounded-md bg-[#1d1d31] text-[10px] font-mono text-zinc-300">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Relevant Quick Links & External Tools with Icons */}
          <div data-testid="admin-sidebar-links" className="hidden md:block space-y-1 pt-2 border-t border-[#202035]">
            <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
              Quick Links &amp; Tools
            </div>
            {resourceLinks.map(({ label, desc, icon: Icon, onClick, href }) =>
              href ? (
                <a
                  key={label}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="group w-full px-2.5 py-2 rounded-xl text-xs text-zinc-300 hover:text-white hover:bg-white/[0.04] flex items-center justify-between gap-2 transition"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="min-w-0">
                      <span className="block font-medium leading-tight truncate">{label}</span>
                      <span className="block text-[10px] text-zinc-500 truncate">{desc}</span>
                    </span>
                  </span>
                  <ExternalLink className="w-3 h-3 text-zinc-500 group-hover:text-zinc-300 shrink-0" />
                </a>
              ) : (
                <button
                  key={label}
                  type="button"
                  onClick={onClick ?? undefined}
                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs text-zinc-300 hover:text-white hover:bg-white/[0.04] flex items-center gap-2.5 transition"
                >
                  <Icon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="min-w-0">
                    <span className="block font-medium leading-tight truncate">{label}</span>
                    <span className="block text-[10px] text-zinc-500 truncate">{desc}</span>
                  </span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Bottom Profile Card */}
        <div className="p-3 border-t border-[#23233a] bg-[#0e0e18] space-y-2.5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#6c5ce7]/25 border border-[#6c5ce7]/50 text-[#a29bfe] font-bold text-xs flex items-center justify-center shrink-0">
              {(userProfile.email?.[0] || "A").toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-white truncate">
                {userProfile.email}
              </div>
              <div className="text-[10px] font-mono text-amber-300">
                ROLE: {userProfile.role.toUpperCase()}
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="admin-back-studio-btn"
            onClick={onNavigateStudio}
            className="w-full px-3 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center justify-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Studio</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col md:overflow-hidden">
        {/* Top Header */}
        <header className="min-h-14 shrink-0 px-3 sm:px-5 py-2 border-b border-[#23233a] bg-[#12121e] flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <div>
            <h1 className="text-sm font-bold text-white leading-tight flex items-center gap-2">
              <span>
                {activeSection === "analytics"
                  ? "Executive Analytics & Platform Comparison"
                  : activeSection === "users"
                  ? "User Management & Storage Quotas"
                  : activeSection === "media"
                  ? "Media Management & R2 Cleanup"
                  : activeSection === "storage"
                  ? "Storage Management (10 GB Quota)"
                  : "Feature Flags & Server Capabilities"}
              </span>
            </h1>
            <p className="text-[10px] text-zinc-400">
              PostgreSQL/SQLite • Optional R2 Storage • Usage Analytics
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAdminData()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center gap-1.5 transition disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Refresh Data</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-4 sm:space-y-5">
          {/* 1. Overview KPI Cards */}
          {showAll && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-1">
                <div className="text-xs text-zinc-400 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#a29bfe]" />
                    <span>Total Users</span>
                  </span>
                  <span className="text-[10px] font-mono text-emerald-300">
                    {activeUsersCount} active
                  </span>
                </div>
                <div className="text-2xl font-bold text-white tabular-nums">
                  {overview?.total_users ?? 0}
                </div>
                <div className="text-[10px] text-zinc-500">
                  {adminUsersCount} admin • {standardUsersCount} standard
                </div>
              </div>

              <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-1">
                <div className="text-xs text-zinc-400 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <FolderKanban className="w-4 h-4 text-sky-400" />
                    <span>Total Projects</span>
                  </span>
                  <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
                </div>
                <div className="text-2xl font-bold text-white tabular-nums">
                  {overview?.total_projects ?? 0}
                </div>
                <div className="text-[10px] text-zinc-500">
                  Timeline JSONB projects saved
                </div>
              </div>

              <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-2 sm:col-span-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-400 flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-emerald-400" />
                    <span>Total R2 Cloud Storage Used (out of 10 GB)</span>
                  </span>
                  <span className="font-mono text-emerald-300 font-semibold">
                    {formatBytes(totalUsedBytes)} / 10.00 GB ({globalPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#212138] overflow-hidden">
                  <div
                    style={{ width: `${globalPct}%` }}
                    className={`h-full rounded-full transition-all ${
                      globalPct > 85
                        ? "bg-rose-500"
                        : "bg-gradient-to-r from-[#6c5ce7] to-emerald-400"
                    }`}
                  />
                </div>
                <div className="text-[11px] text-zinc-500">
                  {overview?.total_assets ?? assets.length} tracked R2 media files •{" "}
                  {orphanOrBannedAssetIds.size} banned/orphan files flagged
                </div>
              </div>
            </section>
          )}

          {/* 2. Compare All Charts Suite */}
          {showAll && (
            <section
              data-testid="admin-comparison-charts"
              className="grid grid-cols-1 lg:grid-cols-3 gap-4"
            >
              {/* Chart A: Platform Comparison Grouped Vertical Bars */}
              <div className="lg:col-span-2 rounded-2xl bg-[#141422] border border-[#25253d] p-4 flex flex-col justify-between space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#a29bfe]" />
                      <span>Compare All Studio Metrics</span>
                    </h2>
                    <p className="text-[11px] text-zinc-400">
                      Side-by-side comparison across users, projects, media objects, AI flags &amp; moderation
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#1b1b2e] border border-[#2c2c48] text-[10px] font-mono text-zinc-300">
                    Peak: {maxCompareVal}
                  </span>
                </div>

                <div className="h-44 flex items-end justify-between gap-2.5 pt-4 px-2 border-b border-[#25253d]">
                  {platformCompareMetrics.map((m) => {
                    const heightPct =
                      m.value > 0 ? Math.max(12, Math.round((m.value / maxCompareVal) * 100)) : 5;
                    return (
                      <div
                        key={m.label}
                        className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 group"
                      >
                        <span className={`text-[11px] font-mono font-bold ${m.textColor}`}>
                          {m.value}
                        </span>
                        <div className="w-full max-w-[44px] h-28 bg-[#1b1b2e] rounded-t-lg flex items-end overflow-hidden p-0.5">
                          <div
                            style={{ height: `${heightPct}%` }}
                            className={`w-full rounded-t-md bg-gradient-to-t ${m.color} transition-all duration-300 group-hover:brightness-110`}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="grid grid-cols-6 gap-2 text-center">
                  {platformCompareMetrics.map((m) => (
                    <div key={m.label} className="text-[10px] text-zinc-400 truncate">
                      {m.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart B: Storage & Media Type Distribution Donut + Per-User Quota Comparison */}
              <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 flex flex-col justify-between space-y-3">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Storage Breakdown Compare
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    By media category &amp; user quota share
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <svg viewBox="0 0 100 100" className="w-24 h-24 shrink-0 -rotate-90">
                    <circle
                      cx="50"
                      cy="50"
                      r={mediaBreakdown.radius}
                      fill="none"
                      stroke="#1f1f36"
                      strokeWidth="12"
                    />
                    {mediaBreakdown.slices.map((s) => (
                      <circle
                        key={s.label}
                        cx="50"
                        cy="50"
                        r={mediaBreakdown.radius}
                        fill="none"
                        stroke={s.color}
                        strokeWidth="12"
                        strokeDasharray={`${s.dash} ${mediaBreakdown.circumference}`}
                        strokeDashoffset={-s.offset}
                      />
                    ))}
                  </svg>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    {mediaBreakdown.slices.map((s) => (
                      <div key={s.label} className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1.5 text-zinc-300 truncate">
                          <span
                            style={{ backgroundColor: s.color }}
                            className="w-2 h-2 rounded-full shrink-0"
                          />
                          <span className="truncate">{s.label}</span>
                        </span>
                        <span className="font-mono text-zinc-400 shrink-0">
                          {formatBytes(s.bytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Top Users Quota Comparison */}
                <div className="pt-2 border-t border-[#23233a] space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    User Storage vs Quota
                  </div>
                  {usersList.slice(0, 3).map((u) => {
                    const pct =
                      u.storage_limit_bytes > 0
                        ? Math.min(
                            100,
                            Math.round((u.storage_used_bytes / u.storage_limit_bytes) * 100)
                          )
                        : 0;
                    return (
                      <div key={u.id} className="space-y-0.5 text-[10px]">
                        <div className="flex justify-between text-zinc-300">
                          <span className="truncate max-w-[140px]">{u.email}</span>
                          <span className="font-mono text-zinc-400">
                            {pct}% ({Math.round(u.storage_limit_bytes / (1024 * 1024))} MB)
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#1f1f36] overflow-hidden">
                          <div
                            style={{ width: `${Math.max(3, pct)}%` }}
                            className="h-full rounded-full bg-gradient-to-r from-[#6c5ce7] to-sky-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* Storage Management View */}
          {activeSection === "storage" && (
            <section
              data-testid="admin-storage-management"
              className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-4"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Storage Management (R2 Bucket &amp; User Quotas)
                  </h2>
                  <p className="text-[11px] text-zinc-400">
                    Global R2 usage: {formatBytes(totalUsedBytes)} / 10.00 GB ({globalPct}%) across {usersList.length} accounts
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCleanupOrphans()}
                  className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Purge Orphan &amp; Banned Files</span>
                </button>
              </div>
              <div className="h-3 rounded-full bg-[#212138] overflow-hidden">
                <div
                  style={{ width: `${Math.max(2, globalPct)}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-[#6c5ce7] to-emerald-400"
                />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {usersList.map((u) => {
                  const pct =
                    u.storage_limit_bytes > 0
                      ? Math.min(100, Math.round((u.storage_used_bytes / u.storage_limit_bytes) * 100))
                      : 0;
                  return (
                    <div
                      key={u.id}
                      className="rounded-xl bg-[#19192b] border border-[#2a2a44] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-white truncate">{u.email}</span>
                        <span className="font-mono text-[10px] text-zinc-400">
                          {formatBytes(u.storage_used_bytes)} / {Math.round(u.storage_limit_bytes / (1024 * 1024))} MB
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#11111d] overflow-hidden">
                        <div
                          style={{ width: `${Math.max(2, pct)}%` }}
                          className="h-full rounded-full bg-[#6c5ce7]"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 3. Feature Flags / Capabilities Toggles */}
          {(showAll || activeSection === "flags") && (
            <section
              data-testid="admin-feature-flags"
              className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-3"
            >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Feature Flags &amp; Free-Tier Capabilities
              </h2>
              <p className="text-[11px] text-zinc-400">
                Toggle heavy server processing for free-tier accounts (`role = &apos;user&apos;`) to prevent CPU/RAM overload.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {(
              [
                {
                  key: "free_user_whisper_enabled",
                  title: "Cloud Whisper (Auto-Captions)",
                  desc: "Allow free users to run server faster-whisper transcription",
                  icon: Sparkles,
                },
                {
                  key: "free_user_tts_enabled",
                  title: "Cloud 30-Voice TTS",
                  desc: "Allow free users to generate WAV voiceovers on server",
                  icon: Volume2,
                },
                {
                  key: "free_user_server_export_enabled",
                  title: "Server FFmpeg MP4 Export",
                  desc: "When OFF, free users only use Browser Canvas Export",
                  icon: Server,
                },
              ] as const
            ).map(({ key, title, desc, icon: Icon }) => {
              const enabled = featureFlags[key];
              return (
                <div
                  key={key}
                  className="rounded-xl bg-[#19192b] border border-[#2a2a44] p-3.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-[#a29bfe]" />
                      <span>{title}</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">{desc}</p>
                  </div>
                  <button
                    type="button"
                    data-testid={`flag-toggle-${key}`}
                    onClick={() => void handleToggleFlag(key)}
                    className={`w-10 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      enabled ? "bg-[#6c5ce7]" : "bg-[#2b2b45]"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                        enabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
          )}

          {/* 4. User Management Table */}
          {(showAll || activeSection === "users") && (
            <section className="rounded-2xl bg-[#141422] border border-[#25253d] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#25253d] flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-sm font-semibold text-white">
              User Management ({filteredUsers.length})
            </h2>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search user email or ID..."
                className="w-full bg-[#1b1b2e] border border-[#2c2c48] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table
              data-testid="admin-users-table"
              className="w-full text-left border-collapse text-xs"
            >
              <thead>
                <tr className="bg-[#11111d] text-[10px] uppercase tracking-wider text-zinc-400 border-b border-[#25253d]">
                  <th className="py-2.5 px-4">User</th>
                  <th className="py-2.5 px-4">Storage Used</th>
                  <th className="py-2.5 px-4">Quota Adjustment (MB)</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-right">Status / Ban</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23233a]">
                {filteredUsers.map((u) => {
                  const currentMb = Math.round(u.storage_limit_bytes / (1024 * 1024));
                  const pct = Math.min(
                    100,
                    u.storage_limit_bytes > 0
                      ? Math.round((u.storage_used_bytes / u.storage_limit_bytes) * 100)
                      : 0
                  );
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-white flex items-center gap-2">
                          <span>{u.email}</span>
                          {u.is_banned && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                              BANNED
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">{u.id}</div>
                      </td>
                      <td className="py-3 px-4 w-48">
                        <div className="flex justify-between text-[10px] font-mono text-zinc-300 mb-1">
                          <span>{formatBytes(u.storage_used_bytes)}</span>
                          <span>{currentMb} MB</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#24243e] overflow-hidden">
                          <div
                            style={{ width: `${pct}%` }}
                            className={`h-full rounded-full ${
                              pct > 90 ? "bg-rose-500" : "bg-[#6c5ce7]"
                            }`}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void handleQuotaSave(u, Math.max(50, currentMb - 100))
                            }
                            className="px-1.5 py-1 rounded bg-[#1b1b2e] border border-[#2c2c48] text-[10px] text-zinc-300 hover:text-white"
                          >
                            -100
                          </button>
                          <input
                            type="number"
                            min={50}
                            value={quotaDrafts[u.id] ?? String(currentMb)}
                            onChange={(e) =>
                              setQuotaDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                            }
                            className="w-14 bg-[#1b1b2e] border border-[#2c2c48] rounded px-1.5 py-1 text-right font-mono text-[11px] text-white outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleQuotaSave(u, currentMb + 100)}
                            className="px-1.5 py-1 rounded bg-[#1b1b2e] border border-[#2c2c48] text-[10px] text-zinc-300 hover:text-white"
                          >
                            +100
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleQuotaSave(u)}
                            className="px-2 py-1 rounded bg-[#6c5ce7] text-[10px] font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <select
                          value={u.role}
                          onChange={(e) =>
                            void handleRoleChange(u, e.target.value as "user" | "admin")
                          }
                          className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1 text-[11px] text-zinc-100 outline-none"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggleBan(u)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 transition ${
                            u.is_banned
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                              : "bg-rose-500/15 text-rose-300 border border-rose-500/30 hover:bg-rose-500/25"
                          }`}
                        >
                          {u.is_banned ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Unban
                            </>
                          ) : (
                            <>
                              <Ban className="w-3 h-3" /> Ban Spam
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
          )}

          {/* 5. Media & Orphan File Cleanup */}
          {(showAll || activeSection === "media") && (
            <section className="rounded-2xl bg-[#141422] border border-[#25253d] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#25253d] flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-white">
                Media &amp; Orphan R2 Cleanup ({filteredAssets.length})
              </h2>
              {(
                [
                  { id: "all", label: "All Files" },
                  { id: "large", label: "Large (≥ 50 MB)" },
                  { id: "orphan", label: `Banned / Orphan (${orphanOrBannedAssetIds.size})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAssetFilter(f.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition ${
                    assetFilter === f.id
                      ? "bg-[#6c5ce7] text-white"
                      : "bg-[#1b1b2e] text-zinc-300 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <select
                value={assetSort}
                onChange={(e) =>
                  setAssetSort(e.target.value as "size_desc" | "newest")
                }
                className="bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2.5 py-1 text-[11px] text-zinc-200 outline-none"
              >
                <option value="size_desc">Sort: Largest First</option>
                <option value="newest">Sort: Newest First</option>
              </select>
              <button
                type="button"
                data-testid="cleanup-orphans-btn"
                onClick={() => void handleCleanupOrphans()}
                className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clean Banned / Orphan Files</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table
              data-testid="admin-media-table"
              className="w-full text-left border-collapse text-xs"
            >
              <thead>
                <tr className="bg-[#11111d] text-[10px] uppercase tracking-wider text-zinc-400 border-b border-[#25253d]">
                  <th className="py-2.5 px-4">R2 Object Key</th>
                  <th className="py-2.5 px-4">Owner</th>
                  <th className="py-2.5 px-4">MIME Type</th>
                  <th className="py-2.5 px-4">Size</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23233a]">
                {filteredAssets.map((a) => {
                  const owner = userMap.get(a.user_id);
                  const isFlagged = !owner || owner.is_banned;
                  return (
                    <tr key={a.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-4 font-mono text-zinc-100">
                        {a.r2_key}
                      </td>
                      <td className="py-2.5 px-4 text-zinc-300">
                        {owner ? owner.email : "Orphan (No Profile)"}
                        {isFlagged && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                            FLAGGED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-zinc-400">
                        {a.mime_type}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-white">
                        {formatBytes(a.file_size_bytes)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteAsset(a)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filteredAssets.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-zinc-500 text-xs"
                    >
                      No R2 media files match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
          )}
        </div>
      </div>
    </div>
  );
};
