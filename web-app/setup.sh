#!/bin/bash
set -e

echo "Starting setup..."

# Update system
sudo apt-get update
sudo apt-get install -y curl git nginx

# Install Node.js 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install Chrome dependencies and Chromium
sudo apt-get install -y chromium-browser

# Install PM2
sudo npm install -g pm2

# Setup Backend
echo "Setting up backend..."
cd /home/ubuntu/neo-app/backend
npm install

# Create .env
echo "PORT=3000" > .env
echo "JWT_SECRET=neo-cookie-secret-key-production" >> .env
echo "NODE_ENV=production" >> .env
echo "PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser" >> .env

# Start with PM2
echo "Starting PM2..."
pm2 delete neo-backend || true
pm2 start server.js --name neo-backend
pm2 save

# Setup Nginx
echo "Configuring Nginx..."
sudo rm /etc/nginx/sites-enabled/default || true
cat <<EOF | sudo tee /etc/nginx/sites-available/neo-cookie
server {
    listen 80;
    server_name _;

    location / {
        root /home/ubuntu/neo-app/frontend/public;
        try_files \$uri \$uri/ /index.html;
        index index.html;
    }

    location /api/ {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host \$host;
        proxy_cache_bypass \$http_upgrade;
    }
}
EOF

sudo ln -s /etc/nginx/sites-available/neo-cookie /etc/nginx/sites-enabled/ || true
sudo systemctl restart nginx

echo "Setup complete!"
