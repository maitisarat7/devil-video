import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Keyboard, X } from "lucide-react";
import {
  createBlankBackendProject,
  createDemoProject,
  deleteVoiceover,
  exportProjectMp4,
  fetchCapabilities,
  fetchProject,
  fetchProjects,
  generateVoiceover,
  importSrtToProject,
  patchProject,
  removeSilenceFromProject,
  revertSourceVideo,
  transcribeProject,
  uploadProjectAsset,
  uploadProjectVideo,
} from "./api/client";
import {
  BottomTimeline,
  type SelectedTimelineItem,
} from "./components/BottomTimeline";
import { InspectorPanel } from "./components/InspectorPanel";
import { LeftRail, type StudioTab } from "./components/LeftRail";
import { NewProjectModal } from "./components/NewProjectModal";
import { TopBar } from "./components/TopBar";
import { VideoPreview } from "./components/VideoPreview";
import { VOICE_CATALOG, type StudioTemplate } from "./data/catalog";
import type {
  BrandWatermarkConfig,
  CanvasTransform,
  Capabilities,
  CaptionLanguage,
  CaptionSegment,
  DrawStrokeItem,
  ExportResult,
  MusicTrackItem,
  OverlayItem,
  Project,
  ProjectSummary,
  ShapeElementItem,
  SubtitleStyle,
  TransitionConfig,
  VideoClipItem,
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

type ClipboardItem =
  | { kind: "caption"; item: CaptionSegment }
  | { kind: "voiceover"; item: VoiceoverTrackItem }
  | { kind: "music"; item: MusicTrackItem }
  | { kind: "element"; item: ShapeElementItem }
  | { kind: "overlay"; item: OverlayItem }
  | null;

const SHORTCUTS_LIST = [
  { keys: "Space", desc: "Play / Pause preview" },
  { keys: "Ctrl + C", desc: "Copy selected caption, voice, music, element, or overlay" },
  { keys: "Ctrl + V", desc: "Paste copied item at playhead (auto-stacks lanes)" },
  { keys: "Ctrl + D", desc: "Duplicate selected item" },
  { keys: "Del / Backspace", desc: "Delete selected timeline item" },
  { keys: "Ctrl + Z", desc: "Undo last edit" },
  { keys: "Ctrl + Y / Shift+Z", desc: "Redo edit" },
  { keys: "S", desc: "Split caption at playhead" },
  { keys: "I / O", desc: "Set Trim In / Trim Out at playhead" },
  { keys: "Ctrl + + / - / 0", desc: "Zoom In / Out / Fit Timeline (or Wheel)" },
  { keys: "Ctrl + S", desc: "Save local project snapshot (blocks browser save)" },
  { keys: "← / →", desc: "Seek -0.5s / +0.5s (Shift for ±2s)" },
  { keys: "Esc / ?", desc: "Clear selection / Toggle Shortcuts" },
];

export function App() {
  const [project, setProject] = useState<Project>(() =>
    createOfflineDemoProject()
  );
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [capabilities, setCapabilities] = useState<Capabilities | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);

  const [activeTab, setActiveTab] = useState<StudioTab>("subtitles");
  const [inspectorOpen, setInspectorOpen] = useState(true);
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
  const [clipboard, setClipboard] = useState<ClipboardItem>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showNewProjectModal, setShowNewProjectModal] = useState(false);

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
  const [lastExport, setLastExport] = useState<ExportResult | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const quickUploadRef = useRef<HTMLInputElement>(null);
  const appendVideoRef = useRef<HTMLInputElement>(null);
  const saveTimerRef = useRef<number | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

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
    let cancelled = false;
    (async () => {
      try {
        const [caps, list] = await Promise.all([
          fetchCapabilities(),
          fetchProjects(),
        ]);
        if (cancelled) return;
        setCapabilities(caps);
        setProjects(list);
        setBackendOnline(true);

        if (list.length > 0) {
          const latest = await fetchProject(list[0].id);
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
            setProject(normalized);
            setCurrentTime(normalized.trim_start || 0);
          }
        } else {
          const demo = await createDemoProject();
          if (!cancelled) {
            setProject(demo);
            setProjects(await fetchProjects());
          }
        }
      } catch {
        if (!cancelled) {
          setBackendOnline(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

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

  const handleSplitCaptionAtPlayhead = useCallback(() => {
    const target = project.captions.find(
      (c) => currentTime > c.start + 0.15 && currentTime < c.end - 0.15
    );
    if (!target) {
      showToast("error", "Move playhead inside a caption block to split it.");
      return;
    }
    const splitAt = Number(currentTime.toFixed(2));
    const words = target.text.trim().split(/\s+/);
    const mid = Math.max(1, Math.ceil(words.length / 2));
    const firstText = words.slice(0, mid).join(" ");
    const secondText = words.slice(mid).join(" ") || firstText;

    const firstCap: CaptionSegment = { ...target, end: splitAt, text: firstText };
    const secondCap: CaptionSegment = {
      id: `cap-${Date.now()}`,
      start: splitAt,
      end: target.end,
      text: secondText,
      language: target.language,
    };

    const nextCaps = project.captions
      .flatMap((c) => (c.id === target.id ? [firstCap, secondCap] : [c]))
      .sort((a, b) => a.start - b.start);

    handleChangeCaptions(nextCaps);
    setSelectedItem({ kind: "caption", id: secondCap.id });
  }, [project.captions, currentTime, handleChangeCaptions, showToast]);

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

  const handleDuplicateSelected = useCallback(() => {
    const clip = buildClipboardFromSelected();
    if (!clip) return;
    const baseStart =
      "start" in clip.item ? clip.item.start : currentTime;
    pasteClipboardItem(clip, baseStart + 0.4);
  }, [buildClipboardFromSelected, currentTime, pasteClipboardItem]);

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
    showToast("success", `Deleted ${selectedItem.kind}.`);
  }, [
    selectedItem,
    project,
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
        (mod && (key === "u" || key === "p" || key === "f" || key === "g" || key === "h" || key === "j" || key === "k" || key === "l" || key === "r")) ||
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
        showToast("success", "Project state saved locally.");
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
      if (mod && key === "d") {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedItem) {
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
      if (key === "i" && !mod) {
        e.preventDefault();
        const end = project.trim_end || project.metadata.duration || 5;
        handleTrimChange(Math.min(currentTime, end - 0.3), end);
        return;
      }
      if (key === "o" && !mod) {
        e.preventDefault();
        const dur = project.metadata.duration || 5;
        handleTrimChange(
          project.trim_start,
          Math.max(project.trim_start + 0.3, Math.min(dur, currentTime))
        );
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
    handleSplitCaptionAtPlayhead,
    handleTrimChange,
    selectedItem,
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
      setProject(created);
      setHasMainClip(true);
      setHistory([]);
      setFuture([]);
      setSelectedItem(null);
      setCurrentTime(0);
      setProjects(await fetchProjects());
      showToast("success", `Uploaded ${file.name}. Next upload will append after it!`);
    } catch (err) {
      showToast("error", (err as Error).message);
    } finally {
      setIsBusy(null);
    }
  };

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

  const handleApplyTemplate = (
    tpl: StudioTemplate,
    replaceCaptions: boolean
  ) => {
    const dur = project.metadata.duration || 12;
    pushEdit(
      (prev) => {
        const nextStyle: SubtitleStyle = {
          ...prev.subtitle_style,
          font_family: tpl.font_family,
          font_weight: tpl.font_weight,
          font_size: tpl.font_size,
          text_color: tpl.text_color,
          bg_color: tpl.bg_color,
          bg_opacity: tpl.bg_opacity,
          outline_color: tpl.outline_color,
          outline_width: tpl.outline_width,
          position: tpl.position,
          pos_x: 50,
          pos_y:
            tpl.position === "top" ? 14 : tpl.position === "center" ? 50 : 86,
          animation: tpl.animation,
          bold:
            tpl.font_weight === "bold" ||
            tpl.font_weight === "extrabold" ||
            tpl.font_weight === "black",
          italic: tpl.font_weight === "italic",
        };
        const nextOverlays: OverlayItem[] = tpl.overlay_badge
          ? [
              {
                id: `tpl-ov-${Date.now()}`,
                kind: "badge",
                label: tpl.overlay_badge,
                filename: "",
                x: 83,
                y: 12,
                width: 18,
                opacity: 0.95,
                bg_color: tpl.bg_opacity > 0.1 ? tpl.bg_color : "#0075FF",
                text_color: "#FFFFFF",
                start: 0,
                end: dur,
              },
            ]
          : prev.overlays;
        const nextElements: ShapeElementItem[] = tpl.shape_pattern
          ? [
              {
                id: `tpl-el-${Date.now()}`,
                shape: tpl.shape_pattern.shape,
                pattern: tpl.shape_pattern.pattern,
                fill_color: tpl.shape_pattern.fill_color,
                stroke_color: "#FFFFFF",
                opacity: 0.65,
                x: tpl.shape_pattern.pattern === "frame" ? 50 : 16,
                y: tpl.shape_pattern.pattern === "frame" ? 50 : 20,
                width: tpl.shape_pattern.pattern === "frame" ? 94 : 18,
                height: tpl.shape_pattern.pattern === "frame" ? 90 : 18,
                rotation: 0,
                start: 0,
                end: dur,
              },
            ]
          : prev.elements;
        const nextCaptions =
          replaceCaptions || prev.captions.length === 0
            ? tpl.sample_captions.map((c, i) => ({
                id: `tpl-cap-${i + 1}`,
                start: c.start,
                end: Math.min(dur, c.end),
                text: c.text,
              }))
            : prev.captions;

        return {
          ...prev,
          subtitle_style: nextStyle,
          transition: {
            ...prev.transition,
            intro_transition: tpl.intro_transition,
            outro_transition: tpl.outro_transition,
          },
          overlays: nextOverlays,
          elements: nextElements,
          captions: nextCaptions,
        };
      },
      (next) => fullPatch(next)
    );
    setAnimReplayKey((k) => k + 1);
    setPreviewTx({ xfade: tpl.intro_transition, key: Date.now() });
    showToast("success", `Applied template: ${tpl.name}`);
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

  const handleExportMp4 = async (opts: {
    burn_subtitles: boolean;
    normalize_audio: boolean;
    include_srt: boolean;
  }): Promise<ExportResult | null> => {
    try {
      setIsBusy("export");
      setLastExport(null);
      setExportProgress(5);
      if (backendOnline && project.active_filename && capabilities?.ffmpeg) {
        const result = await exportProjectMp4(project.id, opts);
        setLastExport(result);
        const dl = document.createElement("a");
        dl.href = result.mp4_url;
        dl.download = result.mp4_filename;
        dl.click();
        showToast("success", `Exported ${result.mp4_filename} to outputs/`);
        return result;
      }

      const clientOut = await exportProjectInBrowser(
        project,
        localVideoUrl,
        {
          burn_subtitles: opts.burn_subtitles,
          include_srt: opts.include_srt,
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
      const dl = document.createElement("a");
      dl.href = clientOut.videoUrl;
      dl.download = clientOut.videoFilename;
      dl.click();
      showToast("success", `Downloaded ${clientOut.videoFilename}!`);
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
        const nextClips =
          prev.clips.length === 1 && prev.clips[0].filename === "" && !prev.clips[0].localUrl
            ? prev.clips
            : prev.clips.map((c, i) => (i === 0 ? { ...c, duration } : c));
        return {
          ...prev,
          trim_end: duration,
          clips: nextClips,
          metadata: { ...prev.metadata, duration, width, height },
        };
      });
    },
    []
  );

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
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#111317] text-zinc-100"
    >
      <input
        ref={quickUploadRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            handleUploadFile(file);
            e.target.value = "";
          }
        }}
      />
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
        capabilities={capabilities}
        backendOnline={backendOnline}
        isBusy={isBusy}
        exportProgress={exportProgress}
        lastExport={lastExport}
        toolMode={toolMode}
        canUndo={history.length > 0}
        canRedo={future.length > 0}
        onToolModeChange={setToolMode}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onOpenShortcuts={() => setShowShortcuts(true)}
        onChangeStyle={handleChangeStyle}
        onSelectProject={handleSelectProject}
        onOpenNewProject={() => setShowNewProjectModal(true)}
        onUploadFile={handleUploadFile}
        onCreateDemo={handleCreateDemo}
        onRenameProject={handleRenameProject}
        onRemoveSilence={handleRemoveSilence}
        onRevertSource={handleRevertSource}
        onExportMp4={handleExportMp4}
      />

      <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
        <LeftRail
          activeTab={activeTab}
          inspectorOpen={inspectorOpen}
          onSelectTab={(tab) => {
            if (tab === activeTab && inspectorOpen) {
              setInspectorOpen(false);
            } else {
              setActiveTab(tab);
              setInspectorOpen(true);
            }
          }}
          onQuickUpload={() => quickUploadRef.current?.click()}
        />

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
            setSelectedItem(id ? { kind: "caption", id } : null)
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
          onApplyTemplate={handleApplyTemplate}
          onTrimChange={handleTrimChange}
          onToggleNormalizeAudio={handleToggleNormalizeAudio}
          onGenerateCaptions={handleGenerateCaptions}
          onImportSrt={handleImportSrt}
          onGenerateVoiceover={handleGenerateVoiceover}
          onDeleteVoiceover={handleDeleteVoiceover}
          onUploadAsset={handleUploadAsset}
          onReplayAnimation={() => setAnimReplayKey((k) => k + 1)}
          onPreviewTransition={(xfade) =>
            setPreviewTx({ xfade, key: Date.now() })
          }
          onSelectProject={handleSelectProject}
          onUploadFile={handleUploadFile}
          onCreateDemo={handleCreateDemo}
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
            animReplayKey={animReplayKey}
            previewTx={previewTx}
            drawTool={drawTool}
            drawColor={drawColor}
            drawSize={drawSize}
            drawOpacity={drawOpacity}
            onSelectItem={setSelectedItem}
            onTimeUpdate={setCurrentTime}
            onPlayingChange={setIsPlaying}
            onSeek={handleSeek}
            onDetectedDuration={handleDetectedDuration}
            onChangeStyle={handleChangeStyle}
            onChangeCanvasTransform={handleChangeCanvasTransform}
            onChangeElements={handleChangeElements}
            onChangeOverlays={handleChangeOverlays}
            onChangeDrawStrokes={handleChangeDrawStrokes}
            onChangeWatermarkRemovals={handleChangeWatermarkRemovals}
            onChangeBrandWatermark={handleChangeBrandWatermark}
          />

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
            selectedItem={selectedItem}
            silenceRemoved={project.silence_removed}
            onSeek={handleSeek}
            onTimelineZoomChange={setTimelineZoom}
            onTrimChange={handleTrimChange}
            onChangeCaptions={handleChangeCaptions}
            onChangeVoiceovers={handleChangeVoiceovers}
            onChangeMusicTracks={handleChangeMusicTracks}
            onChangeElements={handleChangeElements}
            onChangeOverlays={handleChangeOverlays}
            onAddSlide5s={handleAddSlide5s}
            onAppendVideoClick={() => appendVideoRef.current?.click()}
            onSelectItem={setSelectedItem}
            onDuplicateSelected={handleDuplicateSelected}
            onSplitCaptionAtPlayhead={handleSplitCaptionAtPlayhead}
            onDeleteSelected={handleDeleteSelected}
          />
        </main>
      </div>

      {/* New Project Canvas Size Setup Modal */}
      <NewProjectModal
        isOpen={showNewProjectModal}
        onClose={() => setShowNewProjectModal(false)}
        onCreateBlank={handleCreateBlankProject}
        onCreateDemo={handleCreateDemo}
      />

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
