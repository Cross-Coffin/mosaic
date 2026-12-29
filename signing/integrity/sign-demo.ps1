param(
  [string]$Demo = 'E:\DS\WORK\mosaic_demo',
  [string]$PfxPath = 'E:\DS\WORK\mosaic\signing\mosaic-demo-signing.pfx',
  [string]$PfxPassword = '',
  [string]$NodeExe = 'D:\nodejs\node.exe',
  [string]$Thumbprint = 'E726E630F496CBC0A7CA8FB055F55C4D5D3CEF84'
)
# 测试版重签：Authenticode 重签 Mosaic.exe → 设 Medium 完整性标签 → 重生成 MANIFEST.sha256 → 用 pfx 私钥签清单。
# 需在 Medium 或更高完整性进程里运行（低完整性沙箱下 icacls 会失败）。密码不要写进文件，运行时输入或用 -PfxPassword 传入。
$ErrorActionPreference = 'Stop'
$exe = Join-Path $Demo 'Mosaic.exe'
$sigDir = Join-Path $Demo '_SIGNATURE'
$manifest = Join-Path $sigDir 'MANIFEST.sha256'
$sig = Join-Path $sigDir 'MANIFEST.sha256.sig'

$cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Thumbprint -eq $Thumbprint } | Select-Object -First 1
if (-not $cert) { throw 'signing certificate not found in CurrentUser\My' }
Write-Output ("cert: " + $cert.Subject + " thumbprint=" + $cert.Thumbprint)

# 1) Authenticode sign exe
$sigResult = Set-AuthenticodeSignature -FilePath $exe -Certificate $cert -HashAlgorithm SHA256
Write-Output ("auth status: " + $sigResult.Status + " signer=" + $sigResult.SignerCertificate.Thumbprint)
if ($sigResult.SignerCertificate.Thumbprint -ne $Thumbprint) { throw 'Authenticode signer mismatch' }

# 2) Medium integrity label（DSH 低完整性沙箱会给 exe 打 Low 标签，Explorer 会拒绝托盘图标）
$out = icacls $exe /setintegritylevel Medium 2>&1
Write-Output ($out | Out-String)
if ($LASTEXITCODE -ne 0) { throw "icacls failed: $LASTEXITCODE" }

# 3) manifest
& $NodeExe (Join-Path $PSScriptRoot 'gen-manifest.cjs') $Demo
if ($LASTEXITCODE -ne 0) { throw 'gen-manifest failed' }

# 4) sign manifest with pfx private key
if (-not $PfxPassword) {
  $sec = Read-Host -AsSecureString 'pfx password'
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  try { $PfxPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}
$pfx = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($PfxPath, $PfxPassword, [System.Security.Cryptography.X509Certificates.X509KeyStorageFlags]::Exportable)
if ($pfx.Thumbprint -ne $Thumbprint) { throw ("pfx thumbprint mismatch: " + $pfx.Thumbprint) }
$rsa = [System.Security.Cryptography.X509Certificates.RSACertificateExtensions]::GetRSAPrivateKey($pfx)
$bytes = [IO.File]::ReadAllBytes($manifest)
$sigBytes = $rsa.SignData($bytes, [System.Security.Cryptography.HashAlgorithmName]::SHA256, [System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
[IO.File]::WriteAllBytes($sig, $sigBytes)
Write-Output ("manifest signed: " + $sigBytes.Length + " bytes")
