@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version from https://nodejs.org and run this file again. & pause & exit /b 1)
echo Installing libraries...
call npm install --no-fund --no-audit || (pause & exit /b 1)
node setup.js
pause
