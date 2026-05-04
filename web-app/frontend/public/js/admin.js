// Configuration - Use relative URL for local, or EC2 URL for remote
const API_BASE_URL = '/api';  // Works with local backend at localhost:3000

// State
let savedWebsites = [];
let activeSessions = [];
let currentUser = null;
let extensionInstalled = false;
let savedSessions = []; // For compatibility with launch function

// --- User Management Functions ---

async function loadUsers() {
    try {
        const token = localStorage.getItem('neo_token');
        const response = await fetch(`${API_BASE_URL}/users`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();
        return data.users || [];
    } catch (error) {
        console.error('Error loading users:', error);
        return [];
    }
}

async function deleteUser(userId, username) {
    if (!confirm(`Are you sure you want to delete user "${username}"?\n\nThis will also delete all their saved profiles and data.`)) {
        return;
    }

    try {
        showLoading();
        const token = localStorage.getItem('neo_token');
        console.log('Deleting user:', userId, username);
        console.log('Using token:', token ? 'present' : 'missing');

        const response = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });

        console.log('Delete response status:', response.status);
        const result = await response.json();
        console.log('Delete result:', result);

        if (response.ok && result.success) {
            showToast(`User "${username}" deleted successfully`, 'success');
            renderUserManagement();
        } else {
            showToast(result.error || 'Failed to delete user', 'error');
        }
    } catch (error) {
        console.error('Delete error:', error);
        showToast(`Error: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Make deleteUser globally accessible
window.deleteUser = deleteUser;

async function renderUserManagement() {
    const container = document.getElementById('userManagementList');
    if (!container) return;

    const users = await loadUsers();

    if (users.length === 0) {
        container.innerHTML = '<p class="empty-state">No users found</p>';
        return;
    }

    // First user in the list is considered admin (first registered)
    const adminUserId = users.length > 0 ? users[0].id : null;

    container.innerHTML = users.map((user, index) => {
        const isAdmin = index === 0; // First user is admin
        return `
        <div class="user-card" data-user-id="${user.id}">
            <div class="user-info">
                <span class="user-icon">👤</span>
                <span class="user-name">${user.username}</span>
                ${isAdmin ? '<span class="admin-badge">ADMIN</span>' : ''}
            </div>
            <div class="user-actions">
                ${!isAdmin ? `
                    <button class="btn btn-danger btn-sm" onclick="deleteUser('${user.id}', '${user.username.replace(/'/g, "\\'")}')">
                        🗑️ Delete
                    </button>
                ` : '<span class="protected-badge">Protected</span>'}
            </div>
        </div>
    `}).join('');
}

// Check for Neo Extension
function checkExtension() {
    return new Promise((resolve) => {
        if (window.NEO_EXTENSION_INSTALLED) {
            extensionInstalled = true;
            console.log('Neo Extension detected via flag');
            resolve(true);
            return;
        }
        const handler = (event) => {
            if (event.detail && event.detail.installed) {
                extensionInstalled = true;
                console.log('Neo Extension detected:', event.detail.version);
                window.removeEventListener('neo-extension-status', handler);
                resolve(true);
            }
        };
        window.addEventListener('neo-extension-status', handler);
        window.dispatchEvent(new CustomEvent('neo-check-extension'));
        setTimeout(() => {
            window.removeEventListener('neo-extension-status', handler);
            if (!extensionInstalled) resolve(false);
        }, 500);
    });
}

// Launch via extension
function launchViaExtension(data) {
    return new Promise((resolve, reject) => {
        const handler = (event) => {
            window.removeEventListener('neo-launch-result', handler);
            if (event.detail.success) resolve(event.detail);
            else reject(new Error(event.detail.error || 'Launch failed'));
        };
        window.addEventListener('neo-launch-result', handler);
        window.dispatchEvent(new CustomEvent('neo-launch-session', { detail: data }));
        setTimeout(() => {
            window.removeEventListener('neo-launch-result', handler);
            reject(new Error('Extension timeout'));
        }, 10000);
    });
}

// Show extension install prompt
function showExtensionPrompt() {
    const modal = document.createElement('div');
    modal.className = 'extension-modal';
    modal.innerHTML = `
        <div class="extension-modal-content">
            <h2>Neo Extension Required</h2>
            <p>To launch sessions directly in your browser, please install the Neo Session Launcher extension.</p>
            <div class="extension-steps">
                <div class="step"><span class="step-num">1</span><span>Download the extension</span></div>
                <div class="step"><span class="step-num">2</span><span>Open Chrome: <code>chrome://extensions</code></span></div>
                <div class="step"><span class="step-num">3</span><span>Enable "Developer mode"</span></div>
                <div class="step"><span class="step-num">4</span><span>Click "Load unpacked" and select folder</span></div>
                <div class="step"><span class="step-num">5</span><span>Refresh this page</span></div>
            </div>
            <div class="extension-buttons">
                <button class="btn-download" onclick="window.open('/neo-extension.zip', '_blank')">Download Extension</button>
                <button class="btn-close" onclick="this.closest('.extension-modal').remove()">Close</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
}

// DOM Elements
const addCookieForm = document.getElementById('addCookieForm');
const addSessionForm = document.getElementById('addSessionForm');
const websitesList = document.getElementById('websitesList');
const sessionsList = document.getElementById('sessionsList');
const refreshBtn = document.getElementById('refreshBtn');
const refreshSessionsBtn = document.getElementById('refreshSessionsBtn');
const loadingOverlay = document.getElementById('loadingOverlay');
const toast = document.getElementById('toast');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    checkAuth();
    setupLogout();
    loadSavedWebsites();
    loadActiveSessions();
    attachEventListeners();

    // Load user management section
    renderUserManagement();

    // Check for Neo Extension
    await checkExtension();
    if (extensionInstalled) {
        console.log('Neo Extension is ready for launching sessions');
    }
});

// --- Auth Logic ---

function checkAuth() {
    const token = localStorage.getItem('neo_token');
    const user = localStorage.getItem('neo_user');

    if (!token) {
        window.location.href = 'index.html';
        return;
    }
    currentUser = user;

    // Update header with username
    const header = document.querySelector('header h1');
    if (header) {
        const userSpan = document.createElement('span');
        userSpan.style.fontSize = '0.5em';
        userSpan.style.marginLeft = '10px';
        userSpan.style.color = '#666';
        userSpan.textContent = `(User: ${user})`;
        header.appendChild(userSpan);
    }
}

function setupLogout() {
    const header = document.querySelector('header');
    if (header) {
        const logoutBtn = document.createElement('button');
        logoutBtn.textContent = 'Logout';
        logoutBtn.className = 'btn btn-danger';
        logoutBtn.style.float = 'right';
        logoutBtn.style.marginTop = '-40px'; // Quick hack to align with h1
        logoutBtn.onclick = handleLogout;
        header.appendChild(logoutBtn);
    }
}

function handleLogout() {
    localStorage.removeItem('neo_token');
    localStorage.removeItem('neo_user');
    window.location.href = 'index.html';
}

// Event Listeners
function attachEventListeners() {
    if (addCookieForm) addCookieForm.addEventListener('submit', handleAddCookie);
    if (addSessionForm) addSessionForm.addEventListener('submit', handleAddSession);
    if (refreshBtn) refreshBtn.addEventListener('click', loadSavedWebsites);
    if (refreshSessionsBtn) refreshSessionsBtn.addEventListener('click', loadActiveSessions);

    // Use event delegation for dynamically created buttons
    websitesList.addEventListener('click', (e) => {
        const target = e.target.closest('button');
        if (!target) return;

        const id = target.getAttribute('data-id');
        if (!id) return;

        if (target.classList.contains('launch-btn')) {
            e.preventDefault();
            launchWebsite(id);
        } else if (target.classList.contains('view-btn')) {
            e.preventDefault();
            viewCookies(id);
        } else if (target.classList.contains('delete-btn')) {
            // Delete is handled by the renderWebsites function's onclick
        } else if (target.classList.contains('edit-btn')) {
            // Edit is handled by the renderWebsites function's onclick
        }
    });

    // Event delegation for session close buttons (for active sessions)
    if (sessionsList) {
        sessionsList.addEventListener('click', (e) => {
            const target = e.target.closest('button');
            if (!target) return;

            if (target.classList.contains('close-session-btn')) {
                e.preventDefault();
                const sessionId = target.getAttribute('data-session-id') ||
                    target.closest('.session-item')?.getAttribute('data-id');
                if (sessionId) {
                    closeSession(sessionId);
                }
            }
        });
    }
}

// Show/Hide Loading
function showLoading() {
    if (loadingOverlay) loadingOverlay.classList.remove('hidden');
}

function hideLoading() {
    if (loadingOverlay) loadingOverlay.classList.add('hidden');
}

// Toast Notifications
function showToast(message, type = 'info') {
    if (!toast) return;
    toast.textContent = message;
    toast.className = `toast ${type} show`;

    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// API Calls
async function apiCall(endpoint, options = {}) {
    try {
        const token = localStorage.getItem('neo_token');
        if (!token) {
            throw new Error('No authentication token found');
        }

        // Create AbortController for timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        };

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            headers,
            signal: controller.signal,
            ...options
        });

        clearTimeout(timeoutId);

        if (response.status === 401 || response.status === 403) {
            handleLogout();
            throw new Error('Session expired. Please login again.');
        }

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || 'API request failed');
        }

        return data;
    } catch (error) {
        console.error('API Error:', error);
        if (error.name === 'AbortError') {
            throw new Error('Request timeout');
        }
        throw error;
    }
}

// --- Cookie Logic ---

// Handle Add/Update Cookie Form
async function handleAddCookie(e) {
    e.preventDefault();

    const websiteName = document.getElementById('websiteName').value.trim();
    const websiteUrl = document.getElementById('websiteUrl').value.trim();
    let encodedCookiesInput = document.getElementById('encodedCookies').value.trim();
    const editId = addCookieForm.getAttribute('data-edit-id');

    if (!websiteName || !websiteUrl || !encodedCookiesInput) {
        showToast('Please fill in all fields', 'error');
        return;
    }

    showLoading();

    try {
        // Parse and re-encode cookies to ensure valid format for backend
        // The backend expects a Base64 encoded JSON array of cookies
        const parsedCookies = parseCookieInput(encodedCookiesInput);
        const encodedCookies = btoa(JSON.stringify(parsedCookies));

        let result;
        if (editId) {
            // Update existing
            result = await apiCall(`/items/c/${editId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    websiteName,
                    websiteUrl,
                    encodedCookies
                })
            });
            showToast(`✓ Config updated for ${websiteName}`, 'success');
            cancelEdit(); // Reset form mode
        } else {
            // Create new
            result = await apiCall('/items/c', {
                method: 'POST',
                body: JSON.stringify({
                    websiteName,
                    websiteUrl,
                    encodedCookies
                })
            });
            showToast(`✓ Config saved for ${websiteName}`, 'success');
            addCookieForm.reset();
        }

        // Reload items
        await loadSavedWebsites();
    } catch (error) {
        console.error('Save error:', error);
        showToast(`Failed to save cookies: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// --- Session Logic ---

async function handleAddSession(e) {
    e.preventDefault();

    const websiteName = document.getElementById('sessionName').value.trim();
    const encryptedSession = document.getElementById('encryptedSession').value.trim();
    const editId = addSessionForm.getAttribute('data-edit-id');

    if (!websiteName || !encryptedSession) {
        showToast('Please fill in all fields', 'error');
        return;
    }

    showLoading();

    try {
        let result;
        if (editId) {
            // Update existing
            result = await apiCall(`/sessions/${editId}`, {
                method: 'PUT',
                body: JSON.stringify({
                    websiteName,
                    encryptedSession
                })
            });
            showToast(`✓ Config updated for ${websiteName}`, 'success');
            cancelSessionEdit();
        } else {
            // Create new
            result = await apiCall('/sessions', {
                method: 'POST',
                body: JSON.stringify({
                    websiteName,
                    encryptedSession
                })
            });
            showToast(`✓ Config saved for ${websiteName}`, 'success');
            addSessionForm.reset();
        }

        // Reload websites (which now includes sessions)
        await loadSavedWebsites();
    } catch (error) {
        showToast(`Failed to save profile: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// --- Data Loading & Rendering ---

// Load Saved Websites (now also loads saved sessions)
async function loadSavedWebsites() {
    try {
        // Assuming the /cookies endpoint now returns both cookies and sessions
        const result = await apiCall('/cookies');
        savedWebsites = result.cookies || [];
        savedSessions = result.sessions || []; // Populate savedSessions
        renderWebsites();
    } catch (error) {
        showToast(`Failed to load websites: ${error.message}`, 'error');
        if (websitesList) websitesList.innerHTML = '<p class="no-data">Failed to load websites</p>';
    }
}

// Render Websites (now renders both cookies and sessions)
function renderWebsites() {
    if (!websitesList) return;

    const allItems = [
        ...savedWebsites.map(w => ({ ...w, type: 'cookie' })),
        ...savedSessions.map(s => ({ ...s, type: 'session' }))
    ];

    if (allItems.length === 0) {
        websitesList.innerHTML = '<p class="no-data">No saved websites yet. Add one above!</p>';
        return;
    }

    // Sort by creation date (newest first)
    allItems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    websitesList.innerHTML = allItems.map(item => {
        const isSession = item.type === 'session';
        const typeLabel = isSession ? 'Profile B' : 'Profile A';
        const editFn = isSession ? `editSession('${item.id}')` : `editWebsite('${item.id}')`;
        const deleteFn = isSession ? `deleteSession('${item.id}')` : `deleteWebsite('${item.id}')`;
        const viewBtnHtml = !isSession ? `
            <button
                class="btn btn-warning view-btn"
                data-id="${item.id}"
                onclick="viewCookies('${item.id}')"
            >
                👁️ View
            </button>
        ` : '';
        const websiteUrlDisplay = isSession ? '' : `<p class="url">${escapeHtml(item.websiteUrl)}</p>`;
        const cookieCountDisplay = isSession ? '' : `
            <div class="meta-item">
                <div class="meta-label">Cookies:</div>
                <div class="meta-value">${item.cookieCount} stored</div>
            </div>
        `;
        const domainDisplay = isSession ? '' : `
            <div class="meta-item">
                <div class="meta-label">Domain:</div>
                <div class="meta-value">${escapeHtml(item.domain)}</div>
            </div>
        `;


        return `
        <div class="website-item ${isSession ? 'session-item-card' : ''}" data-id="${item.id}">
            <div class="website-header">
                <div class="website-info">
                    <h3>
                        <button
                            class="btn-link launch-link"
                            onclick="launchWebsite('${item.id}')"
                            title="Click to Launch"
                        >
                            ${escapeHtml(item.websiteName)} 🚀
                        </button>
                        <span class="badge ${isSession ? 'badge-session' : 'badge-cookie'}">${typeLabel}</span>
                    </h3>
                    ${websiteUrlDisplay}
                </div>
                <div class="website-actions">
                    <button
                        class="btn btn-success launch-btn"
                        data-id="${item.id}"
                        onclick="launchWebsite('${item.id}')"
                    >
                        🚀 Launch
                    </button>
                    <button
                        class="btn btn-secondary edit-btn"
                        data-id="${item.id}"
                        onclick="${editFn}"
                    >
                        ✏️ Edit
                    </button>
                    ${viewBtnHtml}
                    <button
                        class="btn btn-danger delete-btn"
                        data-id="${item.id}"
                        onclick="${deleteFn}"
                    >
                        🗑️
                    </button>
                </div>
            </div>
            <div class="website-meta">
                ${cookieCountDisplay}
                ${domainDisplay}
                <div class="meta-item">
                    <div class="meta-label">Created:</div>
                    <div class="meta-value">${formatDate(item.createdAt)}</div>
                </div>
                <div class="meta-item">
                    <div class="meta-label">Last Used:</div>
                    <div class="meta-value">${item.lastUsed ? formatDate(item.lastUsed) : 'Never'}</div>
                </div>
            </div>
        </div>
    `;
    }).join('');
}

// --- Edit Functions ---

// Edit Website (Cookie)
async function editWebsite(id) {
    const website = savedWebsites.find(w => w.id === id);
    if (!website) return;

    // Populate form
    document.getElementById('websiteName').value = website.websiteName;
    document.getElementById('websiteUrl').value = website.websiteUrl;

    showLoading();
    try {
        const result = await apiCall(`/cookies/${id}`);
        document.getElementById('encodedCookies').value = result.data.encodedCookies;

        // Set edit mode
        addCookieForm.setAttribute('data-edit-id', id);

        const submitBtn = addCookieForm.querySelector('button[type="submit"]');
        submitBtn.innerHTML = '💾 Update Config';
        submitBtn.classList.remove('btn-primary');
        submitBtn.classList.add('btn-warning');

        // Add cancel button if not exists
        if (!document.getElementById('cancelEditBtn')) {
            const cancelBtn = document.createElement('button');
            cancelBtn.id = 'cancelEditBtn';
            cancelBtn.type = 'button';
            cancelBtn.className = 'btn btn-secondary';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.style.marginLeft = '10px';
            cancelBtn.onclick = cancelEdit;
            submitBtn.parentNode.appendChild(cancelBtn);
        }

        // Scroll to form
        document.querySelector('.add-sections-container').scrollIntoView({ behavior: 'smooth' });

    } catch (error) {
        showToast(`Failed to load details for editing: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Edit Session
async function editSession(id) {
    const session = savedSessions.find(s => s.id === id);
    if (!session) return;

    document.getElementById('sessionName').value = session.websiteName;

    showLoading();
    try {
        const result = await apiCall(`/sessions/${id}`);
        document.getElementById('encryptedSession').value = result.data.encryptedSession;

        addSessionForm.setAttribute('data-edit-id', id);

        const submitBtn = addSessionForm.querySelector('button[type="submit"]');
        submitBtn.innerHTML = '🔐 Update Profile';
        submitBtn.classList.remove('btn-primary');
        submitBtn.classList.add('btn-warning');

        if (!document.getElementById('cancelSessionEditBtn')) {
            const cancelBtn = document.createElement('button');
            cancelBtn.id = 'cancelSessionEditBtn';
            cancelBtn.type = 'button';
            cancelBtn.className = 'btn btn-secondary';
            cancelBtn.textContent = 'Cancel';
            cancelBtn.style.marginLeft = '10px';
            cancelBtn.onclick = cancelSessionEdit;
            submitBtn.parentNode.appendChild(cancelBtn);
        }

        document.querySelector('.add-sections-container').scrollIntoView({ behavior: 'smooth' });

    } catch (error) {
        showToast(`Failed to load details: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

function cancelEdit() {
    addCookieForm.removeAttribute('data-edit-id');
    addCookieForm.reset();

    // Reset button text
    const submitBtn = addCookieForm.querySelector('button[type="submit"]');
    submitBtn.innerHTML = '💾 Save Config';
    submitBtn.classList.remove('btn-warning');
    submitBtn.classList.add('btn-primary');

    // Remove cancel button if exists
    const cancelBtn = document.getElementById('cancelEditBtn');
    if (cancelBtn) cancelBtn.remove();
}

function cancelSessionEdit() {
    addSessionForm.removeAttribute('data-edit-id');
    addSessionForm.reset();

    const submitBtn = addSessionForm.querySelector('button[type="submit"]');
    submitBtn.innerHTML = '🔐 Save Profile';
    submitBtn.classList.remove('btn-warning');
    submitBtn.classList.add('btn-primary');

    const cancelBtn = document.getElementById('cancelSessionEditBtn');
    if (cancelBtn) cancelBtn.remove();
}

// --- Delete Functions ---

// Delete Website (Cookie)
async function deleteWebsite(id) {
    const website = savedWebsites.find(w => w.id === id);
    if (!website) return;

    const confirmDelete = confirm(
        `Are you sure you want to delete config for ${website.websiteName}?`
    );

    if (!confirmDelete) return;

    showLoading();

    try {
        await apiCall(`/cookies/${id}`, {
            method: 'DELETE'
        });

        showToast(`✓ Deleted config for ${website.websiteName}`, 'success');
        await loadSavedWebsites();
    } catch (error) {
        showToast(`Failed to delete: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// Delete Session
async function deleteSession(id) {
    const session = savedSessions.find(s => s.id === id);
    if (!session) return;

    const confirmDelete = confirm(
        `Are you sure you want to delete the profile for ${session.websiteName}?`
    );

    if (!confirmDelete) return;

    showLoading();
    try {
        await apiCall(`/sessions/${id}`, { method: 'DELETE' });
        showToast('Config deleted successfully', 'success');
        await loadSavedWebsites(); // Reload combined list
    } catch (error) {
        showToast(`Failed to delete: ${error.message}`, 'error');
    } finally {
        hideLoading();
    }
}

// --- Launch Function ---

// Launch Website with Cookies or Session
async function launchWebsite(id) {
    console.log('Launch website called with ID:', id);

    const item = savedWebsites.find(w => w.id === id) || savedSessions.find(s => s.id === id);
    if (!item) {
        console.error('Item not found for ID:', id);
        showToast('Item not found. Please refresh the page.', 'error');
        return;
    }

    showLoading();

    try {
        // Check if extension is installed
        if (!extensionInstalled) {
            await checkExtension();
        }

        if (extensionInstalled) {
            // Use extension to launch directly in user's browser
            console.log('Launching via Neo Extension...', { id, websiteName: item.websiteName });

            // Get full profile data from API (including cookies)
            // Use correct endpoints: /cookies/:id for cookies, /sessions/:id for sessions
            let endpoint = `/cookies/${id}`;
            if (item.type === 'session') {
                endpoint = `/sessions/${id}`;
            }

            // Fetch the full data including cookies from the API
            console.log('Fetching cookie data from:', endpoint);
            const response = await apiCall(endpoint);
            console.log('API response:', response);

            // API returns { data: {...} } format (no success field)
            if (!response || !response.data) {
                throw new Error('Failed to fetch profile data from server');
            }

            const sessionData = response.data;
            const cookies = sessionData.cookies || [];

            console.log('Cookies retrieved:', cookies.length, 'cookies');

            if (cookies.length === 0) {
                console.warn('No data found for this session');
                showToast('Warning: No data found for this session', 'warning');
            }

            const launchData = {
                websiteName: item.websiteName || sessionData.websiteName,
                websiteUrl: sessionData.websiteUrl || item.websiteUrl || item.url,
                cookies: cookies
            };

            console.log('Sending to extension:', { ...launchData, cookies: `${cookies.length} cookies` });

            // Launch via extension
            const result = await launchViaExtension(launchData);

            console.log('Extension launch result:', result);
            showToast(`Launched ${item.websiteName} in new browser tab!`, 'success');

            // Update last used timestamp
            setTimeout(async () => {
                await loadSavedWebsites();
            }, 1000);

        } else {
            // Extension not installed - show install prompt
            hideLoading();
            showExtensionPrompt();
            return;
        }
    } catch (error) {
        console.error('Launch error:', error);
        const errorMessage = error.message || 'Failed to launch browser.';
        showToast(`Failed to launch: ${errorMessage}`, 'error');
    } finally {
        hideLoading();
    }
}

// Helper to safely decode base64 (handles padding and URL-safe characters)
function safeBase64Decode(str) {
    try {
        // Replace URL-safe characters
        let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
        // Add padding if needed
        while (base64.length % 4) {
            base64 += '=';
        }
        return atob(base64);
    } catch (e) {
        console.error('Base64 decode error for:', str.substring(0, 30) + '...', e.message);
        throw new Error('Invalid base64 string');
    }
}

// Helper to parse various cookie formats
function parseCookieInput(input) {
    if (!input || typeof input !== 'string') return [];

    input = input.trim();

    // 0. Pre-processing: If input is a single Base64 string, decode it first
    if (!input.includes(';') && !input.includes(' ') && input.startsWith('eyJ')) {
        try {
            const decoded = atob(input);
            // If decoding worked and looks like it contains JSON, use the decoded string
            if (decoded.includes('{') && decoded.includes('}')) {
                console.log('Successfully decoded Base64 input blob');
                input = decoded;
            }
        } catch (e) {
            // Not a valid base64 string, continue with original input
        }
    }

    // 1. Try parsing as standard JSON array
    try {
        const parsed = JSON.parse(input);
        if (Array.isArray(parsed)) return parsed;
        if (typeof parsed === 'object') return [parsed];
    } catch (e) {
        // Continue
    }

    // 2. Try parsing semicolon-separated parts or concatenated JSONs
    let parts = [];
    if (input.includes(';')) {
        parts = input.split(';');
    } else if (input.includes('}{')) {
        // Handle concatenated JSONs like {"a":1}{"b":2}
        const rawParts = input.split('}{');
        parts = rawParts.map((p, i) => {
            if (i === 0) return p + '}';
            if (i === rawParts.length - 1) return '{' + p;
            return '{' + p + '}';
        });
    }

    if (parts.length > 0) {
        const cookies = [];
        for (let part of parts) {
            part = part.trim();
            if (!part) continue;

            try {
                // Try decoding Base64 first if it looks like Base64
                if (part.startsWith('eyJ')) {
                    try {
                        const decoded = atob(part);
                        const cookie = JSON.parse(decoded);
                        cookies.push(cookie);
                        continue;
                    } catch (e) { }
                }

                // Try parsing as raw JSON
                const cookie = JSON.parse(part);
                cookies.push(cookie);
            } catch (err) {
                console.warn('Skipping invalid cookie part:', part);
            }
        }

        if (cookies.length > 0) return cookies;
    }

    // 3. Regex fallback for {"..."} pattern (most robust for mixed content)
    try {
        const matches = input.match(/\{.*?\}/g);
        if (matches && matches.length > 0) {
            const cookies = [];
            for (const match of matches) {
                try {
                    cookies.push(JSON.parse(match));
                } catch (e) { }
            }
            if (cookies.length > 0) return cookies;
        }
    } catch (e4) {
        console.error('Regex extraction failed:', e4);
    }

    throw new Error('Invalid cookie format. Supported formats: JSON Array, Semicolon-separated JSON, or Base64 encoded string.');
}



// View Cookies (specific to cookie items)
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

// Load Active Sessions
async function loadActiveSessions() {
    try {
        const result = await apiCall('/active-sessions'); // Updated endpoint
        activeSessions = result.sessions;
        renderSessions();
    } catch (error) {
        showToast(`Failed to load sessions: ${error.message}`, 'error');
        if (sessionsList) sessionsList.innerHTML = '<p class="no-data">Failed to load sessions</p>';
    }
}

// Render Sessions
function renderSessions() {
    if (!sessionsList) return;

    if (activeSessions.length === 0) {
        sessionsList.innerHTML = '<p class="no-data">No active sessions</p>';
        return;
    }

    sessionsList.innerHTML = activeSessions.map(session => `
        <div class="session-item">
            <div class="session-info">
                <h4>${escapeHtml(session.websiteName)}</h4>
                <p class="session-id">ID: ${session.id}</p>
                <p class="url">${escapeHtml(session.websiteUrl)}</p>
            </div>
            <button
                class="btn btn-danger btn-sm"
                onclick="closeSession('${session.id}')"
            >
                Close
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

// Make functions globally accessible for onclick handlers
window.launchWebsite = launchWebsite;
window.viewCookies = viewCookies;
window.deleteWebsite = deleteWebsite;
window.closeSession = closeSession;
window.editWebsite = editWebsite;
window.cancelEdit = cancelEdit;

// Export for debugging
window.neoApp = {
    loadSavedWebsites,
    loadActiveSessions,
    launchWebsite,
    viewCookies,
    deleteWebsite,
    closeSession,
    editWebsite,
    cancelEdit
};
