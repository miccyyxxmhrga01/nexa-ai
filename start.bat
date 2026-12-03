@echo off
rem Double-click to start Axis. Works offline once setup.ps1 has run.
cd /d "%~dp0"
title Axis

if not exist "server.py" (
  echo Axis's files aren't here. Unzip Axis.zip first ^(right-click it, Extract All^),
  echo then double-click start.bat inside the extracted folder.
  pause & exit /b 1
)

rem Setup runs until it finishes once, so an interrupted install picks up where it stopped.
rem (An older setup left an "orion-ready" mark.)
if exist ".venv\orion-ready" ren ".venv\orion-ready" nexa-ready
if not exist ".venv\nexa-ready" goto setup
if not exist ".venv\owner-voice-ready" goto setup
goto launch

:setup
  echo Setting up Axis. This needs internet one time only and takes a while.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup.ps1"
  if errorlevel 1 ( pause & exit /b 1 )

:launch

rem Start Axis without a console window. He starts Ollama if needed, brings his window back if
rem he's already running, and saves what he hears to logs\nexa.log. Quit him from Settings.
start "" ".venv\Scripts\pythonw.exe" "%~dp0server.py" --launch
