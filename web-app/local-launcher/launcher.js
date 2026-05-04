#!/usr/bin/env node
/**
 * Neo Local Launcher Client
 *
 * This script runs on the user's local machine and:
 * 1. Connects to the EC2 server
 * 2. Polls for launch requests
 * 3. Launches Chrome locally with the requested cookies
 *
 * Usage: node launcher.js [--server URL] [--token TOKEN]
 */

const puppeteer = require('puppeteer');
const readline = require('readline');

// Configuration
const CONFIG = {
  serverUrl: process.env.NEO_SERVER || 'http://18.233.112.205',
  pollInterval: 2000, // Check every 2 seconds
  token: null,
  username: null
};

// Active browser sessions
const activeSessions = new Map();

// Parse command line arguments
process.argv.forEach((arg, i) => {
  if (arg === '--server' && process.argv[i + 1]) {
    CONFIG.serverUrl = process.argv[i + 1];
  }
  if (arg === '--token' && process.argv[i + 1]) {
    CONFIG.token = process.argv[i + 1];
  }
});

// Console colors
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  red: '\x1b[31m',
  cyan: '\x1b[36m'
};

function log(msg, color = 'reset') {
  console.log(`${colors[color]}[Neo Launcher] ${msg}${colors.reset}`);
}

// Login to get token
async function login(username, password) {
  try {
    const response = await fetch(`${CONFIG.serverUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });

    const data = await response.json();
    if (response.ok && data.token) {
      CONFIG.token = data.token;
      CONFIG.username = data.username;
      return true;
    }
    return false;
  } catch (error) {
    log(`Login failed: ${error.message}`, 'red');
    return false;
  }
}

// Register the local launcher with the server
async function registerLauncher() {
  try {
    const response = await fetch(`${CONFIG.serverUrl}/api/launcher/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.token}`
      },
      body: JSON.stringify({
        clientId: `${CONFIG.username}-${Date.now()}`,
        platform: process.platform
      })
    });

    if (response.ok) {
      const data = await response.json();
      return data.launcherId;
    }
    return null;
  } catch (error) {
    log(`Failed to register: ${error.message}`, 'red');
    return null;
  }
}

// Poll for pending launch requests
async function pollForLaunches(launcherId) {
  try {
    const response = await fetch(`${CONFIG.serverUrl}/api/launcher/pending?launcherId=${launcherId}`, {
      headers: {
        'Authorization': `Bearer ${CONFIG.token}`
      }
    });

    if (response.ok) {
      const data = await response.json();
      return data.launches || [];
    }
    return [];
  } catch (error) {
    // Silent fail for polling
    return [];
  }
}

// Acknowledge a launch (mark as completed)
async function acknowledgeLaunch(launchId, sessionId) {
  try {
    await fetch(`${CONFIG.serverUrl}/api/launcher/ack`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${CONFIG.token}`
      },
      body: JSON.stringify({ launchId, sessionId, status: 'launched' })
    });
  } catch (error) {
    // Silent fail
  }
}

// Launch browser with cookies
async function launchBrowser(launchData) {
  const { id, websiteName, websiteUrl, cookies } = launchData;

  log(`Launching: ${websiteName}`, 'green');
  log(`URL: ${websiteUrl}`, 'cyan');

  try {
    // Find Chrome path based on platform
    let executablePath = '';
    if (process.platform === 'darwin') {
      executablePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    } else if (process.platform === 'win32') {
      executablePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    }

    const launchOptions = {
      headless: false,
      defaultViewport: null,
      args: [
        '--start-maximized',
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-infobars',
        '--no-first-run',
        '--no-default-browser-check'
      ],
      ignoreDefaultArgs: ['--enable-automation']
    };

    if (executablePath) {
      const fs = require('fs');
      if (fs.existsSync(executablePath)) {
        launchOptions.executablePath = executablePath;
      }
    }

    const browser = await puppeteer.launch(launchOptions);
    const page = await browser.newPage();

    // Get the domain from URL
    const url = new URL(websiteUrl);
    const domain = url.hostname;

    // Set cookies
    if (cookies && cookies.length > 0) {
      const formattedCookies = cookies.map(cookie => ({
        name: cookie.name,
        value: cookie.value,
        domain: cookie.domain || `.${domain}`,
        path: cookie.path || '/',
        secure: cookie.secure || websiteUrl.startsWith('https'),
        httpOnly: cookie.httpOnly || false,
        sameSite: cookie.sameSite || 'Lax'
      }));

      await page.setCookie(...formattedCookies);
      log(`Set ${formattedCookies.length} cookies`, 'blue');
    }

    // Navigate to URL
    await page.goto(websiteUrl, { waitUntil: 'domcontentloaded' });

    const sessionId = `local-${Date.now()}`;
    activeSessions.set(sessionId, { browser, page, websiteName });

    log(`Browser launched successfully!`, 'green');

    // Handle browser close
    browser.on('disconnected', () => {
      activeSessions.delete(sessionId);
      log(`Session closed: ${websiteName}`, 'yellow');
    });

    return sessionId;
  } catch (error) {
    log(`Launch failed: ${error.message}`, 'red');
    return null;
  }
}

// Interactive prompt for credentials
async function promptCredentials() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    console.log('\n' + colors.cyan + '╔════════════════════════════════════════════════╗');
    console.log('║   Neo Local Launcher - Login                   ║');
    console.log('╚════════════════════════════════════════════════╝' + colors.reset);
    console.log(`\nServer: ${CONFIG.serverUrl}\n`);

    rl.question('Username: ', (username) => {
      rl.question('Password: ', (password) => {
        rl.close();
        resolve({ username, password });
      });
    });
  });
}

// Main function
async function main() {
  console.log('\n' + colors.green + '╔════════════════════════════════════════════════╗');
  console.log('║   Neo Local Launcher v1.0                      ║');
  console.log('║   Browser opens on YOUR machine!               ║');
  console.log('╚════════════════════════════════════════════════╝' + colors.reset);

  // Login if no token
  if (!CONFIG.token) {
    const { username, password } = await promptCredentials();
    const loggedIn = await login(username, password);

    if (!loggedIn) {
      log('Login failed. Please check credentials.', 'red');
      process.exit(1);
    }

    log(`Logged in as: ${CONFIG.username}`, 'green');
  }

  // Register launcher
  const launcherId = await registerLauncher();
  if (!launcherId) {
    log('Failed to register launcher. Server may not support remote launch.', 'yellow');
    log('Continuing in standalone mode...', 'yellow');
  } else {
    log(`Registered with ID: ${launcherId}`, 'blue');
  }

  log('Waiting for launch requests...', 'cyan');
  log('Press Ctrl+C to exit\n', 'yellow');

  // Start polling
  setInterval(async () => {
    if (launcherId) {
      const launches = await pollForLaunches(launcherId);

      for (const launch of launches) {
        const sessionId = await launchBrowser(launch);
        if (sessionId) {
          await acknowledgeLaunch(launch.launchId, sessionId);
        }
      }
    }
  }, CONFIG.pollInterval);

  // Keep process alive
  process.on('SIGINT', () => {
    log('\nShutting down...', 'yellow');

    // Close all active browsers
    for (const [id, session] of activeSessions) {
      try {
        session.browser.close();
      } catch (e) {}
    }

    process.exit(0);
  });
}

// Run
main().catch(console.error);
