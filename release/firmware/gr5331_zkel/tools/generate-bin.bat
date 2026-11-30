@echo off
setlocal DisableDelayedExpansion
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0internal\runtime\tools\hardware\goodix-clean-flash.ps1" -Action generate -Port gr5331 %*
set "inktag_exit=%errorlevel%"
if "%~1"=="" (
    echo.
    echo Press any key to close this window.
    pause >nul
)
exit /b %inktag_exit%
