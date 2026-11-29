# Office Maintenance Prioritizer (OfficeConnect)

An AI-powered **Electron desktop application** (with an embedded **Express.js** backend and **Google Gemini AI** integration) that helps small offices collect, categorize, prioritize, and track maintenance issues locally.

![Office Maintenance Prioritizer Desktop Window](screenshots/app-window.png)

---

## Features

- **Desktop Application (Electron.js):** Launches in a dedicated, hardened desktop window (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`).
- **AI-Powered Triage (Google Gemini):** Automatically classifies each report into `Electrical`, `Plumbing`, `Furniture`, `Network`, `HVAC`, or `Other`, assigns priority (`Critical`, `High`, `Medium`, `Low`), explains the severity reason, suggests an action, and flags immediate safety warnings.
- **Safe AI Fallback:** If the Gemini API is unavailable or unconfigured, the request is never lost—it is saved with `Other` / `Medium` and marked for manual management review.
- **Priority-Based Sorting:** Always displays `Critical` and `High` requests at the top, followed by `Medium` and `Low`.
- **Status Tracking:** Management can update any request's status (`Pending`, `In Progress`, `Resolved`), saved permanently to `requests.json`.
- **Local JSON Storage:** Automatically creates `requests.json` on startup and recovers safely if missing or corrupted.

---

## Project Structure

```text
office-maintenance/
├── server.js          # Express REST API, JSON storage, & Electron Main Process
├── gemini.js          # Official @google/genai integration, schema & validation
├── preload.js         # Secure Electron contextBridge (window.officeApp)
├── package.json       # Dependencies & npm scripts
├── .env               # Secret configuration (excluded from Git)
├── requests.json      # Local JSON storage (auto-created if missing)
├── PROJECT_REPORT.md  # Full project report with screenshots
├── PROJECT_REPORT.pdf # Printable PDF version of the project report
├── screenshots/       # Application and code screenshots
└── public/
    ├── index.html     # Single-page UI layout and CSS
    └── renderer.js    # Frontend logic using Electron IPC (with fetch fallback)
```

---

## API Endpoints

- `POST /api/requests` — Submit a new maintenance request and analyze it with Gemini.
- `GET /api/requests` — Retrieve all requests sorted by priority (`Critical` -> `High` -> `Medium` -> `Low`).
- `GET /api/requests/:id` — Retrieve a single request by ID.
- `PATCH /api/requests/:id/status` — Update status (`Pending`, `In Progress`, `Resolved`).

---

## Setup & Installation

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Get a Gemini API key:**
   - Create an API key in [Google AI Studio](https://aistudio.google.com/).

3. **Configure `.env`:**
   ```env
   PORT=3000
   GEMINI_API_KEY=your_actual_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   ```

4. **Run as a Desktop Application (Electron):**
   ```powershell
   # In PowerShell (clear ELECTRON_RUN_AS_NODE if inherited from an IDE terminal)
   Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
   npm start
   ```

5. **Optional — Run in Web Browser Mode:**
   ```bash
   npm run web
   ```
   Then open `http://localhost:3000`.

---

## Safety Disclaimer

AI priority levels and suggested actions are decision-support aids only and **never replace professional safety inspections**. For immediate hazards (sparks, smoke, exposed live wires, gas leaks, or flooding), evacuate and contact qualified emergency or licensed maintenance personnel immediately.
