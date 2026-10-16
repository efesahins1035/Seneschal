@echo off
title Seneschal (terminal)
cd /d "%~dp0"
chcp 65001 >nul
if not exist node_modules\imapflow call npm install --omit=dev --no-fund --no-audit
node --disable-warning=ExperimentalWarning src\tui.js
