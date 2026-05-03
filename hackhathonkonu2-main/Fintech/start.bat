@echo off
chcp 65001 >nul
echo ================================================
echo   Fintech Platformu Baslatiliyor...
echo ================================================
echo.

cd /d "%~dp0backend"

:: Sanal ortam varsa aktifleştir
if exist ".venv\Scripts\activate.bat" (
    call .venv\Scripts\activate.bat
) else if exist "venv\Scripts\activate.bat" (
    call venv\Scripts\activate.bat
)

echo Backend + Frontend: http://localhost:8001
echo Durdurmak icin: Ctrl+C
echo.

python -m uvicorn main:app --host 0.0.0.0 --port 8001 --reload
