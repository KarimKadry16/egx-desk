@echo off
title EGX Desk
if not exist "%~dp0program\node.exe" (
  echo Please unpack the whole ZIP file first: right-click the ZIP and choose "Extract All".
  echo Then open "EGX Desk" in the new folder.
  pause
  exit /b 1
)
cd /d "%~dp0program"
node.exe --no-warnings local\windows.ts %*
echo.
echo EGX Desk has stopped. You can close this window.
pause
