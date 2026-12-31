@echo off
setlocal
pushd "%~dp0..\webcraft" || exit /b 1
where node.exe >nul 2>&1 || goto missing
where npm.cmd >nul 2>&1 || goto missing
if not exist node_modules\.bin\vite.cmd (
  call npm.cmd install
  if errorlevel 1 goto fail
)
if "%~1"=="offline" (
  node "..\WebCraft-tools\offline.mjs"
  goto done
)
call npm.cmd run %1
:done
if errorlevel 1 goto fail
popd
exit /b 0
:missing
echo Install Node.js 22 LTS or newer with npm, or use Open-offline.bat.
:fail
popd
exit /b 1
