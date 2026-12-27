@echo off
rem Windows: double-click to open EGX Desk with your own data
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is missing. Please install version 24 or newer from https://nodejs.org
  pause
  exit /b 1
)
if not exist node_modules call npm ci
node local/start.ts
pause
