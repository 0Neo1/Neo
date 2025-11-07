// Configuration
const API_BASE_URL = 'http://localhost:3000/api';

// State
let savedWebsites = [];
let activeSessions = [];

// DOM Elements
const addCookieForm = document.getElementById('addCookieForm');
const websitesList = document.getElementById('websitesList');
const sessionsList = document.getElementById('sessionsList');
const refreshBtn = document.getElementById('refreshBtn');
const refreshSessionsBtn = document.getElementById('refreshSessionsBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const toast = document.getElementById('toast');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadSavedWebsites();
    loadActiveSessions();
    attachEventListeners();
});

// Event Listeners
function attachEventListeners() {
    addCookieForm.addEventListener('submit', handleAddCookie);
    refreshBtn.addEventListener('click', loadSavedWebsites);
    refreshSessionsBtn.addEventListener('click', loadActiveSessions);
}

// Show/Hide Loading
function showLoading() {
    loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
    loadingOverlay.classList.add('hidden');
}

// Toast Notifications
function showToast(message, type = 'info') {
    toast.textContent = message;
    toast.className = `toast ${type} show`;

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// API Calls
async function apiCall(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            },
            ...options
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'API request failed');
        }

        return data;
    } catch (error) {
        console.error('API Error:', error);
        throw error;
    }
}

// Handle Add Cookie Form
async function handleAddCookie(e) {
    e.preventDefault();

    const websiteName = document.getElementById('websiteName').value.trim();
    const websiteUrl = document.getElementById('websiteUrl').value.trim();
    const encodedCookies = document.getElementById('encodedCookies').value.trim();

    if (!websiteName || !websiteUrl || !encodedCookies) {
        showToast('Please fill in all fields', 'error');
        return;
    }

    showLoading();

    try {
        const result = await apiCall('/cookies', {
            method: 'POST',
            body: JSON.stringify({
                websiteName,
                websiteUrl,
                encodedCookies
            })
        });

        showToast(`✓ Cookies saved for ${websiteName}`, 'success');

        // Reset form
        addCookieForm.reset();

        // Reload websites
        await loadSavedWebsites();
    } catch (error) {
        showToast(`Failed to save cookies: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Load Saved Websites
async function loadSavedWebsites() {
    try {
        const result = await apiCall('/cookies');
        savedWebsites = result.cookies;
        renderWebsites();
    } catch (error) {
        showToast(`Failed to load websites: ${error.message}`, 'error');
        websitesList.innerHTML = '<p class="no-data">Failed to load websites</p>';
    }
}

// Render Websites
function renderWebsites() {
    if (savedWebsites.length === 0) {
        websitesList.innerHTML = '<p class="no-data">No saved websites yet. Add one above!</p>';
        return;
    }

    websitesList.innerHTML = savedWebsites.map(website => `
        <div class="website-item" data-id="${website.id}">
            <div class="website-header">
                <div class="website-info">
                    <h3>${escapeHtml(website.websiteName)}</h3>
                    <p class="url">${escapeHtml(website.websiteUrl)}</p>
                </div>
                <div class="website-actions">
                    <button
                        class="btn btn-success launch-btn"
                        data-id="${website.id}"
                        onclick="launchWebsite('${website.id}')"
                    >
                        🚀 Launch Browser
                    </button>
                    <button
                        class="btn btn-warning view-btn"
                        data-id="${website.id}"
                        onclick="viewCookies('${website.id}')"
                    >
                        👁️ View Cookies
                    </button>
                    <button
                        class="btn btn-danger delete-btn"
                        data-id="${website.id}"
                        onclick="deleteWebsite('${website.id}')"
                    >
                        🗑️ Delete
                    </button>
                </div>
            </div>
            <div class="website-meta">
                <div class="meta-item">
                    <div class="meta-label">Cookies:</div>
                    <div class="meta-value">${website.cookieCount} stored</div>
                </div>
                <div class="meta-item">
                    <div class="meta-label">Domain:</div>
                    <div class="meta-value">${escapeHtml(website.domain)}</div>
                </div>
                <div class="meta-item">
                    <div class="meta-label">Created:</div>
                    <div class="meta-value">${formatDate(website.createdAt)}</div>
                </div>
                <div class="meta-item">
                    <div class="meta-label">Last Used:</div>
                    <div class="meta-value">${website.lastUsed ? formatDate(website.lastUsed) : 'Never'}</div>
                </div>
            </div>
        </div>
    `).join('');
}

// Launch Website with Cookies
async function launchWebsite(id) {
    const website = savedWebsites.find(w => w.id === id);
    if (!website) return;

    const confirmLaunch = confirm(
        `Launch browser for ${website.websiteName}?\n\n` +
        `This will open a new browser window with the saved cookies.`
    );

    if (!confirmLaunch) return;

    showLoading();

    try {
        const result = await apiCall('/launch', {
            method: 'POST',
            body: JSON.stringify({ id })
        });

        showToast(
            `✓ Browser launched for ${website.websiteName}! Session ID: ${result.sessionId.substring(0, 8)}...`,
            'success'
        );

        // Reload sessions
        await loadActiveSessions();
    } catch (error) {
        showToast(`Failed to launch browser: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// View Cookies
async function viewCookies(id) {
    showLoading();

    try {
        const result = await apiCall(`/cookies/${id}`);
        const website = result.data;

        // Create a modal-like display
        const cookieInfo = `
Website: ${website.websiteName}
URL: ${website.websiteUrl}
Domain: ${website.domain}
Cookie Count: ${website.cookies.length}

Encoded Cookies (Base64):
${website.encodedCookies}

Decoded Cookies:
${JSON.stringify(website.cookies, null, 2)}
        `.trim();

        // Create a temporary textarea to show the data
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.8);
            z-index: 3000;
            display: flex;
            justify-content: center;
            align-items: center;
            padding: 20px;
        `;

        const content = document.createElement('div');
        content.style.cssText = `
            background: white;
            border-radius: 8px;
            padding: 30px;
            max-width: 800px;
            max-height: 80vh;
            overflow: auto;
            position: relative;
        `;

        const closeBtn = document.createElement('button');
        closeBtn.textContent = '✕ Close';
        closeBtn.className = 'btn btn-danger';
        closeBtn.style.cssText = 'position: absolute; top: 10px; right: 10px;';
        closeBtn.onclick = () => modal.remove();

        const textarea = document.createElement('textarea');
        textarea.value = cookieInfo;
        textarea.style.cssText = `
            width: 100%;
            height: 400px;
            font-family: monospace;
            font-size: 12px;
            border: 2px solid #ddd;
            border-radius: 4px;
            padding: 10px;
            margin-top: 40px;
        `;
        textarea.readOnly = true;

        const copyBtn = document.createElement('button');
        copyBtn.textContent = '📋 Copy Encoded Cookies';
        copyBtn.className = 'btn btn-primary';
        copyBtn.style.cssText = 'width: 100%; margin-top: 10px;';
        copyBtn.onclick = () => {
            navigator.clipboard.writeText(website.encodedCookies);
            showToast('Copied to clipboard!', 'success');
        };

        content.appendChild(closeBtn);
        content.appendChild(textarea);
        content.appendChild(copyBtn);
        modal.appendChild(content);
        document.body.appendChild(modal);

    } catch (error) {
        showToast(`Failed to load cookies: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Delete Website
async function deleteWebsite(id) {
    const website = savedWebsites.find(w => w.id === id);
    if (!website) return;

    const confirmDelete = confirm(
        `Are you sure you want to delete cookies for ${website.websiteName}?\n\n` +
        `This action cannot be undone.`
    );

    if (!confirmDelete) return;

    showLoading();

    try {
        await apiCall(`/cookies/${id}`, {
            method: 'DELETE'
        });

        showToast(`✓ Deleted cookies for ${website.websiteName}`, 'success');
        await loadSavedWebsites();
    } catch (error) {
        showToast(`Failed to delete: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Load Active Sessions
async function loadActiveSessions() {
    try {
        const result = await apiCall('/sessions');
        activeSessions = result.sessions;
        renderSessions();
    } catch (error) {
        showToast(`Failed to load sessions: ${error.message}`, 'error');
        sessionsList.innerHTML = '<p class="no-data">Failed to load sessions</p>';
    }
}

// Render Sessions
function renderSessions() {
    if (activeSessions.length === 0) {
        sessionsList.innerHTML = '<p class="no-data">No active sessions</p>';
        return;
    }

    sessionsList.innerHTML = activeSessions.map(session => `
        <div class="session-item" data-id="${session.sessionId}">
            <div class="session-info">
                <h4>${escapeHtml(session.websiteName)}</h4>
                <p class="session-id">Session ID: ${session.sessionId}</p>
                <p class="url">${escapeHtml(session.websiteUrl)}</p>
            </div>
            <button
                class="btn btn-danger"
                onclick="closeSession('${session.sessionId}')"
            >
                🛑 Close Session
            </button>
        </div>
    `).join('');
}

// Close Session
async function closeSession(sessionId) {
    const confirmClose = confirm('Close this browser session?');
    if (!confirmClose) return;

    showLoading();

    try {
        await apiCall(`/sessions/${sessionId}/close`, {
            method: 'POST'
        });

        showToast('✓ Session closed', 'success');
        await loadActiveSessions();
    } catch (error) {
        showToast(`Failed to close session: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Utility Functions
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Auto-refresh sessions every 30 seconds
setInterval(() => {
    if (activeSessions.length > 0) {
        loadActiveSessions();
    }
}, 30000);

// Export for debugging
window.neoApp = {
    loadSavedWebsites,
    loadActiveSessions,
    launchWebsite,
    viewCookies,
    deleteWebsite,
    closeSession
};
