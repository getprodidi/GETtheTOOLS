@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found on PATH. Install Node.js from https://nodejs.org/ and try again.
  pause
  exit /b 1
)

echo Press Ctrl+C to stop the server.
node scripts\server.mjs --open
if errorlevel 1 pause
