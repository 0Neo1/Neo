# Neo Cookie Login - Web Application

A web-based application that extends the functionality of the Neo Chrome Extension, allowing you to manage and use website cookies for automatic login through a simple web interface.

## Features

- **Cookie Management**: Store and manage cookies for multiple websites
- **Automated Login**: Launch browsers with saved cookies for instant login
- **Simple Interface**: Easy-to-use web interface for cookie operations
- **Session Management**: Track and control active browser sessions
- **Base64 Encoding**: Compatible with Neo Chrome Extension cookie format
- **Browser Automation**: Uses Puppeteer for seamless cookie injection

## Architecture

```
web-app/
├── backend/              # Node.js/Express backend
│   ├── server.js        # Main server with API endpoints
│   ├── package.json     # Dependencies
│   └── .env            # Configuration
└── frontend/            # Simple HTML/CSS/JS frontend
    └── public/
        ├── index.html   # Main page
        ├── css/
        │   └── style.css
        └── js/
            └── app.js
```

## Prerequisites

- Node.js (v14 or higher)
- npm (v6 or higher)
- Chrome/Chromium browser (for Puppeteer)

## Installation

### 1. Install Backend Dependencies

```bash
cd web-app/backend
npm install
```

### 2. Configure Environment

Edit `backend/.env` if needed (default port is 3000):

```env
PORT=3000
NODE_ENV=development
```

### 3. Start the Backend Server

```bash
npm start
```

For development with auto-reload:

```bash
npm run dev
```

The server will start at `http://localhost:3000`

## Usage

### Step 1: Export Cookies from Neo Extension

1. Open the website you want to save cookies for
2. Use the Neo Chrome Extension to export cookies
3. Copy the Base64 encoded cookie string

### Step 2: Add Website to Web App

1. Open `http://localhost:3000` in your browser
2. Fill in the form:
   - **Website Name**: e.g., "GitHub", "Twitter"
   - **Website URL**: e.g., "https://github.com"
   - **Encoded Cookies**: Paste the Base64 string from Neo extension
3. Click "Save Cookies"

### Step 3: Launch Browser with Cookies

1. Find your saved website in the "Saved Websites" section
2. Click "🚀 Launch Browser"
3. A new browser window will open with cookies injected
4. You'll be automatically logged in!

## API Documentation

### Base URL
```
http://localhost:3000/api
```

### Endpoints

#### 1. Save Cookies
```http
POST /api/cookies
Content-Type: application/json

{
  "websiteName": "GitHub",
  "websiteUrl": "https://github.com",
  "encodedCookies": "base64_encoded_string"
}

Response:
{
  "success": true,
  "id": "uuid",
  "message": "Cookies saved for GitHub",
  "cookieCount": 15
}
```

#### 2. List All Saved Cookies
```http
GET /api/cookies

Response:
{
  "success": true,
  "cookies": [
    {
      "id": "uuid",
      "websiteName": "GitHub",
      "websiteUrl": "https://github.com",
      "domain": "github.com",
      "cookieCount": 15,
      "createdAt": "2025-01-01T00:00:00.000Z",
      "lastUsed": "2025-01-01T01:00:00.000Z"
    }
  ]
}
```

#### 3. Get Specific Cookie Configuration
```http
GET /api/cookies/:id

Response:
{
  "success": true,
  "data": {
    "id": "uuid",
    "websiteName": "GitHub",
    "websiteUrl": "https://github.com",
    "encodedCookies": "base64_string",
    "cookies": [...],
    "createdAt": "...",
    "lastUsed": "..."
  }
}
```

#### 4. Delete Cookie Configuration
```http
DELETE /api/cookies/:id

Response:
{
  "success": true,
  "message": "Cookie configuration deleted"
}
```

#### 5. Launch Browser with Cookies
```http
POST /api/launch
Content-Type: application/json

{
  "id": "uuid"
}

Response:
{
  "success": true,
  "message": "Browser launched for GitHub",
  "sessionId": "session_uuid"
}
```

#### 6. Get Active Sessions
```http
GET /api/sessions

Response:
{
  "success": true,
  "sessions": [
    {
      "sessionId": "uuid",
      "websiteName": "GitHub",
      "websiteUrl": "https://github.com"
    }
  ]
}
```

#### 7. Close Browser Session
```http
POST /api/sessions/:sessionId/close

Response:
{
  "success": true,
  "message": "Session closed"
}
```

## How It Works

### Cookie Flow

```
1. User exports cookies from Neo Extension
   ↓
2. Base64 encoded cookies are sent to backend
   ↓
3. Backend decodes and stores cookies
   ↓
4. User clicks "Launch Browser"
   ↓
5. Backend launches Puppeteer browser
   ↓
6. Cookies are injected into browser
   ↓
7. Browser navigates to website
   ↓
8. User is automatically logged in!
```

### Technical Details

**Cookie Encoding/Decoding:**
- Same format as Neo Chrome Extension
- Base64 encoding of JSON cookie objects
- Preserves all cookie properties: name, value, domain, path, secure, httpOnly, sameSite, expirationDate

**Browser Automation:**
- Uses Puppeteer for headless/headful browser control
- Injects cookies before navigation
- Supports all cookie attributes

**Storage:**
- In-memory storage (Map) for development
- Can be easily replaced with database (MongoDB, PostgreSQL, etc.)

## Security Considerations

⚠️ **Important Security Notes:**

1. **Cookies contain sensitive authentication data**
   - Store securely (encrypt in production)
   - Use HTTPS in production
   - Implement proper authentication

2. **Current implementation uses:**
   - In-memory storage (lost on restart)
   - No encryption
   - No user authentication
   - **Suitable for personal/development use only**

3. **For production, add:**
   - Database with encryption
   - User authentication (JWT, sessions)
   - HTTPS/TLS
   - Rate limiting (included)
   - Input validation
   - CORS restrictions
   - Audit logging

## Upgrading to Production

### 1. Add Database

Replace Map storage with database:

```javascript
// Example with MongoDB
const mongoose = require('mongoose');

const CookieSchema = new mongoose.Schema({
  userId: String,
  websiteName: String,
  websiteUrl: String,
  encryptedCookies: String,
  createdAt: Date,
  lastUsed: Date
});
```

### 2. Add Encryption

```javascript
const crypto = require('crypto');

function encrypt(text) {
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  return cipher.update(text, 'utf8', 'hex') + cipher.final('hex');
}

function decrypt(encrypted) {
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  return decipher.update(encrypted, 'hex', 'utf8') + decipher.final('utf8');
}
```

### 3. Add Authentication

```javascript
const jwt = require('jsonwebtoken');

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (error) {
    res.status(401).json({ error: 'Invalid token' });
  }
}

app.use('/api/cookies', authMiddleware);
```

## Troubleshooting

### Port Already in Use
```bash
# Find process on port 3000
lsof -i :3000

# Kill process
kill -9 <PID>
```

### Puppeteer Issues
```bash
# Install Chromium dependencies (Linux)
sudo apt-get install -y \
  chromium-browser \
  libx11-xcb1 \
  libxcomposite1 \
  libxcursor1 \
  libxdamage1 \
  libxi6 \
  libxtst6 \
  libnss3 \
  libcups2 \
  libxss1 \
  libxrandr2 \
  libasound2 \
  libpangocairo-1.0-0 \
  libatk1.0-0 \
  libatk-bridge2.0-0 \
  libgtk-3-0
```

### CORS Errors
- Ensure backend is running on the correct port
- Update `API_BASE_URL` in `frontend/public/js/app.js` if needed

## Development

### Project Structure

```
web-app/
├── backend/
│   ├── server.js           # Express server with all logic
│   ├── package.json        # Node.js dependencies
│   └── .env               # Environment configuration
│
└── frontend/
    └── public/
        ├── index.html      # Main HTML page
        ├── css/
        │   └── style.css   # Styling
        └── js/
            └── app.js      # Frontend JavaScript
```

### Adding Features

**Example: Add Cookie Categories**

1. Update backend storage:
```javascript
cookieStorage.set(id, {
  ...existingData,
  category: 'social' // or 'work', 'personal', etc.
});
```

2. Update frontend form to include category selection
3. Update API endpoints to filter by category

## License

This project is part of the Neo Chrome Extension ecosystem.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## Support

For issues or questions:
- Check the troubleshooting section
- Review the API documentation
- Open an issue on GitHub

## Related Projects

- **Neo Chrome Extension**: Original browser extension for cookie management
- **Puppeteer**: Browser automation library

---

**Note**: This application is designed for personal use and development. Implement proper security measures before deploying to production.
