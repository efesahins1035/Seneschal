@echo off
title Seneschal kaldir
chcp 65001 >nul
rem Klasorun disindan calisir ve pencere acik beklemez: program klasoru silinebilsin
cd /d "%TEMP%"
node "%~dp0scripts\kaldir.js" %*
