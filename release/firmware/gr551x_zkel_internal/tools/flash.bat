@echo off
setlocal
if not exist "%~dp0internal\flash-log.bat" goto inktag_log_failed
call "%~dp0internal\flash-log.bat" begin "%~nx0" "basic-gr551x_zkel_internal"
if errorlevel 1 goto inktag_log_failed
if "%~1"=="" goto interactive
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\runtime\tools\hardware\goodix-clean-flash.ps1" -Action preserve -Port gr551x %* 2>>"%INKTAG_FLASH_STDERR%"
set "_inktag_log_status=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%_inktag_log_status%"
exit /b %_inktag_log_status%

:interactive
if not "%INKTAG_GR_FLASH_LANGUAGE%"=="zh" set "INKTAG_GR_FLASH_LANGUAGE=en"
for /f "tokens=2 delims=:" %%p in ('chcp') do set "_inktagPreviousCodePage=%%p"
chcp 65001 >nul
powershell.exe -NoLogo -NoProfile -STA -ExecutionPolicy Bypass -File "%~dp0internal\flash-session.ps1" "%~dp0internal\runtime\tools\hardware\goodix-clean-flash.ps1" -Action preserve -Port gr551x -InteractiveMenu -Language %INKTAG_GR_FLASH_LANGUAGE% -ToolDirectory "%~dp0." 2>>"%INKTAG_FLASH_STDERR%"
set "_inktagFlashStatus=%errorlevel%"
call "%~dp0internal\flash-log.bat" end "%_inktagFlashStatus%"
if "%INKTAG_GR_FLASH_LANGUAGE%"=="zh" (echo 按任意键关闭窗口。) else (echo Press any key to close this window.)
pause >nul
if defined _inktagPreviousCodePage chcp %_inktagPreviousCodePage% >nul
exit /b %_inktagFlashStatus%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-gr551x_zkel_internal %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
