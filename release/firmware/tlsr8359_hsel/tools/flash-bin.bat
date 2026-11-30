@echo off
setlocal
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-tlsr8359_hsel"
if errorlevel 1 goto inktag_log_failed
set "INKTAG_TLSR_RELEASE_TOOLS=%~dp0"
set "INKTAG_TLSR_FLASH_RETRY=1"
if /i not "%INKTAG_TLSR_FLASH_LANGUAGE%"=="zh" set "INKTAG_TLSR_FLASH_LANGUAGE=en"
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\serial\flash-bin.ps1" %* 2>>"%INKTAG_FLASH_STDERR%"
set "inktag_exit=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%inktag_exit%"
if "%~1"=="" pause
if not "%inktag_exit%"=="0" if "%~2"=="" if /i "%~x1"==".bin" pause
exit /b %inktag_exit%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-tlsr8359_hsel %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
