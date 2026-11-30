@echo off
setlocal DisableDelayedExpansion
set "INKTAG_GENERATE_INTERACTIVE="
if "%~1"=="" set "INKTAG_GENERATE_INTERACTIVE=1"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0internal\initialization.ps1" -Action generate %*
set "inktag_exit=%errorlevel%"
if "%~1"=="" (
    echo.
    echo Press any key to close this window.
    pause >nul
)
exit /b %inktag_exit%
