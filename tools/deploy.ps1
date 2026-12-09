# 发布到 GitHub Pages（gh-pages 分支）
# 用法: powershell -ExecutionPolicy Bypass -File tools\deploy.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root "site"
$tmp  = Join-Path $env:TEMP "rp-pages"
$repo = "https://github.com/ccz1442/rally-point.git"

if (-not (Test-Path (Join-Path $src "index.html"))) { throw "找不到 site\index.html" }

if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
New-Item -ItemType Directory $tmp | Out-Null
robocopy $src $tmp /E /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy 失败: $LASTEXITCODE" }
Set-Content -Path (Join-Path $tmp ".nojekyll") -Value "" -NoNewline

Push-Location $tmp
try {
  git init -b gh-pages | Out-Null
  git add -A
  git -c user.name="ccz1442" -c user.email="ccz1442@users.noreply.github.com" commit -m ("deploy: " + (Get-Date -Format "yyyy-MM-dd HH:mm")) | Out-Null
  git remote add origin $repo
  git push -f origin gh-pages
  Write-Host ""
  Write-Host "已推送。等 30 秒后访问：" -ForegroundColor Green
  Write-Host "  https://ccz1442.github.io/rally-point/" -ForegroundColor Cyan
} finally {
  Pop-Location
}
