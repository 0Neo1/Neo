#!/bin/bash
# Neo Cookie Login - One-Click Starter
# Double-click this file to start Neo!

cd "$(dirname "$0")"

# Colors
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
NC='\033[0m'

clear
echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   Neo Cookie Login - Starting...               ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════╝${NC}"
echo ""

# Check if node is installed
if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Node.js not found. Please install Node.js first.${NC}"
    echo "Download from: https://nodejs.org/"
    read -p "Press Enter to exit..."
    exit 1
fi

# Install dependencies if needed
if [ ! -d "backend/node_modules" ]; then
    echo -e "${CYAN}Installing dependencies (first time only)...${NC}"
    cd backend && npm install && cd ..
fi

# Kill any existing process on port 3000
lsof -ti:3000 | xargs kill -9 2>/dev/null

# Start the backend
echo -e "${CYAN}Starting Neo backend server...${NC}"
cd backend
node server.js &
SERVER_PID=$!
cd ..

# Wait for server to start
sleep 3

# Open browser
echo -e "${GREEN}Opening Neo in your browser...${NC}"
open "http://localhost:3000"

echo ""
echo -e "${GREEN}╔════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║   Neo is running!                              ║${NC}"
echo -e "${GREEN}║   Browser opened at http://localhost:3000      ║${NC}"
echo -e "${GREEN}║                                                ║${NC}"
echo -e "${GREEN}║   Press Ctrl+C to stop the server              ║${NC}"
echo -e "${GREEN}╚════════════════════════════════════════════════╝${NC}"
echo ""

# Keep the script running
wait $SERVER_PID
