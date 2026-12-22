@echo off
setlocal
title eBlast Installer
echo.
echo  eBlast Installer
echo  ----------------
echo  Installs the small eBlast app on this computer so the eBlast web page can send for you.
echo.

if not defined EBLAST_DIR set "EBLAST_DIR=%LOCALAPPDATA%\eBlast-app"
set "ZIP=%TEMP%\eblast-main.zip"
set "TMPX=%TEMP%\eblast-extract"

rem 1. Node.js
set "PATH=%PATH%;%ProgramFiles%\nodejs"
where node >nul 2>nul
if errorlevel 1 (
  echo [1/4] Installing Node.js ^(one time^)...
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-package-agreements --accept-source-agreements
  set "PATH=%PATH%;%ProgramFiles%\nodejs"
  where node >nul 2>nul
  if errorlevel 1 (
    echo.
    echo  Could not install Node.js automatically. Install it from https://nodejs.org ^(LTS^), then run this installer again.
    pause
    exit /b 1
  )
) else (
  echo [1/4] Node.js is already installed.
)

rem 2. Download eBlast
echo [2/4] Downloading eBlast...
if exist "%TMPX%" rmdir /s /q "%TMPX%"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing 'https://github.com/eDTR10/eBlast/archive/refs/heads/main.zip' -OutFile '%ZIP%'; Expand-Archive -Force '%ZIP%' '%TMPX%'"
if errorlevel 1 (
  echo.
  echo  Download failed. Check your internet connection and run this installer again.
  pause
  exit /b 1
)
if not exist "%EBLAST_DIR%" mkdir "%EBLAST_DIR%"
robocopy "%TMPX%\eBlast-main" "%EBLAST_DIR%" /E /NFL /NDL /NJH /NJS /NP >nul
del "%ZIP%" >nul 2>nul
rmdir /s /q "%TMPX%" >nul 2>nul

rem 3. Install what it needs
echo [3/4] Installing ^(this can take a minute^)...
pushd "%EBLAST_DIR%"
call npm install --omit=dev --no-audit --no-fund --loglevel=error
if errorlevel 1 (
  popd
  echo.
  echo  The install step failed. Run this installer again, or send the message above to your admin.
  pause
  exit /b 1
)

rem 4. Start it now, and every time you log in to Windows
echo [4/4] Starting eBlast...
if /i "%EBLAST_NO_AUTOSTART%"=="1" (
  echo  ^(Auto-start skipped^)
) else (
  call node scripts\autostart.js on
)
popd

echo.
echo  ===========================================================
echo   Done! Go back to the eBlast page and click REFRESH.
echo  ===========================================================
echo.
pause
