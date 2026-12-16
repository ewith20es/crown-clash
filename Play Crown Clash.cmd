@echo off
cd /d "%~dp0"
setlocal
set PORT=5188
set HOST=127.0.0.1
echo Opening Crown Clash. Keep this window open while playing.
node tools/serve.mjs --open
if errorlevel 1 pause
