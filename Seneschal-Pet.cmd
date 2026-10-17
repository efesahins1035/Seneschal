@echo off
rem Seneschal masaustu peti. Ilk acilista Electron'u kurar (yaklasik 100 MB). Seneschal calismiyorsa pet onu baslatir.
cd /d "%~dp0pet"
if not exist node_modules\electron\dist\electron.exe (
  echo Pet ilk kez kuruluyor, biraz surebilir...
  call npm install --no-fund --no-audit
  node node_modules\electron\install.js
)
start "" node_modules\electron\dist\electron.exe .
