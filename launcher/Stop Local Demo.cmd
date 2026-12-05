@echo off
powershell.exe -NoProfile -File "%~dp0start-local-demo.ps1" -Stop
if errorlevel 1 pause
