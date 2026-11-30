@echo off
setlocal DisableDelayedExpansion
set "INKTAG_GENERATE_INTERACTIVE="
if "%~1"=="" set "INKTAG_GENERATE_INTERACTIVE=1"
set "INKTAG_TLSR_RELEASE_TOOLS=%~dp0"
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0internal\serial\generate-bin.ps1" %*
set "inktag_exit=%errorlevel%"
if "%~1"=="" (
    echo.
    echo Press any key to close this window.
    pause >nul
)
exit /b %inktag_exit%
