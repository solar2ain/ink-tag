@echo off
setlocal DisableDelayedExpansion
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-da14585_aesl"
if errorlevel 1 goto inktag_log_failed
if exist "%~dp0internal\flash-launch.bat" goto run
chcp 65001 >nul
    >>"%INKTAG_FLASH_LOG%" echo ERROR: Missing launcher "%~dp0internal\flash-launch.bat".
echo ERROR: Missing launcher "%~dp0internal\flash-launch.bat".
if "%~1"=="" (
  echo Press any key to close.
  pause >nul
)
call "%~dp0internal\flash-log.bat" end 1
exit /b 1
:run
call "%~dp0internal\flash-launch.bat" en %*
set "_inktag_log_status=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%_inktag_log_status%"
exit /b %_inktag_log_status%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-da14585_aesl %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
