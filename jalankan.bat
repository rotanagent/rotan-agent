@echo off
title Rotan - localhost
cd /d "%~dp0backend"
if not exist node_modules (
  echo Menginstall dependency pertama kali...
  call npm install
)
if not exist .env copy .env.example .env >nul
echo.
echo  Rotan jalan di http://localhost:4100
echo  Tutup jendela ini untuk mematikan server.
echo.
start "" http://localhost:4100
node src/server.js
pause
