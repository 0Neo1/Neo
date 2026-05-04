# Render.com Deployment Guide - Neo Cookie Login

## Overview

Render.com is a modern cloud platform that makes it easy to deploy Node.js applications with Puppeteer support and persistent storage.

**Pricing**: 
- Free tier available (with limitations)
- Paid plans start at $7/month for Web Services

---

## Prerequisites

- GitHub account
- Render.com account (sign up at https://render.com)
- Your Neo Cookie Login code pushed to a GitHub repository

---

## Part 1: Prepare Your Application

### 1.1 Project Structure Requirements

Your project should have this structure:
```
web-app/
├── backend/
│   ├── server.js
│   ├── db.js
│   ├── package.json
│   ├── .env (don't commit this)
│   └── neo_database.sqlite
└── frontend/
    └── public/
        ├── index.html
        ├── portal.html
        ├── admin.html
        └── js/
```

### 1.2 Update package.json

Edit `/backend/package.json` to add Puppeteer with Chromium:

```json
{
  "name": "neo-cookie-backend",
  "version": "1.0.0",
  "description": "Neo Cookie Login Backend",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "body-parser": "^1.20.2",
    "helmet": "^7.1.0",
    "express-rate-limit": "^7.1.5",
    "crypto-js": "^4.2.0",
    "uuid": "^9.0.1",
    "puppeteer": "^21.6.1",
    "puppeteer-extra": "^3.3.6",
    "puppeteer-extra-plugin-stealth": "^2.11.2",
    "dotenv": "^16.3.1",
    "sqlite3": "^5.1.6",
    "bcryptjs": "^2.4.3",
    "jsonwebtoken": "^9.0.2"
  },
  "engines": {
    "node": ">=18.0.0"
  }
}
```

### 1.3 Update server.js for Production

Add this at the top of `server.js` after imports:

```javascript
const path = require('path');

// Serve static files from frontend
app.use(express.static(path.join(__dirname, '../frontend/public')));

// Serve index.html for root
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/public/index.html'));
});
```

### 1.4 Create render.yaml (Optional but Recommended)

Create `render.yaml` in your project root:

```yaml
services:
  - type: web
    name: neo-cookie-login
    env: node
    region: oregon
    plan: starter
    buildCommand: cd backend && npm install
    startCommand: cd backend && npm start
    envVars:
      - key: NODE_ENV
        value: production
      - key: PORT
        value: 3000
      - key: JWT_SECRET
        generateValue: true
      - key: PUPPETEER_SKIP_CHROMIUM_DOWNLOAD
        value: false
      - key: PUPPETEER_EXECUTABLE_PATH
        value: /usr/bin/chromium-browser
    disk:
      name: neo-data
      mountPath: /opt/render/project/src/backend
      sizeGB: 1
```

### 1.5 Create .gitignore

Ensure you have a `.gitignore` file:

```
node_modules/
.env
*.log
.DS_Store
neo_database.sqlite
backups/
```

### 1.6 Push to GitHub

```bash
cd /Users/sauravsingh/Desktop/web_app/Neo/web-app

# Initialize git if not already done
git init

# Add all files
git add .

# Commit
git commit -m "Prepare for Render deployment"

# Create GitHub repository and push
git remote add origin https://github.com/YOUR_USERNAME/neo-cookie-login.git
git branch -M main
git push -u origin main
```

---

## Part 2: Deploy on Render

### 2.1 Create New Web Service

1. **Login to Render**: Go to https://dashboard.render.com
2. **Click "New +"** → Select **"Web Service"**
3. **Connect GitHub**: 
   - Click "Connect account" if first time
   - Authorize Render to access your repositories
4. **Select Repository**: Choose your `neo-cookie-login` repository

### 2.2 Configure Web Service

Fill in the following settings:

**Basic Settings:**
- **Name**: `neo-cookie-login` (or your preferred name)
- **Region**: Choose closest to your users (e.g., Oregon, Frankfurt)
- **Branch**: `main`
- **Root Directory**: Leave empty (or specify if your code is in a subdirectory)
- **Runtime**: `Node`

**Build & Deploy:**
- **Build Command**: 
  ```bash
  cd backend && npm install
  ```
- **Start Command**: 
  ```bash
  cd backend && npm start
  ```

**Instance Type:**
- **Free** (for testing) - Has limitations
- **Starter** ($7/month) - Recommended for production

### 2.3 Add Environment Variables

Click **"Advanced"** → **"Add Environment Variable"**

Add these variables:

| Key | Value |
|-----|-------|
| `NODE_ENV` | `production` |
| `PORT` | `3000` |
| `JWT_SECRET` | `your-super-secret-jwt-key-change-this` |
| `PUPPETEER_SKIP_CHROMIUM_DOWNLOAD` | `false` |
| `PUPPETEER_EXECUTABLE_PATH` | `/usr/bin/chromium-browser` |

### 2.4 Add Persistent Disk (Important!)

**For SQLite database persistence:**

1. Scroll to **"Disks"** section
2. Click **"Add Disk"**
3. Configure:
   - **Name**: `neo-data`
   - **Mount Path**: `/opt/render/project/src/backend`
   - **Size**: `1 GB` (minimum)

**Note**: Persistent disks are only available on paid plans ($7/month+)

### 2.5 Deploy

1. Click **"Create Web Service"**
2. Render will start building and deploying your app
3. Watch the logs for any errors

---

## Part 3: Install Chromium on Render

### 3.1 Create render-build.sh

Create `render-build.sh` in your project root:

```bash
#!/usr/bin/env bash
# exit on error
set -o errexit

# Install Chromium
apt-get update
apt-get install -y chromium chromium-driver

# Install Node.js dependencies
cd backend
npm install
```

Make it executable:
```bash
chmod +x render-build.sh
```

### 3.2 Update Build Command

In Render dashboard, update the **Build Command** to:
```bash
./render-build.sh
```

### 3.3 Alternative: Use Dockerfile

Create `Dockerfile` in project root:

```dockerfile
FROM node:18-slim

# Install Chromium and dependencies
RUN apt-get update && apt-get install -y \
    chromium \
    chromium-driver \
    fonts-liberation \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libcups2 \
    libdbus-1-3 \
    libgbm1 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libx11-xcb1 \
    libxcomposite1 \
    libxdamage1 \
    libxrandr2 \
    xdg-utils \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy package files
COPY backend/package*.json ./backend/

# Install dependencies
RUN cd backend && npm install

# Copy application files
COPY . .

# Expose port
EXPOSE 3000

# Start application
CMD ["node", "backend/server.js"]
```

Then in Render, select **"Docker"** as runtime instead of Node.

---

## Part 4: Update Puppeteer Configuration

### 4.1 Modify Puppeteer Launch Options

In your `server.js`, update the Puppeteer configuration:

```javascript
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

// Puppeteer launch configuration for Render
const getBrowserConfig = () => {
    const isProduction = process.env.NODE_ENV === 'production';
    
    if (isProduction) {
        return {
            headless: 'new',
            executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium-browser',
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--no-first-run',
                '--no-zygote',
                '--single-process',
                '--disable-extensions'
            ]
        };
    }
    
    return {
        headless: false,
        args: ['--no-sandbox']
    };
};

// Use in your launch endpoint
app.post('/api/launch', authenticateToken, async (req, res) => {
    try {
        const browser = await puppeteer.launch(getBrowserConfig());
        // ... rest of your code
    } catch (error) {
        console.error('Browser launch error:', error);
        res.status(500).json({ error: 'Failed to launch browser' });
    }
});
```

---

## Part 5: Database Considerations

### 5.1 Free Tier Limitation

⚠️ **Important**: Render's free tier has **ephemeral storage** - your SQLite database will be reset on each deployment!

**Solutions:**

**Option A: Upgrade to Paid Plan** ($7/month)
- Includes persistent disk storage
- Recommended for production

**Option B: Use External Database** (Free tier compatible)
- Migrate to PostgreSQL (Render offers free PostgreSQL)
- Use Supabase (free tier available)
- Use MongoDB Atlas (free tier available)

### 5.2 Migrate to PostgreSQL (Optional)

If you want to use Render's free PostgreSQL:

1. **Create PostgreSQL Database** in Render
2. **Install pg package**:
   ```bash
   npm install pg
   ```
3. **Update db.js** to use PostgreSQL instead of SQLite
4. **Update schema** for PostgreSQL compatibility

---

## Part 6: Configure Custom Domain (Optional)

### 6.1 Add Custom Domain

1. Go to your service in Render dashboard
2. Click **"Settings"** → **"Custom Domains"**
3. Click **"Add Custom Domain"**
4. Enter your domain: `yourdomain.com`
5. Follow DNS configuration instructions

### 6.2 Update DNS Records

Add these records to your domain registrar:

| Type | Name | Value |
|------|------|-------|
| CNAME | www | `your-app.onrender.com` |
| A | @ | Render's IP (provided in dashboard) |

### 6.3 SSL Certificate

Render automatically provisions SSL certificates for custom domains (free HTTPS).

---

## Part 7: Monitoring & Logs

### 7.1 View Logs

1. Go to your service dashboard
2. Click **"Logs"** tab
3. View real-time logs

### 7.2 Set Up Alerts

1. Go to **"Settings"** → **"Notifications"**
2. Add email or Slack webhook
3. Configure alert triggers (deploy failures, crashes, etc.)

### 7.3 Metrics

- View CPU and memory usage in dashboard
- Monitor request rates
- Track deployment history

---

## Part 8: Deployment Workflow

### 8.1 Automatic Deployments

Render automatically deploys when you push to your main branch:

```bash
# Make changes locally
git add .
git commit -m "Update feature"
git push origin main

# Render will automatically deploy
```

### 8.2 Manual Deployments

1. Go to your service dashboard
2. Click **"Manual Deploy"** → **"Deploy latest commit"**

### 8.3 Rollback

1. Go to **"Events"** tab
2. Find previous successful deployment
3. Click **"Rollback to this version"**

---

## Part 9: Environment-Specific Configuration

### 9.1 Update Frontend API URLs

In your frontend JavaScript files, update API calls to use relative URLs:

```javascript
// Before (local development)
const API_BASE_URL = 'http://localhost:3000/api';

// After (production-ready)
const API_BASE_URL = window.location.origin + '/api';
```

Or use environment detection:

```javascript
const API_BASE_URL = window.location.hostname === 'localhost' 
    ? 'http://localhost:3000/api'
    : '/api';
```

---

## Part 10: Troubleshooting

### 10.1 Build Failures

**Issue**: Build fails with "command not found"
```bash
# Solution: Check build command path
cd backend && npm install
```

**Issue**: Chromium installation fails
```bash
# Solution: Use Dockerfile approach instead of build script
```

### 10.2 Runtime Errors

**Issue**: "Browser not found"
```bash
# Solution: Verify PUPPETEER_EXECUTABLE_PATH
# Check logs for actual Chromium location
which chromium-browser
```

**Issue**: Database resets on deploy
```bash
# Solution: Add persistent disk (paid plan required)
# Or migrate to PostgreSQL
```

### 10.3 Performance Issues

**Issue**: Slow response times
```bash
# Solutions:
# 1. Upgrade to Starter plan ($7/month)
# 2. Optimize Puppeteer usage
# 3. Implement caching
```

---

## Part 11: Cost Breakdown

### Free Tier
- ✅ 750 hours/month
- ✅ Automatic SSL
- ❌ No persistent disk
- ❌ Sleeps after 15 min inactivity
- ❌ Limited bandwidth

### Starter Plan ($7/month)
- ✅ Always on
- ✅ 1GB persistent disk
- ✅ Better performance
- ✅ No sleep
- ✅ More bandwidth

### Professional Plan ($25/month)
- ✅ Everything in Starter
- ✅ 10GB disk
- ✅ Priority support
- ✅ Higher limits

---

## Part 12: Quick Reference

### Your App URLs

After deployment, your app will be available at:
```
https://neo-cookie-login.onrender.com
https://neo-cookie-login.onrender.com/portal.html
https://neo-cookie-login.onrender.com/admin.html
```

### Useful Commands

```bash
# View logs
render logs -s neo-cookie-login

# Deploy manually
render deploy -s neo-cookie-login

# SSH into service (paid plans only)
render ssh neo-cookie-login
```

### Environment Variables Quick Add

```bash
# Using Render CLI
render env set JWT_SECRET=your-secret-key -s neo-cookie-login
```

---

## Part 13: Best Practices

### 13.1 Security

- ✅ Always use environment variables for secrets
- ✅ Enable HTTPS (automatic on Render)
- ✅ Set strong JWT_SECRET
- ✅ Use rate limiting
- ✅ Keep dependencies updated

### 13.2 Performance

- ✅ Use persistent disk for SQLite
- ✅ Implement connection pooling
- ✅ Cache static assets
- ✅ Optimize Puppeteer usage
- ✅ Monitor memory usage

### 13.3 Reliability

- ✅ Set up health checks
- ✅ Configure auto-deploy
- ✅ Enable notifications
- ✅ Regular backups
- ✅ Test before deploying

---

## Comparison: Render vs EC2

| Feature | Render | AWS EC2 |
|---------|--------|---------|
| **Setup Time** | 10 minutes | 1-2 hours |
| **Ease of Use** | ⭐⭐⭐⭐⭐ | ⭐⭐⭐ |
| **Cost (Starter)** | $7/month | $8-10/month |
| **Free Tier** | 750 hrs/month | 12 months free |
| **Auto-Deploy** | ✅ Yes | ❌ Manual |
| **SSL** | ✅ Automatic | ⚙️ Manual setup |
| **Scaling** | ✅ Easy | ⚙️ Manual |
| **Control** | ⚙️ Limited | ✅ Full |

---

## Support & Resources

- **Render Documentation**: https://render.com/docs
- **Render Community**: https://community.render.com
- **Puppeteer on Render**: https://render.com/docs/puppeteer
- **Status Page**: https://status.render.com

---

## Next Steps

1. ✅ Push code to GitHub
2. ✅ Create Render account
3. ✅ Deploy web service
4. ✅ Add environment variables
5. ✅ Configure persistent disk (if paid plan)
6. ✅ Test your application
7. ✅ Set up custom domain (optional)
8. ✅ Configure monitoring

---

**Deployment Complete!** 🚀

Your Neo Cookie Login application is now live on Render with:
- ✅ Automatic deployments from GitHub
- ✅ HTTPS enabled
- ✅ Puppeteer/Chrome support
- ✅ Production-ready configuration
