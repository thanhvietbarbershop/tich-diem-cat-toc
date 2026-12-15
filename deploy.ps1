# =========================================================
# deploy.ps1 — đẩy code lên GitHub bằng 1 lệnh
#
# Cách dùng (chạy trong PowerShell tại thư mục này):
#   .\deploy.ps1 https://github.com/thanhvietbarbershop/tich-diem-cat-toc.git
#
# Tạo repo trống trên github.com trước (KHÔNG tick "Add a README"),
# rồi chạy lệnh trên. Lần đầu Git sẽ hỏi đăng nhập GitHub.
# =========================================================

param(
  [Parameter(Mandatory = $true)]
  [string]$RepoUrl
)

$ErrorActionPreference = 'Stop'
Set-Location -Path $PSScriptRoot

if (-not (Test-Path '.git')) {
  git init
  git branch -M main
  Write-Host 'Đã tạo repo local.' -ForegroundColor Yellow
}

git add -A
$coGi = git status --porcelain
if ($coGi) {
  git commit -m "cap nhat web tich diem $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
} else {
  Write-Host 'Không có thay đổi mới để commit.' -ForegroundColor DarkGray
}

$remoteCu = git remote 2>$null
if ($remoteCu -contains 'origin') {
  git remote set-url origin $RepoUrl
} else {
  git remote add origin $RepoUrl
}

git push -u origin main

Write-Host ''
Write-Host 'Xong. Giờ vào vercel.com -> Add New -> Project -> chọn repo vua push -> Deploy.' -ForegroundColor Green
