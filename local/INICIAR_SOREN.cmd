@echo off
setlocal
chcp 65001 >nul
title SOREN
cd /d "%~dp0"
if not exist "soren.tar.gz" goto falta
if not exist "version.txt" goto falta
set /p EDICION=<"version.txt"
if not defined SOREN_CASA set "SOREN_CASA=%LOCALAPPDATA%\GELA\SOREN"
set "PROGRAMA=%SOREN_CASA%\programa\%EDICION%"
echo.
if exist "%PROGRAMA%\listo.txt" goto abre
echo   Copiando SOREN en este computador...
if exist "%PROGRAMA%" rmdir /s /q "%PROGRAMA%"
mkdir "%PROGRAMA%" || goto nocopia
"%SystemRoot%\System32\tar.exe" -xf "soren.tar.gz" -C "%PROGRAMA%" || goto nocopia
echo listo>"%PROGRAMA%\listo.txt"
:abre
"%PROGRAMA%\node.exe" "%PROGRAMA%\dist\local.mjs"
if errorlevel 1 goto fallo
exit /b 0
:falta
echo.
echo   Faltan archivos. Primero extrae el ZIP completo: clic derecho, Extraer todo.
echo   Luego abre INICIAR_SOREN desde la carpeta extraida.
if not defined SOREN_SIN_NAVEGADOR pause
exit /b 1
:nocopia
echo.
echo   No se pudo copiar SOREN. Revisa que haya 1 GB libre en el disco y vuelve a abrirlo.
if not defined SOREN_SIN_NAVEGADOR pause
exit /b 1
:fallo
echo.
echo   SOREN no pudo seguir. Copia lo de arriba y mandaselo a Claude.
if not defined SOREN_SIN_NAVEGADOR pause
exit /b 1
