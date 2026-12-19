import type {
  AdminOverviewResponse,
  AuthSessionStatusResponse,
  Capabilities,
  CaptionLanguage,
  ExportResult,
  FeatureFlagsConfig,
  MediaAssetRecord,
  Project,
  ProjectHistoryEntry,
  ProjectSummary,
  StockVideosResponse,
  UserProfile,
  WhisperModelSize,
} from "../types/studio";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers || {});
  const response = await fetch(url, { ...init, headers, credentials: "include" });
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      if (response.status >= 500) {
        detail = `Backend API server on 127.0.0.1:8000 is not responding (HTTP ${response.status}). Make sure the FastAPI server is running.`;
      }
    }
    throw new Error(detail);
  }
  return response.json() as Promise<T>;
}

export async function fetchCapabilities(): Promise<Capabilities> {
  return apiFetch<Capabilities>("/api/capabilities");
}

export async function fetchProjects(): Promise<ProjectSummary[]> {
  return apiFetch<ProjectSummary[]>("/api/projects");
}

export async function fetchStockVideos(
  query: string,
  page = 1,
  perPage = 12
): Promise<StockVideosResponse> {
  const params = new URLSearchParams({
    q: query,
    page: String(page),
    per_page: String(perPage),
  });
  return apiFetch<StockVideosResponse>(`/api/stock-videos?${params.toString()}`);
}

export async function fetchProject(projectId: string): Promise<Project> {
  return apiFetch<Project>(`/api/projects/${encodeURIComponent(projectId)}`);
}

export async function uploadProjectVideo(file: File): Promise<Project> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("original_name", file.webkitRelativePath || file.name);
  return apiFetch<Project>("/api/projects/upload", {
    method: "POST",
    body: formData,
  });
}

export async function createDemoProject(): Promise<Project> {
  return apiFetch<Project>("/api/projects/demo", {
    method: "POST",
  });
}

export async function createBlankBackendProject(
  name: string,
  width: number,
  height: number
): Promise<Project> {
  return apiFetch<Project>("/api/projects/blank", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, width, height }),
  });
}

export async function patchProject(
  projectId: string,
  patch: Partial<
    Pick<
      Project,
      | "name"
      | "trim_start"
      | "trim_end"
      | "normalize_audio"
      | "audio_denoise"
      | "audio_denoise_strength"
      | "video_filter"
      | "language"
      | "subtitle_style"
      | "transition"
      | "video_effect"
      | "canvas_transform"
      | "captions"
      | "clips"
      | "voiceovers"
      | "music_tracks"
      | "elements"
      | "overlays"
      | "draw_strokes"
      | "watermark_removals"
      | "brand_watermark"
    >
  >
): Promise<Project> {
  return apiFetch<Project>(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function uploadProjectAsset(
  projectId: string,
  file: File
): Promise<{ filename: string; url: string; duration: number }> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("original_name", file.webkitRelativePath || file.name);
  return apiFetch<{ filename: string; url: string; duration: number }>(
    `/api/projects/${encodeURIComponent(projectId)}/asset`,
    { method: "POST", body: formData }
  );
}

export async function generateVoiceover(
  projectId: string,
  payload: {
    voice_id: string;
    text: string;
    start: number;
    speed: number;
    pitch_st: number;
    volume: number;
  }
): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/voiceover`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteVoiceover(
  projectId: string,
  voId: string
): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/voiceover/${encodeURIComponent(voId)}`,
    { method: "DELETE" }
  );
}

export async function revertSourceVideo(projectId: string): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/revert-source`,
    { method: "POST" }
  );
}

export async function transcribeProject(
  projectId: string,
  language: CaptionLanguage,
  modelSize: WhisperModelSize
): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/transcribe`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language, model_size: modelSize }),
    }
  );
}

export async function removeSilenceFromProject(
  projectId: string,
  threshold: number,
  marginSeconds: number
): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/remove-silence`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ threshold, margin_seconds: marginSeconds }),
    }
  );
}

export async function importSrtToProject(
  projectId: string,
  srtContent: string
): Promise<Project> {
  return apiFetch<Project>(
    `/api/projects/${encodeURIComponent(projectId)}/subtitles/import-srt`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ srt_content: srtContent }),
    }
  );
}

export async function exportProjectMp4(
  projectId: string,
  options: { burn_subtitles: boolean; normalize_audio: boolean; include_srt: boolean }
): Promise<ExportResult> {
  return apiFetch<ExportResult>(
    `/api/projects/${encodeURIComponent(projectId)}/export`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(options),
    }
  );
}

export async function fetchMyAuthStatus(): Promise<AuthSessionStatusResponse> {
  return apiFetch<AuthSessionStatusResponse>("/api/auth/me");
}

export async function registerWithPassword(email: string, password: string): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function loginWithPassword(email: string, password: string): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function logout(): Promise<void> {
  await apiFetch<{ logged_out: boolean }>("/api/auth/logout", { method: "POST" });
}

export function startGoogleLogin(): void {
  window.location.assign("/api/auth/google/login");
}

export async function fetchMyMediaAssets(): Promise<MediaAssetRecord[]> {
  return apiFetch<MediaAssetRecord[]>("/api/auth/media");
}

export async function fetchMyProjectHistory(): Promise<ProjectHistoryEntry[]> {
  return apiFetch<ProjectHistoryEntry[]>("/api/auth/history");
}

export async function restoreMyProjectHistory(revisionId: string): Promise<Project> {
  return apiFetch<Project>(
    `/api/auth/history/${encodeURIComponent(revisionId)}/restore`,
    { method: "POST" }
  );
}

export async function deleteMyAccount(): Promise<{ deleted: boolean }> {
  return apiFetch<{ deleted: boolean }>("/api/auth/me", { method: "DELETE" });
}

export async function claimAdminAccess(): Promise<UserProfile> {
  return apiFetch<UserProfile>("/api/auth/claim-admin", {
    method: "POST",
  });
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiFetch<AdminOverviewResponse>("/api/admin/overview");
}

export async function updateAdminUser(
  userId: string,
  patch: { role?: "user" | "admin"; is_banned?: boolean; storage_limit_bytes?: number }
): Promise<UserProfile> {
  return apiFetch<UserProfile>(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}

export async function fetchAdminAssets(
  sortBy: "size_desc" | "newest" = "size_desc"
): Promise<MediaAssetRecord[]> {
  return apiFetch<MediaAssetRecord[]>(
    `/api/admin/assets?sort_by=${encodeURIComponent(sortBy)}`
  );
}

export async function cleanupOrphanAssets(): Promise<{
  deleted_count: number;
  freed_bytes: number;
  deleted_ids: string[];
}> {
  return apiFetch<{
    deleted_count: number;
    freed_bytes: number;
    deleted_ids: string[];
  }>("/api/admin/assets/cleanup-orphans", {
    method: "POST",
  });
}

export async function deleteAdminAsset(assetId: string): Promise<{ deleted: string }> {
  return apiFetch<{ deleted: string }>(`/api/admin/assets/${encodeURIComponent(assetId)}`, {
    method: "DELETE",
  });
}

export async function updateAdminFeatureFlags(
  patch: Partial<FeatureFlagsConfig>
): Promise<FeatureFlagsConfig> {
  return apiFetch<FeatureFlagsConfig>("/api/admin/feature-flags", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
}
