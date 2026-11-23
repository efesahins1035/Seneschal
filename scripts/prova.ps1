# Prova: kurucuyu, kaldiriciyi, terminal arayuzunu, paneli ve peti hicbir seyi degistirmeden dener.
# Kurucu ve kaldirici prova modunda calisir (hicbir sey indirilmez, silinmez).
# Terminal, panel ve pet ayri portta (7960), bos bir veri klasoruyle dogmamis bir Seneschal'a baglanir;
# gercek Seneschal'a, verisine ve petine dokunulmaz. 6 ile prova Seneschal'i kapatilir ve verisi silinir.
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

$kok = Split-Path $PSScriptRoot -Parent
$port = 7960
$veri = Join-Path $env:TEMP 'seneschal-prova'
$petProfil = Join-Path $env:TEMP 'seneschal-prova-pet'
$petPid = Join-Path $env:TEMP 'seneschal-prova-pet.pid'

function Ortam { $env:PORT = "$port"; $env:SENESCHAL_DATA = $veri; $env:SENESCHAL_PET_PROFIL = $petProfil }
function Calisiyor { try { return (Invoke-WebRequest "http://127.0.0.1:$port/api/health" -UseBasicParsing -TimeoutSec 2).StatusCode -eq 200 } catch { return $false } }
function Baslat {
  if (Calisiyor) { return }
  Ortam
  Write-Host 'Boş Seneschal başlatılıyor...' -ForegroundColor DarkGray
  Start-Process node -ArgumentList '--disable-warning=ExperimentalWarning', 'src\main.js' -WorkingDirectory $kok -WindowStyle Minimized
  for ($i = 0; $i -lt 40 -and -not (Calisiyor); $i++) { Start-Sleep -Milliseconds 500 }
  if (-not (Calisiyor)) { throw 'Prova Seneschal açılmadı.' }
}
function Durdur {
  try { $p = (Get-Content (Join-Path $veri 'calisiyor.kilit') -Raw | ConvertFrom-Json).pid; if ($p) { Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } } catch { }
  try { $p = [int](Get-Content $petPid -Raw); Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } catch { }
  Start-Sleep -Milliseconds 800
}

while ($true) {
  Write-Host ''
  Write-Host '╔═╗┌─┐┌┐┌┌─┐┌─┐┌─┐┬ ┬┌─┐┬  ' -ForegroundColor Magenta
  Write-Host '╚═╗├┤ │││├┤ └─┐│  ├─┤├─┤│  ' -ForegroundColor Magenta
  Write-Host '╚═╝└─┘┘└┘└─┘└─┘└─┘┴ ┴┴ ┴┴─┘' -ForegroundColor Magenta
  Write-Host ''
  Write-Host 'Prova (gerçek kurulumuna dokunmaz)' -ForegroundColor White
  Write-Host '1) Kurucu'
  Write-Host '2) Kaldırıcı'
  Write-Host '3) Terminal arayüzü'
  Write-Host '4) Panel (tarayıcıda, doğum ekranıyla)'
  Write-Host '5) Pet'
  Write-Host '6) Temizle (prova Seneschal''ı kapat, verisini sil)'
  Write-Host '0) Çık'
  $s = Read-Host 'Seçim'
  try {
    switch ($s) {
      '1' { & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $kok 'kur.ps1') -Prova }
      '2' { & node (Join-Path $kok 'scripts\kaldir.js') --prova }
      '3' { Baslat; Start-Process cmd -ArgumentList '/c', 'chcp 65001 >nul & node --disable-warning=ExperimentalWarning src\tui.js' -WorkingDirectory $kok }
      '4' { Baslat; Start-Process "http://127.0.0.1:$port" }
      '5' {
        $electron = Join-Path $kok 'pet\node_modules\electron\dist\electron.exe'
        if (-not (Test-Path $electron)) { Write-Host 'Pet kurulu değil (Seneschal-Pet.cmd bir kez çalıştırılmalı).' -ForegroundColor Yellow; break }
        Baslat; Ortam
        $p = Start-Process $electron -ArgumentList "`"$(Join-Path $kok 'pet')`"" -WorkingDirectory (Join-Path $kok 'pet') -PassThru
        Set-Content $petPid $p.Id
      }
      '6' { Durdur; Remove-Item $veri, $petProfil, $petPid -Recurse -Force -ErrorAction SilentlyContinue; Write-Host 'Temizlendi.' -ForegroundColor Green }
      '0' { if (Calisiyor) { Write-Host 'Prova Seneschal hâlâ açık; kapatmak için 6.' -ForegroundColor DarkGray }; exit 0 }
      default { }
    }
  } catch { Write-Host $_.Exception.Message -ForegroundColor Red }
}
