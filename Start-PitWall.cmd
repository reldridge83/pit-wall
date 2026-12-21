@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 22 LTS or newer from https://nodejs.org/ first.
 pause
 exit /b 1
)
node server/local.mjs
pause
