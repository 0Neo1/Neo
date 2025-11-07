# Quick Start Guide

Get up and running with Neo Cookie Login Web App in 5 minutes!

## 🚀 Quick Setup

### 1. Install Dependencies (One Time)

```bash
cd web-app/backend
npm install
```

This installs:
- Express (web server)
- Puppeteer (browser automation)
- CORS, body-parser (middleware)
- And other dependencies

### 2. Start the Server

```bash
npm start
```

You should see:
```
╔════════════════════════════════════════════════╗
║   Neo Cookie Login - Backend Server           ║
╚════════════════════════════════════════════════╝

Server running on http://localhost:3000

API Endpoints:
  POST   /api/cookies          - Save cookies
  GET    /api/cookies          - List all saved cookies
  ...

Ready to accept requests!
```

### 3. Open the Web Interface

Open your browser and go to:
```
http://localhost:3000
```

## 📝 First Time Usage

### Step-by-Step Example

Let's save cookies for GitHub:

#### 1. Export Cookies from Neo Extension

1. Open GitHub in Chrome: `https://github.com`
2. Make sure you're logged in
3. Click the Neo Extension icon
4. Click "Export Cookies"
5. Copy the Base64 encoded string (looks like: `eyJuYW1lIjoidXNlcl9zZXNzaW9uIiwidmFsdW...`)

#### 2. Save Cookies in Web App

1. In the web app, fill the form:
   - **Website Name**: `GitHub`
   - **Website URL**: `https://github.com`
   - **Encoded Cookies**: Paste the copied string
2. Click "💾 Save Cookies"
3. You'll see: "✓ Cookies saved for GitHub"

#### 3. Launch Browser with Cookies

1. Find "GitHub" in the "Saved Websites" section
2. Click "🚀 Launch Browser"
3. A new Chrome window opens
4. You're automatically logged in to GitHub!

## 🎯 Common Use Cases

### Use Case 1: Multiple Social Media Accounts

```
1. Save cookies for:
   - Twitter Account 1
   - Twitter Account 2
   - Facebook Personal
   - Facebook Business

2. Launch any account instantly without re-logging in
```

### Use Case 2: Development/Testing

```
1. Save cookies for:
   - Development environment
   - Staging environment
   - Production environment

2. Quickly switch between authenticated sessions
```

### Use Case 3: Client Management

```
1. Save cookies for different client accounts
2. Launch specific client session when needed
3. Keep sessions organized and easily accessible
```

## 🔧 Troubleshooting

### Problem: Server won't start

**Error**: `Port 3000 already in use`

**Solution**:
```bash
# Find what's using port 3000
lsof -i :3000

# Kill the process
kill -9 <PID>

# Or use a different port
PORT=3001 npm start
```

### Problem: Browser doesn't open

**Error**: `Failed to launch browser`

**Solution**: Install Chromium dependencies
```bash
# Ubuntu/Debian
sudo apt-get install chromium-browser

# Or let Puppeteer download it
node node_modules/puppeteer/install.js
```

### Problem: Cookies don't work

**Possible Issues**:
1. ❌ Cookies expired - Export fresh cookies
2. ❌ Wrong URL format - Use full URL: `https://example.com`
3. ❌ Invalid Base64 - Copy the entire string from Neo extension

## 🎨 Interface Overview

```
┌─────────────────────────────────────┐
│  🍪 Neo Cookie Login                │
│  Manage and use cookies to login    │
├─────────────────────────────────────┤
│                                     │
│  📝 Add New Website Cookies         │
│  ┌─────────────────────────────┐   │
│  │ Website Name: [GitHub    ]  │   │
│  │ Website URL:  [https://...]│   │
│  │ Cookies:      [Base64... ] │   │
│  │ [💾 Save Cookies]           │   │
│  └─────────────────────────────┘   │
│                                     │
│  💾 Saved Websites                  │
│  ┌─────────────────────────────┐   │
│  │ 🌐 GitHub                   │   │
│  │ https://github.com          │   │
│  │ [🚀 Launch] [👁️ View] [🗑️]  │   │
│  └─────────────────────────────┘   │
│                                     │
│  🟢 Active Browser Sessions         │
│  ┌─────────────────────────────┐   │
│  │ GitHub - Session: abc123    │   │
│  │ [🛑 Close Session]          │   │
│  └─────────────────────────────┘   │
└─────────────────────────────────────┘
```

## 📱 Keyboard Shortcuts

- `Ctrl+Enter` in form - Submit
- `Esc` - Close modals
- `F5` - Refresh page (reload websites/sessions)

## 🔐 Security Tips

1. **Don't share encoded cookies** - They contain your login credentials
2. **Use HTTPS URLs** - More secure cookie handling
3. **Clear old cookies** - Delete unused website entries
4. **Private use only** - This app is for personal/development use

## 🚀 Advanced Usage

### Using the API Directly

Save cookies via curl:
```bash
curl -X POST http://localhost:3000/api/cookies \
  -H "Content-Type: application/json" \
  -d '{
    "websiteName": "GitHub",
    "websiteUrl": "https://github.com",
    "encodedCookies": "base64_string_here"
  }'
```

Get all saved cookies:
```bash
curl http://localhost:3000/api/cookies
```

Launch browser:
```bash
curl -X POST http://localhost:3000/api/launch \
  -H "Content-Type: application/json" \
  -d '{"id": "cookie-id-here"}'
```

### Integration with Scripts

```javascript
// Node.js example
const axios = require('axios');

async function launchGitHub() {
  // Get saved cookies
  const response = await axios.get('http://localhost:3000/api/cookies');
  const github = response.data.cookies.find(c => c.websiteName === 'GitHub');

  // Launch browser
  await axios.post('http://localhost:3000/api/launch', {
    id: github.id
  });

  console.log('GitHub opened!');
}

launchGitHub();
```

## 📚 Next Steps

1. ✅ Successfully launch your first website
2. 📝 Add more websites
3. 🎯 Explore the API
4. 🔧 Customize for your needs
5. 🚀 Build automation scripts

## 💡 Pro Tips

1. **Organize by category** - Name websites clearly (e.g., "GitHub - Personal", "GitHub - Work")
2. **Regular updates** - Re-export cookies every few weeks to keep them fresh
3. **Keep it running** - Leave the server running for quick access
4. **Use "View Cookies"** - Great for debugging or copying cookies to other tools

## ❓ Need Help?

1. Check the main [README.md](README.md) for detailed documentation
2. Review API documentation
3. Look at example code
4. Test with the health endpoint: `http://localhost:3000/api/health`

---

**You're all set! Start managing your cookies efficiently! 🎉**
