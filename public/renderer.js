'use strict';

/**
 * renderer.js — Frontend UI Logic (Electron Renderer Process)
 *
 * Communicates with the Main Process safely through window.officeApp
 * (exposed by preload.js), with a fetch() fallback if opened in a browser.
 */

const form = document.getElementById('request-form');
const submitBtn = document.getElementById('submit-btn');
const loadingEl = document.getElementById('loading-indicator');
const messageEl = document.getElementById('form-message');
const listEl = document.getElementById('requests-list');

// -------------------- API Bridge Helpers --------------------

async function apiListRequests() {
  if (window.officeApp) {
    return window.officeApp.listRequests();
  }
  const response = await fetch('/api/requests');
  const data = await response.json();
  return { ok: response.ok, ...data };
}

async function apiCreateRequest(payload) {
  if (window.officeApp) {
    return window.officeApp.createRequest(payload);
  }
  const response = await fetch('/api/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json();
  return { ok: response.ok, ...data };
}

async function apiUpdateStatus(requestId, status) {
  if (window.officeApp) {
    return window.officeApp.updateRequestStatus(requestId, status);
  }
  const response = await fetch('/api/requests/' + encodeURIComponent(requestId) + '/status', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  });
  const data = await response.json();
  return { ok: response.ok, ...data };
}

// -------------------- UI Helpers --------------------

function showMessage(text, type) {
  messageEl.textContent = text;
  messageEl.className = 'message ' + type;
}

function clearMessage() {
  messageEl.textContent = '';
  messageEl.className = 'message';
}

async function loadRequests() {
  try {
    const data = await apiListRequests();
    if (!data.ok) {
      listEl.textContent = data.error || 'Could not load maintenance requests.';
      return;
    }
    renderRequests(data.requests || []);
  } catch (error) {
    listEl.textContent = 'Error while loading maintenance requests.';
  }
}

function renderRequests(requests) {
  listEl.innerHTML = '';

  if (requests.length === 0) {
    listEl.textContent = 'No maintenance requests submitted yet.';
    return;
  }

  for (const req of requests) {
    const card = document.createElement('div');
    card.className = 'request-item';

    const topRow = document.createElement('div');
    topRow.className = 'request-top';

    const idTitle = document.createElement('strong');
    idTitle.textContent = req.id + ' — ' + req.employeeName;

    const badges = document.createElement('div');
    badges.className = 'badges';

    const priorityBadge = document.createElement('span');
    priorityBadge.className = 'badge priority-' + req.priority;
    priorityBadge.textContent = req.priority;

    const categoryBadge = document.createElement('span');
    categoryBadge.className = 'badge category-badge';
    categoryBadge.textContent = req.category;

    badges.appendChild(priorityBadge);
    badges.appendChild(categoryBadge);

    if (req.ai_available === false) {
      const aiBadge = document.createElement('span');
      aiBadge.className = 'badge ai-unavailable';
      aiBadge.textContent = 'AI Unavailable (Manual Review)';
      badges.appendChild(aiBadge);
    }

    topRow.appendChild(idTitle);
    topRow.appendChild(badges);

    const meta = document.createElement('div');
    meta.className = 'meta-line';
    meta.textContent =
      'Department: ' + req.department +
      ' | Location: ' + req.location +
      ' | Submitted: ' + new Date(req.createdAt).toLocaleString();

    const desc = document.createElement('div');
    desc.className = 'detail-line';
    const descLabel = document.createElement('strong');
    descLabel.textContent = 'Problem: ';
    desc.appendChild(descLabel);
    desc.appendChild(document.createTextNode(req.description));

    const reason = document.createElement('div');
    reason.className = 'detail-line';
    const reasonLabel = document.createElement('strong');
    reasonLabel.textContent = 'Severity Reason: ';
    reason.appendChild(reasonLabel);
    reason.appendChild(document.createTextNode(req.severity_reason));

    const action = document.createElement('div');
    action.className = 'detail-line';
    const actionLabel = document.createElement('strong');
    actionLabel.textContent = 'Suggested Action: ';
    action.appendChild(actionLabel);
    action.appendChild(document.createTextNode(req.suggested_action));

    const safety = document.createElement('div');
    safety.className = 'detail-line';
    const safetyLabel = document.createElement('strong');
    safetyLabel.textContent = 'Safety Warning: ';
    safety.appendChild(safetyLabel);
    safety.appendChild(document.createTextNode(req.safety_warning));

    const statusRow = document.createElement('div');
    statusRow.className = 'status-row';

    const statusLabel = document.createElement('label');
    statusLabel.textContent = 'Status:';

    const select = document.createElement('select');
    for (const optionValue of ['Pending', 'In Progress', 'Resolved']) {
      const option = document.createElement('option');
      option.value = optionValue;
      option.textContent = optionValue;
      if (req.status === optionValue) {
        option.selected = true;
      }
      select.appendChild(option);
    }

    select.addEventListener('change', async () => {
      await handleStatusChange(req.id, select.value);
    });

    statusRow.appendChild(statusLabel);
    statusRow.appendChild(select);

    card.appendChild(topRow);
    card.appendChild(meta);
    card.appendChild(desc);
    card.appendChild(reason);
    card.appendChild(action);
    card.appendChild(safety);
    card.appendChild(statusRow);

    listEl.appendChild(card);
  }
}

async function handleStatusChange(requestId, newStatus) {
  try {
    const data = await apiUpdateStatus(requestId, newStatus);
    if (!data.ok) {
      showMessage(data.error || 'Could not update status.', 'error');
      await loadRequests();
      return;
    }
    showMessage('Updated ' + requestId + ' status to ' + newStatus + '.', 'success');
    await loadRequests();
  } catch (error) {
    showMessage('Error while updating status.', 'error');
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const payload = {
    employeeName: document.getElementById('employeeName').value,
    department: document.getElementById('department').value,
    location: document.getElementById('location').value,
    description: document.getElementById('description').value
  };

  submitBtn.disabled = true;
  loadingEl.classList.add('visible');

  try {
    const data = await apiCreateRequest(payload);
    if (!data.ok) {
      showMessage(data.error || 'Failed to submit request.', 'error');
      return;
    }

    form.reset();
    const note = data.request.ai_available
      ? 'Request ' + data.request.id + ' analyzed by Gemini (' + data.request.priority + ' priority).'
      : 'Request ' + data.request.id + ' saved! Gemini AI was unavailable, so it was marked Medium for manual review.';
    showMessage(note, 'success');
    await loadRequests();
  } catch (error) {
    showMessage('Could not submit maintenance request.', 'error');
  } finally {
    submitBtn.disabled = false;
    loadingEl.classList.remove('visible');
  }
});

// Load saved requests as soon as the desktop window opens
loadRequests();
