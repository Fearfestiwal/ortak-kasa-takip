@echo off
chcp 65001 >nul
title Ortak Kasa & Harcama Takip Sunucusu
cd /d "%~dp0"

echo ========================================================
echo   Ortak Kasa ^& Harcama Takip — Yerel Sunucu Başlatılıyor
echo ========================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    start "" http://localhost:8090
    python sunucu.py
    goto :eof
)

where py >nul 2>nul
if %errorlevel%==0 (
    start "" http://localhost:8090
    py -3 sunucu.py
    goto :eof
)

echo [HATA] Python 3 bulunamadı! Lütfen python.org adresinden Python 3 kurun.
pause
