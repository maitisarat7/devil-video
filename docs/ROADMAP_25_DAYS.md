# Devil Video (DV) — 25-Day Incremental Vertical-Slice Roadmap (100 Hours)

4 hours/day × 25 days = **100 hours total**, structured into 5 vertical slices where every slice produces an end-to-end testable increment.

| Slice | Days | Focus | Backend Modules | Frontend Components |
| --- | --- | --- | --- | --- |
| **Slice 1: Upload, Probe & Trim** | Days 1–5 (20h) | Local storage (`uploads/`, `projects/{id}.json`), `ffprobe` metadata, video streaming (`Range` requests), trim range state & FFmpeg trim | `config.py`, `models.py`, `services/storage.py`, `services/ffmpeg_service.py`, `routers/projects.py` | `App.tsx`, `TopBar.tsx`, `VideoPreview.tsx`, `BottomTimeline.tsx` (trim handles & playhead) |
| **Slice 2: Local AI Auto-Captions** | Days 6–10 (20h) | `faster-whisper` local transcription (`bn` Bengali, `en` English, auto-detect), audio extraction via FFmpeg, segment persistence | `services/whisper_service.py`, `routers/ai.py` | `RightPanel.tsx` (Caption Editor tab, Generate AI Captions, click-to-seek) |
| **Slice 3: Timeline & Subtitle Styling** | Days 11–15 (20h) | Synchronized live subtitle overlay, caption block timeline, font/color/background/outline/position controls, Bengali font support (`Nirmala UI` / `Noto Sans Bengali`) | `models.py` (`SubtitleStyle`), `services/subtitle_service.py` | `VideoPreview.tsx` (live overlay), `RightPanel.tsx` (Style tab), `BottomTimeline.tsx` (caption blocks) |
| **Slice 4: Auto Silence Cut & Audio Polish** | Days 16–20 (20h) | `auto-editor` automatic silence removal, optional FFmpeg `loudnorm` audio normalization, timeline ripple/update | `services/silence_service.py`, `services/ffmpeg_service.py` | `TopBar.tsx` (`Auto-Remove Silence` modal/action & job status) |
| **Slice 5: .SRT Generation & MP4 Burn-In Export** | Days 21–25 (20h) | UTF-8 `.srt` & `.ass` generation, Windows-safe `libass` path escaping + `fontsdir` Bengali shaping, trimmed/styled MP4 export & download | `services/subtitle_service.py`, `services/export_service.py`, `routers/export.py` | `TopBar.tsx` (`Export MP4` / `.SRT` dialog & download) |

## Windows & Bengali Font Engineering Notes
- **FFmpeg Filter Escaping**: FFmpeg's `ass=` / `subtitles=` filter parses `:` and `\` as option delimiters. Paths like `C:\Users\...` must be normalized with forward slashes and escaped colons (`C\:/Users/...`), or staged cleanly inside the project directory with escaped paths.
- **Bengali Script Shaping**: Using `.ass` (SubStation Alpha) rendered via FFmpeg's `libass` (`HarfBuzz` + `DirectWrite`/`Fontconfig`) with `Nirmala UI` (built into Windows 10/11) or `Noto Sans Bengali` preserves Bengali conjuncts (যুক্তাক্ষর) and vowel signs (কার) accurately during MP4 burn-in.
