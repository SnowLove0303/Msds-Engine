@echo off
chcp 65001 >nul
title MSDS-Engine 1.0旧版 Agent REST API 服务
cd /d "%~dp0web"
echo ===================================================
echo   MSDS-Engine 1.0旧版 Agent REST API 服务正在启动...
echo   服务基地址: http://127.0.0.1:5176/api/msds
echo   健康检查:   http://127.0.0.1:5176/api/msds/health
echo ===================================================
npm run api -- --port 5176
pause
