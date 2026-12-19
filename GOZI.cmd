@echo off
setlocal
cd /d "%~dp0"
set "BASE=%LOCALAPPDATA%\GOZI"
set "PY=%BASE%\env\Scripts\python.exe"
set "STORE=%BASE%\IDX"
if not exist "%PY%" (
    py -3.11 -m venv "%BASE%\env" || goto fail
)
fc /b requirements.txt "%BASE%\installed.txt" >nul 2>&1
if errorlevel 1 (
    "%PY%" -m pip install -r requirements.txt tzdata || goto fail
    copy /y requirements.txt "%BASE%\installed.txt" >nul || goto fail
)
if not exist "%STORE%\current.txt" (
    echo Restoring historical IDX archive. Keep this window open.
    "%PY%" -m backend.gozi.archive "%STORE%" || goto fail
)
if /i "%~1"=="update" (
    "%PY%" -m backend.gozi.update "%STORE%"
    if errorlevel 1 exit /b 1
    exit /b 0
)
set "MODE="
if /i "%~1"=="historical" set "MODE=--historical"
"%PY%" -m backend.gozi.local "%STORE%" --open %MODE%
if errorlevel 1 goto fail
exit /b 0
:fail
echo Check Python 3.11, disk space, and the error above.
pause
exit /b 1
