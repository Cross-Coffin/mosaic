param(
  [string]$MosaicDir = 'E:\DS\WORK\mosaic',
  [string]$StageDir = '',
  [string]$ToolsDir = $PSScriptRoot
)
# 组装 app.asar 的 staging 目录：开发版同名的 6 项（main.js / preload.js / server.js / package.json / server/ / public/），
# 然后用本目录带启动自检的 main.js 覆盖开发版 main.js，并加入 integrity-check.js。
# 用法: powershell -ExecutionPolicy Bypass -File stage-app.ps1   （输出 staging 目录路径）
$ErrorActionPreference = 'Stop'
if (-not $StageDir) { $StageDir = Join-Path $env:TEMP ('mosaic-integrity-stage-' + [guid]::NewGuid().ToString('N').Substring(0, 8)) }
if (Test-Path $StageDir) { Remove-Item -LiteralPath $StageDir -Recurse -Force }
New-Item -ItemType Directory -Path $StageDir -Force | Out-Null
foreach ($f in 'main.js', 'preload.js', 'server.js', 'package.json') {
  Copy-Item -LiteralPath (Join-Path $MosaicDir $f) -Destination (Join-Path $StageDir $f) -Force
}
foreach ($d in 'public', 'server') {
  Copy-Item -LiteralPath (Join-Path $MosaicDir $d) -Destination (Join-Path $StageDir $d) -Recurse -Force
}
# 关键：打包进测试版的 main.js 必须是带启动自检的版本（开发版 mosaic/main.js 不带）
Copy-Item -LiteralPath (Join-Path $ToolsDir 'main.js') -Destination (Join-Path $StageDir 'main.js') -Force
Copy-Item -LiteralPath (Join-Path $ToolsDir 'integrity-check.js') -Destination (Join-Path $StageDir 'integrity-check.js') -Force
Write-Output $StageDir
