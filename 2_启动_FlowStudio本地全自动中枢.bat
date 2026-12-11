@echo off
setlocal
chcp 65001 >nul
title Flow Studio v6.8.0 - Win11 Local Synthesis Hub (127.0.0.1:3000)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Node.js not found. Please install Node.js LTS ^(v20 or v22^) from https://nodejs.org and retry.
    pause
    exit /b 1
)
node "%~dp0scripts\win11-start.mjs"
if errorlevel 1 (
    echo.
    pause
)
