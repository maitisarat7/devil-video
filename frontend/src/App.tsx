import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Keyboard, X } from "lucide-react";
import {
  createBlankBackendProject,
  createDemoProject,
  deleteMyAccount,
  deleteVoiceover,
  exportProjectMp4,
  fetchCapabilities,
  fetchMyMediaAssets,
  fetchMyProjectHistory,
  fetchMyAuthStatus,
  fetchProject,
  fetchProjects,
  generateVoiceover,
  importSrtToProject,
  logout,
  patchProject,
  removeSilenceFromProject,
  revertSourceVideo,
  restoreMyProjectHistory,
  transcribeProject,
  uploadProjectAsset,
  uploadProjectVideo,
} from "./api/client";
import { AdminPage } from "./components/AdminPage";
import { AccountPanelModal } from "./components/AccountPanelModal";
import { AuthModal } from "./components/AuthModal";
import {
  BottomTimeline,
  type SelectedTimelineItem,
} from "./components/BottomTimeline";
import { InspectorPanel } from "./components/InspectorPanel";
import { LeftRail, type StudioTab } from "./components/LeftRail";
import { NewProjectModal } from "./components/NewProjectModal";
import { RightInspector, type RightInspectorTab } from "./components/RightInspector";
import { StoriesModal } from "./components/StoriesModal";
import { TopBar } from "./components/TopBar";
import {
  DEFAULT_LAYOUT_PREFS,
  UserDashboardPage,
} from "./components/UserDashboardPage";
import { UserGuideModal } from "./components/UserGuideModal";
import { VideoPreview } from "./components/VideoPreview";
import { VOICE_CATALOG, type VideoEffectPreset } from "./data/catalog";
import { buildRealDefaultMediaLibrary } from "./utils/sampleMediaGen";
import type {
  BrandWatermarkConfig,
  CanvasTransform,
  Capabilities,
  CaptionLanguage,
  CaptionSegment,
  DrawStrokeItem,
  ExportResult,
  FeatureFlagsConfig,
  MediaLibraryItem,
  MediaAssetRecord,
  MusicTrackItem,
  OverlayItem,
  Project,
  ProjectSummary,
  ProjectHistoryEntry,
  StockVideoItem,
  ShapeElementItem,
  SubtitleStyle,
  TransitionConfig,
  UserLayoutPreferences,
  UserProfile,
  VideoClipItem,
  VideoColorFilter,
  VideoEffectConfig,
  VoiceoverTrackItem,
  WatermarkRemovalRegion,
  WhisperModelSize,
} from "./types/studio";
import { createBlankProject, createOfflineDemoProject } from "./utils/time";
import { exportProjectInBrowser } from "./utils/clientExport";

interface ToastMessage {
  kind: "error" | "success";
  text: string;
}

interface ProjectRecoverySnapshot {
  project: Project;
  savedAt: number;
}

interface EditorRecoverySnapshot {
  projectId: string;
  currentTime: number;
  timelineZoom: number;
  activeTab: string;
  inspectorOpen: boolean;
}

function projectRecoveryKey(userId: string, projectId: string): string {
  return `dv:project:${userId}:${projectId}`;
}

function editorRecoveryKey(userId: string): string {
  return `dv:editor:${userId}`;
}

function readProjectRecovery(
  userId: string,
  projectId: string
): ProjectRecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(projectRecoveryKey(userId, projectId));
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as ProjectRecoverySnapshot;
    if (
      typeof snapshot.savedAt !== "number" ||
      !snapshot.project ||
      snapshot.project.id !== projectId ||
      !Array.isArray(snapshot.project.clips)
    ) {
      return null;
    }
    return snapshot;
  } catch {
    return null;
  }
}

function readEditorRecovery(
  userId: string,
  projectId: string
): EditorRecoverySnapshot | null {
  try {
    const raw = localStorage.getItem(editorRecoveryKey(userId));
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as EditorRecoverySnapshot;
    if (
      snapshot.projectId !== projectId ||
      !Number.isFinite(snapshot.currentTime) ||
      !Number.isFinite(snapshot.timelineZoom) ||
      typeof snapshot.activeTab !== "string" ||
      typeof snapshot.inspectorOpen !== "boolean"
    ) {
      return null;
    }
    return snapshot;
  } catch {
    return null;
  }
}

type ClipboardItem =
  | { kind: "caption"; item: CaptionSegment }
  | { kind: "voiceover"; item: VoiceoverTrackItem }
  | { kind: "music"; item: MusicTrackItem }
  | { kind: "element"; item: ShapeElementItem }
  | { kind: "overlay"; item: OverlayItem }
  | null;

const SHORTCUTS_LIST = [
  { keys: "Space", desc: "Play / Pause preview" },
  { keys: "Shift + Click", desc: "Multi-select canvas elements & overlays" },
  { keys: "Ctrl + G / Shift+G", desc: "Group / Ungroup selected canvas elements" },
  { keys: "Ctrl + A", desc: "Select all visible canvas elements" },
  { keys: "Ctrl + C", desc: "Copy selected caption, voice, music, element, or overlay" },
  { keys: "Ctrl + V", desc: "Paste copied item at playhead (auto-stacks lanes)" },
  { keys: "Ctrl + D", desc: "Duplicate selected item(s)" },
  { keys: "Del / Backspace", desc: "Delete selected item(s)" },
  { keys: "Ctrl + Z", desc: "Undo last edit" },
  { keys: "Ctrl + Y / Shift+Z", desc: "Redo edit" },
  { keys: "S", desc: "Split caption at playhead" },
  { keys: "I / O", desc: "Set Trim In / Trim Out at playhead" },
  { keys: "Ctrl + + / - / 0", desc: "Zoom In / Out / Fit Timeline (or Wheel)" },
  { keys: "Ctrl + S", desc: "Project changes save automatically" },
  { keys: "← / →", desc: "Seek -0.5s / +0.5s (Shift for ±2s)" },
  { keys: "Esc / ?", desc: "Clear selection / Toggle Shortcuts" },
];

const DEFAULT_MEDIA_LIBRARY: MediaLibraryItem[] = buildRealDefaultMediaLibrary();
const RECOVERABLE_TABS: StudioTab[] = [
  "uploads",
  "stock",
  "canvas",
  "text",
  "style",
  "elements",
  "effects",
  "draw",
  "overlays",
  "watermark",
  "transitions",
  "voiceover",
  "music",
  "subtitles",
];

function mediaAssetToLibraryItem(asset: MediaAssetRecord): MediaLibraryItem {
  const filename = asset.r2_key.split("/").pop() || asset.r2_key;
  const displayName =
    asset.original_name ||
    filename.replace(/^[0-9a-f-]{36}_([0-9a-f]{6}_)?/i, "");
  const kind = asset.mime_type.startsWith("image/")
    ? "image"
    : asset.mime_type.startsWith("audio/")
      ? "audio"
      : "video";
  return {
    id: `asset-${asset.id}`,
    kind,
    category: kind === "image" ? "photo" : kind === "audio" ? "music" : "video",
    name: displayName || filename,
    duration: kind === "image" ? 6 : kind === "audio" ? 15 : 5,
    filename,
    url: `/api/media/uploads/${encodeURIComponent(filename)}`,
    bg_color: kind === "image" ? "#2b1e3d" : kind === "audio" ? "#1e1b4b" : "#1c2436",
  };
}

export function App() {
  const [project, setProject] = useState<Project>(() =>
    createOfflineDemoProject()
  );
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);

  const [activeTab, setActiveTab] = useState<StudioTab>("uploads");
  const [rightTab, setRightTab] = useState<RightInspectorTab>("video");
  const [selectedCutIndex, setSelectedCutIndex] = useState<number | null>(null);
  const [selectedEffectPreset, setSelectedEffectPreset] = useState<VideoEffectPreset | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(() =>
    typeof window === "undefined" ? true : window.innerWidth >= 768
  );
  const [layoutPrefs, setLayoutPrefs] = useState<UserLayoutPreferences>(() => {
    try {
      const raw = window.localStorage.getItem("devil_video_layout_prefs_v1");
      if (raw) {
        return { ...DEFAULT_LAYOUT_PREFS, ...JSON.parse(raw) };
      }
    } catch {
      // Ignore invalid stored layout preferences
    }
    return DEFAULT_LAYOUT_PREFS;
  });
  const handleChangeLayoutPrefs = useCallback((next: UserLayoutPreferences) => {
    setLayoutPrefs(next);
    try {
      window.localStorage.setItem("devil_video_layout_prefs_v1", JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
  }, []);
  const [easyMode, setEasyMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem("white_devil_easy_mode_v1");
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const toggleEasyMode = useCallback(() => {
    setEasyMode((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("white_devil_easy_mode_v1", String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);
  const [rightPanelOpen, setRightPanelOpen] = useState(
    () => layoutPrefs.showPropertiesByDefault
  );
  const [toolMode, setToolMode] = useState<"select" | "hand">("select");

  const [history, setHistory] = useState<Project[]>([]);
  const [future, setFuture] = useState<Project[]>([]);

  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [selectedItem, setSelectedItem] = useState<SelectedTimelineItem | null>(
    null
  );
  const [selectedItems, setSelectedItems] = useState<SelectedTimelineItem[]>([]);
  const [clipboard, setClipboard] = useState<ClipboardItem>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showStoriesModal, setShowStoriesModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAccountPanel, setShowAccountPanel] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<ProjectHistoryEntry[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadedWorkspaceUserId, setLoadedWorkspaceUserId] = useState<string | null>(null);
  const [routePath, setRoutePath] = useState<string>(
    () => window.location.pathname || "/"
  );
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagsConfig>({
    free_user_whisper_enabled: true,
    free_user_tts_enabled: true,
    free_user_server_export_enabled: false,
  });

  const navigateTo = useCallback((path: "/" | "/admin" | "/dashboard") => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoutePath(path);
  }, []);

  useEffect(() => {
    const onPop = () => setRoutePath(window.location.pathname || "/");
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const [animReplayKey, setAnimReplayKey] = useState(0);
  const [previewTx, setPreviewTx] = useState<{
    xfade: string;
    key: number;
  } | null>(null);

  const [drawTool, setDrawTool] = useState<DrawStrokeItem["tool"]>("pen");
  const [drawColor, setDrawColor] = useState("#FACC15");
  const [drawSize, setDrawSize] = useState(6);
  const [drawOpacity, setDrawOpacity] = useState(0.95);

  const [isBusy, setIsBusy] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState<number | null>(null);
  const [hasMainClip, setHasMainClip] = useState(true);
  const [mediaLibrary, setMediaLibrary] = useState<MediaLibraryItem[]>(
    DEFAULT_MEDIA_LIBRARY
  );
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const appendVideoRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);
  const recoveryRef = useRef({
    userId: loadedWorkspaceUserId === userProfile?.id ? userProfile?.id ?? null : null,
    project,
    currentTime,
    timelineZoom,
    activeTab,
    inspectorOpen,
  });
  recoveryRef.current = {
    userId: loadedWorkspaceUserId === userProfile?.id ? userProfile?.id ?? null : null,
    project,
    currentTime,
    timelineZoom,
    activeTab,
    inspectorOpen,
  };

  const selectedCaptionId =
    selectedItem?.kind === "caption" ? selectedItem.id : null;

  const showToast = useCallback((kind: "error" | "success", text: string) => {
    setToast({ kind, text });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const state = recoveryRef.current;
      if (!state.userId) return;
      try {
        localStorage.setItem(
          projectRecoveryKey(state.userId, state.project.id),
          JSON.stringify({ project: state.project, savedAt: Date.now() })
        );
        localStorage.setItem(
          `dv:active-project:${state.userId}`,
          state.project.id
        );
        localStorage.setItem(
          editorRecoveryKey(state.userId),
          JSON.stringify({
            projectId: state.project.id,
            currentTime: state.currentTime,
            timelineZoom: state.timelineZoom,
            activeTab: state.activeTab,
            inspectorOpen: state.inspectorOpen,
          })
        );
      } catch (err) {
        console.error("Could not cache editor state before leaving.", err);
      }
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    if (!userProfile || loadedWorkspaceUserId !== userProfile.id) return;
    try {
      localStorage.setItem(
        projectRecoveryKey(userProfile.id, project.id),
        JSON.stringify({ project, savedAt: Date.now() })
      );
      localStorage.setItem(`dv:active-project:${userProfile.id}`, project.id);
    } catch (err) {
      showToast("error", `Could not cache this project in your browser: ${(err as Error).message}`);
    }
  }, [userProfile?.id, loadedWorkspaceUserId, project, showToast]);

  useEffect(() => {
    if (!userProfile || loadedWorkspaceUserId !== userProfile.id) return;
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(
          editorRecoveryKey(userProfile.id),
          JSON.stringify({
            projectId: project.id,
            currentTime,
            timelineZoom,
            activeTab,
            inspectorOpen,
          })
        );
      } catch (err) {
        console.error("Could not cache editor position.", err);
      }
    }, 250);
    return () => window.clearTimeout(id);
  }, [
    userProfile?.id,
    loadedWorkspaceUserId,
    project.id,
    currentTime,
    timelineZoom,
    activeTab,
    inspectorOpen,
  ]);

  useEffect(() => {
    if (!previewTx) return;
    const id = window.setTimeout(() => setPreviewTx(null), 900);
    return () => window.clearTimeout(id);
  }, [previewTx]);

  useEffect(() => {
    return () => {
      if (localVideoUrl) URL.revokeObjectURL(localVideoUrl);
    };
  }, [localVideoUrl]);

  useEffect(() => {
    const firstMusic = project.music_tracks[0];
    if (!isPlaying || !firstMusic) {
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
      }
      return;
    }
    const src =
      firstMusic.audioUrl ||
      (firstMusic.filename
        ? `/api/media/uploads/${encodeURIComponent(firstMusic.filename)}`
        : "");
    if (!src) return;
    if (!musicAudioRef.current || musicAudioRef.current.src !== src) {
      musicAudioRef.current = new Audio(src);
    }
    const audio = musicAudioRef.current;
    audio.volume = Math.max(0, Math.min(1, firstMusic.volume));
    audio.currentTime = Math.max(0, currentTime - firstMusic.start);
    audio.play().catch(() => undefined);
    return () => {
      audio.pause();
    };
  }, [isPlaying, project.music_tracks]);

  useEffect(() => {
    if (!userProfile) {
      setLoadedWorkspaceUserId(null);
      return;
    }
    setLoadedWorkspaceUserId(null);
    setProjects([]);
    setMediaLibrary(DEFAULT_MEDIA_LIBRARY);
    let cancelled = false;
    (async () => {
      try {
        const [caps, list] = await Promise.all([
          fetchCapabilities(),
          fetchProjects(),
        ]);
        if (cancelled) return;
        setCapabilities(caps);
        if (caps.feature_flags) setFeatureFlags(caps.feature_flags);
        setProjects(list);
        setBackendOnline(true);
        void fetchMyMediaAssets()
          .then((assets) => {
            if (!cancelled) {
              setMediaLibrary([
                ...assets.map(mediaAssetToLibraryItem),
                ...DEFAULT_MEDIA_LIBRARY,
              ]);
            }
          })
          .catch((err) => {
            if (!cancelled) {
              showToast("error", `Could not load your media library: ${(err as Error).message}`);
            }
          });

        if (list.length > 0) {
          let preferredProjectId: string | null = null;
          try {
            preferredProjectId = localStorage.getItem(
              `dv:active-project:${userProfile.id}`
            );
          } catch (err) {
            showToast("error", `Could not read the last project from this browser: ${(err as Error).message}`);
          }
          const preferredProject = list.find((item) => item.id === preferredProjectId);
          const latest = await fetchProject((preferredProject || list[0]).id);
          if (!cancelled) {
            const normalized = latest.clips?.length
              ? latest
              : {
                  ...latest,
                  clips: [
                    {
                      id: "clip-1",
                      label: latest.name || "Clip 1",
                      filename: latest.active_filename || "",
                      start: 0,
                      duration: latest.metadata.duration || 5,
                      bg_color: "#161d2b",
                    },
                  ],
                };
            let recovered = normalized;
            const draft = readProjectRecovery(userProfile.id, normalized.id);
            if (
              draft &&
              draft.savedAt > (Date.parse(normalized.updated_at) || 0)
            ) {
              recovered = draft.project;
              void patchProject(recovered.id, {
                name: recovered.name,
                trim_start: recovered.trim_start,
                trim_end: recovered.trim_end,
                normalize_audio: recovered.normalize_audio,
                language: recovered.language,
                subtitle_style: recovered.subtitle_style,
                transition: recovered.transition,
                video_effect: recovered.video_effect,
                canvas_transform: recovered.canvas_transform,
                captions: recovered.captions,
                clips: recovered.clips,
                voiceovers: recovered.voiceovers,
                music_tracks: recovered.music_tracks,
                elements: recovered.elements,
                overlays: recovered.overlays,
                draw_strokes: recovered.draw_strokes,
                watermark_removals: recovered.watermark_removals,
                brand_watermark: recovered.brand_watermark,
              }).catch((err) => {
                showToast("error", `Could not sync your recovered edits: ${(err as Error).message}`);
              });
              showToast("success", "Recovered your latest browser edits.");
            }
            setProject(recovered);
            setHasMainClip(
              recovered.clips.length > 0 ||
                Boolean(recovered.active_filename || recovered.is_demo)
            );
            const view = readEditorRecovery(userProfile.id, recovered.id);
            if (view) {
              if (RECOVERABLE_TABS.includes(view.activeTab as StudioTab)) {
                setActiveTab(view.activeTab as StudioTab);
              }
              setTimelineZoom(Math.max(1, Math.min(8, view.timelineZoom)));
              setInspectorOpen(view.inspectorOpen);
              setCurrentTime(
                Math.max(
                  0,
                  Math.min(recovered.metadata.duration, view.currentTime)
                )
              );
            } else {
              setCurrentTime(recovered.trim_start || 0);
            }
          }
        } else {
          const demo = await createDemoProject();
          if (!cancelled) {
            setProject(demo);
            setProjects(await fetchProjects());
          }
        }
        if (!cancelled) setLoadedWorkspaceUserId(userProfile.id);
      } catch (err) {
        if (!cancelled) {
          setBackendOnline(false);
          setLoadedWorkspaceUserId(userProfile.id);
          let recoveredOffline = false;
          try {
            const cachedProjectId = localStorage.getItem(
              `dv:active-project:${userProfile.id}`
            );
            const draft = cachedProjectId
              ? readProjectRecovery(userProfile.id, cachedProjectId)
              : null;
            if (draft) {
              setProject(draft.project);
              setHasMainClip(
                draft.project.clips.length > 0 ||
                  Boolean(draft.project.active_filename || draft.project.is_demo)
              );
              const view = readEditorRecovery(userProfile.id, draft.project.id);
              if (view) {
                if (RECOVERABLE_TABS.includes(view.activeTab as StudioTab)) {
                  setActiveTab(view.activeTab as StudioTab);
                }
                setTimelineZoom(Math.max(1, Math.min(8, view.timelineZoom)));
                setInspectorOpen(view.inspectorOpen);
                setCurrentTime(
                  Math.max(
                    0,
                    Math.min(draft.project.metadata.duration, view.currentTime)
                  )
                );
              } else {
                setCurrentTime(draft.project.trim_start || 0);
              }
              recoveredOffline = true;
            }
          } catch (storageError) {
            console.error("Could not restore the browser project draft.", storageError);
          }
          if (recoveredOffline) {
            showToast(
              "success",
              "Restored your latest browser draft. Changes may not sync until the server reconnects."
            );
          } else {
            showToast("error", `Could not load cloud projects: ${(err as Error).message}`);
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userProfile?.id]);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const status = await fetchMyAuthStatus();
      setUserProfile(status.profile);
      if (status.feature_flags) setFeatureFlags(status.feature_flags);
    } catch {
      setUserProfile(null);
      showToast("error", "Could not reach the sign-in service. Check that the backend is running.");
    } finally {
      setAuthReady(true);
    }
  }, [showToast]);

  const handleEnableLocalAdmin = useCallback(() => {
    showToast("error", "A signed-in account is required to access the studio.");
  }, [showToast]);

  useEffect(() => {
    void refreshAuthStatus();
  }, [refreshAuthStatus]);

  const scheduleSave = useCallback(
    (projectId: string, patch: Parameters<typeof patchProject>[1]) => {
      if (!backendOnline || projectId === "local_demo") return;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          await patchProject(projectId, patch);
          const refreshed = await fetchProjects();
          setProjects(refreshed);
        } catch (err) {
          showToast("error", (err as Error).message);
        }
      }, 350);
    },
    [backendOnline, showToast]
  );

  const pushEdit = useCallback(
    (
      updater: (prev: Project) => Project,
      patchForServer: (next: Project) => Parameters<typeof patchProject>[1]
    ) => {
      setProject((prev) => {
        const next = updater(prev);
        setHistory((h) => [...h.slice(-24), prev]);
        setFuture([]);
        scheduleSave(next.id, patchForServer(next));
        return next;
      });
    },
    [scheduleSave]
  );

  const fullPatch = (p: Project): Parameters<typeof patchProject>[1] => ({
    name: p.name,
    trim_start: p.trim_start,
    trim_end: p.trim_end,
    normalize_audio: p.normalize_audio,
    subtitle_style: p.subtitle_style,
    transition: p.transition,
    canvas_transform: p.canvas_transform,
    captions: p.captions,
    clips: p.clips,
    voiceovers: p.voiceovers,
    music_tracks: p.music_tracks,
    elements: p.elements,
    overlays: p.overlays,
    draw_strokes: p.draw_strokes,
    watermark_removals: p.watermark_removals,
    brand_watermark: p.brand_watermark,
  });

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [project, ...f]);
      setProject(previous);
      setHasMainClip(previous.clips.length > 0 || Boolean(previous.active_filename || previous.is_demo));
      scheduleSave(previous.id, fullPatch(previous));
      return h.slice(0, -1);
    });
  }, [project, scheduleSave]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h, project]);
      setProject(next);
      setHasMainClip(next.clips.length > 0 || Boolean(next.active_filename || next.is_demo));
      scheduleSave(next.id, fullPatch(next));
      return f.slice(1);
    });
  }, [project, scheduleSave]);

  const handleRenameProject = (name: string) =>
    pushEdit((p) => ({ ...p, name }), (n) => ({ name: n.name }));

  const handleChangeCaptions = useCallback(
    (captions: CaptionSegment[]) =>
      pushEdit((p) => ({ ...p, captions }), (n) => ({ captions: n.captions })),
    [pushEdit]
  );

  const handleChangeVoiceovers = useCallback(
    (voiceovers: VoiceoverTrackItem[]) =>
      pushEdit(
        (p) => ({ ...p, voiceovers }),
        (n) => ({ voiceovers: n.voiceovers })
      ),
    [pushEdit]
  );

  const handleChangeMusicTracks = useCallback(
    (music_tracks: MusicTrackItem[]) =>
      pushEdit(
        (p) => ({ ...p, music_tracks }),
        (n) => ({ music_tracks: n.music_tracks })
      ),
    [pushEdit]
  );

  const handleChangeElements = useCallback(
    (elements: ShapeElementItem[]) =>
      pushEdit((p) => ({ ...p, elements }), (n) => ({ elements: n.elements })),
    [pushEdit]
  );

  const handleChangeOverlays = useCallback(
    (overlays: OverlayItem[]) =>
      pushEdit((p) => ({ ...p, overlays }), (n) => ({ overlays: n.overlays })),
    [pushEdit]
  );

  const handleChangeDrawStrokes = useCallback(
    (draw_strokes: DrawStrokeItem[]) =>
      pushEdit(
        (p) => ({ ...p, draw_strokes }),
        (n) => ({ draw_strokes: n.draw_strokes })
      ),
    [pushEdit]
  );

  const handleChangeWatermarkRemovals = (
    watermark_removals: WatermarkRemovalRegion[]
  ) =>
    pushEdit(
      (p) => ({ ...p, watermark_removals }),
      (n) => ({ watermark_removals: n.watermark_removals })
    );

  const handleChangeBrandWatermark = (brand_watermark: BrandWatermarkConfig) =>
    pushEdit(
      (p) => ({ ...p, brand_watermark }),
      (n) => ({ brand_watermark: n.brand_watermark })
    );

  const handleChangeStyle = (subtitle_style: SubtitleStyle) =>
    pushEdit(
      (p) => ({ ...p, subtitle_style }),
      (n) => ({ subtitle_style: n.subtitle_style })
    );

  const handleChangeTransition = (transition: TransitionConfig) =>
    pushEdit((p) => ({ ...p, transition }), (n) => ({ transition: n.transition }));

  const handleChangeClips = (clips: VideoClipItem[]) =>
    pushEdit(
      (p) => {
        let cursor = 0;
        const normalized = clips.map((c) => {
          const dur = Math.max(0.5, Number((c.duration || 5).toFixed(2)));
          const item = { ...c, start: Number(cursor.toFixed(2)), duration: dur };
          cursor += dur;
          return item;
        });
        const totalDur = Math.max(0.5, Number(cursor.toFixed(2)));
        const nextTrimEnd =
          p.trim_end <= 0 ||
          p.trim_end > totalDur ||
          Math.abs(p.trim_end - p.metadata.duration) < 0.25
            ? totalDur
            : Number(Math.min(totalDur, Math.max(0.5, p.trim_end)).toFixed(2));
        return {
          ...p,
          clips: normalized,
          trim_end: nextTrimEnd,
          metadata: { ...p.metadata, duration: totalDur },
        };
      },
      (n) => ({
        clips: n.clips,
        trim_end: n.trim_end,
      })
    );

  const handleResizeClip = useCallback(
    (clipId: string, newDuration: number, nextSourceOffset?: number) => {
      const clampedDur = Math.max(0.5, Number(newDuration.toFixed(2)));
      const clampedOffset =
        nextSourceOffset != null
          ? Math.max(0, Number(nextSourceOffset.toFixed(2)))
          : undefined;
      pushEdit(
        (prev) => {
          const prevTotal = prev.metadata.duration;
          let cursor = 0;
          const nextClips = prev.clips.map((c) => {
            const dur = c.id === clipId ? clampedDur : Math.max(0.5, c.duration);
            const item = {
              ...c,
              start: Number(cursor.toFixed(2)),
              duration: Number(dur.toFixed(2)),
              ...(c.id === clipId && clampedOffset !== undefined
                ? { source_offset: clampedOffset }
                : {}),
            };
            cursor += dur;
            return item;
          });
          const totalDur = Number(Math.max(0.5, cursor).toFixed(2));
          const trimWasFull =
            prev.trim_end <= 0 ||
            prev.trim_end > totalDur ||
            Math.abs(prev.trim_end - prevTotal) < 0.25;
          const nextTrimEnd = trimWasFull
            ? totalDur
            : Number(
                Math.min(
                  totalDur,
                  Math.max(prev.trim_start + 0.5, prev.trim_end)
                ).toFixed(2)
              );
          const nextTrimStart = Number(
            Math.min(prev.trim_start, Math.max(0, nextTrimEnd - 0.5)).toFixed(2)
          );
          return {
            ...prev,
            clips: nextClips,
            trim_start: nextTrimStart,
            trim_end: nextTrimEnd,
            metadata: { ...prev.metadata, duration: totalDur },
          };
        },
        (next) => ({
          clips: next.clips,
          trim_start: next.trim_start,
          trim_end: next.trim_end,
          metadata: next.metadata,
        })
      );
    },
    [pushEdit]
  );

  const handleReorderClip = useCallback(
    (clipId: string, targetIndex: number) => {
      const fromIdx = project.clips.findIndex((c) => c.id === clipId);
      if (fromIdx === -1 || project.clips.length < 2) return;
      const clampedTarget = Math.max(
        0,
        Math.min(project.clips.length - 1, targetIndex)
      );
      if (fromIdx === clampedTarget) return;
      const movedClip = project.clips[fromIdx];
      const previewOrder = [...project.clips];
      const [removed] = previewOrder.splice(fromIdx, 1);
      previewOrder.splice(clampedTarget, 0, removed);
      let syncCursor = 0;
      let movedStart = 0;
      for (const c of previewOrder) {
        if (c.id === clipId) {
          movedStart = Number(syncCursor.toFixed(2));
          break;
        }
        syncCursor += c.duration;
      }

      pushEdit(
        (prev) => {
          const prevFrom = prev.clips.findIndex((c) => c.id === clipId);
          if (prevFrom === -1 || prev.clips.length < 2) return prev;
          const prevTo = Math.max(
            0,
            Math.min(prev.clips.length - 1, targetIndex)
          );
          if (prevFrom === prevTo) return prev;
          const nextOrder = [...prev.clips];
          const [moved] = nextOrder.splice(prevFrom, 1);
          nextOrder.splice(prevTo, 0, moved);
          let cursor = 0;
          const rippled = nextOrder.map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const totalDur = Number(Math.max(0.5, cursor).toFixed(2));
          return {
            ...prev,
            clips: rippled,
            trim_end: totalDur,
            metadata: { ...prev.metadata, duration: totalDur },
          };
        },
        (next) => ({
          clips: next.clips,
          trim_end: next.trim_end,
          metadata: next.metadata,
        })
      );
      setCurrentTime(movedStart);
      showToast(
        "success",
        `Moved "${movedClip.label}" to Slide ${clampedTarget + 1}.`
      );
    },
    [project.clips, pushEdit, showToast]
  );

  const handleChangeCanvasTransform = (canvas_transform: CanvasTransform) =>
    pushEdit(
      (p) => ({ ...p, canvas_transform }),
      (n) => ({ canvas_transform: n.canvas_transform })
    );

  const handleTrimChange = useCallback(
    (trim_start: number, trim_end: number) => {
      pushEdit(
        (prev) => ({ ...prev, trim_start, trim_end }),
        (next) => ({ trim_start: next.trim_start, trim_end: next.trim_end })
      );
    },
    [pushEdit]
  );

  const handleToggleNormalizeAudio = (normalize_audio: boolean) =>
    pushEdit(
      (p) => ({ ...p, normalize_audio }),
      (n) => ({ normalize_audio: n.normalize_audio })
    );

  const handleChangeVideoFilter = (video_filter: VideoColorFilter) =>
    pushEdit(
      (p) => ({ ...p, video_filter }),
      (n) => ({ video_filter: n.video_filter })
    );

  const handleChangeAudioDenoise = (
    audio_denoise: boolean,
    audio_denoise_strength: number
  ) =>
    pushEdit(
      (p) => ({ ...p, audio_denoise, audio_denoise_strength }),
      (n) => ({
        audio_denoise: n.audio_denoise,
        audio_denoise_strength: n.audio_denoise_strength,
      })
    );

  const handleChangeVideoEffect = (video_effect: VideoEffectConfig | null) => {
    pushEdit(
      (p) => ({ ...p, video_effect }),
      (n) => ({ video_effect: n.video_effect })
    );
    showToast(
      "success",
      video_effect ? `Applied ${video_effect.name} effect!` : "Cleared video effect."
    );
  };

  const handleSplitCaptionAtPlayhead = useCallback(
    (atTime?: number) => {
      if (!selectedItem) {
        showToast(
          "error",
          "Select an element or timeline clip first to split it."
        );
        return;
      }
      const splitAt = Number(
        (typeof atTime === "number" ? atTime : currentTime).toFixed(2)
      );
      const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      if (selectedItem.kind === "video") {
        const clip = project.clips.find((c) => c.id === selectedItem.id);
        if (!clip) {
          showToast("error", "Selected video clip was not found.");
          return;
        }
        const clipEnd = Number((clip.start + clip.duration).toFixed(2));
        if (splitAt <= clip.start + 0.25 || splitAt >= clipEnd - 0.25) {
          showToast(
            "error",
            "Place the playhead inside the selected clip to split it."
          );
          return;
        }
        const firstDur = Number((splitAt - clip.start).toFixed(2));
        const secondDur = Number((clipEnd - splitAt).toFixed(2));
        const partOne: VideoClipItem = { ...clip, duration: firstDur };
        const partTwo: VideoClipItem = {
          ...clip,
          id: `clip-${uid}`,
          label: `${clip.label.replace(/\s*\(Part \d+\)$/i, "")} (Part 2)`,
          start: splitAt,
          duration: secondDur,
          source_offset: clip.image_url
            ? 0
            : Number(((clip.source_offset || 0) + firstDur).toFixed(2)),
          transition: "none",
        };
        pushEdit(
          (prev) => {
            let cursor = 0;
            const nextClips = prev.clips
              .flatMap((c) => (c.id === clip.id ? [partOne, partTwo] : [c]))
              .map((c) => {
                const item = { ...c, start: Number(cursor.toFixed(2)) };
                cursor += c.duration;
                return item;
              });
            return { ...prev, clips: nextClips };
          },
          (next) => ({ clips: next.clips })
        );
        setSelectedItem({ kind: "video", id: partTwo.id });
        setSelectedItems([{ kind: "video", id: partTwo.id }]);
        showToast("success", `Split "${clip.label}" at ${splitAt.toFixed(1)}s.`);
        return;
      }

      if (selectedItem.kind === "caption") {
        const target = project.captions.find((c) => c.id === selectedItem.id);
        if (!target || splitAt <= target.start + 0.15 || splitAt >= target.end - 0.15) {
          showToast(
            "error",
            "Place the playhead inside the selected caption to split it."
          );
          return;
        }
        const words = target.text.trim().split(/\s+/);
        const mid = Math.max(1, Math.ceil(words.length / 2));
        const firstText = words.slice(0, mid).join(" ");
        const secondText = words.slice(mid).join(" ") || firstText;
        const firstCap: CaptionSegment = { ...target, end: splitAt, text: firstText };
        const secondCap: CaptionSegment = {
          ...target,
          id: `cap-${uid}`,
          start: splitAt,
          end: target.end,
          text: secondText,
          group_id: null,
        };
        const nextCaps = project.captions
          .flatMap((c) => (c.id === target.id ? [firstCap, secondCap] : [c]))
          .sort((a, b) => a.start - b.start);
        handleChangeCaptions(nextCaps);
        setSelectedItem({ kind: "caption", id: secondCap.id });
        setSelectedItems([{ kind: "caption", id: secondCap.id }]);
        showToast("success", `Split caption at ${splitAt.toFixed(1)}s.`);
        return;
      }

      if (selectedItem.kind === "element") {
        const el = project.elements.find((item) => item.id === selectedItem.id);
        if (!el || splitAt <= el.start + 0.2 || splitAt >= el.end - 0.2) {
          showToast(
            "error",
            "Place the playhead inside the selected element to split it."
          );
          return;
        }
        const firstEl: ShapeElementItem = { ...el, end: splitAt };
        const secondEl: ShapeElementItem = {
          ...el,
          id: `el-${uid}`,
          start: splitAt,
          group_id: null,
        };
        handleChangeElements(
          project.elements.flatMap((item) =>
            item.id === el.id ? [firstEl, secondEl] : [item]
          )
        );
        setSelectedItem({ kind: "element", id: secondEl.id });
        setSelectedItems([{ kind: "element", id: secondEl.id }]);
        showToast("success", `Split element at ${splitAt.toFixed(1)}s.`);
        return;
      }

      if (selectedItem.kind === "overlay") {
        const ov = project.overlays.find((item) => item.id === selectedItem.id);
        if (!ov || splitAt <= ov.start + 0.2 || splitAt >= ov.end - 0.2) {
          showToast(
            "error",
            "Place the playhead inside the selected overlay to split it."
          );
          return;
        }
        const firstOv: OverlayItem = { ...ov, end: splitAt };
        const secondOv: OverlayItem = {
          ...ov,
          id: `ov-${uid}`,
          start: splitAt,
          group_id: null,
        };
        handleChangeOverlays(
          project.overlays.flatMap((item) =>
            item.id === ov.id ? [firstOv, secondOv] : [item]
          )
        );
        setSelectedItem({ kind: "overlay", id: secondOv.id });
        setSelectedItems([{ kind: "overlay", id: secondOv.id }]);
        showToast("success", `Split overlay at ${splitAt.toFixed(1)}s.`);
        return;
      }

      if (selectedItem.kind === "music") {
        const mus = project.music_tracks.find((m) => m.id === selectedItem.id);
        const musEnd = mus ? mus.start + mus.duration : 0;
        if (!mus || splitAt <= mus.start + 0.2 || splitAt >= musEnd - 0.2) {
          showToast(
            "error",
            "Place the playhead inside the selected music block to split it."
          );
          return;
        }
        const firstMus: MusicTrackItem = {
          ...mus,
          duration: Number((splitAt - mus.start).toFixed(2)),
        };
        const secondMus: MusicTrackItem = {
          ...mus,
          id: `mus-${uid}`,
          start: splitAt,
          duration: Number((musEnd - splitAt).toFixed(2)),
        };
        handleChangeMusicTracks(
          project.music_tracks.flatMap((m) =>
            m.id === mus.id ? [firstMus, secondMus] : [m]
          )
        );
        setSelectedItem({ kind: "music", id: secondMus.id });
        setSelectedItems([{ kind: "music", id: secondMus.id }]);
        showToast("success", `Split audio block at ${splitAt.toFixed(1)}s.`);
        return;
      }

      if (selectedItem.kind === "voiceover") {
        const vo = project.voiceovers.find((v) => v.id === selectedItem.id);
        const voEnd = vo ? vo.start + (vo.duration || 2.5) : 0;
        if (!vo || splitAt <= vo.start + 0.2 || splitAt >= voEnd - 0.2) {
          showToast(
            "error",
            "Place the playhead inside the selected voiceover to split it."
          );
          return;
        }
        const firstVo: VoiceoverTrackItem = {
          ...vo,
          duration: Number((splitAt - vo.start).toFixed(2)),
        };
        const secondVo: VoiceoverTrackItem = {
          ...vo,
          id: `vo-${uid}`,
          start: splitAt,
          duration: Number((voEnd - splitAt).toFixed(2)),
        };
        handleChangeVoiceovers(
          project.voiceovers.flatMap((v) =>
            v.id === vo.id ? [firstVo, secondVo] : [v]
          )
        );
        setSelectedItem({ kind: "voiceover", id: secondVo.id });
        setSelectedItems([{ kind: "voiceover", id: secondVo.id }]);
        showToast("success", `Split voiceover at ${splitAt.toFixed(1)}s.`);
      }
    },
    [
      selectedItem,
      currentTime,
      project.clips,
      project.captions,
      project.elements,
      project.overlays,
      project.music_tracks,
      project.voiceovers,
      pushEdit,
      handleChangeCaptions,
      handleChangeElements,
      handleChangeOverlays,
      handleChangeMusicTracks,
      handleChangeVoiceovers,
      showToast,
    ]
  );

  // Unified Copy / Paste / Duplicate / Delete for all timeline items
  const buildClipboardFromSelected = useCallback((): ClipboardItem => {
    if (!selectedItem) return null;
    if (selectedItem.kind === "caption") {
      const found = project.captions.find((c) => c.id === selectedItem.id);
      return found ? { kind: "caption", item: { ...found } } : null;
    }
    if (selectedItem.kind === "voiceover") {
      const found = project.voiceovers.find((v) => v.id === selectedItem.id);
      return found ? { kind: "voiceover", item: { ...found } } : null;
    }
    if (selectedItem.kind === "music") {
      const found = project.music_tracks.find((m) => m.id === selectedItem.id);
      return found ? { kind: "music", item: { ...found } } : null;
    }
    if (selectedItem.kind === "element") {
      const found = project.elements.find((e) => e.id === selectedItem.id);
      return found ? { kind: "element", item: { ...found } } : null;
    }
    if (selectedItem.kind === "overlay") {
      const found = project.overlays.find((o) => o.id === selectedItem.id);
      return found ? { kind: "overlay", item: { ...found } } : null;
    }
    return null;
  }, [selectedItem, project]);

  const pasteClipboardItem = useCallback(
    (clip: ClipboardItem, targetStart: number) => {
      if (!clip) return;
      const maxDur = Math.max(1, project.metadata.duration || 12);
      const start = Number(Math.max(0, Math.min(maxDur - 0.3, targetStart)).toFixed(2));
      const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      if (clip.kind === "caption") {
        const len = Math.max(0.5, clip.item.end - clip.item.start);
        const newCap: CaptionSegment = {
          ...clip.item,
          id: `cap-${uid}`,
          start,
          end: Number(Math.min(maxDur, start + len).toFixed(2)),
        };
        handleChangeCaptions(
          [...project.captions, newCap].sort((a, b) => a.start - b.start)
        );
        setSelectedItem({ kind: "caption", id: newCap.id });
        showToast("success", "Pasted caption (auto-stacked if overlapping).");
      } else if (clip.kind === "voiceover") {
        const newVo: VoiceoverTrackItem = {
          ...clip.item,
          id: `vo-${uid}`,
          start,
        };
        handleChangeVoiceovers(
          [...project.voiceovers, newVo].sort((a, b) => a.start - b.start)
        );
        setSelectedItem({ kind: "voiceover", id: newVo.id });
        showToast("success", "Pasted voiceover clip.");
      } else if (clip.kind === "music") {
        const newMus: MusicTrackItem = {
          ...clip.item,
          id: `mus-${uid}`,
          start,
        };
        handleChangeMusicTracks(
          [...project.music_tracks, newMus].sort((a, b) => a.start - b.start)
        );
        setSelectedItem({ kind: "music", id: newMus.id });
        showToast("success", "Pasted music clip.");
      } else if (clip.kind === "element") {
        const len = Math.max(0.5, clip.item.end - clip.item.start);
        const newEl: ShapeElementItem = {
          ...clip.item,
          id: `el-${uid}`,
          start,
          end: Number(Math.min(maxDur, start + len).toFixed(2)),
        };
        handleChangeElements([...project.elements, newEl]);
        setSelectedItem({ kind: "element", id: newEl.id });
        showToast("success", "Pasted element.");
      } else if (clip.kind === "overlay") {
        const len = Math.max(0.5, clip.item.end - clip.item.start);
        const newOv: OverlayItem = {
          ...clip.item,
          id: `ov-${uid}`,
          start,
          end: Number(Math.min(maxDur, start + len).toFixed(2)),
        };
        handleChangeOverlays([...project.overlays, newOv]);
        setSelectedItem({ kind: "overlay", id: newOv.id });
        showToast("success", "Pasted overlay.");
      }
    },
    [
      project,
      handleChangeCaptions,
      handleChangeVoiceovers,
      handleChangeMusicTracks,
      handleChangeElements,
      handleChangeOverlays,
      showToast,
    ]
  );

  const handleCopySelected = useCallback(() => {
    const clip = buildClipboardFromSelected();
    if (!clip) {
      showToast("error", "Select a timeline block first to copy.");
      return;
    }
    setClipboard(clip);
    showToast("success", `Copied ${clip.kind} (press Ctrl+V to paste).`);
  }, [buildClipboardFromSelected, showToast]);

  const handlePasteClipboard = useCallback(() => {
    if (!clipboard) {
      showToast("error", "Clipboard is empty — copy a block with Ctrl+C first.");
      return;
    }
    pasteClipboardItem(clipboard, currentTime);
  }, [clipboard, currentTime, pasteClipboardItem, showToast]);

  const expandGroupMembers = useCallback(
    (item: SelectedTimelineItem, proj: Project): SelectedTimelineItem[] => {
      let gid: string | null | undefined = null;
      if (item.kind === "element") {
        gid = proj.elements.find((e) => e.id === item.id)?.group_id;
      } else if (item.kind === "overlay") {
        gid = proj.overlays.find((o) => o.id === item.id)?.group_id;
      } else if (item.kind === "caption") {
        gid =
          proj.captions.find((c) => c.id === item.id)?.group_id ??
          proj.subtitle_style.group_id;
      }
      if (!gid) return [item];
      const members: SelectedTimelineItem[] = [
        ...proj.elements
          .filter((e) => e.group_id === gid)
          .map((e) => ({ kind: "element" as const, id: e.id })),
        ...proj.overlays
          .filter((o) => o.group_id === gid)
          .map((o) => ({ kind: "overlay" as const, id: o.id })),
        ...proj.captions
          .filter((c) => c.group_id === gid)
          .map((c) => ({ kind: "caption" as const, id: c.id })),
      ];
      return members.length > 0 ? members : [item];
    },
    []
  );

  const handleSelectItem = useCallback(
    (item: SelectedTimelineItem | null, additive = false) => {
      if (!item) {
        setSelectedItem(null);
        setSelectedItems([]);
        setRightPanelOpen(false);
        return;
      }
      if (additive) {
        setSelectedItems((prev) => {
          const exists = prev.some(
            (s) => s.kind === item.kind && s.id === item.id
          );
          let next: SelectedTimelineItem[];
          if (exists) {
            next = prev.filter(
              (s) => !(s.kind === item.kind && s.id === item.id)
            );
          } else {
            const members = expandGroupMembers(item, project);
            next = [...prev];
            for (const m of members) {
              if (!next.some((s) => s.kind === m.kind && s.id === m.id)) {
                next.push(m);
              }
            }
          }
          setSelectedItem(next.length > 0 ? next[next.length - 1] : null);
          setRightPanelOpen(next.length > 0);
          return next;
        });
        return;
      }
      const expanded = expandGroupMembers(item, project);
      setSelectedItem(item);
      setSelectedItems(expanded);
      setSelectedCutIndex(null);
      setRightTab((t) => (t === "export" || t === "transition" ? "video" : t));
      setRightPanelOpen(true);
    },
    [expandGroupMembers, project]
  );

  const handleSelectAllCanvasItems = useCallback(() => {
    const visibleEls = project.elements
      .filter((el) => currentTime >= el.start && currentTime <= el.end)
      .map((el) => ({ kind: "element" as const, id: el.id }));
    const visibleOvs = project.overlays
      .filter((ov) => currentTime >= ov.start && currentTime <= ov.end)
      .map((ov) => ({ kind: "overlay" as const, id: ov.id }));
    const visibleCaps = project.captions
      .filter((c) => currentTime >= c.start && currentTime <= c.end)
      .map((c) => ({ kind: "caption" as const, id: c.id }));
    const all: SelectedTimelineItem[] = [
      ...visibleEls,
      ...visibleOvs,
      ...visibleCaps,
    ];
    if (all.length === 0) {
      showToast("error", "No visible canvas elements at the playhead to select.");
      return;
    }
    setSelectedItems(all);
    setSelectedItem(all[all.length - 1]);
    setRightPanelOpen(true);
    showToast("success", `Selected ${all.length} canvas item(s). Press Ctrl+G to group.`);
  }, [project.elements, project.overlays, project.captions, currentTime, showToast]);

  const handleGroupSelected = useCallback(() => {
    if (selectedItems.length < 2) {
      showToast("error", "Shift+Click 2 or more canvas elements first to group them.");
      return;
    }
    const newGroupId = `grp-${Date.now()}`;
    const elIds = new Set(
      selectedItems.filter((s) => s.kind === "element").map((s) => s.id)
    );
    const ovIds = new Set(
      selectedItems.filter((s) => s.kind === "overlay").map((s) => s.id)
    );
    const capIds = new Set(
      selectedItems.filter((s) => s.kind === "caption").map((s) => s.id)
    );

    pushEdit(
      (prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          elIds.has(el.id) ? { ...el, group_id: newGroupId } : el
        ),
        overlays: prev.overlays.map((ov) =>
          ovIds.has(ov.id) ? { ...ov, group_id: newGroupId } : ov
        ),
        captions: prev.captions.map((cap) =>
          capIds.has(cap.id) ? { ...cap, group_id: newGroupId } : cap
        ),
      }),
      (next) => ({
        elements: next.elements,
        overlays: next.overlays,
        captions: next.captions,
      })
    );
    showToast("success", `Grouped ${selectedItems.length} canvas elements together!`);
  }, [selectedItems, pushEdit, showToast]);

  const handleUngroupSelected = useCallback(() => {
    const groupIds = new Set<string>();
    for (const s of selectedItems) {
      if (s.kind === "element") {
        const gid = project.elements.find((e) => e.id === s.id)?.group_id;
        if (gid) groupIds.add(gid);
      } else if (s.kind === "overlay") {
        const gid = project.overlays.find((o) => o.id === s.id)?.group_id;
        if (gid) groupIds.add(gid);
      } else if (s.kind === "caption") {
        const gid =
          project.captions.find((c) => c.id === s.id)?.group_id ??
          project.subtitle_style.group_id;
        if (gid) groupIds.add(gid);
      }
    }
    if (groupIds.size === 0) {
      showToast("error", "Selected items are not in a group.");
      return;
    }
    pushEdit(
      (prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          el.group_id && groupIds.has(el.group_id)
            ? { ...el, group_id: null }
            : el
        ),
        overlays: prev.overlays.map((ov) =>
          ov.group_id && groupIds.has(ov.group_id)
            ? { ...ov, group_id: null }
            : ov
        ),
        captions: prev.captions.map((cap) =>
          cap.group_id && groupIds.has(cap.group_id)
            ? { ...cap, group_id: null }
            : cap
        ),
        subtitle_style:
          prev.subtitle_style.group_id &&
          groupIds.has(prev.subtitle_style.group_id)
            ? { ...prev.subtitle_style, group_id: null }
            : prev.subtitle_style,
      }),
      (next) => ({
        elements: next.elements,
        overlays: next.overlays,
        captions: next.captions,
        subtitle_style: next.subtitle_style,
      })
    );
    showToast("success", "Ungrouped elements.");
  }, [
    selectedItems,
    project.elements,
    project.overlays,
    project.captions,
    project.subtitle_style.group_id,
    pushEdit,
    showToast,
  ]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectedItems.length > 1) {
      const uid = Date.now();
      const vidIds = new Set(
        selectedItems.filter((s) => s.kind === "video").map((s) => s.id)
      );
      const capIds = new Set(
        selectedItems.filter((s) => s.kind === "caption").map((s) => s.id)
      );
      const voIds = new Set(
        selectedItems.filter((s) => s.kind === "voiceover").map((s) => s.id)
      );
      const musIds = new Set(
        selectedItems.filter((s) => s.kind === "music").map((s) => s.id)
      );
      const elIds = new Set(
        selectedItems.filter((s) => s.kind === "element").map((s) => s.id)
      );
      const ovIds = new Set(
        selectedItems.filter((s) => s.kind === "overlay").map((s) => s.id)
      );
      const dupVids = project.clips
        .filter((c) => vidIds.has(c.id))
        .map((c, idx) => ({
          ...c,
          id: `clip-${uid}-${idx}`,
          label: `${c.label} Copy`,
        }));
      const dupCaps = project.captions
        .filter((c) => capIds.has(c.id))
        .map((c, idx) => ({
          ...c,
          id: `cap-${uid}-${idx}`,
          start: Number((c.start + 0.4).toFixed(2)),
          end: Number((c.end + 0.4).toFixed(2)),
          group_id: null,
        }));
      const dupVos = project.voiceovers
        .filter((v) => voIds.has(v.id))
        .map((v, idx) => ({
          ...v,
          id: `vo-${uid}-${idx}`,
          start: Number((v.start + 0.4).toFixed(2)),
        }));
      const dupMus = project.music_tracks
        .filter((m) => musIds.has(m.id))
        .map((m, idx) => ({
          ...m,
          id: `mus-${uid}-${idx}`,
          start: Number((m.start + 0.4).toFixed(2)),
        }));
      const dupEls = project.elements
        .filter((e) => elIds.has(e.id))
        .map((e, idx) => ({
          ...e,
          id: `el-${uid}-${idx}`,
          x: Math.min(94, Number((e.x + 4).toFixed(1))),
          y: Math.min(94, Number((e.y + 4).toFixed(1))),
          group_id: null,
        }));
      const dupOvs = project.overlays
        .filter((o) => ovIds.has(o.id))
        .map((o, idx) => ({
          ...o,
          id: `ov-${uid}-${idx}`,
          x: Math.min(94, Number((o.x + 4).toFixed(1))),
          y: Math.min(94, Number((o.y + 4).toFixed(1))),
          group_id: null,
        }));
      const nextSel: SelectedTimelineItem[] = [
        ...dupVids.map((c) => ({ kind: "video" as const, id: c.id })),
        ...dupCaps.map((c) => ({ kind: "caption" as const, id: c.id })),
        ...dupVos.map((v) => ({ kind: "voiceover" as const, id: v.id })),
        ...dupMus.map((m) => ({ kind: "music" as const, id: m.id })),
        ...dupEls.map((e) => ({ kind: "element" as const, id: e.id })),
        ...dupOvs.map((o) => ({ kind: "overlay" as const, id: o.id })),
      ];
      if (nextSel.length === 0) return;
      pushEdit(
        (prev) => {
          let cursor = 0;
          const allClips = [...prev.clips, ...dupVids].map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const totalDur = Number(
            Math.max(prev.metadata.duration || 0, cursor).toFixed(2)
          );
          return {
            ...prev,
            clips: allClips,
            captions: [...prev.captions, ...dupCaps].sort((a, b) => a.start - b.start),
            voiceovers: [...prev.voiceovers, ...dupVos].sort((a, b) => a.start - b.start),
            music_tracks: [...prev.music_tracks, ...dupMus].sort((a, b) => a.start - b.start),
            elements: [...prev.elements, ...dupEls],
            overlays: [...prev.overlays, ...dupOvs],
            trim_end: dupVids.length > 0 ? totalDur : prev.trim_end,
            metadata:
              dupVids.length > 0
                ? { ...prev.metadata, duration: totalDur }
                : prev.metadata,
          };
        },
        (next) => ({
          clips: next.clips,
          captions: next.captions,
          voiceovers: next.voiceovers,
          music_tracks: next.music_tracks,
          elements: next.elements,
          overlays: next.overlays,
          trim_end: next.trim_end,
          metadata: next.metadata,
        })
      );
      setSelectedItems(nextSel);
      setSelectedItem(nextSel[nextSel.length - 1] ?? null);
      showToast("success", `Duplicated ${nextSel.length} items.`);
      return;
    }
    const clip = buildClipboardFromSelected();
    if (!clip) return;
    const baseStart =
      "start" in clip.item ? clip.item.start : currentTime;
    pasteClipboardItem(clip, baseStart + 0.4);
  }, [
    selectedItems,
    project.clips,
    project.captions,
    project.voiceovers,
    project.music_tracks,
    project.elements,
    project.overlays,
    pushEdit,
    buildClipboardFromSelected,
    currentTime,
    pasteClipboardItem,
    showToast,
  ]);

  const SLIDE_COLORS = ["#161d2b", "#1d182b", "#142422", "#261b18", "#1a2232"];

  const handleAddSlide5s = useCallback(() => {
    pushEdit(
      (prev) => {
        let cursor = 0;
        const rippled = prev.clips.map((c) => {
          const item = { ...c, start: Number(cursor.toFixed(2)) };
          cursor += c.duration;
          return item;
        });
        const newSlide: VideoClipItem = {
          id: `clip-${Date.now()}`,
          label: `Slide ${rippled.length + 1} (5s)`,
          filename: "",
          start: Number(cursor.toFixed(2)),
          duration: 5.0,
          bg_color: SLIDE_COLORS[rippled.length % SLIDE_COLORS.length],
        };
        const nextClips = [...rippled, newSlide];
        const totalDur = Number((cursor + 5.0).toFixed(2));
        return {
          ...prev,
          clips: nextClips,
          trim_end: totalDur,
          metadata: { ...prev.metadata, duration: totalDur },
        };
      },
      (next) => ({
        clips: next.clips,
        trim_end: next.trim_end,
      })
    );
    setHasMainClip(true);
    showToast("success", "Added 5 sec slide to timeline!");
  }, [pushEdit, showToast]);

  const handleAppendVideoFile = useCallback(
    async (file: File) => {
      const objUrl = URL.createObjectURL(file);
      const probedDur = await new Promise<number>((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.src = objUrl;
        v.onloadedmetadata = () =>
          resolve(v.duration && Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : 5.0);
        v.onerror = () => resolve(5.0);
      });

      let serverFilename = "";
      if (backendOnline && project.id !== "local_demo") {
        try {
          const uploaded = await uploadProjectAsset(project.id, file);
          serverFilename = uploaded.filename;
        } catch {
          // keep localUrl fallback
        }
      }

      setMediaLibrary((prev) => [
        {
          id: `lib-${Date.now()}`,
          kind: "video",
          name: file.name,
          duration: probedDur,
          url: objUrl,
          filename: serverFilename,
          bg_color: "#1c2436",
        },
        ...prev,
      ]);

      pushEdit(
        (prev) => {
          let cursor = 0;
          const rippled = prev.clips.map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const newClip: VideoClipItem = {
            id: `clip-${Date.now()}`,
            label: file.name.replace(/\.[^.]+$/, ""),
            filename: serverFilename,
            localUrl: objUrl,
            start: Number(cursor.toFixed(2)),
            duration: probedDur,
            source_duration: probedDur,
            bg_color: "#0b0d12",
          };
          const totalDur = Number((cursor + probedDur).toFixed(2));
          return {
            ...prev,
            clips: [...rippled, newClip],
            trim_end: totalDur,
            metadata: { ...prev.metadata, duration: totalDur },
          };
        },
        (next) => ({
          clips: next.clips,
          trim_end: next.trim_end,
        })
      );
      setHasMainClip(true);
      showToast("success", `Appended ${file.name} (${probedDur.toFixed(1)}s) to timeline!`);
    },
    [backendOnline, project.id, pushEdit, showToast]
  );

  const handleDeleteSelected = useCallback(() => {
    if (selectedItems.length > 1) {
      const vidIds = new Set(
        selectedItems.filter((s) => s.kind === "video").map((s) => s.id)
      );
      const capIds = new Set(
        selectedItems.filter((s) => s.kind === "caption").map((s) => s.id)
      );
      const voIds = new Set(
        selectedItems.filter((s) => s.kind === "voiceover").map((s) => s.id)
      );
      const musIds = new Set(
        selectedItems.filter((s) => s.kind === "music").map((s) => s.id)
      );
      const elIds = new Set(
        selectedItems.filter((s) => s.kind === "element").map((s) => s.id)
      );
      const ovIds = new Set(
        selectedItems.filter((s) => s.kind === "overlay").map((s) => s.id)
      );
      if (vidIds.size > 0) setIsPlaying(false);
      pushEdit(
        (prev) => {
          const remainingClips = prev.clips.filter((c) => !vidIds.has(c.id));
          let cursor = 0;
          const rippled = remainingClips.map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const totalDur = Number(cursor.toFixed(2));
          if (vidIds.size > 0 && rippled.length === 0) {
            setHasMainClip(false);
            setLocalVideoUrl(null);
          }
          return {
            ...prev,
            clips: vidIds.size > 0 ? rippled : prev.clips,
            active_filename:
              vidIds.size > 0 && rippled.length === 0 ? "" : prev.active_filename,
            is_demo:
              vidIds.size > 0 && rippled.length === 0 ? false : prev.is_demo,
            trim_start: vidIds.size > 0 ? 0 : prev.trim_start,
            trim_end: vidIds.size > 0 ? totalDur : prev.trim_end,
            metadata:
              vidIds.size > 0
                ? { ...prev.metadata, duration: totalDur }
                : prev.metadata,
            captions: prev.captions.filter((c) => !capIds.has(c.id)),
            voiceovers: prev.voiceovers.filter((v) => !voIds.has(v.id)),
            music_tracks: prev.music_tracks.filter((m) => !musIds.has(m.id)),
            elements: prev.elements.filter((e) => !elIds.has(e.id)),
            overlays: prev.overlays.filter((o) => !ovIds.has(o.id)),
          };
        },
        (next) => ({
          clips: next.clips,
          trim_start: next.trim_start,
          trim_end: next.trim_end,
          metadata: next.metadata,
          captions: next.captions,
          voiceovers: next.voiceovers,
          music_tracks: next.music_tracks,
          elements: next.elements,
          overlays: next.overlays,
        })
      );
      setSelectedItem(null);
      setSelectedItems([]);
      showToast("success", `Deleted ${selectedItems.length} selected items.`);
      return;
    }
    if (!selectedItem) return;
    if (selectedItem.kind === "video") {
      setIsPlaying(false);
      pushEdit(
        (p) => {
          const remaining = p.clips.filter((c) => c.id !== selectedItem.id);
          let cursor = 0;
          const rippled = remaining.map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const totalDur = Number(cursor.toFixed(2));
          if (rippled.length === 0) {
            setHasMainClip(false);
            setLocalVideoUrl(null);
          }
          return {
            ...p,
            clips: rippled,
            active_filename: rippled.length === 0 ? "" : p.active_filename,
            is_demo: rippled.length > 0 ? p.is_demo : false,
            trim_start: 0,
            trim_end: totalDur,
            metadata: { ...p.metadata, duration: totalDur },
          };
        },
        (n) => ({
          clips: n.clips,
          trim_start: n.trim_start,
          trim_end: n.trim_end,
        })
      );
      setSelectedItem(null);
      showToast("success", "Removed clip from timeline (press Ctrl+Z to undo).");
      return;
    }
    if (selectedItem.kind === "caption") {
      handleChangeCaptions(
        project.captions.filter((c) => c.id !== selectedItem.id)
      );
    } else if (selectedItem.kind === "voiceover") {
      handleChangeVoiceovers(
        project.voiceovers.filter((v) => v.id !== selectedItem.id)
      );
    } else if (selectedItem.kind === "music") {
      handleChangeMusicTracks(
        project.music_tracks.filter((m) => m.id !== selectedItem.id)
      );
    } else if (selectedItem.kind === "element") {
      handleChangeElements(
        project.elements.filter((e) => e.id !== selectedItem.id)
      );
    } else if (selectedItem.kind === "overlay") {
      handleChangeOverlays(
        project.overlays.filter((o) => o.id !== selectedItem.id)
      );
    }
    setSelectedItem(null);
    setSelectedItems([]);
    showToast("success", `Deleted ${selectedItem.kind}.`);
  }, [
    selectedItem,
    selectedItems,
    project,
    pushEdit,
    handleChangeCaptions,
    handleChangeVoiceovers,
    handleChangeMusicTracks,
    handleChangeElements,
    handleChangeOverlays,
    showToast,
  ]);

  // Global Studio Keyboard Shortcuts & Browser/DevTools Shortcut Isolation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Block interfering browser & developer shortcuts globally inside the studio
      const isDevToolsShortcut =
        e.key === "F12" ||
        e.key === "F5" ||
        e.key === "F3" ||
        e.key === "F7" ||
        (mod && e.shiftKey && (key === "i" || key === "j" || key === "c" || key === "k")) ||
        (mod && (key === "u" || key === "p" || key === "f" || key === "h" || key === "j" || key === "k" || key === "l" || key === "r")) ||
        (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight"));

      if (isDevToolsShortcut) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      // Override browser Save Page (Ctrl+S) with studio snapshot feedback
      if (mod && key === "s") {
        e.preventDefault();
        e.stopPropagation();
        showToast("success", "Your project saves automatically as you edit.");
        return;
      }

      // Override browser page zoom (Ctrl++ / Ctrl+- / Ctrl+0) with Timeline Zoom
      if (mod && (e.key === "=" || e.key === "+" || e.code === "NumpadAdd")) {
        e.preventDefault();
        e.stopPropagation();
        setTimelineZoom((z) => Math.min(8, Number((z + 0.5).toFixed(2))));
        return;
      }
      if (mod && (e.key === "-" || e.code === "NumpadSubtract")) {
        e.preventDefault();
        e.stopPropagation();
        setTimelineZoom((z) => Math.max(1, Number((z - 0.5).toFixed(2))));
        return;
      }
      if (mod && (e.key === "0" || e.code === "Numpad0")) {
        e.preventDefault();
        e.stopPropagation();
        setTimelineZoom(1);
        return;
      }

      if (isEditingText) return;

      if (mod && key === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
        return;
      }
      if ((mod && key === "y") || (mod && e.shiftKey && key === "z")) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if (mod && key === "c") {
        e.preventDefault();
        handleCopySelected();
        return;
      }
      if (mod && key === "v") {
        e.preventDefault();
        handlePasteClipboard();
        return;
      }
      if (mod && key === "a") {
        e.preventDefault();
        handleSelectAllCanvasItems();
        return;
      }
      if (mod && key === "g") {
        e.preventDefault();
        if (e.shiftKey) {
          handleUngroupSelected();
        } else {
          handleGroupSelected();
        }
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedItem || selectedItems.length > 0) {
          e.preventDefault();
          handleDeleteSelected();
        }
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }
      if (key === "s" && !mod) {
        e.preventDefault();
        handleSplitCaptionAtPlayhead();
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setCurrentTime((t) => Math.max(0, Number((t - (e.shiftKey ? 2 : 0.5)).toFixed(2))));
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const dur = project.metadata.duration || 5;
        setCurrentTime((t) => Math.min(dur, Number((t + (e.shiftKey ? 2 : 0.5)).toFixed(2))));
        return;
      }
      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setShowShortcuts(false);
        setSelectedItem(null);
        setSelectedItems([]);
        setRightPanelOpen(false);
      }
    };

    // Prevent browser Ctrl+Wheel zoom anywhere in the studio
    const onGlobalWheel = (e: WheelEvent) => {
      if (e.ctrlKey) {
        e.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("wheel", onGlobalWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("wheel", onGlobalWheel, { capture: true });
    };
  }, [
    handleUndo,
    handleRedo,
    handleCopySelected,
    handlePasteClipboard,
    handleDuplicateSelected,
    handleDeleteSelected,
    handleSelectAllCanvasItems,
    handleGroupSelected,
    handleUngroupSelected,
    handleSplitCaptionAtPlayhead,
    handleTrimChange,
    selectedItem,
    selectedItems.length,
    currentTime,
    project.trim_start,
    project.trim_end,
    project.metadata.duration,
    showToast,
  ]);

  const handleSelectProject = async (projectId: string) => {
    try {
      setIsBusy("load");
      const loaded = await fetchProject(projectId);
      if (userProfile) {
        try {
          localStorage.setItem(`dv:active-project:${userProfile.id}`, projectId);
        } catch (err) {
          showToast("error", `Could not remember the selected project: ${(err as Error).message}`);
        }
      }
      setLocalVideoUrl(null);
      setIsPlaying(false);
      setProject(loaded);
      setHasMainClip(Boolean(loaded.active_filename || loaded.is_demo));
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(loaded.trim_start || 0);
      setLastExport(null);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleOpenAccountPanel = async () => {
    setShowAccountPanel(true);
    setIsLoadingHistory(true);
    try {
      setHistoryEntries(await fetchMyProjectHistory());
    } catch (err) {
      showToast("error", `Could not load project history: ${(err as Error).message}`);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const handleRestoreHistory = async (entry: ProjectHistoryEntry) => {
    if (!window.confirm(`Restore "${entry.project_title}" to this saved version?`)) {
      return;
    }
    try {
      setIsBusy("restore");
      const restored = await restoreMyProjectHistory(entry.id);
      setProject(restored);
      setProjects(await fetchProjects());
      setHasMainClip(
        restored.clips.length > 0 ||
          Boolean(restored.active_filename || restored.is_demo)
      );
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      setLastExport(null);
      setShowAccountPanel(false);
      showToast("success", `Restored "${entry.project_title}".`);
    } catch (err) {
      showToast("error", `Could not restore this version: ${(err as Error).message}`);
    } finally {
      setIsBusy(null);
    }
  };

  const handleDeleteMyAccount = async () => {
    if (
      !window.confirm(
        "Permanently delete your account, projects, edit history, and uploaded media? This cannot be undone."
      )
    ) {
      return;
    }
    try {
      setIsDeletingAccount(true);
      await deleteMyAccount();
      const accountId = userProfile?.id;
      if (accountId) {
        const cachePrefix = `dv:project:${accountId}:`;
        for (let index = localStorage.length - 1; index >= 0; index -= 1) {
          const key = localStorage.key(index);
          if (key?.startsWith(cachePrefix)) localStorage.removeItem(key);
        }
        localStorage.removeItem(`dv:active-project:${accountId}`);
        localStorage.removeItem(editorRecoveryKey(accountId));
      }
      setHistoryEntries([]);
      setShowAccountPanel(false);
      setUserProfile(null);
    } catch (err) {
      showToast("error", `Could not delete your account: ${(err as Error).message}`);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleUploadFile = async (file: File) => {
    setIsPlaying(false);
    setLastExport(null);

    // If user already uploaded a video or has multiple clips on timeline, append sequentially instead of replacing!
    const hasExistingContent =
      project.clips.some((c) => Boolean(c.filename || c.localUrl)) ||
      project.clips.length > 1 ||
      Boolean(project.active_filename);

    if (hasExistingContent) {
      await handleAppendVideoFile(file);
      return;
    }

    if (!backendOnline) {
      const objUrl = URL.createObjectURL(file);
      const probedDur = await new Promise<number>((resolve) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.src = objUrl;
        v.onloadedmetadata = () =>
          resolve(v.duration && Number.isFinite(v.duration) ? Number(v.duration.toFixed(2)) : 5.0);
        v.onerror = () => resolve(5.0);
      });

      setLocalVideoUrl(objUrl);
      setMediaLibrary((prev) => [
        {
          id: `lib-${Date.now()}`,
          kind: "video",
          name: file.name,
          duration: probedDur,
          url: objUrl,
          bg_color: "#1c2436",
        },
        ...prev,
      ]);
      setProject((prev) => ({
        ...prev,
        id: "local_demo",
        name: file.name.replace(/\.[^.]+$/, ""),
        source_filename: file.name,
        active_filename: "",
        trim_start: 0,
        trim_end: probedDur,
        metadata: { ...prev.metadata, duration: probedDur },
        captions: [],
        clips: [
          {
            id: `clip-${Date.now()}`,
            label: file.name.replace(/\.[^.]+$/, ""),
            filename: "",
            localUrl: objUrl,
            start: 0,
            duration: probedDur,
          },
        ],
        voiceovers: [],
        is_demo: true,
      }));
      setHasMainClip(true);
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      showToast(
        "success",
        `Loaded ${file.name} (${probedDur.toFixed(1)}s). Next upload will append after it!`
      );
      return;
    }

    try {
      setIsBusy("upload");
      const created = await uploadProjectVideo(file);
      setLocalVideoUrl(null);
      setMediaLibrary((prev) => [
        {
          id: `lib-${Date.now()}`,
          kind: "video",
          name: file.name,
          duration: created.metadata.duration || 5,
          filename: created.active_filename,
          bg_color: "#1c2436",
        },
        ...prev,
      ]);
      setProject(created);
      setHasMainClip(true);
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      setProjects(await fetchProjects());
      setHasMainClip(true);
      showToast("success", `Uploaded ${file.name}. Next upload will append after it!`);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleImportAnyMediaFiles = async (files: File[]) => {
    const importedItems: MediaLibraryItem[] = [];

    for (const [index, file] of files.entries()) {
      const displayName = file.webkitRelativePath || file.name;
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      const isImage =
        file.type.startsWith("image/") ||
        ["jpg", "jpeg", "png", "webp", "gif"].includes(ext);
      const isAudio =
        file.type.startsWith("audio/") ||
        ["mp3", "wav", "ogg", "m4a", "aac"].includes(ext);
      const isVideo =
        file.type.startsWith("video/") ||
        ["mp4", "mov", "webm", "mkv", "avi", "m4v", "mpeg", "mpg"].includes(ext);
      if (!isImage && !isAudio && !isVideo) {
        showToast("error", `Unsupported media file: ${displayName}`);
        continue;
      }

      const uploaded = await handleUploadAsset(file);
      let duration = uploaded?.duration || 0;
      if (!duration && (isAudio || isVideo)) {
        const probeUrl = URL.createObjectURL(file);
        const media = isAudio ? new Audio() : document.createElement("video");
        media.preload = "metadata";
        duration = await new Promise<number>((resolve) => {
          const finish = (value: number) => {
            window.clearTimeout(timeout);
            URL.revokeObjectURL(probeUrl);
            resolve(Number.isFinite(value) && value > 0 ? value : 0);
          };
          const timeout = window.setTimeout(() => finish(0), 10000);
          media.onloadedmetadata = () => finish(media.duration);
          media.onerror = () => finish(0);
          media.src = probeUrl;
        });
      }
      const filename = uploaded?.filename || "";
      const localUrl = filename ? "" : URL.createObjectURL(file);
      importedItems.push({
        id: `lib-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
        kind: isImage ? "image" : isAudio ? "audio" : "video",
        name: displayName,
        duration: duration || (isImage ? 6 : isAudio ? 15 : 5),
        url: filename
          ? `/api/media/uploads/${encodeURIComponent(filename)}`
          : localUrl,
        filename,
        bg_color: isImage ? "#2b1e3d" : isAudio ? "#1e1b4b" : "#1c2436",
      });
    }

    if (importedItems.length) {
      setMediaLibrary((prev) => [...importedItems, ...prev]);
      showToast(
        "success",
        `Added ${importedItems.length} media file${importedItems.length === 1 ? "" : "s"} to the library. Drag or click to use them.`
      );
    }
  };

  const handleAddLibraryMediaToTimeline = (
    item: MediaLibraryItem,
    atTime = currentTime
  ) => {
    setLastExport(null);
    if (item.kind === "audio") {
      const isSfx = item.category === "sfx" || item.duration <= 4;
      const startAt = Number(Math.max(0, atTime).toFixed(2));
      const maxSpan = Math.max(project.metadata.duration || 15, item.duration >= 60 ? 30 : item.duration);
      const dur = isSfx
        ? Math.max(0.3, item.duration)
        : Math.max(1, Math.min(item.duration, maxSpan));
      handleChangeMusicTracks([
        ...project.music_tracks,
        {
          id: `mus-${Date.now()}`,
          title: item.name,
          source: isSfx ? "sfx" : "local",
          filename: item.filename || "",
          audioUrl: item.url,
          start: startAt,
          duration: dur,
          volume: isSfx ? 0.85 : 0.55,
        },
      ]);
      showToast(
        "success",
        isSfx
          ? `Added SFX ${item.name} at ${startAt.toFixed(1)}s.`
          : `Added ${item.name} to Audio Track.`
      );
      return;
    }

    if (item.kind === "image") {
      const start = Number(Math.max(0, atTime).toFixed(2));
      const maxD = project.metadata.duration || 12;
      const ov: OverlayItem = {
        id: `ov-${Date.now()}`,
        kind: item.url || item.filename ? "image" : "badge",
        label: item.name,
        filename: item.filename || "",
        localUrl: item.url,
        x: 50,
        y: 50,
        width: 30,
        opacity: 1,
        bg_color: item.bg_color || "#7c2d5c",
        text_color: "#FFFFFF",
        start,
        end: Number(Math.min(maxD, start + item.duration).toFixed(2)),
      };
      handleChangeOverlays([...project.overlays, ov]);
      handleSelectItem({ kind: "overlay", id: ov.id }, false);
      showToast("success", `Added ${item.name} to canvas.`);
      return;
    }

    pushEdit(
      (prev) => {
        const hasUntouchedSlideOnly =
          prev.clips.length === 1 &&
          !prev.clips[0].filename &&
          !prev.clips[0].localUrl &&
          prev.clips[0].label.startsWith("Slide 1");
        const baseClips = hasUntouchedSlideOnly ? [] : prev.clips;
        const sortedClips = [...baseClips].sort((a, b) => a.start - b.start);
        const insertIndex = sortedClips.findIndex((clip) => clip.start >= atTime);
        const actualInsertIndex = insertIndex < 0 ? sortedClips.length : insertIndex;
        const startAt =
          actualInsertIndex < sortedClips.length
            ? sortedClips[actualInsertIndex].start
            : sortedClips.reduce(
                (end, clip) => Math.max(end, clip.start + clip.duration),
                0
              );
        const newClip: VideoClipItem = {
          id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          label: item.name,
          filename: item.filename || "",
          source_url: item.sourceUrl,
          localUrl: item.url,
          start: Number(startAt.toFixed(2)),
          duration: item.duration || 10,
          source_duration: item.source_duration ?? item.duration ?? 10,
          sample_scene: item.sample_scene,
          bg_color: item.bg_color || "#1e3a5f",
        };
        const nextClips = [
          ...sortedClips.slice(0, actualInsertIndex),
          newClip,
          ...sortedClips.slice(actualInsertIndex).map((clip) => ({
            ...clip,
            start: Number((clip.start + newClip.duration).toFixed(2)),
          })),
        ];
        const totalDur = nextClips.reduce(
          (end, clip) => Math.max(end, clip.start + clip.duration),
          0
        );
        return {
          ...prev,
          clips: nextClips,
          trim_end: totalDur,
          metadata: { ...prev.metadata, duration: totalDur },
        };
      },
      (next) => ({
        clips: next.clips,
        trim_end: next.trim_end,
        metadata: next.metadata,
      })
    );
    setHasMainClip(true);
    showToast("success", `Added ${item.name} (${item.duration}s) to timeline.`);
  };

  const handleAddStockVideoToTimeline = (video: StockVideoItem) => {
    const name = video.tags.split(",")[0]?.trim() || `Pixabay video ${video.id}`;
    handleAddLibraryMediaToTimeline({
      id: `pixabay-${video.id}`,
      kind: "video",
      name,
      duration: video.duration,
      source_duration: video.duration,
      url: video.video_url,
      sourceUrl: video.video_url,
      thumbnailUrl: video.thumbnail_url || undefined,
      bg_color: "#1c2436",
    });
  };

  const handleSetMediaAsCanvasBackground = (item: MediaLibraryItem) => {
    if (item.kind !== "image" && item.kind !== "video") return;

    const start = 0;
    const overlay: OverlayItem = {
      id: `ov-bg-${Date.now()}`,
      kind: item.kind,
      label: item.name,
      filename: item.filename || "",
      localUrl: item.url,
      x: 50,
      y: 50,
      width: 100,
      opacity: 1,
      bg_color: "transparent",
      text_color: "#FFFFFF",
      start,
      end: Math.max(project.metadata.duration || 12, item.duration),
    };
    handleChangeOverlays([...project.overlays, overlay]);
    handleSelectItem({ kind: "overlay", id: overlay.id }, false);
    showToast("success", `Added ${item.name} as a movable canvas background.`);
  };

  const handleAddOverlayAsNextSlide = useCallback(
    (overlayId: string) => {
      const ov = project.overlays.find((o) => o.id === overlayId);
      if (!ov || (ov.kind !== "image" && ov.kind !== "video")) return;
      const imageUrl =
        ov.kind === "image"
          ? ov.localUrl ||
            (ov.filename ? `/api/media/uploads/${encodeURIComponent(ov.filename)}` : undefined)
          : undefined;
      const videoUrl =
        ov.kind === "video"
          ? ov.localUrl ||
            (ov.filename ? `/api/media/uploads/${encodeURIComponent(ov.filename)}` : undefined)
          : undefined;
      const newClipId = `clip-${Date.now()}`;
      const createdStart = Number(
        project.clips.reduce((acc, c) => acc + c.duration, 0).toFixed(2)
      );

      pushEdit(
        (prev) => {
          let cursor = 0;
          const rippled = prev.clips.map((c) => {
            const item = { ...c, start: Number(cursor.toFixed(2)) };
            cursor += c.duration;
            return item;
          });
          const slideStart = Number(cursor.toFixed(2));
          const slideDur = Math.max(
            2,
            Number((ov.end - ov.start || 5).toFixed(2))
          );
          const nextClip: VideoClipItem = {
            id: newClipId,
            label: ov.label || "Image Slide",
            filename: ov.filename || "",
            ...(imageUrl ? { image_url: imageUrl } : {}),
            ...(videoUrl ? { localUrl: videoUrl, source_url: videoUrl } : {}),
            start: slideStart,
            duration: slideDur,
            source_duration: slideDur,
            bg_color: "#0b0d12",
          };
          const totalDur = Number((cursor + nextClip.duration).toFixed(2));
          return {
            ...prev,
            clips: [...rippled, nextClip],
            trim_end: totalDur,
            metadata: { ...prev.metadata, duration: totalDur },
          };
        },
        (next) => ({
          clips: next.clips,
          trim_end: next.trim_end,
          metadata: next.metadata,
        })
      );
      setIsPlaying(false);
      setHasMainClip(true);
      setCurrentTime(createdStart);
      handleSelectItem({ kind: "video", id: newClipId }, false);
      showToast("success", `Added "${ov.label}" as Next Slide!`);
    },
    [handleSelectItem, project.clips, project.overlays, pushEdit, showToast]
  );

  const handleCreateBlankProject = async (
    name: string,
    width: number,
    height: number
  ) => {
    setIsPlaying(false);
    setLastExport(null);
    setLocalVideoUrl(null);
    setSelectedItem(null);
    setHistory([]);
    setFuture([]);
    setCurrentTime(0);

    if (!backendOnline) {
      setProject(createBlankProject(name, width, height));
      setHasMainClip(false);
      showToast("success", `Started blank ${width}×${height} project!`);
      return;
    }

    try {
      setIsBusy("demo");
      const blank = await createBlankBackendProject(name, width, height);
      setProject(blank);
      setHasMainClip(false);
      setProjects(await fetchProjects());
      showToast("success", `Started blank ${width}×${height} project!`);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleChangeCanvasSize = (width: number, height: number) => {
    pushEdit(
      (prev) => ({
        ...prev,
        metadata: { ...prev.metadata, width, height },
      }),
      (next) => ({ name: next.name })
    );
    showToast("success", `Canvas resized to ${width}×${height}`);
  };

  const handleCreateDemo = async () => {
    setIsPlaying(false);
    setLastExport(null);
    if (!backendOnline) {
      setLocalVideoUrl(null);
      setProject(createOfflineDemoProject());
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      return;
    }
    try {
      setIsBusy("demo");
      const demo = await createDemoProject();
      setLocalVideoUrl(null);
      setProject(demo);
      setHasMainClip(true);
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      setProjects(await fetchProjects());
      showToast("success", "Created new Devil Video demo project.");
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleUploadAsset = async (file: File) => {
    if (!backendOnline || project.id === "local_demo") return null;
    try {
      return await uploadProjectAsset(project.id, file);
    } catch (err) {
      showToast("error", (err as Error).message);
      return null;
    }
  };

  const handleGenerateVoiceover = async (payload: {
    voice_id: string;
    text: string;
    start: number;
    speed: number;
    pitch_st: number;
    volume: number;
  }) => {
    if (!backendOnline || project.id === "local_demo") {
      const preset =
        VOICE_CATALOG.find((v) => v.id === payload.voice_id) ?? VOICE_CATALOG[0];
      const estDuration = Number(
        Math.max(1.2, (payload.text.split(/\s+/).length * 0.42) / payload.speed).toFixed(2)
      );
      const localItem: VoiceoverTrackItem = {
        id: `vo_${Date.now()}`,
        voice_id: preset.id,
        voice_name: preset.name,
        text: payload.text,
        filename: "",
        start: payload.start,
        duration: estDuration,
        speed: payload.speed,
        pitch_st: payload.pitch_st,
        volume: payload.volume,
      };
      pushEdit(
        (prev) => ({
          ...prev,
          voiceovers: [...prev.voiceovers, localItem].sort(
            (a, b) => a.start - b.start
          ),
        }),
        (next) => ({ voiceovers: next.voiceovers })
      );
      showToast(
        "success",
        `Added ${preset.name} voiceover to timeline (Demo Mode).`
      );
      return;
    }

    try {
      setIsBusy("voiceover");
      const updated = await generateVoiceover(project.id, payload);
      setProject(updated);
      showToast("success", "Generated local voiceover WAV and added to timeline.");
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleDeleteVoiceover = async (voId: string) => {
    if (!backendOnline || project.id === "local_demo") {
      handleChangeVoiceovers(project.voiceovers.filter((v) => v.id !== voId));
      return;
    }
    try {
      setIsBusy("voiceover");
      const updated = await deleteVoiceover(project.id, voId);
      setProject(updated);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleGenerateCaptions = async (
    language: CaptionLanguage,
    modelSize: WhisperModelSize
  ) => {
    try {
      setIsBusy("transcribe");
      const updated = await transcribeProject(project.id, language, modelSize);
      setProject(updated);
      setProjects(await fetchProjects());
      showToast(
        "success",
        `Generated ${updated.captions.length} local AI captions.`
      );
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleImportSrt = async (srtContent: string) => {
    if (!backendOnline || project.id === "local_demo") {
      showToast(
        "error",
        "Start the FastAPI backend to import SRT into projects."
      );
      return;
    }
    try {
      setIsBusy("import");
      const updated = await importSrtToProject(project.id, srtContent);
      setProject(updated);
      showToast("success", `Imported ${updated.captions.length} SRT captions.`);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleRemoveSilence = async (
    threshold: number,
    marginSeconds: number
  ) => {
    try {
      setIsBusy("silence");
      const updated = await removeSilenceFromProject(
        project.id,
        threshold,
        marginSeconds
      );
      setIsPlaying(false);
      setProject(updated);
      setCurrentTime(0);
      setProjects(await fetchProjects());
      showToast("success", "Silent segments removed with auto-editor.");
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const handleRevertSource = async () => {
    try {
      setIsBusy("revert");
      const updated = await revertSourceVideo(project.id);
      setIsPlaying(false);
      setProject(updated);
      setCurrentTime(0);
      showToast("success", "Reverted to original source video.");
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

  const triggerBrowserDownload = useCallback(
    async (url: string, filename: string) => {
      try {
        let href = url;
        let tempUrl: string | null = null;
        if (!url.startsWith("blob:") && !url.startsWith("data:")) {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const blob = await resp.blob();
          href = URL.createObjectURL(blob);
          tempUrl = href;
        }
        const dl = document.createElement("a");
        dl.style.display = "none";
        dl.href = href;
        dl.download = filename;
        document.body.appendChild(dl);
        dl.click();
        window.setTimeout(() => {
          dl.remove();
          if (tempUrl) URL.revokeObjectURL(tempUrl);
        }, 2000);
      } catch (err) {
        showToast("error", `Download failed: ${(err as Error).message}`);
      }
    },
    [showToast]
  );

  const handleExportMp4 = async (opts: {
    burn_subtitles: boolean;
    normalize_audio: boolean;
    include_srt: boolean;
    format?: "MP4" | "WebM";
    fps?: number;
    quality?: string;
  }): Promise<ExportResult | null> => {
    try {
      setIsBusy("export");
      setLastExport(null);
      setExportProgress(5);

      const hasBrowserOnlyEdits =
        opts.format === "WebM" ||
        project.elements.length > 0 ||
        project.draw_strokes.length > 0 ||
        project.overlays.some((ov) => Boolean(ov.preset_id)) ||
        project.overlays.some((ov) => Boolean(ov.keyframes?.length)) ||
        project.clips.some((clip) => Boolean(clip.speed_curve?.length)) ||
        project.clips.some((c) => Boolean(c.localUrl) || !c.filename);

      const serverAllowed =
        userProfile?.role === "admin" ||
        featureFlags.free_user_server_export_enabled;

      if (
        serverAllowed &&
        backendOnline &&
        project.active_filename &&
        capabilities?.ffmpeg &&
        project.id !== "local_demo" &&
        !hasBrowserOnlyEdits
      ) {
        try {
          await patchProject(project.id, project);
          const result = await exportProjectMp4(project.id, {
            burn_subtitles: opts.burn_subtitles,
            normalize_audio: opts.normalize_audio,
            include_srt: opts.include_srt,
          });
          setLastExport(result);
          await triggerBrowserDownload(result.mp4_url, result.mp4_filename);
          showToast("success", `Exported ${result.mp4_filename}! Click Save below if blocked.`);
          return result;
        } catch {
          // Fall back cleanly to browser canvas export if FFmpeg backend fails
        }
      }

      const clientOut = await exportProjectInBrowser(
        project,
        localVideoUrl,
        {
          burn_subtitles: opts.burn_subtitles,
          include_srt: opts.include_srt,
          format: opts.format,
          fps: opts.fps,
          quality: opts.quality,
        },
        (pct) => setExportProgress(pct)
      );
      const result: ExportResult = {
        project_id: project.id,
        mp4_filename: clientOut.videoFilename,
        mp4_url: clientOut.videoUrl,
        srt_filename: clientOut.srtFilename,
        srt_url: clientOut.srtUrl,
      };
      setLastExport(result);
      await triggerBrowserDownload(clientOut.videoUrl, clientOut.videoFilename);
      if (clientOut.srtUrl && clientOut.srtFilename) {
        window.setTimeout(() => {
          void triggerBrowserDownload(clientOut.srtUrl!, clientOut.srtFilename!);
        }, 400);
      }
      showToast("success", `Exported ${clientOut.videoFilename}!`);
      return result;
    } catch (err) {
      showToast("error", (err as Error).message);
      return null;
    } finally {
      setIsBusy(null);
      setExportProgress(null);
    }
  };

  const handleSeek = useCallback((time: number) => {
    setCurrentTime(Math.max(0, time));
  }, []);

  const handleDetectedDuration = useCallback(
    (duration: number, width: number, height: number) => {
      setProject((prev) => {
        if (prev.metadata.duration > 0 && prev.clips.length > 1) return prev;
        const first = prev.clips[0];
        if (!first || (first.filename === "" && !first.localUrl)) return prev;
        // Preserve user-cropped clip duration & source_offset instead of resetting to full source video length
        const hasCroppedOrKnownSource =
          first.source_duration != null ||
          (first.source_offset || 0) > 0 ||
          (prev.trim_end > 0 &&
            first.duration < duration - 0.1 &&
            Math.abs(first.duration - prev.trim_end) < 0.1);
        const preservedDur = hasCroppedOrKnownSource ? first.duration : duration;
        const nextClips = prev.clips.map((c, i) =>
          i === 0 ? { ...c, duration: preservedDur, source_duration: duration } : c
        );
        const totalDur = hasCroppedOrKnownSource
          ? Math.max(0.5, preservedDur)
          : Math.max(prev.trim_end || 0, preservedDur);
        return {
          ...prev,
          trim_end: totalDur,
          clips: nextClips,
          metadata: { ...prev.metadata, duration: totalDur, width, height },
        };
      });
    },
    []
  );

  if (!authReady) {
    return (
      <div className="h-screen w-screen bg-[#0d0d16] text-zinc-200 flex items-center justify-center text-sm">
        Checking your sign-in…
      </div>
    );
  }

  if (!userProfile) {
    return (
      <AuthModal
        isOpen
        required
        onClose={() => undefined}
        onAuthSuccess={() => {
          setAuthReady(false);
          void refreshAuthStatus();
        }}
      />
    );
  }

  if (loadedWorkspaceUserId !== userProfile.id) {
    return (
      <div className="h-screen w-screen bg-[#0d0d16] text-zinc-200 flex items-center justify-center text-sm">
        Loading your projects…
      </div>
    );
  }

  if (routePath === "/dashboard") {
    return (
      <>
        <UserDashboardPage
          userProfile={userProfile}
          projects={projects}
          currentProjectId={project.id}
          mediaLibrary={mediaLibrary}
          history={historyEntries}
          layoutPrefs={layoutPrefs}
          onChangeLayoutPrefs={handleChangeLayoutPrefs}
          onBackToStudio={() => navigateTo("/")}
          onSelectProject={handleSelectProject}
          onNewProject={() => {
            navigateTo("/");
            setShowNewProjectModal(true);
          }}
          onUseTemplate={(tpl) => {
            handleCreateBlankProject(tpl.name, tpl.width, tpl.height);
            navigateTo("/");
            showToast("success", `Loaded template: ${tpl.name}`);
          }}
          onUploadVideoFile={(file) => {
            handleUploadFile(file);
          }}
          onAddMediaToProject={handleAddLibraryMediaToTimeline}
          onOpenHelp={() => setShowGuideModal(true)}
          onOpenAdmin={() => navigateTo("/admin")}
          onSignOut={async () => {
            try {
              await logout();
              setUserProfile(null);
              navigateTo("/");
              showToast("success", "Signed out.");
            } catch (err) {
              showToast("error", `Could not sign out: ${(err as Error).message}`);
            }
          }}
          onDeleteAccount={handleDeleteMyAccount}
          onRefreshHistory={async () => {
            if (!userProfile) return;
            try {
              const items = await fetchMyProjectHistory();
              setHistoryEntries(items);
            } catch {
              // ignore when offline
            }
          }}
        />
        <UserGuideModal
          isOpen={showGuideModal}
          onClose={() => setShowGuideModal(false)}
          onTriggerAction={(act) => {
            navigateTo("/");
            if (act.kind === "tab") {
              setActiveTab(act.tab);
              setInspectorOpen(true);
            } else if (act.kind === "rightTab") {
              setRightTab(act.tab);
              setRightPanelOpen(true);
            } else if (act.kind === "stories") {
              setShowStoriesModal(true);
            } else if (act.kind === "export") {
              setRightTab("export");
              setRightPanelOpen(true);
            }
          }}
        />
        {toast && (
          <div
            className={`fixed top-14 right-4 z-50 px-3.5 py-2 rounded-xl border shadow-2xl text-xs font-medium flex items-center gap-2 ${
              toast.kind === "error"
                ? "bg-rose-950/95 border-rose-700 text-rose-100"
                : "bg-emerald-950/95 border-emerald-700 text-emerald-100"
            }`}
          >
            {toast.kind === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-zinc-400 hover:text-white ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  if (routePath === "/admin") {
    return (
      <>
        <AdminPage
          userProfile={userProfile}
          featureFlags={featureFlags}
          backendOnline={backendOnline}
          localProjectsCount={projects.length}
          onNavigateStudio={() => navigateTo("/")}
          onOpenAuth={() => setShowAuthModal(true)}
          onEnableLocalAdmin={handleEnableLocalAdmin}
          onProfilePromoted={(promoted) => setUserProfile(promoted)}
          onFeatureFlagsUpdated={setFeatureFlags}
          onToast={showToast}
        />
        <AuthModal
          isOpen={showAuthModal}
          required={!userProfile}
          onClose={() => setShowAuthModal(false)}
          onAuthSuccess={() => {
            void refreshAuthStatus();
            showToast("success", "Signed in to Video Studio!");
          }}
        />
        <UserGuideModal
          isOpen={showGuideModal}
          onClose={() => setShowGuideModal(false)}
          onTriggerAction={(act) => {
            navigateTo("/");
            if (act.kind === "tab") {
              setActiveTab(act.tab);
              setInspectorOpen(true);
            } else if (act.kind === "rightTab") {
              setRightTab(act.tab);
              setRightPanelOpen(true);
            } else if (act.kind === "stories") {
              setShowStoriesModal(true);
            } else if (act.kind === "export") {
              setRightTab("export");
              setRightPanelOpen(true);
            }
          }}
        />
        {toast && (
          <div
            className={`fixed top-14 right-4 z-50 px-3.5 py-2 rounded-xl border shadow-2xl text-xs font-medium flex items-center gap-2 ${
              toast.kind === "error"
                ? "bg-rose-950/95 border-rose-700 text-rose-100"
                : "bg-emerald-950/95 border-emerald-700 text-emerald-100"
            }`}
          >
            {toast.kind === "error" ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="text-zinc-400 hover:text-white ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div
      onContextMenu={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
      }}
      className="h-dvh w-full overflow-hidden flex flex-col bg-[#0d0d16] text-zinc-100"
    >
      <input
        ref={appendVideoRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleAppendVideoFile(file);
            e.target.value = "";
          }
        }}
      />

      <TopBar
        project={project}
        projects={projects}
        isBusy={isBusy}
        toolMode={toolMode}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        onToolModeChange={setToolMode}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onSelectProject={handleSelectProject}
        onOpenNewProject={() => setShowNewProjectModal(true)}
        onUploadFile={handleUploadFile}
        onCreateDemo={handleCreateDemo}
        onRenameProject={handleRenameProject}
        onOpenExportSettings={() => {
          if (rightPanelOpen && rightTab === "export") {
            setRightPanelOpen(false);
            setRightTab("video");
          } else {
            setRightTab("export");
            setRightPanelOpen(true);
          }
        }}
        userProfile={userProfile}
        rightPanelOpen={rightPanelOpen}
        hasSelectedElement={Boolean(selectedItem || selectedItems.length > 0)}
        easyMode={easyMode}
        onToggleEasyMode={toggleEasyMode}
        onToggleProperties={() => setRightPanelOpen((o) => !o)}
        onOpenAuth={() => setShowAuthModal(true)}
        onOpenAdmin={() => navigateTo("/admin")}
        onOpenDashboard={() => {
          navigateTo("/dashboard");
          if (userProfile) {
            void fetchMyProjectHistory()
              .then(setHistoryEntries)
              .catch(() => {});
          }
        }}
        onOpenStories={() => setShowStoriesModal(true)}
        onOpenHelp={() => setShowGuideModal(true)}
        onOpenUserPanel={() => void handleOpenAccountPanel()}
        onSignOut={async () => {
          try {
            await logout();
          } catch (err) {
            showToast("error", `Could not sign out: ${(err as Error).message}`);
            return;
          }
          setShowAccountPanel(false);
          setUserProfile(null);
          showToast("success", "Signed out.");
        }}
      />

      <div
        className={`flex-1 min-h-0 flex ${
          layoutPrefs.sidebarSide === "right" ? "flex-row-reverse" : "flex-row"
        } overflow-hidden relative`}
      >
        <LeftRail
          activeTab={activeTab}
          inspectorOpen={inspectorOpen}
          easyMode={easyMode}
          onToggleEasyMode={toggleEasyMode}
          onSelectTab={(tab) => {
            if (tab === activeTab && inspectorOpen) {
              setInspectorOpen(false);
            } else {
              setActiveTab(tab);
              setInspectorOpen(true);
            }
          }}
        />

        {inspectorOpen && (
          <div
            onClick={() => setInspectorOpen(false)}
            className="md:hidden absolute inset-0 z-30 bg-black/45"
          />
        )}

        <InspectorPanel
          activeTab={activeTab}
          isOpen={inspectorOpen}
          project={project}
          projects={projects}
          currentTime={currentTime}
          selectedCaptionId={selectedCaptionId}
          availableFonts={capabilities?.bengali_fonts ?? []}
          backendOnline={backendOnline}
          isBusy={isBusy}
          drawTool={drawTool}
          drawColor={drawColor}
          drawSize={drawSize}
          drawOpacity={drawOpacity}
          onDrawConfigChange={(cfg) => {
            setDrawTool(cfg.tool);
            setDrawColor(cfg.color);
            setDrawSize(cfg.size);
            setDrawOpacity(cfg.opacity);
          }}
          onToggleOpen={() => setInspectorOpen((o) => !o)}
          onSeek={handleSeek}
          onSelectCaption={(id) =>
            handleSelectItem(id ? { kind: "caption", id } : null, false)
          }
          onChangeCaptions={handleChangeCaptions}
          onChangeStyle={handleChangeStyle}
          onChangeTransition={handleChangeTransition}
          onChangeCanvasTransform={handleChangeCanvasTransform}
          onChangeCanvasSize={handleChangeCanvasSize}
          onChangeElements={handleChangeElements}
          onChangeOverlays={handleChangeOverlays}
          onChangeDrawStrokes={handleChangeDrawStrokes}
          onChangeMusicTracks={handleChangeMusicTracks}
          onChangeWatermarkRemovals={handleChangeWatermarkRemovals}
          onChangeBrandWatermark={handleChangeBrandWatermark}
          onTrimChange={handleTrimChange}
          onToggleNormalizeAudio={handleToggleNormalizeAudio}
          onGenerateCaptions={handleGenerateCaptions}
          onImportSrt={handleImportSrt}
          onGenerateVoiceover={handleGenerateVoiceover}
          onDeleteVoiceover={handleDeleteVoiceover}
          onUploadAsset={handleUploadAsset}
          onReplayAnimation={() => setAnimReplayKey((k) => k + 1)}
          onPreviewTransition={(xfade) =>
            setPreviewTx(!xfade || xfade === "none" ? null : { xfade, key: Date.now() })
          }
          onSelectProject={handleSelectProject}
          onUploadFile={handleUploadFile}
          onImportMediaFiles={handleImportAnyMediaFiles}
          onImportMediaError={(message) =>
            showToast("error", `Could not import dropped media: ${message}`)
          }
          mediaLibrary={mediaLibrary}
          onAddLibraryMediaToTimeline={handleAddLibraryMediaToTimeline}
          onAddStockVideo={handleAddStockVideoToTimeline}
          onSetMediaAsBackground={handleSetMediaAsCanvasBackground}
          onCreateDemo={handleCreateDemo}
          selectedCutIndex={selectedCutIndex}
          onChangeClips={handleChangeClips}
          onClearCutIndex={() => setSelectedCutIndex(null)}
          onSelectElementItem={(target) => handleSelectItem(target, false)}
          selectedEffectId={selectedEffectPreset?.id ?? null}
          onChangeVideoFilter={handleChangeVideoFilter}
          onSelectEffectPreset={(preset) => {
            handleSelectItem(null, false);
            setSelectedCutIndex(null);
            if (preset.id === "none") {
              handleChangeVideoEffect(null);
              setSelectedEffectPreset(null);
              return;
            }
            setSelectedEffectPreset(preset);
            setRightTab("effect");
            setRightPanelOpen(true);
          }}
          onSwitchTab={(tab) => {
            setActiveTab(tab);
            setInspectorOpen(true);
          }}
        />

        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <VideoPreview
            project={project}
            hasMainClip={hasMainClip}
            localVideoUrl={localVideoUrl}
            currentTime={currentTime}
            isPlaying={isPlaying}
            activeTab={activeTab}
            toolMode={toolMode}
            selectedItem={selectedItem}
            selectedItems={selectedItems}
            animReplayKey={animReplayKey}
            previewTx={previewTx}
            drawTool={drawTool}
            drawColor={drawColor}
            drawSize={drawSize}
            drawOpacity={drawOpacity}
            onSelectItem={handleSelectItem}
            onSelectAllCanvasItems={handleSelectAllCanvasItems}
            onGroupSelected={handleGroupSelected}
            onUngroupSelected={handleUngroupSelected}
            onDuplicateSelected={handleDuplicateSelected}
            onDeleteSelected={handleDeleteSelected}
            onTimeUpdate={setCurrentTime}
            onPlayingChange={setIsPlaying}
            onSeek={handleSeek}
            onDetectedDuration={handleDetectedDuration}
            onChangeStyle={handleChangeStyle}
            onChangeClips={handleChangeClips}
            onChangeCaptions={handleChangeCaptions}
            onChangeCanvasTransform={handleChangeCanvasTransform}
            onChangeCanvasSize={handleChangeCanvasSize}
            onChangeElements={handleChangeElements}
            onChangeOverlays={handleChangeOverlays}
            onAddOverlayAsNextSlide={handleAddOverlayAsNextSlide}
            onChangeDrawStrokes={handleChangeDrawStrokes}
            onChangeWatermarkRemovals={handleChangeWatermarkRemovals}
            onChangeBrandWatermark={handleChangeBrandWatermark}
          />
        </main>

        {rightPanelOpen && (
          <>
            <div
              onClick={() => setRightPanelOpen(false)}
              className="lg:hidden absolute inset-0 z-30 bg-black/45"
            />
            <RightInspector
              project={project}
              currentTime={currentTime}
              activeTab={rightTab}
              selectedItem={selectedItem}
              selectedCount={selectedItems.length}
              selectedCutIndex={selectedCutIndex}
              availableFonts={capabilities?.bengali_fonts ?? []}
              backendOnline={backendOnline}
              capabilities={capabilities}
              isBusy={isBusy}
              exportProgress={exportProgress}
              lastExport={lastExport}
              onSelectTab={(t) => {
                if (t !== "transition") setSelectedCutIndex(null);
                setRightTab(t);
              }}
              onClosePanel={() => setRightPanelOpen(false)}
              onClearSelection={() => {
                handleSelectItem(null, false);
                setSelectedCutIndex(null);
              }}
              onSeek={handleSeek}
              onChangeClips={handleChangeClips}
              onResizeClip={handleResizeClip}
              onChangeCaptions={handleChangeCaptions}
              onChangeVoiceovers={handleChangeVoiceovers}
              onChangeMusicTracks={handleChangeMusicTracks}
              onChangeElements={handleChangeElements}
              onChangeOverlays={handleChangeOverlays}
              onAddOverlayAsNextSlide={handleAddOverlayAsNextSlide}
              onChangeCanvasTransform={handleChangeCanvasTransform}
              onChangeCanvasSize={handleChangeCanvasSize}
              onChangeStyle={handleChangeStyle}
              onChangeTransition={handleChangeTransition}
              onTrimChange={handleTrimChange}
              onToggleNormalizeAudio={handleToggleNormalizeAudio}
              onChangeAudioDenoise={handleChangeAudioDenoise}
              onReplayAnimation={() => setAnimReplayKey((k) => k + 1)}
              onPreviewTransition={(xfade) =>
                setPreviewTx(!xfade || xfade === "none" ? null : { xfade, key: Date.now() })
              }
              onOpenLeftTransitions={() => {
                setActiveTab("transitions");
                setInspectorOpen(true);
              }}
              onRemoveSilence={handleRemoveSilence}
              onRevertSource={handleRevertSource}
              onSplitCaptionAtPlayhead={handleSplitCaptionAtPlayhead}
              onDuplicateSelected={handleDuplicateSelected}
              onDeleteSelected={handleDeleteSelected}
              onGroupSelected={handleGroupSelected}
              onUngroupSelected={handleUngroupSelected}
              selectedEffectPreset={selectedEffectPreset}
              onChangeVideoEffect={handleChangeVideoEffect}
              localVideoUrl={localVideoUrl}
              onExportMp4={handleExportMp4}
              onDownloadExport={triggerBrowserDownload}
            />
          </>
        )}
      </div>

      <BottomTimeline
        duration={project.metadata.duration}
        clips={project.clips}
        currentTime={currentTime}
        trimStart={project.trim_start}
        trimEnd={project.trim_end}
        timelineZoom={timelineZoom}
        captions={project.captions}
        voiceovers={project.voiceovers}
        musicTracks={project.music_tracks}
        elements={project.elements}
        overlays={project.overlays}
        transition={project.transition}
        videoEffect={project.video_effect}
        subtitleAnimation={project.subtitle_style.animation}
        selectedItem={selectedItem}
        selectedItems={selectedItems}
        silenceRemoved={project.silence_removed}
        hasClipboard={Boolean(clipboard)}
        timelineSize={layoutPrefs.timelineSize}
        onOpenStories={() => setShowStoriesModal(true)}
        onSeek={handleSeek}
        onOpenEffectSettings={() => {
          handleSelectItem(null, false);
          setActiveTab("effects");
          setInspectorOpen(true);
          setRightTab("effect");
          setRightPanelOpen(true);
        }}
        onTimelineZoomChange={setTimelineZoom}
        onTrimChange={handleTrimChange}
        onChangeCaptions={handleChangeCaptions}
        onChangeVoiceovers={handleChangeVoiceovers}
        onChangeMusicTracks={handleChangeMusicTracks}
        onChangeElements={handleChangeElements}
        onChangeOverlays={handleChangeOverlays}
        onAddSlide5s={handleAddSlide5s}
        onResizeClip={handleResizeClip}
        onReorderClip={handleReorderClip}
        onAppendVideoClick={() => appendVideoRef.current?.click()}
        onDropMedia={handleAddLibraryMediaToTimeline}
        onSelectItem={handleSelectItem}
        onSelectManyItems={(items) => {
          setSelectedItems(items);
          setSelectedItem(items.length > 0 ? items[items.length - 1] : null);
          setRightPanelOpen(items.length > 0);
        }}
        onSelectAudioTrack={() => {
          handleSelectItem(null, false);
          setSelectedCutIndex(null);
          setActiveTab("music");
          setInspectorOpen(true);
          setRightTab("audio");
          setRightPanelOpen(true);
        }}
        onOpenClipTransition={(clipIndex) => {
          handleSelectItem(null, false);
          setSelectedCutIndex(clipIndex);
          setActiveTab("transitions");
          setInspectorOpen(true);
          setRightTab("transition");
          setRightPanelOpen(true);
        }}
        onCopySelected={handleCopySelected}
        onPasteAtTime={(t) => {
          if (clipboard) pasteClipboardItem(clipboard, t);
        }}
        onFocusItemTab={(kind) => {
          const tabMap = {
            video: "uploads",
            caption: "subtitles",
            voiceover: "voiceover",
            music: "music",
            element: "elements",
            overlay: "overlays",
          } as const;
          setActiveTab(tabMap[kind]);
          setInspectorOpen(true);
        }}
        onDuplicateSelected={handleDuplicateSelected}
        onSplitCaptionAtPlayhead={handleSplitCaptionAtPlayhead}
        onDeleteSelected={handleDeleteSelected}
      />

      {/* Stories Organizer Modal */}
      <StoriesModal
        isOpen={showStoriesModal}
        clips={project.clips}
        onClose={() => setShowStoriesModal(false)}
        onChangeClips={handleChangeClips}
        onSeekToClip={(t, idx) => {
          handleSeek(t);
          if (project.clips[idx]) {
            handleSelectItem({ kind: "video", id: project.clips[idx].id }, false);
          }
        }}
      />

      {/* Interactive Complete User Guide Modal */}
      <UserGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        onTriggerAction={(act) => {
          if (act.kind === "tab") {
            setActiveTab(act.tab);
            setInspectorOpen(true);
          } else if (act.kind === "rightTab") {
            setRightTab(act.tab);
            setRightPanelOpen(true);
          } else if (act.kind === "stories") {
            setShowStoriesModal(true);
          } else if (act.kind === "dashboard") {
            navigateTo("/dashboard");
          } else if (act.kind === "export") {
            setRightTab("export");
            setRightPanelOpen(true);
          }
        }}
      />

      {/* New Project Canvas Size Setup Modal */}
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onCreateBlank={handleCreateBlankProject}
        onCreateDemo={handleCreateDemo}
      />

      {/* Account login and registration */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onAuthSuccess={() => {
          void refreshAuthStatus();
          showToast("success", "Signed in to Video Studio!");
        }}
      />
      {showAccountPanel && userProfile && (
        <AccountPanelModal
          profile={userProfile}
          history={historyEntries}
          isLoadingHistory={isLoadingHistory}
          isDeletingAccount={isDeletingAccount}
          onRestore={handleRestoreHistory}
          onDeleteAccount={() => void handleDeleteMyAccount()}
          onClose={() => setShowAccountPanel(false)}
        />
      )}

      {/* Keyboard Shortcuts Cheat-Sheet Modal */}
      {showShortcuts && (
        <div
          onClick={() => setShowShortcuts(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#1a1d24] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Keyboard className="w-4 h-4 text-[#3b93ff]" />
                Studio Keyboard Shortcuts
              </div>
              <button
                type="button"
                onClick={() => setShowShortcuts(false)}
                className="text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              {SHORTCUTS_LIST.map((item) => (
                <div
                  key={item.keys}
                  className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg bg-[#111317] border border-white/[0.05] text-xs"
                >
                  <span className="text-zinc-300">{item.desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-[#232732] border border-white/10 font-mono text-[10px] text-sky-300 shrink-0">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed top-14 right-4 z-50 px-3.5 py-2 rounded-xl border shadow-2xl text-xs font-medium flex items-center gap-2 ${
            toast.kind === "error"
              ? "bg-rose-950/95 border-rose-700 text-rose-100"
              : "bg-emerald-950/95 border-emerald-700 text-emerald-100"
          }`}
        >
          {toast.kind === "error" ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-zinc-400 hover:text-white ml-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
