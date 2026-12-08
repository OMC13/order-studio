@echo off
title Order Studio
cd /d "%~dp0"
if not exist node_modules (
  echo Installing server packages...
  call npm install || goto :fail
)
if not exist client\node_modules (
  echo Installing interface packages...
  call npm install --prefix client || goto :fail
)
if not exist client\dist\index.html (
  echo Building the interface...
  call npm run build || goto :fail
)
start "" http://localhost:3000
call npm start
goto :eof
:fail
echo.
echo Something went wrong. Make sure Node.js 18+ is installed: https://nodejs.org
pause
