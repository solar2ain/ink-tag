@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-nrf52832_priceetag"
if errorlevel 1 goto inktag_log_failed
if not "%~1"=="" goto unattended
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\initialization.ps1" -Action preserve -InteractiveLaunch 2>>"%INKTAG_FLASH_STDERR%"
set "inktagExit=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%inktagExit%"
echo.
echo Press any key to close...
pause >nul
exit /b %inktagExit%
:unattended
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\initialization.ps1" -Action preserve %* 2>>"%INKTAG_FLASH_STDERR%"
set "_inktag_log_status=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%_inktag_log_status%"
exit /b %_inktag_log_status%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-nrf52832_priceetag %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
