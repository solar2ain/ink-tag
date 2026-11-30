@echo off
if /i "%~1"=="begin" goto begin
if /i "%~1"=="end" goto end
exit /b 1

:begin
if defined INKTAG_FLASH_LOG exit /b 0
set "_inktag_log_base=%LOCALAPPDATA%\InkTag\flash-logs\runs"
if not defined LOCALAPPDATA set "_inktag_log_base=%TEMP%\InkTag\flash-logs\runs"
set "_inktag_log_nonce=%~3-%RANDOM%-%RANDOM%"
call :allocate
if not errorlevel 1 goto opened
set "_inktag_log_base=%TEMP%\InkTag\flash-logs\runs"
call :allocate
if errorlevel 1 (
    >&2 echo Could not create an InkTag flash log under LocalAppData or Temp.
    exit /b 1
)
goto opened

:allocate
if not exist "%_inktag_log_base%\." mkdir "%_inktag_log_base%" 2>nul
if not exist "%_inktag_log_base%\." exit /b 1
set /a "_inktag_log_attempt=0"
:claim
set /a "_inktag_log_attempt+=1"
set "_inktag_log_run=%_inktag_log_nonce%-%_inktag_log_attempt%"
mkdir "%_inktag_log_base%\%_inktag_log_run%" 2>nul
if not errorlevel 1 exit /b 0
if not exist "%_inktag_log_base%\%_inktag_log_run%\." exit /b 1
if %_inktag_log_attempt% lss 64 goto claim
exit /b 1

:opened
set "INKTAG_FLASH_LOG=%_inktag_log_base%\%_inktag_log_run%\flash.log"
set "INKTAG_FLASH_STDERR=%_inktag_log_base%\%_inktag_log_run%\stderr.log"
> "%INKTAG_FLASH_LOG%" echo [start] %TIME% %~3 %~2
if errorlevel 1 exit /b 1
>&2 echo Flash log: "%INKTAG_FLASH_LOG%"
exit /b 0

:end
if not defined INKTAG_FLASH_LOG exit /b 0
if exist "%INKTAG_FLASH_LOG%.done" exit /b 0
type nul > "%INKTAG_FLASH_LOG%.done"
if exist "%INKTAG_FLASH_STDERR%" for %%L in ("%INKTAG_FLASH_STDERR%") do if not "%%~zL"=="0" (
    >> "%INKTAG_FLASH_LOG%" echo [stderr]
    type "%INKTAG_FLASH_STDERR%" >> "%INKTAG_FLASH_LOG%"
    type "%INKTAG_FLASH_STDERR%" >&2
)
>> "%INKTAG_FLASH_LOG%" echo [finish] %TIME% exit code %~2
exit /b 0
