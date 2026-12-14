import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  FolderKanban,
  HardDrive,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  Search,
  Server,
  Shield,
  Sparkles,
  Trash2,
  Users,
  Volume2,
} from "lucide-react";
import {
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
  onNavigateStudio: () => void;
  onOpenAuth: () => void;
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
  onNavigateStudio,
  onOpenAuth,
  onFeatureFlagsUpdated,
  onToast,
}) => {
  const isAdmin = userProfile?.role === "admin" && !userProfile.is_banned;

  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [userSearch, setUserSearch] = useState("");
  const [assetFilter, setAssetFilter] = useState<"all" | "large" | "orphan">("all");
  const [assetSort, setAssetSort] = useState<"size_desc" | "newest">("size_desc");
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});

  const loadAdminData = useCallback(async () => {
    if (!isAdmin) return;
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
  }, [assetSort, isAdmin, onFeatureFlagsUpdated, onToast]);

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
          <div className="flex items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="admin-back-studio-btn"
              onClick={onNavigateStudio}
              className="px-3.5 py-2 rounded-xl bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Studio</span>
            </button>
            <button
              type="button"
              data-testid="admin-signin-btn"
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-[#6c5ce7] hover:bg-[#5f4de0] text-xs font-semibold text-white flex items-center gap-1.5 transition shadow"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleToggleBan = async (u: UserProfile) => {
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

  return (
    <div
      data-testid="admin-page-dashboard"
      className="h-screen w-screen bg-[#0d0d16] text-zinc-100 flex flex-col overflow-hidden"
    >
      {/* Top Header */}
      <header className="h-14 shrink-0 px-5 border-b border-[#25253d] bg-[#131320] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="admin-back-studio-btn"
            onClick={onNavigateStudio}
            className="px-3 py-1.5 rounded-lg bg-[#1b1b2e] hover:bg-[#24243e] border border-[#2c2c48] text-xs font-medium text-zinc-200 flex items-center gap-1.5 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Studio</span>
          </button>
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#6c5ce7] flex items-center justify-center text-white">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white leading-tight">
                Video Studio Admin (/admin)
              </h1>
              <p className="text-[10px] text-zinc-400">
                Supabase PostgreSQL • Cloudflare R2 Storage • Free-Tier Feature Flags
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="px-2.5 py-1 rounded-lg bg-[#1b1b2e] border border-[#2c2c48] text-[11px] font-mono text-[#a29bfe]">
            {userProfile.email} (admin)
          </span>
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
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-6 max-w-7xl w-full mx-auto">
        {/* 1. Overview Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-1">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#a29bfe]" />
              <span>Total Users</span>
            </div>
            <div className="text-2xl font-bold text-white tabular-nums">
              {overview?.total_users ?? 0}
            </div>
          </div>

          <div className="rounded-2xl bg-[#141422] border border-[#25253d] p-4 space-y-1">
            <div className="text-xs text-zinc-400 flex items-center gap-1.5">
              <FolderKanban className="w-4 h-4 text-sky-400" />
              <span>Total Projects</span>
            </div>
            <div className="text-2xl font-bold text-white tabular-nums">
              {overview?.total_projects ?? 0}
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
                  globalPct > 85 ? "bg-rose-500" : "bg-gradient-to-r from-[#6c5ce7] to-emerald-400"
                }`}
              />
            </div>
            <div className="text-[11px] text-zinc-500">
              {overview?.total_assets ?? assets.length} tracked R2 media files •{" "}
              {orphanOrBannedAssetIds.size} banned/orphan files flagged
            </div>
          </div>
        </section>

        {/* 2. Feature Flags / Capabilities Toggles */}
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

        {/* 3. User Management Table */}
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

        {/* 4. Media & Orphan File Cleanup */}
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
      </div>
    </div>
  );
};
