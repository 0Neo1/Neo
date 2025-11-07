# Usage Examples

Practical examples of using the Neo Cookie Login Web Application.

## Table of Contents

1. [Basic Usage Examples](#basic-usage-examples)
2. [API Examples](#api-examples)
3. [Integration Examples](#integration-examples)
4. [Advanced Scenarios](#advanced-scenarios)

---

## Basic Usage Examples

### Example 1: GitHub Login

#### Export Cookies

1. Login to GitHub in Chrome
2. Open Neo Extension
3. Click "Export Cookies"
4. Copy the output (example):
```
eyJuYW1lIjoidXNlcl9zZXNzaW9uIiwidmFsdWUiOiJHaDJfdGVzdDE
yMzQ1Njc4OTAiLCJkb21haW4iOiIuZ2l0aHViLmNvbSIsInBhdGgiOi
IvIiwic2VjdXJlIjp0cnVlLCJodHRwT25seSI6dHJ1ZSwic2FtZVNpd
GUiOiJMYXgifQ==
```

#### Save in Web App

1. Open `http://localhost:3000`
2. Fill form:
   ```
   Website Name: GitHub
   Website URL: https://github.com
   Encoded Cookies: [paste copied string]
   ```
3. Click "Save Cookies"

#### Launch

1. Click "🚀 Launch Browser" on GitHub entry
2. Browser opens with you logged in!

---

### Example 2: Multiple Twitter Accounts

#### Save Multiple Accounts

**Personal Account:**
```
Website Name: Twitter - Personal
Website URL: https://twitter.com
Encoded Cookies: [personal account cookies]
```

**Work Account:**
```
Website Name: Twitter - Work
Website URL: https://twitter.com
Encoded Cookies: [work account cookies]
```

**Bot Account:**
```
Website Name: Twitter - Bot
Website URL: https://twitter.com
Encoded Cookies: [bot account cookies]
```

#### Quick Switching

Now you can launch any account instantly without logging out/in!

---

## API Examples

### Example 1: Save Cookies via cURL

```bash
curl -X POST http://localhost:3000/api/cookies \
  -H "Content-Type: application/json" \
  -d '{
    "websiteName": "Reddit",
    "websiteUrl": "https://reddit.com",
    "encodedCookies": "eyJuYW1lIjoic2Vzc2lvbiIsInZhbHVlIjoiYWJj..."
  }'
```

Response:
```json
{
  "success": true,
  "id": "a1b2c3d4-e5f6-7890-g1h2-i3j4k5l6m7n8",
  "message": "Cookies saved for Reddit",
  "cookieCount": 12
}
```

---

### Example 2: List All Saved Websites

```bash
curl http://localhost:3000/api/cookies
```

Response:
```json
{
  "success": true,
  "cookies": [
    {
      "id": "a1b2c3d4-...",
      "websiteName": "GitHub",
      "websiteUrl": "https://github.com",
      "domain": "github.com",
      "cookieCount": 15,
      "createdAt": "2025-01-15T10:30:00.000Z",
      "lastUsed": "2025-01-15T14:20:00.000Z"
    },
    {
      "id": "x9y8z7w6-...",
      "websiteName": "Reddit",
      "websiteUrl": "https://reddit.com",
      "domain": "reddit.com",
      "cookieCount": 12,
      "createdAt": "2025-01-15T11:00:00.000Z",
      "lastUsed": null
    }
  ]
}
```

---

### Example 3: Launch Browser Programmatically

```bash
# First, get the ID of the website
COOKIE_ID=$(curl -s http://localhost:3000/api/cookies | \
  jq -r '.cookies[] | select(.websiteName=="GitHub") | .id')

# Launch browser with that ID
curl -X POST http://localhost:3000/api/launch \
  -H "Content-Type: application/json" \
  -d "{\"id\": \"$COOKIE_ID\"}"
```

Response:
```json
{
  "success": true,
  "message": "Browser launched for GitHub",
  "sessionId": "f7g8h9i0-..."
}
```

---

### Example 4: View Specific Cookie Details

```bash
curl http://localhost:3000/api/cookies/a1b2c3d4-e5f6-7890-g1h2-i3j4k5l6m7n8
```

Response:
```json
{
  "success": true,
  "data": {
    "id": "a1b2c3d4-...",
    "websiteName": "GitHub",
    "websiteUrl": "https://github.com",
    "domain": "github.com",
    "encodedCookies": "eyJuYW1lIjoidXNlcl9zZXNz...",
    "cookies": [
      {
        "name": "user_session",
        "value": "Gh2_test12345...",
        "domain": ".github.com",
        "path": "/",
        "secure": true,
        "httpOnly": true,
        "sameSite": "Lax"
      }
    ],
    "createdAt": "2025-01-15T10:30:00.000Z",
    "lastUsed": "2025-01-15T14:20:00.000Z"
  }
}
```

---

### Example 5: Delete Cookie Configuration

```bash
curl -X DELETE http://localhost:3000/api/cookies/a1b2c3d4-e5f6-7890-g1h2-i3j4k5l6m7n8
```

Response:
```json
{
  "success": true,
  "message": "Cookie configuration deleted"
}
```

---

## Integration Examples

### Example 1: Node.js Script

```javascript
// launch-github.js
const axios = require('axios');

const API_BASE = 'http://localhost:3000/api';

async function launchGitHub() {
  try {
    // Get all saved websites
    const response = await axios.get(`${API_BASE}/cookies`);

    // Find GitHub
    const github = response.data.cookies.find(
      c => c.websiteName === 'GitHub'
    );

    if (!github) {
      console.error('GitHub cookies not found!');
      return;
    }

    // Launch browser
    const launchResponse = await axios.post(`${API_BASE}/launch`, {
      id: github.id
    });

    console.log('✓ GitHub opened!');
    console.log('Session ID:', launchResponse.data.sessionId);
  } catch (error) {
    console.error('Error:', error.message);
  }
}

launchGitHub();
```

Run:
```bash
node launch-github.js
```

---

### Example 2: Python Script

```python
# launch_website.py
import requests
import sys

API_BASE = 'http://localhost:3000/api'

def launch_website(website_name):
    # Get all cookies
    response = requests.get(f'{API_BASE}/cookies')
    cookies = response.json()['cookies']

    # Find website
    website = next((c for c in cookies if c['websiteName'] == website_name), None)

    if not website:
        print(f'❌ {website_name} not found!')
        return

    # Launch
    launch_response = requests.post(f'{API_BASE}/launch', json={
        'id': website['id']
    })

    if launch_response.json()['success']:
        print(f'✓ {website_name} opened!')
        print(f"Session: {launch_response.json()['sessionId']}")
    else:
        print('❌ Failed to launch')

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print('Usage: python launch_website.py <website_name>')
    else:
        launch_website(sys.argv[1])
```

Run:
```bash
python launch_website.py "GitHub"
python launch_website.py "Twitter - Personal"
```

---

### Example 3: Bash Script for Quick Launch

```bash
#!/bin/bash
# quick-launch.sh

API_BASE="http://localhost:3000/api"
WEBSITE_NAME="$1"

if [ -z "$WEBSITE_NAME" ]; then
  echo "Usage: ./quick-launch.sh <website_name>"
  exit 1
fi

# Get cookie ID
COOKIE_ID=$(curl -s "$API_BASE/cookies" | \
  jq -r ".cookies[] | select(.websiteName==\"$WEBSITE_NAME\") | .id")

if [ -z "$COOKIE_ID" ]; then
  echo "❌ Website '$WEBSITE_NAME' not found!"
  exit 1
fi

# Launch browser
RESPONSE=$(curl -s -X POST "$API_BASE/launch" \
  -H "Content-Type: application/json" \
  -d "{\"id\": \"$COOKIE_ID\"}")

SUCCESS=$(echo "$RESPONSE" | jq -r '.success')

if [ "$SUCCESS" = "true" ]; then
  SESSION_ID=$(echo "$RESPONSE" | jq -r '.sessionId')
  echo "✓ $WEBSITE_NAME opened!"
  echo "Session ID: $SESSION_ID"
else
  echo "❌ Failed to launch $WEBSITE_NAME"
fi
```

Make executable and run:
```bash
chmod +x quick-launch.sh
./quick-launch.sh "GitHub"
```

---

### Example 4: JavaScript Bookmarklet

```javascript
// Save as a bookmark for quick cookie saving
javascript:(function(){
  const cookies = document.cookie.split(';').map(c => {
    const [name, value] = c.trim().split('=');
    return {
      name,
      value,
      domain: window.location.hostname,
      path: '/',
      secure: window.location.protocol === 'https:',
      httpOnly: false,
      sameSite: 'Lax'
    };
  });
  const encoded = btoa(cookies.map(c => JSON.stringify(c)).join(';'));
  prompt('Encoded Cookies (paste into Neo app):', encoded);
})();
```

---

## Advanced Scenarios

### Scenario 1: Automated Testing

```javascript
// test-suite.js
const axios = require('axios');
const assert = require('assert');

const API = 'http://localhost:3000/api';

describe('Neo Cookie Web App', () => {
  let testCookieId;

  it('should save cookies', async () => {
    const response = await axios.post(`${API}/cookies`, {
      websiteName: 'Test Site',
      websiteUrl: 'https://example.com',
      encodedCookies: 'dGVzdA=='
    });

    assert.strictEqual(response.data.success, true);
    testCookieId = response.data.id;
  });

  it('should list cookies', async () => {
    const response = await axios.get(`${API}/cookies`);
    assert.strictEqual(response.data.success, true);
    assert(response.data.cookies.length > 0);
  });

  it('should delete cookies', async () => {
    const response = await axios.delete(`${API}/cookies/${testCookieId}`);
    assert.strictEqual(response.data.success, true);
  });
});
```

---

### Scenario 2: Cookie Rotation System

```javascript
// cookie-rotator.js
const axios = require('axios');

const API = 'http://localhost:3000/api';

// Rotate between multiple accounts every 5 minutes
const accounts = ['Twitter - Account 1', 'Twitter - Account 2', 'Twitter - Account 3'];
let currentIndex = 0;

async function rotateAccount() {
  const accountName = accounts[currentIndex];

  // Get cookies
  const response = await axios.get(`${API}/cookies`);
  const account = response.data.cookies.find(c => c.websiteName === accountName);

  if (account) {
    // Launch browser
    await axios.post(`${API}/launch`, { id: account.id });
    console.log(`Switched to: ${accountName}`);
  }

  // Move to next account
  currentIndex = (currentIndex + 1) % accounts.length;
}

// Rotate every 5 minutes
setInterval(rotateAccount, 5 * 60 * 1000);

// Start immediately
rotateAccount();
```

---

### Scenario 3: Cookie Expiry Checker

```javascript
// check-expiry.js
const axios = require('axios');

async function checkExpiredCookies() {
  const response = await axios.get('http://localhost:3000/api/cookies');
  const now = Date.now();

  for (const website of response.data.cookies) {
    const detailResponse = await axios.get(`http://localhost:3000/api/cookies/${website.id}`);
    const cookies = detailResponse.data.data.cookies;

    const expired = cookies.filter(c => {
      if (c.expirationDate) {
        return c.expirationDate * 1000 < now;
      }
      return false;
    });

    if (expired.length > 0) {
      console.log(`⚠️  ${website.websiteName} has ${expired.length} expired cookies!`);
    } else {
      console.log(`✓ ${website.websiteName} cookies are fresh`);
    }
  }
}

checkExpiredCookies();
```

---

### Scenario 4: Batch Cookie Import

```javascript
// batch-import.js
const axios = require('axios');
const fs = require('fs');

// Load from JSON file
const websites = JSON.parse(fs.readFileSync('cookies-export.json'));

async function importBatch() {
  for (const site of websites) {
    try {
      await axios.post('http://localhost:3000/api/cookies', site);
      console.log(`✓ Imported ${site.websiteName}`);
    } catch (error) {
      console.error(`✗ Failed to import ${site.websiteName}: ${error.message}`);
    }
  }
}

importBatch();
```

Example `cookies-export.json`:
```json
[
  {
    "websiteName": "GitHub",
    "websiteUrl": "https://github.com",
    "encodedCookies": "eyJuYW1lIjoidXNlcl9zZXNz..."
  },
  {
    "websiteName": "Twitter",
    "websiteUrl": "https://twitter.com",
    "encodedCookies": "eyJuYW1lIjoiYXV0aF90b2tl..."
  }
]
```

---

## Tips & Tricks

### 1. Quick Launch Alias

Add to `.bashrc` or `.zshrc`:
```bash
alias launch-github='curl -X POST http://localhost:3000/api/launch -H "Content-Type: application/json" -d "{\"id\":\"YOUR_GITHUB_ID\"}"'
```

### 2. Monitor Active Sessions

```bash
watch -n 5 'curl -s http://localhost:3000/api/sessions | jq'
```

### 3. Auto-backup Cookies

```bash
# Backup script
#!/bin/bash
curl -s http://localhost:3000/api/cookies | \
  jq > "cookies-backup-$(date +%Y%m%d).json"
```

---

## Error Handling Examples

### Handle Network Errors

```javascript
async function safeLaunch(websiteName) {
  try {
    const response = await axios.get(`${API}/cookies`);
    const website = response.data.cookies.find(c => c.websiteName === websiteName);

    if (!website) {
      throw new Error(`Website ${websiteName} not found`);
    }

    await axios.post(`${API}/launch`, { id: website.id });
    console.log('✓ Success!');
  } catch (error) {
    if (error.code === 'ECONNREFUSED') {
      console.error('❌ Server is not running. Start with: npm start');
    } else if (error.response) {
      console.error(`❌ Server error: ${error.response.data.error}`);
    } else {
      console.error(`❌ Error: ${error.message}`);
    }
  }
}
```

---

**Need more examples? Check the API documentation in README.md!**
