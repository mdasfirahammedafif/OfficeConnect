'use strict';

/**
 * server.js — Main Backend & Electron Desktop Entry Point
 *
 * Responsibilities:
 * - Load environment variables from .env.
 * - Create and maintain the local JSON storage file (requests.json).
 * - Provide shared maintenance request operations for both Express routes and Electron IPC.
 * - When launched via Electron (`npm start`), register IPC handlers, attach preload.js,
 *   and open public/index.html (which loads public/renderer.js) in a secure BrowserWindow.
 */

require('dotenv').config();

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { analyzeMaintenanceRequest } = require('./gemini');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_FILE = path.join(__dirname, 'requests.json');

const ALLOWED_STATUSES = ['Pending', 'In Progress', 'Resolved'];

const PRIORITY_RANK = {
  Critical: 1,
  High: 2,
  Medium: 3,
  Low: 4
};

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// -------------------- Local JSON Storage Helpers --------------------

function ensureStorageFile() {
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(DATA_FILE, '[]', 'utf8');
  }
}

async function readRequests() {
  ensureStorageFile();

  try {
    const rawText = await fs.promises.readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(rawText);

    if (!Array.isArray(parsed)) {
      throw new Error('JSON root is not an array');
    }

    return parsed;
  } catch (error) {
    console.error('requests.json was missing or corrupted. Resetting to empty list:', error.message);
    await fs.promises.writeFile(DATA_FILE, '[]', 'utf8');
    return [];
  }
}

async function writeRequests(requests) {
  ensureStorageFile();
  const formattedJson = JSON.stringify(requests, null, 2);
  await fs.promises.writeFile(DATA_FILE, formattedJson, 'utf8');
}

function generateUniqueId(existingRequests) {
  let candidateId;
  do {
    const randomPart = crypto.randomBytes(2).toString('hex').toUpperCase();
    candidateId = `REQ-${Date.now()}-${randomPart}`;
  } while (existingRequests.some((item) => item.id === candidateId));

  return candidateId;
}

function sortRequestsByPriority(requests) {
  return [...requests].sort((a, b) => {
    const rankA = PRIORITY_RANK[a.priority] || 99;
    const rankB = PRIORITY_RANK[b.priority] || 99;

    if (rankA !== rankB) {
      return rankA - rankB;
    }

    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

// -------------------- Shared Business Logic --------------------

async function createMaintenanceRequest(rawInput) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const employeeName = typeof input.employeeName === 'string' ? input.employeeName.trim() : '';
  const department = typeof input.department === 'string' ? input.department.trim() : '';
  const location = typeof input.location === 'string' ? input.location.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';

  if (!employeeName || !department || !location || !description) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Please fill in employee name, department, location, and problem description.'
    };
  }

  if (description.length < 5) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Problem description is too short. Please provide at least 5 characters.'
    };
  }

  const analysis = await analyzeMaintenanceRequest({
    employeeName,
    department,
    location,
    description
  });

  const requests = await readRequests();
  const newRequest = {
    id: generateUniqueId(requests),
    employeeName,
    department,
    location,
    description,
    category: analysis.category,
    priority: analysis.priority,
    severity_reason: analysis.severity_reason,
    suggested_action: analysis.suggested_action,
    safety_warning: analysis.safety_warning,
    ai_available: analysis.ai_available,
    status: 'Pending',
    createdAt: new Date().toISOString()
  };

  requests.push(newRequest);
  await writeRequests(requests);

  return { ok: true, statusCode: 201, request: newRequest };
}

async function listMaintenanceRequests() {
  const requests = await readRequests();
  return { ok: true, statusCode: 200, requests: sortRequestsByPriority(requests) };
}

async function updateMaintenanceRequestStatus(requestId, rawStatus) {
  const nextStatus = typeof rawStatus === 'string' ? rawStatus.trim() : '';

  if (!ALLOWED_STATUSES.includes(nextStatus)) {
    return {
      ok: false,
      statusCode: 400,
      error: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(', ')}.`
    };
  }

  const requests = await readRequests();
  const target = requests.find((item) => item.id === requestId);

  if (!target) {
    return {
      ok: false,
      statusCode: 404,
      error: `Request "${requestId}" not found.`
    };
  }

  target.status = nextStatus;
  target.updatedAt = new Date().toISOString();
  await writeRequests(requests);

  return { ok: true, statusCode: 200, request: target };
}

async function getMaintenanceRequestById(requestId) {
  const requests = await readRequests();
  const found = requests.find((item) => item.id === requestId);

  if (!found) {
    return {
      ok: false,
      statusCode: 404,
      error: `Request "${requestId}" not found.`
    };
  }

  return { ok: true, statusCode: 200, request: found };
}

// -------------------- Express API Routes (4 Routes) --------------------

app.post('/api/requests', async (req, res) => {
  try {
    const result = await createMaintenanceRequest(req.body);
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.status(201).json({ request: result.request });
  } catch (error) {
    console.error('Error creating maintenance request:', error);
    return res.status(500).json({ error: 'Failed to save maintenance request.' });
  }
});

app.get('/api/requests', async (_req, res) => {
  try {
    const result = await listMaintenanceRequests();
    return res.json({ requests: result.requests });
  } catch (error) {
    console.error('Error loading requests:', error);
    return res.status(500).json({ error: 'Failed to load maintenance requests.' });
  }
});

app.patch('/api/requests/:id/status', async (req, res) => {
  try {
    const result = await updateMaintenanceRequestStatus(req.params.id, req.body.status);
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json({ request: result.request });
  } catch (error) {
    console.error('Error updating status:', error);
    return res.status(500).json({ error: 'Failed to update request status.' });
  }
});

app.get('/api/requests/:id', async (req, res) => {
  try {
    const result = await getMaintenanceRequestById(req.params.id);
    if (!result.ok) {
      return res.status(result.statusCode).json({ error: result.error });
    }
    return res.json({ request: result.request });
  } catch (error) {
    console.error('Error reading single request:', error);
    return res.status(500).json({ error: 'Failed to read maintenance request.' });
  }
});

// -------------------- Start Server / Electron Desktop App --------------------

ensureStorageFile();

function startExpressServer(preferredPort) {
  return new Promise((resolve, reject) => {
    const server = app.listen(preferredPort, '127.0.0.1', () => resolve(server));
    server.once('error', (err) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        const fallbackServer = app.listen(0, '127.0.0.1', () => resolve(fallbackServer));
        fallbackServer.once('error', reject);
        return;
      }
      reject(err);
    });
  });
}

if (process.versions.electron) {
  const { app: electronApp, BrowserWindow, ipcMain } = require('electron');
  let localServer = null;
  let mainWindow = null;

  // Register IPC handlers used by preload.js -> renderer.js
  ipcMain.handle('requests:list', async () => listMaintenanceRequests());
  ipcMain.handle('requests:get', async (_event, id) => {
    if (typeof id !== 'string') {
      return { ok: false, error: 'Invalid request ID.' };
    }
    return getMaintenanceRequestById(id);
  });
  ipcMain.handle('requests:create', async (_event, payload) => createMaintenanceRequest(payload));
  ipcMain.handle('requests:update-status', async (_event, payload) => {
    if (!payload || typeof payload.id !== 'string') {
      return { ok: false, error: 'Invalid request ID.' };
    }
    return updateMaintenanceRequestStatus(payload.id, payload.status);
  });

  electronApp.whenReady().then(async () => {
    localServer = await startExpressServer(PORT);

    mainWindow = new BrowserWindow({
      width: 1050,
      height: 780,
      minWidth: 820,
      minHeight: 600,
      title: 'Office Maintenance Prioritizer',
      webPreferences: {
        preload: path.join(__dirname, 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });

    await mainWindow.loadFile(path.join(__dirname, 'public', 'index.html'));

    if (process.env.OFFICE_SMOKE_TEST === '1') {
      const check = await mainWindow.webContents.executeJavaScript(`
        (async () => {
          const hasPreloadBridge = typeof window.officeApp === 'object' && window.officeApp !== null;
          const hasNodeRequire = typeof window.require !== 'undefined';
          const listRes = hasPreloadBridge ? await window.officeApp.listRequests() : null;
          return {
            hasPreloadBridge,
            hasNodeRequire,
            listOk: Boolean(listRes && listRes.ok && Array.isArray(listRes.requests))
          };
        })()
      `);
      console.log('ELECTRON_IPC_RESULT:', JSON.stringify(check));
      const ok = check.hasPreloadBridge && !check.hasNodeRequire && check.listOk;
      if (localServer) {
        localServer.close();
      }
      electronApp.exit(ok ? 0 : 1);
    }

    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  });

  electronApp.on('before-quit', () => {
    if (localServer) {
      localServer.close();
      localServer = null;
    }
  });

  electronApp.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      electronApp.quit();
    }
  });
} else if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Office Maintenance Prioritizer running at http://localhost:${PORT}`);
  });
}

module.exports = { app, ensureStorageFile, readRequests, writeRequests };
