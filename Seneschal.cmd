@echo off
title Seneschal
cd /d "%~dp0"
if not exist node_modules\imapflow call npm install --omit=dev --no-fund --no-audit
node --disable-warning=ExperimentalWarning src\main.js --ac
if errorlevel 1 pause
