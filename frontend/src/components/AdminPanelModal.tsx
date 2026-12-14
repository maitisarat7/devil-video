import React, { useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  FolderKanban,
  HardDrive,
  Loader2,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deleteAdminAsset,
  fetchAdminAssets,
  fetchAdminOverview,
  updateAdminUser,
} from "../api/client";
import type { AdminOverviewResponse, MediaAssetRecord, UserProfile } from "../types/studio";

interface AdminPanelModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (kind: "error" | "success", msg: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  onClose,
  onToast,
}) => {
  const [tab, setTab] = useState<"users" | "assets">("users");
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [assets, setAssets] = useState<MediaAssetRecord[]>([]);
  const [search, setSearch] = useState("");
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const [ov, asList] = await Promise.all([
        fetchAdminOverview(),
        fetchAdminAssets(),
      ]);
      setOverview(ov);
      setAssets(asList);
      const nextDrafts: Record<string, string> = {};
      ov.users.forEach((u) => {
        nextDrafts[u.id] = String(Math.round(u.storage_limit_bytes / (1024 * 1024)));
      });
      setQuotaDrafts(nextDrafts);
    } catch (err) {
      onToast("error", (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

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
      onToast(
        "success",
        `${updated.email} ${updated.is_banned ? "banned" : "unbanned"}.`
      );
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

  const handleSaveQuota = async (u: UserProfile) => {
    const mb = Math.max(10, Number(quotaDrafts[u.id]) || 500);
    const bytes = Math.round(mb * 1024 * 1024);
    try {
      const updated = await updateAdminUser(u.id, { storage_limit_bytes: bytes });
      setOverview((prev) =>
        prev
          ? {
              ...prev,
              users: prev.users.map((item) => (item.id === u.id ? updated : item)),
            }
          : prev
      );
      onToast("success", `Updated ${updated.email} quota to ${mb} MB.`);
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const handleDeleteAsset = async (asset: MediaAssetRecord) => {
    try {
      await deleteAdminAsset(asset.id);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      onToast("success", `Deleted R2 asset ${asset.r2_key}`);
      void loadData();
    } catch (err) {
      onToast("error", (err as Error).message);
    }
  };

  const filteredUsers = (overview?.users ?? []).filter((u) =>
    !search.trim() ? true : u.email.toLowerCase().includes(search.toLowerCase())
  );

  const filteredAssets = assets.filter((a) =>
    !search.trim() ? true : a.r2_key.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div
      data-testid="admin-panel-modal"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[86vh] rounded-2xl border border-[#2d2d4a] bg-[#141422] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#25253d] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#6c5ce7]/25 border border-[#6c5ce7]/50 flex items-center justify-center text-[#a29bfe]">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Admin Dashboard (Supabase + Cloudflare R2)
              </h2>
              <p className="text-[11px] text-zinc-400">
                Manage user roles, ban status, 500 MB storage quotas &amp; R2 media cleanup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-4 border-b border-[#25253d] bg-[#11111d]">
          <div className="rounded-xl bg-[#181829] border border-[#2a2a44] p-3">
            <div className="text-[10px] text-zinc-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-[#a29bfe]" /> Total Users
            </div>
            <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
              {overview?.total_users ?? 0}
            </div>
          </div>
          <div className="rounded-xl bg-[#181829] border border-[#2a2a44] p-3">
            <div className="text-[10px] text-zinc-400 flex items-center gap-1">
              <FolderKanban className="w-3 h-3 text-sky-400" /> Cloud Projects
            </div>
            <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
              {overview?.total_projects ?? 0}
            </div>
          </div>
          <div className="rounded-xl bg-[#181829] border border-[#2a2a44] p-3">
            <div className="text-[10px] text-zinc-400 flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-emerald-400" /> R2 Storage Used
            </div>
            <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
              {formatBytes(overview?.total_storage_used_bytes ?? 0)}
            </div>
          </div>
          <div className="rounded-xl bg-[#181829] border border-[#2a2a44] p-3">
            <div className="text-[10px] text-zinc-400 flex items-center gap-1">
              <HardDrive className="w-3 h-3 text-amber-400" /> R2 Media Assets
            </div>
            <div className="text-lg font-bold text-white mt-0.5 tabular-nums">
              {overview?.total_assets ?? assets.length}
            </div>
          </div>
        </div>

        {/* Sub-nav + Search */}
        <div className="px-4 py-2.5 border-b border-[#25253d] flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTab("users")}
              className={`px-3 py-1.5 rounded-lg transition ${
                tab === "users"
                  ? "bg-[#6c5ce7] text-white"
                  : "bg-[#1b1b2e] text-zinc-300 hover:text-white"
              }`}
            >
              Users &amp; Quotas ({filteredUsers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("assets")}
              className={`px-3 py-1.5 rounded-lg transition ${
                tab === "assets"
                  ? "bg-[#6c5ce7] text-white"
                  : "bg-[#1b1b2e] text-zinc-300 hover:text-white"
              }`}
            >
              R2 Media Assets ({filteredAssets.length})
            </button>
          </div>
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === "users" ? "Filter by email..." : "Filter by R2 key..."}
              className="w-full bg-[#1b1b2e] border border-[#2c2c48] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#a29bfe]" />
              <span>Loading admin data...</span>
            </div>
          ) : tab === "users" ? (
            <div className="space-y-2">
              {filteredUsers.map((u) => {
                const pct = Math.min(
                  100,
                  u.storage_limit_bytes > 0
                    ? Math.round((u.storage_used_bytes / u.storage_limit_bytes) * 100)
                    : 0
                );
                return (
                  <div
                    key={u.id}
                    className="rounded-xl bg-[#181829] border border-[#2a2a44] p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-[180px] space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{u.email}</span>
                        {u.is_banned && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-bold">
                            BANNED
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] font-mono text-zinc-500">{u.id}</div>
                    </div>

                    <div className="w-44 space-y-1">
                      <div className="flex justify-between text-[10px] text-zinc-300 font-mono">
                        <span>{formatBytes(u.storage_used_bytes)}</span>
                        <span>{formatBytes(u.storage_limit_bytes)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#262642] overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className={`h-full rounded-full ${
                            pct > 90 ? "bg-rose-500" : "bg-[#6c5ce7]"
                          }`}
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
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

                      <div className="flex items-center gap-1 bg-[#1b1b2e] border border-[#2c2c48] rounded-lg px-2 py-1">
                        <input
                          type="number"
                          min={10}
                          value={quotaDrafts[u.id] ?? "500"}
                          onChange={(e) =>
                            setQuotaDrafts((prev) => ({ ...prev, [u.id]: e.target.value }))
                          }
                          className="w-12 bg-transparent text-right font-mono text-[11px] text-white outline-none"
                        />
                        <span className="text-[10px] text-zinc-400">MB</span>
                        <button
                          type="button"
                          onClick={() => void handleSaveQuota(u)}
                          className="ml-1 px-1.5 py-0.5 rounded bg-[#6c5ce7] text-[10px] text-white font-semibold"
                        >
                          Set
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleToggleBan(u)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition ${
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
                            <Ban className="w-3 h-3" /> Ban
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              {filteredAssets.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl bg-[#181829] border border-[#2a2a44] px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-zinc-100 truncate">{a.r2_key}</div>
                    <div className="text-[10px] text-zinc-400">
                      {a.mime_type} • {formatBytes(a.file_size_bytes)} • User: {a.user_id}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteAsset(a)}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
