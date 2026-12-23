@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe py -3.12 -m venv .venv
if errorlevel 1 goto fail
if not exist .venv\installed .venv\Scripts\python.exe -m pip install -r requirements.txt
if errorlevel 1 goto fail
echo ok > .venv\installed
start "" /b cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:8000"
.venv\Scripts\python.exe run.py
exit /b
:fail
echo Please install Python 3.12 and check your Internet connection.
pause
