@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
set PORT=8123

rem If the site already responds, just open the browser.
powershell -NoProfile -Command "try{ if((Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:%PORT%/index.html').StatusCode -eq 200){exit 0} }catch{}; exit 1" >nul 2>&1
if %errorlevel%==0 goto :open

rem Start the local server in background (pythonw = no console window).
if exist "D:\Program Files\python227\pythonw.exe" (
  start "QQMailServer" "D:\Program Files\python227\pythonw.exe" "%~dp0server.py"
) else if exist "C:\Users\21571\AppData\Local\Programs\Python\Launcher\pyw.exe" (
  start "QQMailServer" "C:\Users\21571\AppData\Local\Programs\Python\Launcher\pyw.exe" -3 "%~dp0server.py"
) else (
  start "QQMailServer" pythonw "%~dp0server.py"
)

rem Wait up to 6 seconds for the server, then open the page.
powershell -NoProfile -Command "for($i=0;$i -lt 24;$i++){try{if((Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 'http://127.0.0.1:%PORT%/index.html').StatusCode -eq 200){exit 0}}catch{};Start-Sleep -Milliseconds 250};exit 1" >nul 2>&1

:open
start "" "http://127.0.0.1:%PORT%/index.html"
endlocal
