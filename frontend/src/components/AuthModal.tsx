import React, { useState } from "react";
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, X } from "lucide-react";
import { loginWithPassword, registerWithPassword, startGoogleLogin } from "../api/client";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: () => void;
  required?: boolean;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthSuccess,
  required = false,
}) => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    const error = new URLSearchParams(window.location.search).get("auth_error");
    if (error === "state") return "Google sign-in expired or could not be verified. Please try again.";
    return error ? "Google sign-in could not be completed. Please try again." : null;
  });

  if (!isOpen) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        await loginWithPassword(email.trim(), password);
      } else {
        await registerWithPassword(email.trim(), password);
      }
      onAuthSuccess();
      onClose();
    } catch (error) {
      setErrorMsg((error as Error).message || "Authentication failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = () => {
    setErrorMsg(null);
    setLoading(true);
    startGoogleLogin();
  };

  return (
    <div
      data-testid="auth-modal"
      onClick={required ? undefined : onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#2d2d4a] bg-[#141422] shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-[#25253d] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-white/95 p-0.5 flex items-center justify-center overflow-hidden">
              <img src="/white-devil-logo.png" alt="White Devil" className="w-full h-full object-contain" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">
                {mode === "signin" ? "Sign In to White Devil" : "Create White Devil Account"}
              </h2>
              <p className="text-[11px] text-zinc-400">Persistent account • 500 MB storage quota</p>
            </div>
          </div>
          {!required && (
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded-md text-zinc-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#1b1b2e] border border-[#2c2c48] text-xs font-medium">
            {(["signin", "signup"] as const).map((nextMode) => (
              <button
                key={nextMode}
                type="button"
                data-testid={`auth-tab-${nextMode}`}
                onClick={() => {
                  setMode(nextMode);
                  setErrorMsg(null);
                }}
                className={`py-1.5 rounded-lg transition ${
                  mode === nextMode ? "bg-[#6c5ce7] text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                {nextMode === "signin" ? "Sign In" : "Sign Up"}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-testid="auth-google-btn"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-zinc-100 text-slate-900 font-semibold text-xs flex items-center justify-center gap-2 transition shadow disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
              <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97z" />
              <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
              <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
              <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-2 text-[10px] text-zinc-500">
            <span className="flex-1 h-px bg-[#25253d]" />
            <span>OR WITH EMAIL</span>
            <span className="flex-1 h-px bg-[#25253d]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-zinc-300">Email</span>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  data-testid="auth-email-input"
                  type="email"
                  required
                  maxLength={320}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#1b1b2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none"
                />
              </div>
            </label>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-zinc-300">Password</span>
                <span className="text-[10px] text-zinc-500">Forgot password? Contact an admin.</span>
              </div>
              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  data-testid="auth-password-input"
                  type={showPassword ? "text" : "password"}
                  required
                  minLength={8}
                  maxLength={128}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full bg-[#1b1b2e] border border-[#2c2c48] focus:border-[#6c5ce7] rounded-xl pl-9 pr-9 py-2 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  data-testid="auth-toggle-password-btn"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white transition"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg bg-rose-500/15 border border-rose-500/35 px-3 py-2 text-[11px] text-rose-200 flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            <button
              type="submit"
              data-testid="auth-submit-btn"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#5b4ce0] to-[#6c5ce7] hover:from-[#6c5ce7] hover:to-[#7c6cf0] text-xs font-semibold text-white flex items-center justify-center gap-2 transition disabled:opacity-60"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              <span>{mode === "signin" ? "Sign In" : "Create Account"}</span>
            </button>
          </form>

          {!required && (
            <button
              type="button"
              data-testid="auth-guest-btn"
              onClick={onClose}
              className="w-full py-1.5 text-[11px] text-zinc-400 hover:text-zinc-200 transition"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
