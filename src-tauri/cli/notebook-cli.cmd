@echo off
setlocal
if not "%~2"=="" goto invalid
if "%~1"=="" goto show
if "%~1"=="show" goto show
if "%~1"=="--help" goto help
if "%~1"=="-h" goto help
if "%~1"=="--version" goto version
if "%~1"=="-V" goto version
:invalid
echo Usage: notebook-cli [show^|--help^|--version] 1>&2
exit /b 2
:help
echo Usage: notebook-cli [show^|--help^|--version]
echo   show       Start notebook or show its existing window (default)
echo   --help     Show this help
echo   --version  Show the CLI version
exit /b 0
:version
echo notebook-cli 0.1.0
exit /b 0
:show
if not exist "%~dp0notebook.exe" (
  echo notebook-cli: application not found: "%~dp0notebook.exe" 1>&2
  exit /b 1
)
start "" "%~dp0notebook.exe"
exit /b %errorlevel%
