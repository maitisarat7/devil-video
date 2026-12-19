import React from "react";
import { History, Loader2, RotateCcw, Trash2, UserRound, X } from "lucide-react";
import type { ProjectHistoryEntry, UserProfile } from "../types/studio";

interface AccountPanelModalProps {
  profile: UserProfile;
  history: ProjectHistoryEntry[];
  isLoadingHistory: boolean;
  isDeletingAccount: boolean;
  onRestore: (entry: ProjectHistoryEntry) => void;
  onDeleteAccount: () => void;
  onClose: () => void;
}

export const AccountPanelModal: React.FC<AccountPanelModalProps> = ({
  profile,
  history,
  isLoadingHistory,
  isDeletingAccount,
  onRestore,
  onDeleteAccount,
  onClose,
}) => (
  <div
    data-testid="account-panel-modal"
    onClick={onClose}
    className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
  >
    <section
      onClick={(event) => event.stopPropagation()}
      className="w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-2xl border border-[#2d2d4a] bg-[#141422] shadow-2xl flex flex-col"
    >
      <header className="px-5 py-4 border-b border-[#25253d] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UserRound className="w-4 h-4 text-[#a29bfe]" />
          <div>
            <h2 className="text-sm font-semibold text-white">My Account</h2>
            <p className="text-[11px] text-zinc-400">{profile.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close account panel"
          className="p-1 rounded-md text-zinc-400 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      <div className="p-5 overflow-y-auto space-y-5">
        <section>
          <div className="flex items-center gap-2 mb-2">
            <History className="w-3.5 h-3.5 text-[#a29bfe]" />
            <h3 className="text-xs font-semibold text-zinc-200">
              Project history · last 6 months
            </h3>
          </div>
          {isLoadingHistory ? (
            <div className="py-8 flex justify-center text-zinc-400">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          ) : history.length === 0 ? (
            <p className="py-4 text-[11px] text-zinc-500">
              No saved edit versions yet.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-white/[0.06] rounded-lg border border-white/[0.06]">
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="px-3 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-zinc-200 truncate">
                      {entry.project_title}
                    </p>
                    <time
                      dateTime={entry.created_at}
                      className="text-[10px] text-zinc-500"
                    >
                      {new Date(entry.created_at).toLocaleString()}
                    </time>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRestore(entry)}
                    className="shrink-0 rounded-md border border-[#6c5ce7]/40 bg-[#6c5ce7]/15 px-2 py-1 text-[10px] text-[#c4bfff] hover:bg-[#6c5ce7]/30 flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="border-t border-white/[0.07] pt-4">
          <p className="text-[11px] text-zinc-400 mb-2">
            Deleting your account permanently removes your login, projects,
            edit history, and uploaded media.
          </p>
          <button
            type="button"
            disabled={isDeletingAccount}
            onClick={onDeleteAccount}
            className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50 flex items-center gap-1.5"
          >
            {isDeletingAccount ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
            Delete account and all data
          </button>
        </section>
      </div>
    </section>
  </div>
);
