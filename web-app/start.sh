#!/bin/bash

# Neo Cookie Login Web App - Startup Script

echo "╔════════════════════════════════════════════════╗"
echo "║   Neo Cookie Login - Web Application          ║"
echo "║   Startup Script                               ║"
echo "╚════════════════════════════════════════════════╝"
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Check if we're in the right directory
if [ ! -d "backend" ]; then
  echo -e "${RED}❌ Error: backend directory not found${NC}"
  echo "Please run this script from the web-app directory"
  exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
  echo -e "${RED}❌ Node.js is not installed${NC}"
  echo "Please install Node.js from https://nodejs.org/"
  exit 1
fi

echo -e "${GREEN}✓${NC} Node.js found: $(node --version)"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
  echo -e "${RED}❌ npm is not installed${NC}"
  echo "Please install npm"
  exit 1
fi

echo -e "${GREEN}✓${NC} npm found: $(npm --version)"
echo ""

# Navigate to backend
cd backend

# Check if node_modules exists
if [ ! -d "node_modules" ]; then
  echo -e "${YELLOW}⚠️  Dependencies not installed${NC}"
  echo "Installing dependencies..."
  npm install

  if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Failed to install dependencies${NC}"
    exit 1
  fi

  echo -e "${GREEN}✓${NC} Dependencies installed successfully"
  echo ""
fi

# Check if port 3000 is already in use
if lsof -Pi :3000 -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo -e "${YELLOW}⚠️  Port 3000 is already in use${NC}"
  echo ""
  echo "Options:"
  echo "  1) Kill the existing process and start"
  echo "  2) Use a different port"
  echo "  3) Exit"
  echo ""
  read -p "Choose an option (1-3): " option

  case $option in
    1)
      PID=$(lsof -ti:3000)
      kill -9 $PID 2>/dev/null
      echo -e "${GREEN}✓${NC} Killed process on port 3000"
      ;;
    2)
      read -p "Enter port number: " PORT
      export PORT=$PORT
      echo -e "${GREEN}✓${NC} Using port $PORT"
      ;;
    3)
      echo "Exiting..."
      exit 0
      ;;
    *)
      echo -e "${RED}Invalid option${NC}"
      exit 1
      ;;
  esac
  echo ""
fi

# Start the server
echo -e "${GREEN}Starting server...${NC}"
echo ""
echo "----------------------------------------"
echo "Press Ctrl+C to stop the server"
echo "----------------------------------------"
echo ""

npm start
