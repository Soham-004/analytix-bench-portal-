@echo off
setlocal enabledelayedexpansion
title Axiom Assessment Platform
color 0b

echo ======================================================================
echo             AXIOM ASSESSMENT PLATFORM - ONE-CLICK LAUNCHER
echo ======================================================================
echo.

:: 1. Ensure Node.js is in PATH
if exist "C:\Program Files\nodejs" (
    set "PATH=C:\Program Files\nodejs;%PATH%"
)

:: 2. Verify Node.js is available
where node >nul 2>nul
if %errorlevel% neq 0 (
    color 0c
    echo [ERROR] Node.js is not found on your system!
    echo Please install Node.js from https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: 3. Locate the frontend project directory
set "TARGET_DIR="
if exist "%~dp0frontend\package.json" set "TARGET_DIR=%~dp0frontend"
if not defined TARGET_DIR (
    if exist "%~dp0package.json" set "TARGET_DIR=%~dp0"
)
if not defined TARGET_DIR (
    if exist "D:\Projects_DA_Dataspace\GenAi_Project_Axiom_Portal_Antigravity\frontend\package.json" (
        set "TARGET_DIR=D:\Projects_DA_Dataspace\GenAi_Project_Axiom_Portal_Antigravity\frontend"
    )
)
if not defined TARGET_DIR (
    if exist "D:\Antigravity_Gen AI\frontend\package.json" (
        set "TARGET_DIR=D:\Antigravity_Gen AI\frontend"
    )
)

if not defined TARGET_DIR (
    color 0c
    echo [ERROR] Could not locate the project directory.
    echo Please ensure the project folder exists on your D: drive.
    echo.
    pause
    exit /b 1
)

echo [OK] Project directory found:
echo      "!TARGET_DIR!"
echo.

cd /d "!TARGET_DIR!"

:: 4. Check dependencies
if not exist "node_modules" (
    echo [INFO] Installing required dependencies, please wait...
    call npm install
)

:: 5. Free port 5173 if currently occupied by an old process
for /f "tokens=5" %%a in ('netstat -aon ^| findstr /r ":5173 "') do (
    taskkill /f /pid %%a >nul 2>nul
)

echo.
echo ======================================================================
echo  [SUCCESS] Launching Axiom Platform...
echo  Local URL: http://localhost:5173/login
echo.
echo  * Your browser will open automatically.
echo  * KEEP THIS TERMINAL WINDOW OPEN while using the software.
echo  * To stop the software, simply close this window.
echo ======================================================================
echo.

:: 6. Build optimized production bundle and launch Vite preview server
echo [INFO] Building optimized production bundle...
call npm run build
if %errorlevel% neq 0 (
    color 0c
    echo.
    echo [ERROR] Production build failed.
    pause
    exit /b 1
)

call npx vite preview --port 5173 --strictPort --open /login

if %errorlevel% neq 0 (
    color 0c
    echo.
    echo [ERROR] The server stopped unexpectedly.
    pause
)
