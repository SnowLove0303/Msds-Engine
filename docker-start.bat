@echo off
chcp 65001 >nul
echo 正在构建并启动 Msds-Engine 1.0旧版 容器...
cd /d "%~dp0"
docker compose up -d --build
echo.
echo 容器状态：
docker compose ps
echo.
echo 服务已就绪！请访问：http://127.0.0.1:5175
pause
