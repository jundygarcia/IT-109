@echo off
REM ==================================================================
REM  EcoSync - Waste Management System  (IT 109 Final Project)
REM  Double-click this file to start the system on Windows.
REM  It does NOT delete or reset any data.
REM ==================================================================
title EcoSync Server
cd /d "%~dp0backend"

echo.
echo  ===== EcoSync startup =====
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo  [ERROR] Node.js is not installed or not in PATH.
  echo          Install the LTS version from https://nodejs.org and try again.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo  Node.js %%v found

if not exist ".env" (
  echo  [SETUP] backend\.env not found. Creating it from .env.example ...
  copy /y ".env.example" ".env" >nul
  echo.
  echo  Please open backend\.env in VS Code and fill in:
  echo     DB_PASSWORD  - your PostgreSQL password from pgAdmin 4
  echo     JWT_SECRET   - a long random text, at least 32 characters
  echo  Then run this file again.
  start "" notepad ".env"
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo  [SETUP] Installing packages - this runs only the first time ...
  call npm install
  if errorlevel 1 (
    echo  [ERROR] npm install failed. Check your internet connection.
    pause
    exit /b 1
  )
)

echo  [CHECK] Checking configuration and database ...
call npm run check
if errorlevel 1 (
  echo.
  echo  Fix the [FAIL] items above. Common fixes:
  echo     - Start PostgreSQL and check DB_PASSWORD in backend\.env
  echo     - First time only: run   npm run db:setup -- --seed   inside the backend folder
  pause
  exit /b 1
)

echo.
echo  Starting EcoSync at http://localhost:3000  (press Ctrl+C to stop)
start "" "http://localhost:3000"
call npm start
pause
