@echo off
setlocal
title eBlast Installer
echo.
echo  eBlast Installer
echo  ----------------
echo  Installs the small eBlast app on this computer so the eBlast web page can send for you.
echo  It starts only when you open the eBlast page and closes a few minutes after you leave it.
echo.

if not defined EBLAST_DIR set "EBLAST_DIR=%LOCALAPPDATA%\eBlast-app"
set "ZIP=%TEMP%\eblast-main.zip"
set "TMPX=%TEMP%\eblast-extract"

rem 1. Node.js. If it is missing, a private copy is downloaded next to the app (no admin rights, no winget).
set "NODE_DIR=%EBLAST_DIR%-node"
if exist "%ProgramFiles%\nodejs\node.exe" set "PATH=%PATH%;%ProgramFiles%\nodejs"
if exist "%NODE_DIR%\node.exe" set "PATH=%NODE_DIR%;%PATH%"
set "HAVE_NODE="
if not "%EBLAST_FORCE_NODE_DOWNLOAD%"=="1" (
  where node >nul 2>nul && node -e "process.exit(+process.versions.node.split('.')[0]>=20?0:1)" >nul 2>nul && set "HAVE_NODE=1"
)
if defined HAVE_NODE (
  echo [1/4] Node.js is already installed.
) else (
  echo [1/4] Downloading Node.js ^(one time, about 30 MB^)...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; $b='https://nodejs.org/dist/latest-v22.x'; $a=$(if($env:PROCESSOR_ARCHITECTURE -eq 'ARM64'){'arm64'}else{'x64'}); $f=((Invoke-WebRequest -UseBasicParsing ($b+'/SHASUMS256.txt')).Content -split '\r?\n' | ForEach-Object { ($_ -split '\s+')[1] } | Where-Object { $_ -like ('*win-'+$a+'.zip') } | Select-Object -First 1); if(-not $f){exit 1}; $z=Join-Path $env:TEMP 'eblast-node.zip'; $x=Join-Path $env:TEMP 'eblast-node'; if(Test-Path $x){Remove-Item -Recurse -Force $x}; Invoke-WebRequest -UseBasicParsing ($b+'/'+$f) -OutFile $z; Expand-Archive -Force $z $x; if(Test-Path '%NODE_DIR%'){Remove-Item -Recurse -Force '%NODE_DIR%'}; Move-Item (Join-Path $x ($f -replace '\.zip$','')) '%NODE_DIR%'; Remove-Item -Force $z; Remove-Item -Recurse -Force $x"
  if not exist "%NODE_DIR%\node.exe" (
    echo.
    echo  Could not download Node.js. Check your internet connection and run this installer again.
    echo  ^(Or install Node.js yourself from https://nodejs.org and run this installer again.^)
    pause
    exit /b 1
  )
  set "PATH=%NODE_DIR%;%PATH%"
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

rem 4. Let the eBlast page start the app when you open it, and start it now
echo [4/4] Starting eBlast...
if /i "%EBLAST_NO_AUTOSTART%"=="1" (
  echo  ^(Auto-start skipped^)
) else (
  call node scripts\launcher.js on
)
popd

echo.
echo  ===========================================================
echo   Done! Go back to the eBlast page and click REFRESH.
echo  ===========================================================
echo.
pause
