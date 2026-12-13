@echo off
rem Launch the Python native messaging host. Keep this file ASCII-only (cmd mis-parses UTF-8).
rem Uses the py launcher if available, otherwise python.
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel%==0 (
    py -3 host.py
) else (
    python host.py
)
