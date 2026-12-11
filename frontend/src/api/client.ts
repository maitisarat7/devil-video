import type {
  Capabilities,
  CaptionLanguage,
  ExportResult,
  Project,
  ProjectSummary,
  WhisperModelSize,
} from "../types/studio";

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    let detail = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.detail) detail = String(data.detail);
    } catch {
      // ignore json parse failure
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

export async function fetchProject(projectId: string): Promise<Project> {
  return apiFetch<Project>(`/api/projects/${encodeURIComponent(projectId)}`);
}

export async function uploadProjectVideo(file: File): Promise<Project> {
  const formData = new FormData();
  formData.append("file", file);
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
      | "language"
      | "subtitle_style"
      | "transition"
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
