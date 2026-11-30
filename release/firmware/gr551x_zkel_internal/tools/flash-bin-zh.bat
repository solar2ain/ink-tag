@echo off
setlocal
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-gr551x_zkel_internal"
if errorlevel 1 goto inktag_log_failed
set "INKTAG_GR_FLASH_LANGUAGE=zh"
call "%~dp0flash-bin.bat" %*
set "_inktag_log_status=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%_inktag_log_status%"
exit /b %_inktag_log_status%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-gr551x_zkel_internal %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
