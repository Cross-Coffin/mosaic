param(
  [string]$Demo = 'E:\DS\WORK\mosaic_demo',
  [string]$MosaicDir = 'E:\DS\WORK\mosaic',
  [string]$PfxPassword = '',
  [string]$NodeExe = 'D:\nodejs\node.exe'
)
# 一键重打测试分发版：stage → pack asar → 替换 demo asar → 注入 INTEGRITY 资源 + 翻 fuses → 重签 + Medium 标签 + 重签清单 → verify.ps1
# 需在 Medium 或更高完整性进程里运行（普通终端/管理员 PowerShell 均可）。运行前请先退出正在运行的 mosaic_demo\Mosaic.exe。
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$nm = Join-Path $MosaicDir 'node_modules'

$stage = (& (Join-Path $here 'stage-app.ps1') -MosaicDir $MosaicDir -ToolsDir $here | Select-Object -Last 1).Trim()
if (-not $stage -or -not (Test-Path (Join-Path $stage 'integrity-check.js'))) { throw ('stage failed: ' + $stage) }
$outAsar = Join-Path $env:TEMP ('mosaic-app-' + [guid]::NewGuid().ToString('N').Substring(0, 8) + '.asar')

& $NodeExe (Join-Path $here 'pack-asar.cjs') $stage $outAsar $nm
if ($LASTEXITCODE -ne 0) { throw 'pack-asar failed' }

$demoAsar = Join-Path $Demo 'resources\app.asar'
$backup = Join-Path $env:TEMP 'mosaic-app.asar.bak'
Copy-Item -LiteralPath $demoAsar -Destination $backup -Force
try { Copy-Item -LiteralPath $outAsar -Destination $demoAsar -Force }
catch { throw '无法写入 app.asar —— 请先完全退出正在运行的 Mosaic.exe 再重试（旧 asar 备份: ' + $backup + '）' }

& $NodeExe (Join-Path $here 'apply-exe.cjs') $Demo $nm
if ($LASTEXITCODE -ne 0) { throw 'apply-exe failed' }

& (Join-Path $here 'sign-demo.ps1') -Demo $Demo -PfxPassword $PfxPassword -NodeExe $NodeExe
if ($LASTEXITCODE -ne 0) { throw 'sign-demo failed' }

& 'C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe' -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Demo '_SIGNATURE\verify.ps1')
if ($LASTEXITCODE -ne 0) { throw 'verify.ps1 failed (exit ' + $LASTEXITCODE + ')' }

Remove-Item -LiteralPath $stage -Recurse -Force
Remove-Item -LiteralPath $outAsar -Force
Write-Output 'DONE · 测试版已重打、重签并通过 verify.ps1'
