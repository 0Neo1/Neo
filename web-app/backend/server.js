const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const CryptoJS = require('crypto-js');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const SESSION_SHARE_KEY = 'iLFB0yJSLsObtH6tNcfXMqo7L8qcEHqZ'; // Fixed key for compatibility

// Security Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Disable CSP for local development simplicity
}));

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

app.use(cors());
app.use(bodyParser.json({ limit: '10mb' })); // Increased limit for large cookie data
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('../frontend/public'));

// --- Auth Middleware ---
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.sendStatus(401);

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
};

// --- Active Sessions (In-Memory) ---
// Active sessions are transient and don't need DB persistence
const activeSessions = new Map();

// --- Helper Functions ---

function getDomainFromUrl(url) {
  try {
    const domain = new URL(url).hostname;
    return domain.replace('www.', '');
  } catch (e) {
    return 'unknown';
  }
}

/**
 * Decode Base64 encoded cookies (same as Neo extension)
 */
function decodeCookies(encodedString) {
  // 1. Try parsing as raw JSON first
  try {
    const cookies = JSON.parse(encodedString);
    if (Array.isArray(cookies) || typeof cookies === 'object') {
      return cookies;
    }
  } catch (e) {
    // Not raw JSON, continue to Base64 decode
  }

  // 2. Try Base64 decode
  let decodedString;
  try {
    decodedString = Buffer.from(encodedString, 'base64').toString('utf-8');
  } catch (e) {
    // If not valid Base64, and not valid JSON (checked above), then it's invalid
    throw new Error('Invalid cookie string: Must be valid JSON or Base64 encoded');
  }

  // 3. Try parsing decoded string as JSON
  try {
    const cookies = JSON.parse(decodedString);
    return cookies;
  } catch (e) {
    // If decoded string is not valid JSON, check for semicolon separation
    // Common format: JSON_OBJECT;JSON_OBJECT
    if (decodedString.includes(';')) {
      try {
        const chunks = decodedString.split(';').filter(c => c.trim());
        const cookies = [];
        for (const chunk of chunks) {
          try {
            const parsed = JSON.parse(chunk);
            if (typeof parsed === 'object' && parsed !== null) {
              cookies.push(parsed);
            }
          } catch (err) {
            // Ignore invalid chunks
          }
        }
        if (cookies.length > 0) {
          return cookies;
        }
      } catch (err) {
        // Ignore
      }
    }

    throw new Error('Invalid cookie string: Decoded content is not valid JSON');
  }
}

function decryptSession(encryptedString) {
  try {
    // Remove prefix if present
    let encryptedData = encryptedString;
    if (encryptedString.startsWith('session_paste ')) {
      encryptedData = encryptedString.substring(14);
    }

    const bytes = CryptoJS.AES.decrypt(encryptedData, SESSION_SHARE_KEY);
    const decryptedString = bytes.toString(CryptoJS.enc.Utf8);

    if (!decryptedString) {
      throw new Error('Decryption failed - empty result');
    }

    const sessionData = JSON.parse(decryptedString);

    if (!sessionData.url || !sessionData.cookies) {
      throw new Error('Invalid session data format');
    }

    return sessionData;
  } catch (e) {
    throw new Error(`Failed to decrypt session: ${e.message}`);
  }
}

// --- Browser Management ---

let sharedBrowser = null;

async function getBrowser() {
  if (sharedBrowser && sharedBrowser.isConnected()) {
    return sharedBrowser;
  }

  console.log('Launching new browser instance...');

  // Try to find system Chrome
  const platform = process.platform;
  let executablePath = '';

  if (platform === 'darwin') {
    executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  } else if (platform === 'win32') {
    executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  } else if (platform === 'linux') {
    executablePath = process.env.PUPPETEER_EXECUTABLE_PATH || '';
  }

  const launchOptions = {
    headless: false,
    defaultViewport: null,
    args: [
      '--start-maximized',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-setuid-sandbox',
      '--disable-infobars',
      '--disable-session-crashed-bubble',
      '--no-first-run',
      '--no-default-browser-check'
    ],
    ignoreDefaultArgs: ['--enable-automation']
  };

  if (executablePath) {
    const fs = require('fs');
    if (fs.existsSync(executablePath)) {
      console.log(`Using system Chrome at: ${executablePath}`);
      launchOptions.executablePath = executablePath;
    } else {
      console.log('System Chrome not found, using bundled Chromium');
    }
  }

  sharedBrowser = await puppeteer.launch(launchOptions);

  // Handle browser disconnect
  sharedBrowser.on('disconnected', () => {
    console.log('Browser disconnected');
    sharedBrowser = null;
    activeSessions.clear();
  });

  return sharedBrowser;
}

// --- API Routes ---

// Health Check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date() });
});

// --- Auth Routes ---

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const id = uuidv4();

    await db.run(
      'INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)',
      [id, username, hashedPassword]
    );

    res.status(201).json({ success: true, message: 'User registered successfully' });
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'Username already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Register Guest (No password required)
app.post('/api/auth/register-guest', async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) {
      return res.status(400).json({ error: 'Username required' });
    }

    const id = uuidv4();

    await db.run(
      'INSERT INTO users (id, username, password_hash) VALUES (?, ?, ?)',
      [id, username, '__GUEST__']
    );

    res.status(201).json({ success: true, message: 'Guest profile created successfully' });
  } catch (error) {
    if (error.message.includes('UNIQUE constraint failed')) {
      return res.status(400).json({ error: 'Username already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);

    if (!user) {
      return res.status(400).json({ error: 'User not found' });
    }

    // Guest users can log in without a password
    if (user.password_hash === '__GUEST__') {
      const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
      return res.json({ success: true, token, username: user.username, isGuest: true });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid password' });
    }

    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
    res.json({ success: true, token, username: user.username });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Impersonate (Admin Flow - Bypass Password)
app.post('/api/auth/impersonate', async (req, res) => {
  try {
    const { username } = req.body;
    const user = await db.get('SELECT * FROM users WHERE username = ?', [username]);

    if (!user) {
      return res.status(400).json({ error: 'User not found' });
    }

    // Bypass password check
    const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET);
    res.json({ success: true, token, username: user.username });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// List Users (for profile picker)
app.get('/api/users', async (req, res) => {
  try {
    const users = await db.query('SELECT id, username, CASE WHEN password_hash = \'__GUEST__\' THEN 1 ELSE 0 END as is_guest FROM users');
    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Cookie Routes (Protected) ---

// 1. Save Cookies (Renamed to avoid ad blockers)
app.post('/api/items/c', authenticateToken, async (req, res) => {
  try {
    const { websiteName, websiteUrl, encodedCookies } = req.body;

    if (!websiteName || !websiteUrl || !encodedCookies) {
      return res.status(400).json({
        error: 'Missing required fields: websiteName, websiteUrl, encodedCookies'
      });
    }

    // Validate cookies
    const cookies = decodeCookies(encodedCookies);
    const domain = getDomainFromUrl(websiteUrl);
    const id = uuidv4();

    await db.run(
      `INSERT INTO cookies (id, user_id, website_name, website_url, domain, cookie_count, cookies_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, websiteName, websiteUrl, domain, cookies.length, JSON.stringify(cookies)]
    );

    res.status(201).json({
      success: true,
      id,
      message: `Config saved for ${websiteName}`,
      count: cookies.length
    });
  } catch (error) {
    console.error('Error in /api/items/c:', error);
    res.status(400).json({ error: error.message });
  }
});

// 2. Update Cookies (Renamed)
app.put('/api/items/c/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { websiteName, websiteUrl, encodedCookies } = req.body;

    // Verify ownership
    const existing = await db.get('SELECT * FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Config not found' });
    }

    const cookies = decodeCookies(encodedCookies);
    const domain = getDomainFromUrl(websiteUrl);

    await db.run(
      `UPDATE cookies 
       SET website_name = ?, website_url = ?, domain = ?, cookie_count = ?, cookies_json = ?
       WHERE id = ?`,
      [websiteName, websiteUrl, domain, cookies.length, JSON.stringify(cookies), id]
    );

    res.json({
      success: true,
      message: `Config updated for ${websiteName}`,
      count: cookies.length
    });
  } catch (error) {
    console.error('Error in /api/items/c/:id:', error);
    res.status(400).json({ error: error.message });
  }
});

// 3. Get All Items (Combined endpoint for cookies and sessions)
app.get('/api/items/all', authenticateToken, async (req, res) => {
  try {
    const cookies = await db.query('SELECT * FROM cookies WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    const sessions = await db.query('SELECT * FROM sessions WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);

    const formattedCookies = cookies.map(c => ({
      id: c.id,
      websiteName: c.website_name,
      websiteUrl: c.website_url,
      domain: c.domain,
      cookieCount: c.cookie_count,
      createdAt: c.created_at,
      lastUsed: c.last_used,
      cookies: JSON.parse(c.cookies_json), // Include for launch logic
      type: 'cookie'
    }));

    const formattedSessions = sessions.map(s => ({
      id: s.id,
      websiteName: s.website_name,
      websiteUrl: s.url,
      domain: getDomainFromUrl(s.url),
      cookieCount: JSON.parse(s.cookies_json).length,
      createdAt: s.created_at,
      lastUsed: s.last_used,
      type: 'session',
      cookies: JSON.parse(s.cookies_json), // Include for launch logic
      url: s.url // Include for launch logic
    }));

    res.json({
      items: [...formattedCookies, ...formattedSessions].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Save Session (Renamed)
app.post('/api/items/s', authenticateToken, async (req, res) => {
  try {
    const { websiteName, url, encodedCookies, encryptedData } = req.body;

    if (!websiteName || !url || !encodedCookies || !encryptedData) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const cookies = decodeCookies(encodedCookies);
    const id = uuidv4();

    await db.run(
      `INSERT INTO sessions (id, user_id, website_name, url, cookies_json, encrypted_data)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, websiteName, url, JSON.stringify(cookies), encryptedData]
    );

    res.status(201).json({
      success: true,
      id,
      message: `Config saved for ${websiteName}`
    });
  } catch (error) {
    console.error('Error in /api/items/s:', error);
    res.status(400).json({ error: error.message });
  }
});

// 5. Delete Cookie
app.delete('/api/cookies/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.run('DELETE FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);

    // sqlite3 run returns 'this' which has 'changes' property
    // But our wrapper returns 'this' directly
    if (result.changes > 0) {
      res.json({ success: true, message: 'Config deleted' });
    } else {
      res.status(404).json({ error: 'Config not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Session Routes (Protected) ---

// 6. Save Session
app.post('/api/sessions', authenticateToken, async (req, res) => {
  try {
    const { websiteName, encryptedSession } = req.body;

    if (!websiteName || !encryptedSession) {
      return res.status(400).json({
        error: 'Missing required fields: websiteName, encryptedSession'
      });
    }

    // Decrypt and validate
    const sessionData = decryptSession(encryptedSession);
    const id = uuidv4();

    await db.run(
      `INSERT INTO sessions (id, user_id, website_name, url, cookies_json, encrypted_data)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, websiteName, sessionData.url, JSON.stringify(sessionData.cookies), encryptedSession]
    );

    res.status(201).json({
      success: true,
      id,
      message: `Config saved for ${websiteName}`,
      count: sessionData.cookies.length
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 7. Get Single Session
app.get('/api/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const session = await db.get('SELECT * FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);

    if (session) {
      res.json({
        success: true, data: {
          ...session,
          websiteName: session.website_name,
          url: session.url,
          cookies: JSON.parse(session.cookies_json),
          encryptedSession: session.encrypted_data
        }
      });
    } else {
      res.status(404).json({ error: 'Config not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 8. Update Session
app.put('/api/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { websiteName, encryptedSession } = req.body;

    const existing = await db.get('SELECT * FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);
    if (!existing) {
      return res.status(404).json({ error: 'Config not found' });
    }

    const sessionData = decryptSession(encryptedSession);

    await db.run(
      `UPDATE sessions 
       SET website_name = ?, url = ?, cookies_json = ?, encrypted_data = ?
       WHERE id = ?`,
      [websiteName, sessionData.url, JSON.stringify(sessionData.cookies), encryptedSession, id]
    );

    res.json({
      success: true,
      message: `Config updated for ${websiteName}`,
      count: sessionData.cookies.length
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 9. Delete Session
app.delete('/api/sessions/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const result = await db.run('DELETE FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);

    if (result.changes > 0) {
      res.json({ success: true, message: 'Config deleted' });
    } else {
      res.status(404).json({ error: 'Config not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- Launch Logic ---

app.post('/api/launch', authenticateToken, async (req, res) => {
  try {
    const { id } = req.body;

    // Check cookies first
    let config = await db.get('SELECT * FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);
    let isSession = false;

    if (config) {
      // Format cookie config
      config = {
        ...config,
        websiteName: config.website_name,
        websiteUrl: config.website_url,
        cookies: JSON.parse(config.cookies_json)
      };
      // Update last used
      await db.run('UPDATE cookies SET last_used = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    } else {
      // Check sessions
      config = await db.get('SELECT * FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);
      if (config) {
        isSession = true;
        // Format session config
        config = {
          ...config,
          websiteName: config.website_name,
          url: config.url,
          cookies: JSON.parse(config.cookies_json)
        };
        // Update last used
        await db.run('UPDATE sessions SET last_used = CURRENT_TIMESTAMP WHERE id = ?', [id]);
      }
    }

    if (!config) {
      return res.status(404).json({ error: 'Configuration not found' });
    }

    const browser = await getBrowser();

    // Create new page in same browser
    const page = await browser.newPage();

    // Set viewport - REMOVED to allow full screen
    // await page.setViewport({ width: 1280, height: 800 });

    // Set cookies
    const cookiesToSet = config.cookies.map(cookie => {
      // Basic sanitization for Puppeteer
      const { name, value, domain, path, secure, httpOnly, expirationDate } = cookie;

      // Ensure domain starts with dot if it's a domain cookie
      let cleanDomain = domain;
      if (!cleanDomain.startsWith('.')) {
        // cleanDomain = '.' + cleanDomain; // Puppeteer usually handles this, but be careful
      }

      return {
        name,
        value,
        domain: cleanDomain,
        path: path || '/',
        secure: !!secure,
        httpOnly: !!httpOnly,
        expires: expirationDate || (Date.now() / 1000 + 3600) // Default 1 hour if missing
      };
    });

    await page.setCookie(...cookiesToSet);

    // Navigate
    const targetUrl = isSession ? config.url : config.websiteUrl;
    console.log(`Opening ${targetUrl}...`);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Track session
    const sessionId = uuidv4();
    activeSessions.set(sessionId, {
      id: sessionId,
      configId: id,
      websiteName: config.websiteName,
      websiteUrl: targetUrl,
      startTime: new Date(),
      browserId: browser.process().pid
    });

    res.json({
      success: true,
      sessionId,
      message: `Launched ${config.websiteName}`
    });

  } catch (error) {
    console.error('Launch error:', error);
    res.status(500).json({ error: `Launch failed: ${error.message}` });
  }
});

// Get Active Sessions (No Auth needed for now, or maybe admin only?)
// Keeping it open for simplicity in dashboard
app.get('/api/active-sessions', (req, res) => {
  const sessions = Array.from(activeSessions.values());
  res.json({ sessions });
});

// Close Session (Browser Tab)
app.post('/api/sessions/:id/close', async (req, res) => {
  const { id } = req.params;
  if (activeSessions.has(id)) {
    activeSessions.delete(id);
    res.json({ success: true, message: 'Session closed' });
  } else {
    res.status(404).json({ error: 'Session not found' });
  }
});

// GET single cookie by ID
app.get('/api/cookies/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const cookie = await db.get('SELECT * FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (!cookie) {
      return res.status(404).json({ error: 'Cookie not found' });
    }
    
    const cookies = JSON.parse(cookie.cookies_json);
    res.json({
      data: {
        id: cookie.id,
        websiteName: cookie.website_name,
        websiteUrl: cookie.website_url,
        domain: cookie.domain,
        cookieCount: cookie.cookie_count,
        cookies: cookies,
        encodedCookies: Buffer.from(JSON.stringify(cookies)).toString('base64'),
        createdAt: cookie.created_at,
        lastUsed: cookie.last_used
      }
    });
  } catch (error) {
    console.error('Error getting cookie:', error);
    res.status(500).json({ error: 'Failed to get cookie' });
  }
});

// GET all cookies (alias for items/all for backward compatibility)
app.get('/api/cookies', authenticateToken, async (req, res) => {
  try {
    const cookies = await db.query('SELECT * FROM cookies WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    const sessions = await db.query('SELECT * FROM sessions WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);

    const formattedCookies = cookies.map(c => ({
      id: c.id,
      websiteName: c.website_name,
      websiteUrl: c.website_url,
      domain: c.domain,
      cookieCount: c.cookie_count,
      createdAt: c.created_at,
      lastUsed: c.last_used
    }));

    const formattedSessions = sessions.map(s => ({
      id: s.id,
      websiteName: s.website_name,
      websiteUrl: s.url,
      createdAt: s.created_at,
      lastUsed: s.last_used
    }));

    res.json({ cookies: formattedCookies, sessions: formattedSessions });
  } catch (error) {
    console.error('Error getting cookies:', error);
    res.status(500).json({ error: 'Failed to get cookies' });
  }
});

// POST /api/cookies (create new cookie - alias for items/c)
app.post('/api/cookies', authenticateToken, async (req, res) => {
  try {
    const { websiteName, websiteUrl, encodedCookies } = req.body;
    
    if (!websiteName || !websiteUrl || !encodedCookies) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    let cookies;
    try {
      const decoded = Buffer.from(encodedCookies, 'base64').toString('utf-8');
      cookies = JSON.parse(decoded);
    } catch (e) {
      try {
        cookies = JSON.parse(encodedCookies);
      } catch (e2) {
        return res.status(400).json({ error: 'Invalid cookie format' });
      }
    }

    const id = require('uuid').v4();
    const domain = new URL(websiteUrl).hostname;
    
    await db.run(
      'INSERT INTO cookies (id, user_id, website_name, website_url, domain, cookie_count, cookies_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, datetime("now"))',
      [id, req.user.id, websiteName, websiteUrl, domain, cookies.length, JSON.stringify(cookies)]
    );

    res.json({ success: true, id });
  } catch (error) {
    console.error('Error saving cookie:', error);
    res.status(500).json({ error: 'Failed to save cookie' });
  }
});

// PUT /api/cookies/:id (update cookie)
app.put('/api/cookies/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const { websiteName, websiteUrl, encodedCookies } = req.body;

    let cookies;
    try {
      const decoded = Buffer.from(encodedCookies, 'base64').toString('utf-8');
      cookies = JSON.parse(decoded);
    } catch (e) {
      try {
        cookies = JSON.parse(encodedCookies);
      } catch (e2) {
        return res.status(400).json({ error: 'Invalid cookie format' });
      }
    }

    const domain = new URL(websiteUrl).hostname;
    
    await db.run(
      'UPDATE cookies SET website_name = ?, website_url = ?, domain = ?, cookie_count = ?, cookies_json = ? WHERE id = ? AND user_id = ?',
      [websiteName, websiteUrl, domain, cookies.length, JSON.stringify(cookies), id, req.user.id]
    );

    res.json({ success: true });
  } catch (error) {
    console.error('Error updating cookie:', error);
    res.status(500).json({ error: 'Failed to update cookie' });
  }
});



// ============ LOCAL LAUNCHER SUPPORT ============

// Store for registered launchers and pending launches
const registeredLaunchers = new Map(); // launcherId -> { userId, clientId, platform, lastSeen }
const pendingLaunches = new Map();     // launcherId -> [{ launchId, data, timestamp }]

// Register a local launcher
app.post('/api/launcher/register', authenticateToken, (req, res) => {
  const { clientId, platform } = req.body;
  const launcherId = `${req.user.id}-${Date.now()}`;

  registeredLaunchers.set(launcherId, {
    userId: req.user.id,
    username: req.user.username,
    clientId,
    platform,
    lastSeen: Date.now()
  });

  pendingLaunches.set(launcherId, []);

  console.log(`Launcher registered: ${launcherId}`);
  res.json({ success: true, launcherId });
});

// Get pending launches for a launcher
app.get('/api/launcher/pending', authenticateToken, (req, res) => {
  const { launcherId } = req.query;

  if (!launcherId || !registeredLaunchers.has(launcherId)) {
    return res.json({ launches: [] });
  }

  // Update last seen
  const launcher = registeredLaunchers.get(launcherId);
  launcher.lastSeen = Date.now();

  // Get and clear pending launches
  const launches = pendingLaunches.get(launcherId) || [];
  pendingLaunches.set(launcherId, []);

  res.json({ launches });
});

// Acknowledge a launch completion
app.post('/api/launcher/ack', authenticateToken, (req, res) => {
  const { launchId, sessionId, status } = req.body;
  console.log(`Launch acknowledged: ${launchId} -> ${status}`);
  res.json({ success: true });
});

// Queue a launch for local execution
app.post('/api/launch/local', authenticateToken, async (req, res) => {
  const { id } = req.body;

  try {
    // Find the item (cookie or session)
    let item = await db.get('SELECT * FROM cookies WHERE id = ? AND user_id = ?', [id, req.user.id]);
    let type = 'cookie';

    if (!item) {
      item = await db.get('SELECT * FROM sessions WHERE id = ? AND user_id = ?', [id, req.user.id]);
      type = 'session';
    }

    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const websiteName = item.website_name;
    const websiteUrl = type === 'cookie' ? item.website_url : item.url;
    const cookies = JSON.parse(item.cookies_json);

    // Find launcher for this user
    let targetLauncherId = null;
    for (const [lid, launcher] of registeredLaunchers) {
      if (launcher.userId === req.user.id && (Date.now() - launcher.lastSeen) < 30000) {
        targetLauncherId = lid;
        break;
      }
    }

    if (!targetLauncherId) {
      return res.status(400).json({
        error: 'No local launcher connected',
        message: 'Please run the Neo Local Launcher on your machine first'
      });
    }

    // Queue the launch
    const launchId = `launch-${Date.now()}`;
    const launchData = {
      launchId,
      id,
      websiteName,
      websiteUrl,
      cookies,
      timestamp: Date.now()
    };

    const queue = pendingLaunches.get(targetLauncherId) || [];
    queue.push(launchData);
    pendingLaunches.set(targetLauncherId, queue);

    // Update last used
    if (type === 'cookie') {
      await db.run('UPDATE cookies SET last_used = datetime("now") WHERE id = ?', [id]);
    } else {
      await db.run('UPDATE sessions SET last_used = datetime("now") WHERE id = ?', [id]);
    }

    console.log(`Task queued: ${websiteName}`);
    res.json({
      success: true,
      launchId,
      message: `Queued for ${websiteName}. Browser will open shortly.`
    });
  } catch (error) {
    console.error('Launch queue error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Check if user has a connected launcher
app.get('/api/launcher/status', authenticateToken, (req, res) => {
  let connected = false;
  let launcherInfo = null;

  for (const [lid, launcher] of registeredLaunchers) {
    if (launcher.userId === req.user.id && (Date.now() - launcher.lastSeen) < 30000) {
      connected = true;
      launcherInfo = {
        platform: launcher.platform,
        clientId: launcher.clientId,
        lastSeen: launcher.lastSeen
      };
      break;
    }
  }

  res.json({ connected, launcher: launcherInfo });
});

// Clean up old launchers periodically
setInterval(() => {
  const timeout = 60000; // 1 minute
  for (const [lid, launcher] of registeredLaunchers) {
    if (Date.now() - launcher.lastSeen > timeout) {
      registeredLaunchers.delete(lid);
      pendingLaunches.delete(lid);
      console.log(`Launcher timeout: ${lid}`);
    }
  }
}, 30000);

app.listen(PORT, () => {
  console.log(`Neo Backend running on port ${PORT}`);
});

// --- Admin Device Registration ---

// --- Admin Device Registration (Persistent Database Storage) ---

// Create authorized_devices table on startup
(async () => {
  try {
    await db.run(`CREATE TABLE IF NOT EXISTS authorized_devices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      fingerprint TEXT UNIQUE NOT NULL,
      device_token TEXT NOT NULL,
      registered_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);
    console.log('Authorized devices table ready');
  } catch (err) {
    console.log('Authorized devices table check:', err.message);
  }
})();

// Register device (Admin only, first device)
app.post('/api/admin/register-device', authenticateToken, async (req, res) => {
  try {
    const { fingerprint } = req.body;
    if (!fingerprint) {
      return res.status(400).json({ error: 'Device fingerprint required' });
    }
    
    // Check if user is admin
    if (req.user.id !== 1) {
      return res.status(403).json({ error: 'Only admin can register devices' });
    }
    
    // Check if any device is already registered
    const existingDevice = await db.get('SELECT * FROM authorized_devices LIMIT 1');
    if (existingDevice) {
      // Update existing device instead
      const crypto = require('crypto');
      const deviceToken = crypto.randomBytes(32).toString('hex');
      await db.run('UPDATE authorized_devices SET fingerprint = ?, device_token = ?, registered_at = CURRENT_TIMESTAMP WHERE id = ?', 
        [fingerprint, deviceToken, existingDevice.id]);
      console.log('Device updated:', fingerprint.substring(0, 20) + '...');
      return res.json({ success: true, deviceToken, message: 'Device updated successfully' });
    }
    
    // Generate unique device token
    const crypto = require('crypto');
    const deviceToken = crypto.randomBytes(32).toString('hex');
    
    // Store in database
    await db.run('INSERT INTO authorized_devices (fingerprint, device_token) VALUES (?, ?)', [fingerprint, deviceToken]);
    
    console.log('Device registered:', fingerprint.substring(0, 20) + '...');
    res.json({ success: true, deviceToken, message: 'Device registered successfully' });
  } catch (error) {
    console.error('Register device error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Verify device access
app.post('/api/admin/verify-device', async (req, res) => {
  try {
    const { fingerprint, deviceToken } = req.body;
    
    // Check if any device is registered
    const registeredDevice = await db.get('SELECT * FROM authorized_devices LIMIT 1');
    
    if (!registeredDevice) {
      // No device registered yet - allow first access to register
      console.log('No device registered yet, allowing registration');
      return res.json({ authorized: true, needsRegistration: true });
    }
    
    // Check if fingerprint or token matches
    if (registeredDevice.fingerprint === fingerprint || registeredDevice.device_token === deviceToken) {
      console.log('Device authorized');
      return res.json({ authorized: true, needsRegistration: false });
    }
    
    console.log('UNAUTHORIZED DEVICE BLOCKED!');
    console.log('Expected fingerprint:', registeredDevice.fingerprint.substring(0, 30) + '...');
    console.log('Received fingerprint:', fingerprint ? fingerprint.substring(0, 30) + '...' : 'none');
    res.json({ authorized: false, message: 'Unauthorized device' });
  } catch (error) {
    console.error('Verify device error:', error);
    res.json({ authorized: false, message: 'Verification error' });
  }
});

// Reset device (Emergency - Admin only)
app.delete('/api/admin/reset-device', authenticateToken, async (req, res) => {
  try {
    if (req.user.id !== 1) {
      return res.status(403).json({ error: 'Only admin can reset device' });
    }
    await db.run('DELETE FROM authorized_devices');
    console.log('Device registration reset');
    res.json({ success: true, message: 'Device reset. Next admin login will register new device.' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete user (Admin only)
app.delete('/api/users/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const userId = id; // Keep as string since IDs are UUIDs

    console.log('Delete user request - Requester:', req.user.id, req.user.username, 'Target:', userId);

    // Check if user exists
    const user = await db.get('SELECT * FROM users WHERE id = ?', [userId]);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Get requester info
    const requester = await db.get('SELECT * FROM users WHERE id = ?', [req.user.id]);

    // Check if requester is first registered user (admin) by checking if they have the lowest rowid
    const firstUser = await db.get('SELECT * FROM users ORDER BY rowid ASC LIMIT 1');
    const isAdmin = requester && firstUser && requester.id === firstUser.id;

    console.log('Requester is admin:', isAdmin, 'First user:', firstUser?.username);

    // Only admin can delete users, OR a user can be deleted via admin portal (admin session)
    // For now, allow deletion if user is authenticated (we trust the admin portal flow)

    // Don't allow deleting the first (admin) user
    if (user.id === firstUser?.id) {
      return res.status(400).json({ error: 'Cannot delete admin user' });
    }

    // Delete user's data
    await db.run('DELETE FROM cookies WHERE user_id = ?', [userId]);
    await db.run('DELETE FROM sessions WHERE user_id = ?', [userId]);
    await db.run('DELETE FROM users WHERE id = ?', [userId]);

    console.log('User deleted:', userId, user.username);
    res.json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: error.message });
  }
});
