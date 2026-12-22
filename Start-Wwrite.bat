@echo off
title Wwrite - SEO Content Intelligence Studio
echo Starting Wwrite Studio at http://127.0.0.1:8765 ...
start "" http://127.0.0.1:8765
python "%~dp0server.py"
pause
