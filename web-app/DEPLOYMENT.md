# AWS EC2 Deployment Guide - Neo Cookie Login

## Prerequisites

- AWS Account
- SSH key pair for EC2 access
- Domain name (optional, for custom domain)
- Basic knowledge of Linux commands

---

## Part 1: EC2 Instance Setup

### 1.1 Launch EC2 Instance

1. **Login to AWS Console** → Navigate to EC2 Dashboard
2. **Launch Instance** with these settings:
   - **Name**: `neo-cookie-server`
   - **AMI**: Ubuntu Server 22.04 LTS (Free tier eligible)
   - **Instance Type**: `t2.micro` (1 vCPU, 1GB RAM) or `t2.small` (2GB RAM recommended)
   - **Key Pair**: Create new or select existing SSH key pair (download `.pem` file)
   - **Network Settings**:
     - Allow SSH (port 22) from your IP
     - Allow HTTP (port 80) from anywhere (0.0.0.0/0)
     - Allow HTTPS (port 443) from anywhere (0.0.0.0/0)
     - Allow Custom TCP (port 3000) from anywhere (for testing)
   - **Storage**: 8-20 GB gp3

3. **Launch Instance** and note the **Public IPv4 address**

### 1.2 Connect to EC2 Instance

```bash
# Set permissions for your key file
chmod 400 /path/to/your-key.pem

# SSH into your instance
ssh -i /path/to/your-key.pem ubuntu@YOUR_EC2_PUBLIC_IP
```

---

## Part 2: Server Configuration

### 2.1 Update System & Install Dependencies

```bash
# Update package list
sudo apt update && sudo apt upgrade -y

# Install Node.js 20.x (LTS)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version  # Should show v20.x.x
npm --version

# Install Git
sudo apt install -y git

# Install PM2 (Process Manager)
sudo npm install -g pm2

# Install Nginx (Reverse Proxy)
sudo apt install -y nginx
```

### 2.2 Install Chrome/Chromium for Puppeteer

```bash
# Install Chrome dependencies
sudo apt install -y \
    ca-certificates \
    fonts-liberation \
    libappindicator3-1 \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libc6 \
    libcairo2 \
    libcups2 \
    libdbus-1-3 \
    libexpat1 \
    libfontconfig1 \
    libgbm1 \
    libgcc1 \
    libglib2.0-0 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libstdc++6 \
    libx11-6 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrandr2 \
    libxrender1 \
    libxss1 \
    libxtst6 \
    lsb-release \
    wget \
    xdg-utils

# Install Chromium
sudo apt install -y chromium-browser
```

---

## Part 3: Deploy Application

### 3.1 Clone/Upload Your Application

**Option A: Using Git (Recommended)**
```bash
# Create app directory
mkdir -p /home/ubuntu/neo-app
cd /home/ubuntu/neo-app

# If you have a Git repository
git clone YOUR_REPO_URL .

# Or create the structure manually and upload files
```

**Option B: Upload via SCP from your local machine**
```bash
# From your local machine (not on EC2)
cd /Users/sauravsingh/Desktop/web_app/Neo/web-app
scp -i /path/to/your-key.pem -r backend ubuntu@YOUR_EC2_PUBLIC_IP:/home/ubuntu/neo-app/
scp -i /path/to/your-key.pem -r frontend ubuntu@YOUR_EC2_PUBLIC_IP:/home/ubuntu/neo-app/
```

### 3.2 Install Application Dependencies

```bash
# Navigate to backend directory
cd /home/ubuntu/neo-app/backend

# Install dependencies
npm install

# Create .env file
nano .env
```

Add the following to `.env`:
```env
PORT=3000
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
NODE_ENV=production
```

Press `Ctrl+X`, then `Y`, then `Enter` to save.

### 3.3 Test the Application

```bash
# Test run
npm start

# If it works, you should see:
# Server running on http://localhost:3000
```

Press `Ctrl+C` to stop the test.

---

## Part 4: Configure PM2 (Process Manager)

### 4.1 Create PM2 Ecosystem File

```bash
cd /home/ubuntu/neo-app/backend
nano ecosystem.config.js
```

Add this configuration:
```javascript
module.exports = {
  apps: [{
    name: 'neo-cookie-backend',
    script: 'server.js',
    cwd: '/home/ubuntu/neo-app/backend',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '1G',
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    },
    error_file: '/home/ubuntu/neo-app/logs/err.log',
    out_file: '/home/ubuntu/neo-app/logs/out.log',
    log_file: '/home/ubuntu/neo-app/logs/combined.log',
    time: true
  }]
};
```

### 4.2 Start Application with PM2

```bash
# Create logs directory
mkdir -p /home/ubuntu/neo-app/logs

# Start the application
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup PM2 to start on system boot
pm2 startup systemd
# Copy and run the command that PM2 outputs

# Check status
pm2 status
pm2 logs neo-cookie-backend
```

---

## Part 5: Configure Nginx (Reverse Proxy)

### 5.1 Create Nginx Configuration

```bash
sudo nano /etc/nginx/sites-available/neo-cookie
```

Add this configuration:
```nginx
server {
    listen 80;
    server_name YOUR_EC2_PUBLIC_IP;  # Or your domain name

    # Frontend files
    location / {
        root /home/ubuntu/neo-app/frontend/public;
        try_files $uri $uri/ /index.html;
        index index.html;
    }

    # API proxy
    location /api/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Static files
    location /css/ {
        root /home/ubuntu/neo-app/frontend/public;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    location /js/ {
        root /home/ubuntu/neo-app/frontend/public;
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

### 5.2 Enable Site & Restart Nginx

```bash
# Enable the site
sudo ln -s /etc/nginx/sites-available/neo-cookie /etc/nginx/sites-enabled/

# Remove default site
sudo rm /etc/nginx/sites-enabled/default

# Test configuration
sudo nginx -t

# Restart Nginx
sudo systemctl restart nginx

# Enable Nginx to start on boot
sudo systemctl enable nginx
```

---

## Part 6: Configure Firewall (UFW)

```bash
# Enable UFW
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

# Check status
sudo ufw status
```

---

## Part 7: SSL Certificate (HTTPS) - Optional but Recommended

### 7.1 Install Certbot

```bash
sudo apt install -y certbot python3-certbot-nginx
```

### 7.2 Obtain SSL Certificate

**Note**: You need a domain name for this step.

```bash
# Replace with your domain
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com

# Follow the prompts
# Certbot will automatically configure Nginx for HTTPS
```

### 7.3 Auto-renewal Setup

```bash
# Test renewal
sudo certbot renew --dry-run

# Certbot automatically sets up a cron job for renewal
```

---

## Part 8: Database Backup Strategy

### 8.1 Create Backup Script

```bash
nano /home/ubuntu/neo-app/backup.sh
```

Add:
```bash
#!/bin/bash
BACKUP_DIR="/home/ubuntu/neo-app/backups"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p $BACKUP_DIR

# Backup SQLite database
cp /home/ubuntu/neo-app/backend/neo_database.sqlite $BACKUP_DIR/neo_database_$DATE.sqlite

# Keep only last 7 days of backups
find $BACKUP_DIR -name "neo_database_*.sqlite" -mtime +7 -delete

echo "Backup completed: neo_database_$DATE.sqlite"
```

Make it executable:
```bash
chmod +x /home/ubuntu/neo-app/backup.sh
```

### 8.2 Setup Cron Job for Daily Backups

```bash
crontab -e
```

Add this line (runs daily at 2 AM):
```
0 2 * * * /home/ubuntu/neo-app/backup.sh >> /home/ubuntu/neo-app/logs/backup.log 2>&1
```

---

## Part 9: Monitoring & Maintenance

### 9.1 Useful PM2 Commands

```bash
# View logs
pm2 logs neo-cookie-backend

# Restart application
pm2 restart neo-cookie-backend

# Stop application
pm2 stop neo-cookie-backend

# Monitor resources
pm2 monit

# View detailed info
pm2 info neo-cookie-backend
```

### 9.2 Nginx Commands

```bash
# Check status
sudo systemctl status nginx

# Restart
sudo systemctl restart nginx

# View error logs
sudo tail -f /var/log/nginx/error.log

# View access logs
sudo tail -f /var/log/nginx/access.log
```

### 9.3 System Monitoring

```bash
# Check disk space
df -h

# Check memory usage
free -h

# Check CPU usage
top

# Check running processes
ps aux | grep node
```

---

## Part 10: Updating Your Application

### 10.1 Update Code

```bash
cd /home/ubuntu/neo-app

# If using Git
git pull origin main

# Or upload new files via SCP
```

### 10.2 Update Dependencies & Restart

```bash
cd /home/ubuntu/neo-app/backend
npm install
pm2 restart neo-cookie-backend
```

---

## Part 11: Security Best Practices

### 11.1 Change Default SSH Port (Optional)

```bash
sudo nano /etc/ssh/sshd_config
# Change: Port 22 to Port 2222
sudo systemctl restart sshd

# Update security group to allow port 2222
```

### 11.2 Disable Root Login

```bash
sudo nano /etc/ssh/sshd_config
# Set: PermitRootLogin no
sudo systemctl restart sshd
```

### 11.3 Setup Fail2Ban

```bash
sudo apt install -y fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

### 11.4 Regular Updates

```bash
# Create update script
nano /home/ubuntu/update-system.sh
```

Add:
```bash
#!/bin/bash
sudo apt update
sudo apt upgrade -y
sudo apt autoremove -y
```

```bash
chmod +x /home/ubuntu/update-system.sh

# Add to crontab (weekly updates on Sunday at 3 AM)
crontab -e
# Add: 0 3 * * 0 /home/ubuntu/update-system.sh >> /home/ubuntu/update.log 2>&1
```

---

## Part 12: Access Your Application

### 12.1 Via Public IP
```
http://YOUR_EC2_PUBLIC_IP
```

### 12.2 Via Domain (if configured)
```
https://yourdomain.com
```

### 12.3 Test Endpoints
- Admin Dashboard: `http://YOUR_EC2_PUBLIC_IP/`
- User Portal: `http://YOUR_EC2_PUBLIC_IP/portal.html`
- API Health: `http://YOUR_EC2_PUBLIC_IP/api/users`

---

## Troubleshooting

### Application Won't Start
```bash
# Check PM2 logs
pm2 logs neo-cookie-backend

# Check if port 3000 is in use
sudo lsof -i :3000

# Check Node.js version
node --version
```

### Nginx Issues
```bash
# Test configuration
sudo nginx -t

# Check error logs
sudo tail -f /var/log/nginx/error.log

# Restart Nginx
sudo systemctl restart nginx
```

### Database Issues
```bash
# Check database file permissions
ls -la /home/ubuntu/neo-app/backend/neo_database.sqlite

# Fix permissions if needed
chmod 644 /home/ubuntu/neo-app/backend/neo_database.sqlite
```

### Puppeteer/Chrome Issues
```bash
# Test Chrome installation
chromium-browser --version

# Install missing dependencies
sudo apt install -y chromium-browser
```

---

## Cost Estimation

### AWS EC2 Costs (Approximate)
- **t2.micro** (Free tier): $0/month for first 12 months, then ~$8.50/month
- **t2.small**: ~$17/month
- **Storage (20GB)**: ~$2/month
- **Data Transfer**: First 1GB free, then $0.09/GB

### Total Estimated Cost
- **First Year (Free Tier)**: ~$2-5/month
- **After Free Tier**: ~$10-20/month

---

## Quick Reference Commands

```bash
# Start application
pm2 start ecosystem.config.js

# View logs
pm2 logs

# Restart application
pm2 restart neo-cookie-backend

# Check status
pm2 status

# Restart Nginx
sudo systemctl restart nginx

# View application logs
tail -f /home/ubuntu/neo-app/logs/combined.log

# Backup database manually
/home/ubuntu/neo-app/backup.sh
```

---

## Support & Resources

- **AWS EC2 Documentation**: https://docs.aws.amazon.com/ec2/
- **PM2 Documentation**: https://pm2.keymetrics.io/
- **Nginx Documentation**: https://nginx.org/en/docs/
- **Let's Encrypt**: https://letsencrypt.org/

---

**Deployment Complete!** 🚀

Your Neo Cookie Login application should now be running on AWS EC2 with:
- ✅ Automatic process management (PM2)
- ✅ Reverse proxy (Nginx)
- ✅ SSL/HTTPS (optional)
- ✅ Automatic backups
- ✅ System monitoring
- ✅ Production-ready configuration
