@echo off
rem ============================================================
rem  CET Study local launcher
rem  Keep this file pure ASCII: cmd.exe parses .bat with the
rem  system codepage (GBK on zh-CN Windows).
rem
rem  Usage:
rem    start.bat            Start local API + Web (auto setup)
rem    start.bat reset      Rebuild word database + seed.json (wipes progress)
rem    start.bat build      Build GitHub Pages static files
rem    start.bat stop       Stop local API + Web
rem    start.bat help       Show this help
rem ============================================================
setlocal EnableExtensions
cd /d "%~dp0"

set "PAUSE_AT_END=1"
if /i "%~2"=="nopause" set "PAUSE_AT_END="

if /i "%~1"=="help" goto :help
if /i "%~1"=="reset" goto :reset
if /i "%~1"=="build" goto :build
if /i "%~1"=="stop" goto :stop
if /i "%~1"=="start" goto :start
if not "%~1"=="" goto :help
goto :start

:start
title CET Study - http://localhost:5173/
echo [cet-study] Starting local API + Web...
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm not found. Install Node.js first.
  goto :fail
)

rem Already running? Do not fight over ports 3000/5173.
set "ALREADY="
for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":5173 .*LISTENING"') do set "ALREADY=1"
for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":3000 .*LISTENING"') do set "ALREADY=1"
if defined ALREADY (
  echo [cet-study] Local services are already running.
  echo   Web: http://localhost:5173/
  echo   API: http://localhost:3000/
  echo [cet-study] Run "start.bat stop" first if you want to restart.
  goto :done
)

if not exist "node_modules" (
  echo [setup] Installing dependencies...
  call npm install
  if errorlevel 1 goto :fail
)

if not exist "apps\api\prisma\dev.db" (
  echo [setup] Creating SQLite database...
  call npm run db:push
  if errorlevel 1 goto :fail
  echo [setup] Importing word data...
  call npm run db:seed
  if errorlevel 1 goto :fail
)

if not exist "public\data\seed.json" (
  echo [setup] Exporting static seed data...
  call npm run export:seed
  if errorlevel 1 goto :fail
)

echo [cet-study] Web: http://localhost:5173/
echo [cet-study] API: http://localhost:3000/
echo [cet-study] Close this window to stop both services.
call npm run dev
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" goto :fail
endlocal & exit /b 0

:reset
echo [cet-study] Rebuilding SQLite data...
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm not found. Install Node.js first.
  goto :fail
)
if not exist "node_modules" (
  echo [setup] Installing dependencies...
  call npm install
  if errorlevel 1 goto :fail
)
call npm run db:push
if errorlevel 1 goto :fail
call npm run db:seed
if errorlevel 1 goto :fail
call npm run export:seed
if errorlevel 1 goto :fail
echo.
echo [OK] Word database and public\data\seed.json rebuilt.
goto :done

:build
echo [cet-study] Building GitHub Pages static files...
where npm >nul 2>nul
if errorlevel 1 (
  echo [ERROR] npm not found. Install Node.js first.
  goto :fail
)
if not exist "node_modules" (
  echo [setup] Installing dependencies...
  call npm install
  if errorlevel 1 goto :fail
)
call npm run build:pages
if errorlevel 1 goto :fail
echo.
echo [OK] Pages build finished: apps\web\dist
goto :done

:stop
echo [cet-study] Stopping local API + Web...
set "FOUND="
rem 4174 is the Pages preview server; it holds the same kind of orphan node process.
for %%P in (3000 4174 5173) do (
  for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do (
    echo [stop] Killing PID %%A on port %%P ...
    taskkill /F /T /PID %%A >nul 2>&1
    set "FOUND=1"
  )
)
rem Ports can be free while an orphaned npm/cmd/node chain from a previous
rem session is still alive (Windows does not cascade-kill on shell exit).
rem Sweep node processes whose command line points at this project.
for /f %%A in ('powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -like '*cet-study*' } | ForEach-Object { $_.ProcessId }"') do (
  echo [stop] Killing stray node PID %%A ...
  taskkill /F /T /PID %%A >nul 2>&1
  set "FOUND=1"
)
if defined FOUND (
  echo [OK] Local services stopped.
) else (
  echo [cet-study] Nothing is running for this project.
)
goto :done

:help
echo Usage:
echo   start.bat          Start local API + Web (auto setup on first run)
echo   start.bat reset    Rebuild SQLite data and seed.json (wipes progress)
echo   start.bat build    Build GitHub Pages static files
echo   start.bat stop     Stop local API + Web
echo   start.bat help     Show this help
goto :done

:fail
echo.
echo [ERROR] Command failed. See the messages above.
if defined PAUSE_AT_END pause
endlocal & exit /b 1

:done
if defined PAUSE_AT_END pause
endlocal & exit /b 0
