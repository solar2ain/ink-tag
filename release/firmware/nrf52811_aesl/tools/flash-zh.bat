@echo off
setlocal
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "nrf52811"
if errorlevel 1 goto inktag_log_failed
chcp 65001 >nul
set "inktag_interactive="
if "%~1"=="" set "inktag_interactive=-Interactive"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0internal\initialization.ps1" -Action Preserve -Language zh %inktag_interactive% %* 2>>"%INKTAG_FLASH_STDERR%"
set "inktag_exit=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%inktag_exit%"
if "%~1"=="" (
    echo.
    echo Exit code: %inktag_exit%.
    if exist "%~dp0internal\initialization-close-zh.txt" (
        type "%~dp0internal\initialization-close-zh.txt"
    ) else (
        echo Press any key to close.
    )
    pause >nul
)
exit /b %inktag_exit%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% nrf52811 %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
