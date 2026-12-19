# Devil Video

Web video editor with local AI captions (**faster-whisper**), silence cutting (**auto-editor**), FFmpeg export, Bengali and English subtitle support, autosave, browser recovery, and six-month project history.

## Accounts and persistence

- The FastAPI backend stores accounts, projects, media metadata, sessions, and edit history in **SQLite by default** (`backend/data/devil-video.sqlite3`).
- For a hosted multi-user deployment, set `DATABASE_URL` to a PostgreSQL connection string. The application stores password hashes with Argon2 and uses revocable, persistent HttpOnly session cookies.
- Email/password registration and Google sign-in are supported. Google sign-in requires OAuth client credentials; see `.env.example`.
- Set `DV_ADMIN_EMAILS` to a comma-separated allowlist. A matching, Google-verified account receives the admin role; an email/password account cannot claim admin based only on its email address.
- For a private local test without Google OAuth, `DV_ALLOW_FIRST_ADMIN_CLAIM=true` promotes the first registered user. Never enable this on a public deployment.
- Uploaded media is stored on the backend disk unless optional Cloudflare R2 credentials are configured. Back up the database and local media directory.
- Stock-video search uses the Pixabay API. Set `PIXABAY_API_KEY` in the backend environment; the key is never sent to the browser.
- Hosting, database, and storage costs depend on the provider; this project does not guarantee lifetime-free hosting.

Existing records from a previous hosted database are not imported automatically.

## Windows local setup

### Prerequisites

- Node.js 20+
- Python 3.11+
- FFmpeg and ffprobe on `PATH` (for example, `winget install Gyan.FFmpeg`)

### Configure and run the backend

```powershell
Copy-Item .env.example .env
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

SQLite is created automatically. For a local admin account, either sign in with a Google-verified email listed in `DV_ADMIN_EMAILS`, or set `DV_ALLOW_FIRST_ADMIN_CLAIM=true` before registering the first account (private local testing only).

### Run the frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`. Vite proxies `/api/*` to `http://127.0.0.1:8000`. Start both backend and frontend. There are no frontend auth secrets or provider keys. In production, serve the frontend and reverse-proxy `/api/*` on the same origin so the HttpOnly cookie is included in API requests.

You can also use `.\scripts\start-dev.ps1`.

## Google OAuth setup

In Google Cloud Console, create a Web OAuth client and configure the authorized redirect URI to match `GOOGLE_REDIRECT_URI`, for example:

```text
http://localhost:8000/api/auth/google/callback
```

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `PUBLIC_API_URL`, and `FRONTEND_URL` in the root `.env`. For production, use HTTPS and set `ENVIRONMENT=production` and `AUTH_COOKIE_SECURE=true`. Keep OAuth secrets and database credentials on the backend only.

## Production database

Set `DATABASE_URL` to a PostgreSQL URL, for example:

```text
postgresql+psycopg://user:password@db-host:5432/devil_video
```

Ensure the host has persistent storage for uploads/outputs, or configure R2. The database schema is created on application startup; back up its data and the media storage separately.

## Windows and Bengali rendering notes

- `backend/app/config.py` discovers `ffmpeg.exe` and `ffprobe.exe` from `FFMPEG_PATH`, `FFPROBE_PATH`, `PATH`, and common Windows installation folders.
- Bengali font detection includes Windows `Nirmala UI` and `Noto Sans Bengali`.
- FFmpeg subtitle filters escape Windows drive colons for ASS subtitles and font paths.

See [docs/ROADMAP_25_DAYS.md](docs/ROADMAP_25_DAYS.md) for the development roadmap.
