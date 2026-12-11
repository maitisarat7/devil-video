# Devil Video (DV / `devil-video`)

Local-first Web Video Editor with AI captions (**faster-whisper**), automatic silence cutting (**auto-editor**), **FFmpeg** trimming/normalization/subtitle burn-in, and full **Bengali + English** script support — 100% local with zero paid external APIs.

## Features
- **4-Panel 100vh Studio Workspace**:
  - **Top Bar**: Project switcher, upload/demo loader, inline rename, local tool status, **Auto-Remove Silence**, and **Export MP4** (`.mp4` + `.srt`).
  - **Left Video Preview**: HTML5 player (`Range` 206 streaming) + **live synced subtitle overlay** reflecting real-time caption text and style controls.
  - **Right Panel**: Editable caption list with **click-to-seek**, inline timestamps, `.srt` import/export, local **faster-whisper** (`auto` / `bn` / `en`) generation, and **Subtitle Style** controls (`Nirmala UI` / `Noto Sans Bengali` Bengali-ready fonts, color, box opacity, outline, position).
  - **Bottom Timeline**: Interactive scrubbable playhead, draggable **Trim In / Trim Out** handles, and clickable **caption blocks**.
- **Local-First Storage**:
  - Uploaded & silence-cut clips in `uploads/`
  - Rendered MP4 & `.srt` exports in `outputs/`
  - Per-project JSON state in `projects/{id}.json`

## Windows Local Setup

### 1. Prerequisites
- **Node.js 20+** (already installed)
- **Python 3.11+** (e.g., `winget install Python.Python.3.12`)
- **FFmpeg & ffprobe** on `PATH` (e.g., `winget install Gyan.FFmpeg`)

### 2. Backend (FastAPI)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (React + Vite + Tailwind CSS)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` requests to `http://127.0.0.1:8000`.

### 4. Quick Launch Script
```powershell
.\scripts\start-dev.ps1
```

## Windows & Bengali Rendering Notes
- `backend/app/config.py` auto-discovers `ffmpeg.exe` / `ffprobe.exe` from `FFMPEG_PATH`/`FFPROBE_PATH`, `PATH`, `C:\ffmpeg\bin`, Chocolatey, Scoop, and WinGet packages, and detects Windows' built-in `Nirmala UI` (`C:\Windows\Fonts\Nirmala.ttc`) or `Noto Sans Bengali` for Bengali conjunct shaping.
- `backend/app/services/ffmpeg_service.py` escapes Windows drive colons (`C\:/...`) inside FFmpeg `ass=` / `fontsdir=` filtergraph arguments.

## 25-Day Vertical Slice Plan
See [docs/ROADMAP_25_DAYS.md](docs/ROADMAP_25_DAYS.md) for the 25-day (100-hour) vertical-slice breakdown mapped to this codebase.
