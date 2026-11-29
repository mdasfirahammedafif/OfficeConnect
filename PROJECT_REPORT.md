# Project Report: Office Maintenance Prioritizer (OfficeConnect)

**Technology Stack:** Electron.js, Node.js, Express.js, Google Gemini API (`@google/genai`), HTML5, CSS3, Vanilla JavaScript, Local JSON Storage  

---

## i) Problem Statement

Small and mid-sized offices regularly face day-to-day facility and infrastructure issues—such as non-working ceiling fans, flickering lights, leaking taps, unstable Wi-Fi connections, broken desk chairs, faulty air conditioning, or exposed electrical wiring. In many offices, employees report these issues informally via verbal messages, sticky notes, or scattered chat threads. As a result:

1. Urgent safety hazards (such as sparks or exposed electrical wires) can easily get buried under minor requests (like a squeaky door hinge).
2. Management lacks a centralized, prioritized queue showing what must be fixed first and what is currently `Pending`, `In Progress`, or `Resolved`.
3. Non-technical staff often do not know which technician category (`Electrical`, `Plumbing`, `HVAC`, `Network`, `Furniture`) is required or whether an issue poses an immediate safety risk.

There is a need for a lightweight, easy-to-use **desktop application** that lets employees submit maintenance reports in seconds and automatically categorizes, prioritizes, and organizes them so management can act on critical problems first.

---

## ii) Introduction

**Office Maintenance Prioritizer** is a lightweight, AI-assisted desktop application built with **Electron.js**, **Node.js**, **Express.js**, and the **Google Gemini API** (`@google/genai`). Rather than relying on heavy external databases or complex frontend frameworks, it stores records cleanly in a local JSON file (`requests.json`) and keeps all AI credentials safely on the backend via `.env`.

When an employee submits a maintenance report (Employee Name, Department, Location, and Problem Description), the application sends the problem text to Gemini with a strict JSON schema. Gemini classifies the issue into one of six categories (`Electrical`, `Plumbing`, `Furniture`, `Network`, `HVAC`, `Other`), assigns a priority (`Critical`, `High`, `Medium`, `Low`), explains the severity reason, suggests an initial action, and highlights safety warnings. Every response is strictly validated before saving, and if the Gemini API is unavailable, the system safely falls back to `Other` / `Medium` so no report is ever lost.

---

## iii) UI/UX Design

The interface is intentionally designed to be clean, single-page, and immediately usable without training:

- **Top Safety Banner:** A prominent amber notice reminds users that AI triage never replaces professional safety inspections.
- **Submission Card:** A two-column form (`Employee Name`, `Department`, `Location`, `Problem Description`) with HTML5 `required` validation, a Submit button that disables during processing, and an inline loading indicator (`Analyzing request with Gemini AI...`).
- **Priority-Sorted Request List:** Displays each saved ticket with its unique ID, color-coded priority badge (`Critical` red, `High` orange, `Medium` amber, `Low` blue), category pill, AI reasoning, suggested action, safety warning, submission timestamp, and an interactive Status dropdown (`Pending`, `In Progress`, `Resolved`).

![Office Maintenance Prioritizer Desktop Window](screenshots/app-window.png)

---

## iv) Main Components of the Files

The application is organized into five core code files plus local JSON storage:

### 1. `server.js` — Main Process, Express API & Local Storage
`server.js` acts as both the local Express HTTP backend and the Electron Main Process entry point. It manages `requests.json` (auto-creating it on startup and resetting cleanly if corrupted), implements `sortRequestsByPriority()` (`Critical` -> `High` -> `Medium` -> `Low`), registers the 4 REST routes (`POST /api/requests`, `GET /api/requests`, `PATCH /api/requests/:id/status`, `GET /api/requests/:id`), and exposes matching `ipcMain.handle` channels when running inside Electron.

![server.js Electron IPC and BrowserWindow Setup](screenshots/code-server.png)

### 2. `gemini.js` — Gemini AI Triage & Validation
`gemini.js` uses the official `@google/genai` SDK (`GoogleGenAI`) and `responseSchema` (`Type.OBJECT` with strict `enum` lists) so Gemini returns structured JSON. It strictly validates returned `category` and `priority` values against allow-lists (`ALLOWED_CATEGORIES`, `ALLOWED_PRIORITIES`) and uses `createFallbackAnalysis()` whenever the API key is missing, offline, or malformed.

![gemini.js Gemini AI Triage and Schema Validation](screenshots/code-gemini.png)

### 3. `preload.js` — Secure Context Bridge
`preload.js` runs in an isolated context before `public/index.html` loads. It uses Electron's `contextBridge.exposeInMainWorld('officeApp', ...)` to expose only four safe IPC functions (`listRequests`, `getRequestById`, `createRequest`, `updateRequestStatus`) to the frontend, ensuring the UI never has direct access to Node.js (`fs`, `require`) or `.env`.

![preload.js Secure Context Bridge](screenshots/code-preload.png)

### 4. `public/renderer.js` & `public/index.html` — UI & Frontend Logic
`public/index.html` provides the semantic layout and CSS styling, while `public/renderer.js` handles form submission, loading states, status dropdown updates, and safe DOM construction using `document.createElement` and `.textContent` (preventing HTML/XSS injection). Its API helpers automatically use `window.officeApp` (Electron IPC) when running as a desktop app, with a `fetch()` fallback for web mode.

![public/renderer.js IPC Bridge and API Helpers](screenshots/code-renderer.png)

---

## v) Discussion (Electron.js Concepts Used in This Project)

Building this project as a desktop application highlights several core **Electron.js** architectural concepts:

1. **Multi-Process Architecture (Main Process vs. Renderer Process):**
   Electron splits the application into two separate environments:
   - **Main Process (`server.js`):** Runs in Node.js with full access to the operating system, local filesystem (`requests.json`), environment variables (`.env`), and outbound HTTPS calls to Google Gemini.
   - **Renderer Process (`public/index.html` + `public/renderer.js`):** Runs inside a Chromium `BrowserWindow` responsible purely for rendering the UI and handling user interactions.

2. **Hardened `BrowserWindow` Security Settings:**
   In `server.js`, the desktop window is configured with:
   - `contextIsolation: true` — Separates the preload script's JavaScript context from webpage scripts so malicious or accidental page code cannot tamper with Electron internals.
   - `nodeIntegration: false` — Prevents the webpage from calling `require('fs')` or accessing local files directly.
   - `sandbox: true` — Enables Chromium's OS-level renderer sandbox for defense-in-depth.

3. **Secure `preload.js` & `contextBridge`:**
   Because `nodeIntegration` is disabled, `public/renderer.js` cannot talk to Node.js directly. `preload.js` bridges this gap safely using `contextBridge.exposeInMainWorld('officeApp', ...)`, exposing only an explicit allow-list of operations rather than raw `ipcRenderer`.

4. **Asynchronous IPC (`ipcMain.handle` <-> `ipcRenderer.invoke`):**
   Every user action (loading sorted tickets, submitting a new report to Gemini, or changing a ticket's status) uses Electron's request-response IPC pattern. `preload.js` calls `ipcRenderer.invoke(channel, payload)`, which returns a `Promise` resolved by the matching `ipcMain.handle(channel, handler)` in `server.js`. This keeps the UI responsive while Gemini or disk I/O runs asynchronously.

5. **Shared Business Logic Across IPC and Express:**
   Both the Electron IPC handlers and the four Express HTTP routes (`GET /api/requests`, `POST /api/requests`, `PATCH /api/requests/:id/status`, `GET /api/requests/:id`) call the exact same core functions (`listMaintenanceRequests`, `createMaintenanceRequest`, `updateMaintenanceRequestStatus`). This eliminates duplicated code and allows the project to run natively as an Electron desktop app (`npm start`) or in browser mode (`npm run web`).

---

## vi) Conclusion

The **Office Maintenance Prioritizer** demonstrates how modern desktop engineering (`Electron.js`), backend API design (`Express.js`), structured AI reasoning (`Google Gemini`), and defensive error handling can be combined into a compact, beginner-readable application. By enforcing strict schema validation on AI outputs, providing a safe offline fallback, persisting tickets in local JSON storage, and isolating privileges through Electron's `contextBridge` and IPC architecture, the application reliably helps small offices identify critical maintenance hazards first while keeping implementation simple, secure, and maintainable.
