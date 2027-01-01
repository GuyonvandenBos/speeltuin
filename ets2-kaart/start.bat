@echo off
title ETS2-kaart
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js ontbreekt. Installeer het via https://nodejs.org en probeer het opnieuw.
  pause
  exit /b 1
)
node server.js
if errorlevel 1 pause
