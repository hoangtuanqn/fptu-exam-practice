@echo off
rem Bam dup file nay: build web Next.js ra thu muc release\web (cach upload: deploy\README.md muc 6)
cd /d "%~dp0frontend"
call npm run release
if errorlevel 1 (
  echo.
  echo Co loi, xem thong bao o tren.
  pause
  exit /b 1
)
explorer "%~dp0release"
pause
