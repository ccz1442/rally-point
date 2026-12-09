# 用 GitHub API 发布 site\ 到 gh-pages（git push 被墙/超时时的备用通道）
# 前提: gh 已登录（gh auth status）
# 用法: powershell -ExecutionPolicy Bypass -File tools\deploy-api.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$site = Join-Path $root "site"
$repo = "ccz1442/rally-point"
$branch = "gh-pages"
$gh = (Get-Command gh -ErrorAction SilentlyContinue).Source
if (-not $gh) { $gh = "C:\Users\ccz1442\AppData\Local\GitHubCLI\bin\gh.exe" }
if (-not (Test-Path $gh)) { throw "找不到 gh.exe" }

function Api($method, $path, $bodyFile) {
  $argv = @("api", $path, "--method", $method)
  if ($bodyFile) { $argv += @("--input", $bodyFile) }
  $out = & $gh @argv 2>&1
  if ($LASTEXITCODE -ne 0) { throw "API 失败 $method $path`n$out" }
  return ($out | Out-String)
}

Write-Host "[1/6] 读取当前 gh-pages HEAD ..."
$refJson = Api "GET" "repos/$repo/git/ref/heads/$branch"
$ref = $refJson | ConvertFrom-Json
$parent = $ref.object.sha
$commitJson = Api "GET" "repos/$repo/git/commits/$parent"
$commit = $commitJson | ConvertFrom-Json
Write-Host "    parent = $parent"

Write-Host "[2/6] 上传 blobs ..."
$entries = @()
$files = Get-ChildItem $site -Recurse -File | Sort-Object FullName
foreach ($f in $files) {
  $rel = $f.FullName.Substring($site.Length + 1).Replace("\", "/")
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($f.FullName))
  $tmp = Join-Path $env:TEMP ("rp_blob.json")
  $payload = @{ content = $b64; encoding = "base64" } | ConvertTo-Json -Compress
  [IO.File]::WriteAllText($tmp, $payload, (New-Object System.Text.UTF8Encoding($false)))
  $blobJson = Api "POST" "repos/$repo/git/blobs" $tmp
  $blob = $blobJson | ConvertFrom-Json
  if (-not $blob.sha) { throw "上传失败: $rel`n$blobJson" }
  $entries += @{ path = $rel; mode = "100644"; type = "blob"; sha = $blob.sha }
  Write-Host "    $rel"
}

Write-Host "[3/6] 建 tree ..."
$treePayload = @{ tree = $entries } | ConvertTo-Json -Depth 8 -Compress
$treeFile = Join-Path $env:TEMP "rp_tree.json"
[IO.File]::WriteAllText($treeFile, $treePayload, (New-Object System.Text.UTF8Encoding($false)))
$treeJson = Api "POST" "repos/$repo/git/trees" $treeFile
$tree = $treeJson | ConvertFrom-Json
if (-not $tree.sha) { throw "建 tree 失败: $treeJson" }
Write-Host "    tree = $($tree.sha)"

Write-Host "[4/6] 建 commit ..."
$msg = "deploy: " + (Get-Date -Format "yyyy-MM-dd HH:mm")
$commitPayload = @{ message = $msg; tree = $tree.sha; parents = @($parent) } | ConvertTo-Json -Depth 5 -Compress
$commitFile = Join-Path $env:TEMP "rp_commit.json"
[IO.File]::WriteAllText($commitFile, $commitPayload, (New-Object System.Text.UTF8Encoding($false)))
$newCommitJson = Api "POST" "repos/$repo/git/commits" $commitFile
$newCommit = $newCommitJson | ConvertFrom-Json
if (-not $newCommit.sha) { throw "建 commit 失败: $newCommitJson" }
Write-Host "    commit = $($newCommit.sha)"

Write-Host "[5/6] 更新 $branch ..."
$refPayload = @{ sha = $newCommit.sha; force = $true } | ConvertTo-Json -Compress
$refFile = Join-Path $env:TEMP "rp_ref.json"
[IO.File]::WriteAllText($refFile, $refPayload, (New-Object System.Text.UTF8Encoding($false)))
$null = Api "PATCH" "repos/$repo/git/refs/heads/$branch" $refFile

Write-Host "[6/6] 完成。等 30–60 秒后访问："
Write-Host "  https://ccz1442.github.io/rally-point/" -ForegroundColor Cyan
