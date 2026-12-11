@echo off
setlocal
chcp 65001 >nul
title Flow Studio v6.9.0 - Win11 Setup and FFmpeg GPU Check
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js LTS ^(v20 or v22^) from https://nodejs.org and retry.
    pause
    exit /b 1
)
node "%~dp0scripts\win11-setup.mjs"
set EXIT_CODE=%errorlevel%
echo.
pause
exit /b %EXIT_CODE%
