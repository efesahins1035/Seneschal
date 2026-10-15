@echo off
title Seneschal
cd /d "%~dp0"
node --disable-warning=ExperimentalWarning src\main.js --ac
if errorlevel 1 pause
