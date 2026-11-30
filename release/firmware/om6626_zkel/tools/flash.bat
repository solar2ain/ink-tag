@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-om6626_zkel"
if errorlevel 1 goto inktag_log_failed
set "om_interactive="
set "om_language="
if "%~1"=="" set "om_interactive=-InteractiveFlash"
if "%INKTAG_OM_FLASH_LANGUAGE%"=="zh" set "om_language=-Chinese"
set "om_flash_status=1"
set "om_entry_invoked="
if not exist "%~dp0internal\entry.ps1" (
    >>"%INKTAG_FLASH_LOG%" echo OM flash support files are missing. Keep the complete tools directory.
    >&2 echo OM flash support files are missing. Keep the complete tools directory.
    goto finish
)
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\check.ps1" -OfflinePackageOnly -Quiet 2>>"%INKTAG_FLASH_STDERR%"
set "om_flash_status=%errorlevel%"
if not "%om_flash_status%"=="0" goto finish
set "om_entry_invoked=1"
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoLogo -NoProfile -ExecutionPolicy Bypass -STA -File "%~dp0internal\flash-session.ps1" "%~dp0internal\entry.ps1" -Action preserve %om_interactive% %om_language% %* 2>>"%INKTAG_FLASH_STDERR%"
set "om_flash_status=%errorlevel%"
:finish
if "%om_flash_status%"=="2" >>"%INKTAG_FLASH_LOG%" echo [result] Cancelled.
call "%~dp0internal\flash-log.bat" end "%om_flash_status%"
if not defined om_interactive exit /b %om_flash_status%
if defined om_language if defined om_entry_invoked goto wait_for_close
if "%om_flash_status%"=="2" echo Canceled.
if not "%om_flash_status%"=="0" if not "%om_flash_status%"=="2" echo Flash failed ^(exit code %om_flash_status%^).
echo Press any key to close this window.

:wait_for_close
pause >nul
exit /b %om_flash_status%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-om6626_zkel %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
