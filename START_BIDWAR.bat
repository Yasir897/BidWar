@echo off
title BidWar server - close this window to stop the website
cd /d "%~dp0"
sqlcmd -S localhost\SQLDEV -E -l 10 -d BidWarDB -Q "SET NOCOUNT ON; SELECT 1" >nul 2>&1
if errorlevel 1 (
  echo SQL Server is not answering, or BidWarDB does not exist.
  echo Open Services, start "SQL Server (SQLDEV)", then run this file again.
  pause
  exit /b 1
)
echo Website: http://127.0.0.1:5000
start "" /min cmd /c "timeout /t 3 >nul & start http://127.0.0.1:5000"
cd 2_Backend
python app.py
pause
