@echo off
title Seneschal
cd /d "%~dp0"
start "" http://127.0.0.1:7900
node --disable-warning=ExperimentalWarning src\main.js
pause
