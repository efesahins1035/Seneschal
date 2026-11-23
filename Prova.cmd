@echo off
title Seneschal prova
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\prova.ps1"
