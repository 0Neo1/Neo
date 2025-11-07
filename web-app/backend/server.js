const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { v4: uuidv4 } = require('uuid');
const puppeteer = require('puppeteer');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// In-memory storage for cookies (replace with database in production)
const cookieStorage = new Map();

// Active browser sessions
const activeSessions = new Map();

/**
 * Decode Base64 encoded cookies (same as Neo extension)
 */
function decodeCookies(encodedCookies) {
  try {
    const decoded = Buffer.from(encodedCookies, 'base64').toString('utf-8');
    const cookieStrings = decoded.split(';');
    const cookies = cookieStrings.map(cookieStr => {
      try {
        return JSON.parse(cookieStr);
      } catch (e) {
        return null;
      }
    }).filter(cookie => cookie !== null);
    return cookies;
  } catch (error) {
    throw new Error('Invalid cookie format');
  }
}

/**
 * Encode cookies to Base64 (same as Neo extension)
 */
function encodeCookies(cookies) {
  try {
    const cookieStrings = cookies.map(cookie => JSON.stringify(cookie));
    const joined = cookieStrings.join(';');
    return Buffer.from(joined, 'utf-8').toString('base64');
  } catch (error) {
    throw new Error('Failed to encode cookies');
  }
}

/**
 * Extract domain from URL
 */
function getDomainFromUrl(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (error) {
    throw new Error('Invalid URL');
  }
}

// ============================================
// API ENDPOINTS
// ============================================

/**
 * GET /api/health
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running' });
});

/**
 * POST /api/cookies
 * Save cookies for a website
 * Body: { websiteName: string, websiteUrl: string, encodedCookies: string }
 */
app.post('/api/cookies', (req, res) => {
  try {
    const { websiteName, websiteUrl, encodedCookies } = req.body;

    if (!websiteName || !websiteUrl || !encodedCookies) {
      return res.status(400).json({
        error: 'Missing required fields: websiteName, websiteUrl, encodedCookies'
      });
    }

    // Validate URL
    const domain = getDomainFromUrl(websiteUrl);

    // Decode and validate cookies
    const cookies = decodeCookies(encodedCookies);

    if (cookies.length === 0) {
      return res.status(400).json({ error: 'No valid cookies found' });
    }

    // Generate unique ID
    const id = uuidv4();

    // Store cookies
    cookieStorage.set(id, {
      id,
      websiteName,
      websiteUrl,
      domain,
      encodedCookies,
      cookies,
      createdAt: new Date().toISOString(),
      lastUsed: null
    });

    res.json({
      success: true,
      id,
      message: `Cookies saved for ${websiteName}`,
      cookieCount: cookies.length
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

/**
 * GET /api/cookies
 * Get all saved cookie configurations
 */
app.get('/api/cookies', (req, res) => {
  const allCookies = Array.from(cookieStorage.values()).map(item => ({
    id: item.id,
    websiteName: item.websiteName,
    websiteUrl: item.websiteUrl,
    domain: item.domain,
    cookieCount: item.cookies.length,
    createdAt: item.createdAt,
    lastUsed: item.lastUsed
  }));

  res.json({ success: true, cookies: allCookies });
});

/**
 * GET /api/cookies/:id
 * Get specific cookie configuration
 */
app.get('/api/cookies/:id', (req, res) => {
  const { id } = req.params;
  const cookieData = cookieStorage.get(id);

  if (!cookieData) {
    return res.status(404).json({ error: 'Cookie configuration not found' });
  }

  res.json({ success: true, data: cookieData });
});

/**
 * DELETE /api/cookies/:id
 * Delete cookie configuration
 */
app.delete('/api/cookies/:id', (req, res) => {
  const { id } = req.params;

  if (!cookieStorage.has(id)) {
    return res.status(404).json({ error: 'Cookie configuration not found' });
  }

  cookieStorage.delete(id);
  res.json({ success: true, message: 'Cookie configuration deleted' });
});

/**
 * POST /api/launch
 * Launch browser with cookies and redirect to website
 * Body: { id: string }
 */
app.post('/api/launch', async (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'Missing cookie configuration ID' });
    }

    const cookieData = cookieStorage.get(id);

    if (!cookieData) {
      return res.status(404).json({ error: 'Cookie configuration not found' });
    }

    // Update last used
    cookieData.lastUsed = new Date().toISOString();

    // Launch browser with Puppeteer
    console.log(`Launching browser for ${cookieData.websiteName}...`);
    console.log(`Target URL: ${cookieData.websiteUrl}`);
    console.log(`Cookies to inject: ${cookieData.cookies.length}`);

    const browser = await puppeteer.launch({
      headless: false, // Show browser window
      defaultViewport: null,
      args: [
        '--start-maximized',
        '--disable-blink-features=AutomationControlled'
      ]
    });

    const page = await browser.newPage();

    // Extract base URL (protocol + hostname) for initial navigation
    const urlObj = new URL(cookieData.websiteUrl);
    const baseUrl = `${urlObj.protocol}//${urlObj.hostname}`;

    console.log(`Navigating to base URL: ${baseUrl}`);

    // First navigate to the base domain (required to set cookies)
    await page.goto(baseUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 30000
    });

    console.log('Setting cookies...');
    let cookiesSet = 0;
    let cookiesFailed = 0;

    // Set all cookies
    for (const cookie of cookieData.cookies) {
      try {
        // Format domain correctly for Puppeteer
        let cookieDomain = cookie.domain || cookieData.domain;

        // Remove leading dot if present (Puppeteer requirement)
        if (cookieDomain && cookieDomain.startsWith('.')) {
          cookieDomain = cookieDomain.substring(1);
        }

        // Ensure domain matches the URL hostname or is a parent domain
        if (!urlObj.hostname.endsWith(cookieDomain)) {
          cookieDomain = urlObj.hostname;
        }

        // Convert expires to Unix timestamp (seconds) if needed
        let expires = undefined;
        if (cookie.expirationDate) {
          // If expirationDate is already a Unix timestamp, use it
          // Otherwise convert from milliseconds to seconds
          expires = cookie.expirationDate > 10000000000
            ? Math.floor(cookie.expirationDate / 1000)
            : cookie.expirationDate;
        }

        // Puppeteer cookie format
        const puppeteerCookie = {
          name: cookie.name,
          value: cookie.value,
          domain: cookieDomain,
          path: cookie.path || '/',
          expires: expires,
          httpOnly: cookie.httpOnly || false,
          secure: cookie.secure || false,
          sameSite: cookie.sameSite || 'Lax'
        };

        await page.setCookie(puppeteerCookie);
        cookiesSet++;
        console.log(`✓ Set cookie: ${cookie.name} (domain: ${cookieDomain})`);
      } catch (cookieError) {
        cookiesFailed++;
        console.error(`✗ Error setting cookie ${cookie.name}:`, cookieError.message);
      }
    }

    console.log(`Cookies set: ${cookiesSet}/${cookieData.cookies.length} (${cookiesFailed} failed)`);

    // Now navigate to the actual target URL with cookies applied
    console.log(`Navigating to target URL: ${cookieData.websiteUrl}`);
    await page.goto(cookieData.websiteUrl, {
      waitUntil: 'networkidle2',
      timeout: 30000
    });

    console.log(`✓ Browser launched successfully for ${cookieData.websiteName}`);

    // Store session
    const sessionId = uuidv4();
    activeSessions.set(sessionId, { browser, page, cookieData });

    // Cleanup when browser closes
    browser.on('disconnected', () => {
      activeSessions.delete(sessionId);
      console.log(`Browser session ${sessionId} closed`);
    });

    res.json({
      success: true,
      message: `Browser launched for ${cookieData.websiteName}`,
      sessionId,
      cookiesApplied: cookiesSet,
      cookiesFailed: cookiesFailed
    });

  } catch (error) {
    console.error('Launch error:', error);
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/launch-direct
 * Direct cookie injection endpoint (returns cookies for manual injection)
 * Body: { id: string }
 */
app.post('/api/launch-direct', (req, res) => {
  try {
    const { id } = req.body;

    if (!id) {
      return res.status(400).json({ error: 'Missing cookie configuration ID' });
    }

    const cookieData = cookieStorage.get(id);

    if (!cookieData) {
      return res.status(404).json({ error: 'Cookie configuration not found' });
    }

    // Update last used
    cookieData.lastUsed = new Date().toISOString();

    res.json({
      success: true,
      websiteName: cookieData.websiteName,
      websiteUrl: cookieData.websiteUrl,
      encodedCookies: cookieData.encodedCookies,
      cookies: cookieData.cookies,
      message: 'Use these cookies with Neo extension or browser automation'
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/sessions/:sessionId/close
 * Close active browser session
 */
app.post('/api/sessions/:sessionId/close', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = activeSessions.get(sessionId);

    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    await session.browser.close();
    activeSessions.delete(sessionId);

    res.json({ success: true, message: 'Session closed' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/sessions
 * Get all active sessions
 */
app.get('/api/sessions', (req, res) => {
  const sessions = Array.from(activeSessions.entries()).map(([id, session]) => ({
    sessionId: id,
    websiteName: session.cookieData.websiteName,
    websiteUrl: session.cookieData.websiteUrl
  }));

  res.json({ success: true, sessions });
});

// Serve static frontend files
app.use(express.static('../frontend/public'));

// Start server
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════╗
║   Neo Cookie Login - Backend Server           ║
╚════════════════════════════════════════════════╝

Server running on http://localhost:${PORT}

API Endpoints:
  POST   /api/cookies          - Save cookies
  GET    /api/cookies          - List all saved cookies
  GET    /api/cookies/:id      - Get specific cookie config
  DELETE /api/cookies/:id      - Delete cookie config
  POST   /api/launch           - Launch browser with cookies
  POST   /api/launch-direct    - Get cookies for manual injection
  GET    /api/sessions         - List active browser sessions
  POST   /api/sessions/:id/close - Close browser session

Ready to accept requests!
  `);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('\nShutting down server...');

  // Close all browser sessions
  for (const [sessionId, session] of activeSessions.entries()) {
    try {
      await session.browser.close();
      console.log(`Closed session ${sessionId}`);
    } catch (error) {
      console.error(`Error closing session ${sessionId}:`, error.message);
    }
  }

  process.exit(0);
});
