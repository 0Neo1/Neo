// Configuration - Use relative URL for local, or EC2 URL for remote
const API_BASE_URL = '/api';  // Works with local backend at localhost:3000

// State
let savedWebsites = [];
let savedSessions = [];
let currentUser = null;
let extensionInstalled = false;

// Check for Neo Extension
function checkExtension() {
    return new Promise((resolve) => {
        // Check if extension injected the flag
        if (window.NEO_EXTENSION_INSTALLED) {
            extensionInstalled = true;
            console.log('Neo Extension detected via flag');
            resolve(true);
            return;
        }

        // Listen for extension response
        const handler = (event) => {
            if (event.detail && event.detail.installed) {
                extensionInstalled = true;
                console.log('Neo Extension detected:', event.detail.version);
                window.removeEventListener('neo-extension-status', handler);
                resolve(true);
            }
        };
        window.addEventListener('neo-extension-status', handler);

        // Dispatch check event
        window.dispatchEvent(new CustomEvent('neo-check-extension'));

        // Timeout after 500ms
        setTimeout(() => {
            window.removeEventListener('neo-extension-status', handler);
            if (!extensionInstalled) {
                console.log('Neo Extension not detected');
                resolve(false);
            }
        }, 500);
    });
}

// Launch via extension
function launchViaExtension(data) {
    return new Promise((resolve, reject) => {
        const handler = (event) => {
            window.removeEventListener('neo-launch-result', handler);
            if (event.detail.success) {
                resolve(event.detail);
            } else {
                reject(new Error(event.detail.error || 'Launch failed'));
            }
        };
        window.addEventListener('neo-launch-result', handler);

        // Send launch request to extension
        window.dispatchEvent(new CustomEvent('neo-launch-session', { detail: data }));

        // Timeout after 10 seconds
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
            <p>To launch profiles directly in your browser, please install the Neo Launcher extension.</p>
            <div class="extension-steps">
                <div class="step">
                    <span class="step-num">1</span>
                    <span>Download the extension folder</span>
                </div>
                <div class="step">
                    <span class="step-num">2</span>
                    <span>Open Chrome and go to <code>chrome://extensions</code></span>
                </div>
                <div class="step">
                    <span class="step-num">3</span>
                    <span>Enable "Developer mode" (top right)</span>
                </div>
                <div class="step">
                    <span class="step-num">4</span>
                    <span>Click "Load unpacked" and select the extension folder</span>
                </div>
                <div class="step">
                    <span class="step-num">5</span>
                    <span>Refresh this page</span>
                </div>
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
const authSection = document.getElementById('authSection');
const mainContent = document.getElementById('mainContent');
const authForm = document.getElementById('authForm');
const authErrorMessage = document.getElementById('authErrorMessage');
const modulesGrid = document.getElementById('modulesGrid');
const loadingOverlay = document.getElementById('loadingOverlay');
const toast = document.getElementById('toast');
const profileBtn = document.getElementById('profileBtn');
const profileDropdown = document.getElementById('profileDropdown');
const profileUsername = document.getElementById('profileUsername');
const dropdownUsername = document.getElementById('dropdownUsername');
const logoutBtn = document.getElementById('logoutBtn');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    initMatrixBackground();
    checkAuth();
    loadGuestAccounts();

    // Check for Neo Extension
    await checkExtension();
    if (extensionInstalled) {
        console.log('Neo Extension is ready');
    }

    // Auth Event Listener
    if (authForm) {
        authForm.addEventListener('submit', handleAuthSubmit);
    }

    // Profile Dropdown
    if (profileBtn) {
        profileBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            profileDropdown.classList.toggle('show');
        });
    }

    // Close dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.profile-btn') && !e.target.closest('.profile-dropdown')) {
            profileDropdown.classList.remove('show');
        }
    });

    // Logout
    if (logoutBtn) {
        logoutBtn.addEventListener('click', handleLogout);
    }

    // Module Grid Click Handler
    if (modulesGrid) {
        modulesGrid.addEventListener('click', (e) => {
            const card = e.target.closest('.module-card');
            const launchBtn = e.target.closest('.launch-btn');

            if (launchBtn && card) {
                const id = card.getAttribute('data-id');
                if (id) {
                    launchWebsite(id);
                }
            }
        });
    }
});

// --- Matrix Background Effect ---
function initMatrixBackground() {
    const canvas = document.getElementById('matrix-bg');
    const ctx = canvas.getContext('2d');

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const characters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%^&*()_+-=[]{}|;:,.<>?';
    const fontSize = 14;
    const columns = canvas.width / fontSize;
    const drops = Array(Math.floor(columns)).fill(1);

    function draw() {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#00ff00';
        ctx.font = fontSize + 'px monospace';

        for (let i = 0; i < drops.length; i++) {
            const text = characters.charAt(Math.floor(Math.random() * characters.length));
            ctx.fillText(text, i * fontSize, drops[i] * fontSize);

            if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
                drops[i] = 0;
            }
            drops[i]++;
        }
    }

    setInterval(draw, 33);

    // Resize handler
    window.addEventListener('resize', () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    });
}

// --- Auth Logic ---

function checkAuth() {
    const token = localStorage.getItem('neo_token');
    const user = localStorage.getItem('neo_user');

    if (token && user) {
        // Logged in
        currentUser = user;
        showMainContent();
        updateProfile(user);
        loadSavedWebsites();
    } else {
        // Not logged in
        showAuthSection();
    }
}

function showAuthSection() {
    authSection.classList.remove('hidden');
    mainContent.classList.add('hidden');
    profileBtn.style.display = 'none';
}

function showMainContent() {
    authSection.classList.add('hidden');
    mainContent.classList.remove('hidden');
    profileBtn.style.display = 'block';
}

function updateProfile(username) {
    profileUsername.textContent = username.toUpperCase();
    dropdownUsername.textContent = username.toUpperCase();
}

async function handleAuthSubmit(e) {
    e.preventDefault();
    const username = document.getElementById('username').value;
    const password = document.getElementById('password').value;

    showLoading();

    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password: password || '' })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem('neo_token', data.token);
            localStorage.setItem('neo_user', data.username);
            showToast('ACCESS GRANTED', 'success');
            setTimeout(() => checkAuth(), 500);
        } else {
            showAuthError(data.error || 'AUTHENTICATION FAILED');
        }
    } catch (error) {
        showAuthError('NETWORK ERROR - RETRY CONNECTION');
    } finally {
        hideLoading();
    }
}

// Guest login helper — auto-login as a guest user
async function guestLogin(username) {
    showLoading();
    try {
        const response = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password: '' })
        });
        const data = await response.json();
        if (response.ok) {
            localStorage.setItem('neo_token', data.token);
            localStorage.setItem('neo_user', data.username);
            showToast('GUEST ACCESS GRANTED', 'success');
            setTimeout(() => checkAuth(), 500);
        } else {
            showAuthError(data.error || 'GUEST LOGIN FAILED');
        }
    } catch (error) {
        showAuthError('NETWORK ERROR - RETRY CONNECTION');
    } finally {
        hideLoading();
    }
}

// Load and display guest accounts as quick-access buttons
async function loadGuestAccounts() {
    try {
        const response = await fetch('/api/users');
        const data = await response.json();
        if (data.users) {
            const guests = data.users.filter(u => u.is_guest === 1);
            if (guests.length > 0) {
                const container = document.querySelector('.auth-switch');
                if (container) {
                    container.innerHTML = `
                        <div style="margin-top: 15px; text-align: center;">
                            <div style="color: #00cc00; font-size: 0.85em; margin-bottom: 10px; letter-spacing: 2px;">⚡ GUEST ACCESS</div>
                            <div style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: center;">
                                ${guests.map(g => `
                                    <button onclick="guestLogin('${g.username.replace(/'/g, "\\'")}')"
                                        style="padding: 8px 16px; background: rgba(0,184,148,0.15); border: 1px solid rgba(0,184,148,0.4);
                                        border-radius: 8px; color: #00b894; cursor: pointer; font-size: 0.85em; transition: all 0.3s;
                                        font-family: 'Courier New', monospace; letter-spacing: 1px;"
                                        onmouseover="this.style.background='rgba(0,184,148,0.3)'"
                                        onmouseout="this.style.background='rgba(0,184,148,0.15)'"
                                    >🌐 ${g.username}</button>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }
            }
        }
    } catch (e) {
        console.error('Failed to load guest accounts:', e);
    }
}

function showAuthError(msg) {
    authErrorMessage.textContent = msg.toUpperCase();
    authErrorMessage.style.display = 'block';
}

function handleLogout() {
    profileDropdown.classList.remove('show');
    localStorage.removeItem('neo_token');
    localStorage.removeItem('neo_user');
    showToast('SESSION TERMINATED', 'error');
    setTimeout(() => checkAuth(), 500);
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
    toast.textContent = message.toUpperCase();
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

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000);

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

// Load Saved Websites
async function loadSavedWebsites() {
    try {
        const result = await apiCall('/items/all');
        const items = result.items || [];
        savedWebsites = items.filter(i => i.type === 'cookie');
        savedSessions = items.filter(i => i.type === 'session');
        renderWebsites();
    } catch (error) {
        showToast(`FAILED TO LOAD MODULES: ${error.message}`, 'error');
        if (modulesGrid) modulesGrid.innerHTML = '<p class="no-data">MODULE LOADING FAILED</p>';
    }
}

// Render Websites as Cards
function renderWebsites() {
    if (!modulesGrid) return;

    const allItems = [
        ...savedWebsites.map(w => ({ ...w, type: 'cookie' })),
        ...savedSessions.map(s => ({ ...s, type: 'session' }))
    ];

    if (allItems.length === 0) {
        modulesGrid.innerHTML = '<p class="no-data">NO MODULES LOADED<br><small style="font-size: 0.8rem; margin-top: 10px; display: block; color: #00cc00;">Contact Administrator to Initialize Modules</small></p>';
        return;
    }

    // Sort by creation date (newest first)
    allItems.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    modulesGrid.innerHTML = allItems.map(item => {
        return `
        <div class="module-card" data-id="${item.id}">
            <div class="module-name">${escapeHtml(item.websiteName)}</div>
            <button class="launch-btn">INITIATE LAUNCH</button>
        </div>
    `}).join('');
}

// Launch Website
async function launchWebsite(id) {
    // Launching module

    // Check both lists
    const item = savedWebsites.find(w => w.id === id) || savedSessions.find(s => s.id === id);

    if (!item) {
        showToast('MODULE NOT FOUND', 'error');
        return;
    }

    showLoading();

    try {
        // Check if extension is installed
        if (!extensionInstalled) {
            // Re-check in case it was installed after page load
            await checkExtension();
        }

        if (extensionInstalled) {
            // Use extension to launch directly in user's browser

            // Get full session data from API (use correct endpoint based on type)
            let endpoint = `/cookies/${id}`;
            if (item.type === 'session') {
                endpoint = `/sessions/${id}`;
            }
            // Fetching data

            const sessionData = await apiCall(endpoint);
            const data = sessionData.data || sessionData;

            // Prepare launch data for extension
            const launchData = {
                websiteName: data.websiteName || item.websiteName,
                websiteUrl: data.websiteUrl || item.websiteUrl || item.url,
                cookies: data.cookies || item.cookies || []
            };

            // Sending to extension

            // Launch via extension
            const result = await launchViaExtension(launchData);

            // Launch complete
            showToast(`MODULE ${item.websiteName.toUpperCase()} LAUNCHED IN NEW TAB`, 'success');

        } else {
            // Extension not installed - show install prompt
            hideLoading();
            showExtensionPrompt();
            return;
        }
    } catch (error) {
        console.error('Launch error:', error);
        showToast(`LAUNCH FAILED: ${error.message}`, 'error');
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
