<#
.SYNOPSIS
  开机自启动守护脚本：确保 Docker Desktop 与 msds-engine 容器在登录时自动拉起并保持在线。
#>
$ErrorActionPreference = 'SilentlyContinue'
$DockerDesktopExe = 'D:\APP\Docker\Docker Desktop.exe'
$ComposeDir = 'F:\App Location\Guanzhi Tong\Skill\MSDS-Engine'

# 等待登录项先行拉起 Docker Desktop，避免并发抢跑导致 UI 转圈
Start-Sleep -Seconds 15

if (-not (Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue)) {
  if (Test-Path $DockerDesktopExe) {
    Start-Process -FilePath $DockerDesktopExe
  }
}

for ($i = 0; $i -lt 40; $i++) {
  docker info 2>$null | Out-Null
  if ($LASTEXITCODE -eq 0) {
    Set-Location $ComposeDir
    docker compose up -d | Out-Null
    exit 0
  }
  Start-Sleep -Seconds 3
}

exit 1
