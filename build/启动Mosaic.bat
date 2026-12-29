@echo off
set "ELECTRON_RUN_AS_NODE="
icacls "%~dp0Mosaic.exe" /setintegritylevel Medium >nul 2>&1
start "" "%~dp0Mosaic.exe" --no-sandbox
