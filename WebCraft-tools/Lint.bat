@echo off
call "%~dp0command.bat" lint
if errorlevel 1 (
  echo Command failed. See the message above.
  if not defined WEBCRAFT_CI pause
  exit /b 1
)
if not defined WEBCRAFT_CI pause