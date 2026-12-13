@echo off
setlocal
rem Start the workbench dev server and open it in the default browser.
rem The web app's index.html is a Vite entry, so it is opened through the server URL.

cd /d "%~dp0"
set "PORT=5173"
set "URL=http://localhost:%PORT%/"

where pnpm >nul 2>&1
if errorlevel 1 (
  echo pnpm was not found. Install it with: corepack enable
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies...
  call pnpm install
  if errorlevel 1 (
    echo pnpm install failed.
    pause
    exit /b 1
  )
)

rem Run Vite for the web app directly on a fixed port, in its own window.
start "graph-grammar dev server" cmd /k pnpm --filter @graph-grammar/web dev --port %PORT% --strictPort

echo Waiting for %URL% ...
set /a TRIES=0
:wait
set /a TRIES+=1
curl -s -o nul "%URL%" && goto open
if %TRIES% geq 60 (
  echo The server did not answer after 60 seconds. Check the dev server window.
  pause
  exit /b 1
)
timeout /t 1 /nobreak >nul
goto wait

:open
start "" "%URL%"
endlocal
