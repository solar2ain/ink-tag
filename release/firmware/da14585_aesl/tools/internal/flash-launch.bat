@echo off
setlocal
if not exist "%~dp0flash-log.bat" goto inktag_log_failed
call "%~dp0flash-log.bat" begin "%~nx0" "basic-da14585_aesl"
if errorlevel 1 goto inktag_log_failed
set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
if "%~2"=="" goto guided
python -u -B "%~dp0flash-session.py" "%~dp0da14585-clean-bin.py" --action flash --language %* 2>>"%INKTAG_FLASH_STDERR%"
set "_inktag_log_status=%errorlevel%"
call "%~dp0flash-log.bat" end "%_inktag_log_status%"
exit /b %_inktag_log_status%
:guided
chcp 65001 >nul
python -u -B "%~dp0flash-session.py" "%~dp0da14585-clean-bin.py" --action flash --guided --language "%~1" 2>>"%INKTAG_FLASH_STDERR%"
set "inktag_result=%errorlevel%"
call "%~dp0flash-log.bat" end "%inktag_result%"
echo.
if "%inktag_result%"=="9009" (
    if /I "%~1"=="zh" (echo 找不到 Python，请安装 Python 3.12 或更新版本并加入 PATH。) else (echo Python was not found. Install Python 3.12 or later and add it to PATH.)
)
if /I "%~1"=="zh" (echo 操作已结束，退出码 %inktag_result%。按任意键关闭窗口。) else (echo Finished with exit code %inktag_result%. Press any key to close.)
pause >nul
exit /b %inktag_result%

:inktag_log_failed
set "_inktag_bootstrap_log=%TEMP%\InkTag-flash-startup-%RANDOM%-%RANDOM%-%RANDOM%.log"
>"%_inktag_bootstrap_log%" echo [start] %DATE% %TIME% basic-da14585_aesl %~nx0
>>"%_inktag_bootstrap_log%" echo [finish] The flash log helper could not start. Exit code 1.
>&2 echo Flash log setup failed. Keep the complete tools directory.
>&2 echo Startup log: "%_inktag_bootstrap_log%"
if "%~1"=="" pause
exit /b 1
