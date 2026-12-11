@echo off
setlocal
chcp 65001 >nul
title Flow Studio v6.8.0 - One-Click Git Patch Upgrade and Pull
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js LTS from https://nodejs.org and retry.
    pause
    exit /b 1
)
node "%~dp0scripts\win11-upgrade.mjs" "%~1"
set EXIT_CODE=%errorlevel%
echo.
pause
exit /b %EXIT_CODE%
