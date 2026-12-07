@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this file again. & pause & exit /b 1)
if not exist node_modules (echo Installing libraries, first time only... & call npm install --no-fund --no-audit || (pause & exit /b 1))
node sync.js --full --show
if exist out start "" "%~dp0out"
pause
