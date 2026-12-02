@echo off
setlocal DisableDelayedExpansion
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
set "notebook_dir="
for /f "tokens=2,*" %%A in ('^""%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\notebook\CLI" /v InstallDir /reg:64 2^>nul^"') do if "%%A"=="REG_SZ" set "notebook_dir=%%B"
if not defined notebook_dir for /f "tokens=2,*" %%A in ('^""%SystemRoot%\System32\reg.exe" query "HKLM\SOFTWARE\notebook\CLI" /v InstallDir /reg:32 2^>nul^"') do if "%%A"=="REG_SZ" set "notebook_dir=%%B"
if not defined notebook_dir goto missing
if not exist "%notebook_dir%\notebook.exe" goto missing
start "" "%notebook_dir%\notebook.exe"
exit /b %errorlevel%
:missing
echo notebook-cli: machine-wide notebook installation not found 1>&2
exit /b 1
