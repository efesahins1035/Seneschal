# Seneschal kurucusu (Windows). Hizli: soru sormadan varsayilanlarla kurar. Ozel: her secimi sorar.
# Diske ne kurulacagini secer; model, anahtar ve hesaplar dogum ekraninda baglanir.
# Kullanim: Kur.cmd  |  powershell -ExecutionPolicy Bypass -File kur.ps1 [-Hizli] [-Klasor <yol>] [-Port <n>] [-Deneme] [-Prova]
param(
  [switch]$Hizli,
  [string]$Klasor,
  [int]$Port = 0,
  [string]$Kaynak = 'https://github.com/efesahins1035/Seneschal/archive/refs/heads/cekirdek-v0.zip',
  # Deneme: kisayol, acilis kaydi ve baslatma yok (test icin)
  [switch]$Deneme,
  # Prova: butun sorular sorulur, adimlar gosterilir; hicbir sey indirilmez, kopyalanmaz, kurulmaz
  [switch]$Prova
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8

function Sor([string]$soru, [string]$varsayilan) {
  $c = Read-Host "$soru [$varsayilan]"
  if ([string]::IsNullOrWhiteSpace($c)) { return $varsayilan } else { return $c.Trim() }
}
function EvetMi([string]$soru, [bool]$varsayilan) {
  $ip = if ($varsayilan) { 'E/h' } else { 'e/H' }
  $c = Read-Host "$soru ($ip)"
  if ([string]::IsNullOrWhiteSpace($c)) { return $varsayilan }
  return ($c.Trim() -match '^[eEyY]')
}
function Adim([string]$m) { Write-Host "`n> $m" -ForegroundColor Cyan }
function Calistir([string]$ne, [scriptblock]$is) {
  & $is
  if ($LASTEXITCODE -and $LASTEXITCODE -ne 0) { throw "$ne başarısız (çıkış kodu $LASTEXITCODE)." }
}
function PortBos([int]$p) {
  try { $l = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $p); $l.Start(); $l.Stop(); return $true } catch { return $false }
}
function YoluYenile { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }

Write-Host ''
Write-Host '╔═╗┌─┐┌┐┌┌─┐┌─┐┌─┐┬ ┬┌─┐┬  ' -ForegroundColor Magenta
Write-Host '╚═╗├┤ │││├┤ └─┐│  ├─┤├─┤│  ' -ForegroundColor Magenta
Write-Host '╚═╝└─┘┘└┘└─┘└─┘└─┘┴ ┴┴ ┴┴─┘' -ForegroundColor Magenta
Write-Host ''
Write-Host $(if ($Prova) { 'Kurulum (prova: hiçbir şey değişmeyecek)' } else { 'Kurulum' }) -ForegroundColor White
if (-not $Hizli -and -not $Klasor) {
  Write-Host '1) Hızlı: varsayılanlarla kur'
  Write-Host '2) Özel: her şeyi seç'
  $Hizli = (Sor 'Seçim' '1') -ne '2'
}

$o = [ordered]@{
  klasor = if ($Klasor) { $Klasor } else { Join-Path $env:LOCALAPPDATA 'Seneschal' }
  veri = ''
  port = if ($Port) { $Port } else { 7900 }
  pet = $true; whatsapp = $false; ollama = $false; masaustu = $true; acilis = $false
}
$ollamaVar = [bool](Get-Command ollama -ErrorAction SilentlyContinue)
if (-not $Hizli) {
  $o.klasor = Sor 'Kurulum klasörü' $o.klasor
  $o.veri = Sor 'Veri klasörü (boş bırakırsan kurulum klasöründe)' ''
  $o.port = [int](Sor 'Port' $o.port)
  $o.pet = EvetMi 'Masaüstü peti (yaklaşık 100 MB)' $true
  $o.whatsapp = EvetMi 'WhatsApp desteği (yaklaşık 265 MB tarayıcı)' $false
  if (-not $ollamaVar) { $o.ollama = EvetMi 'Ollama (ücretsiz yerel model)' $false }
  $o.masaustu = EvetMi 'Masaüstü kısayolu' $true
  $o.acilis = EvetMi 'Windows açılınca başlasın' $false
}
if ($o.port -lt 1024 -or $o.port -gt 65535) { throw 'Port 1024 ile 65535 arasında olmalı.' }
$o.klasor = [IO.Path]::GetFullPath($o.klasor)
if ($o.veri) { $o.veri = [IO.Path]::GetFullPath($o.veri) }

# Kaynak: kurucu bir Seneschal klasorunun icinden calisiyorsa oradan kopyalanir; degilse indirilir
$kaynakKlasor = $null
$pkg = Join-Path $PSScriptRoot 'package.json'
if ($PSScriptRoot -and (Test-Path $pkg) -and ((Get-Content $pkg -Raw) -match '"name":\s*"seneschal"')) { $kaynakKlasor = $PSScriptRoot }
$yerinde = $kaynakKlasor -and ([IO.Path]::GetFullPath($kaynakKlasor).TrimEnd('\') -eq $o.klasor.TrimEnd('\'))

# Ayni portta baska bir sey calisiyorsa (eski bir Seneschal da olabilir) uyar
if (-not (PortBos $o.port)) { Write-Warning "Port $($o.port) kullanımda. Eski bir Seneschal açıksa kurulumdan sonra kapatıp yeniden aç." }

if ($Prova) {
  function Bekle([string]$m, [int]$ms = 700) { Write-Host "  $m" -NoNewline; for ($i = 0; $i -lt 3; $i++) { Start-Sleep -Milliseconds ([int]($ms / 3)); Write-Host '.' -NoNewline }; Write-Host ' tamam' -ForegroundColor DarkGray }
  Adim 'Node.js'
  $nodeSurum = $null
  if (Get-Command node -ErrorAction SilentlyContinue) { $nodeSurum = & node -p 'process.versions.node' }
  if ($nodeSurum) { Write-Host "Node.js $nodeSurum" } else { Bekle 'Node.js winget ile kuruluyor' 1500 }
  Adim 'Dosyalar'
  Bekle "Kopyalanıyor: $($o.klasor)" 1200
  Adim 'Paketler'
  Bekle 'npm ci' 1500
  if ($o.port -ne 7900 -or $o.veri) { Bekle ".env yazılıyor (PORT=$($o.port)$(if ($o.veri) { ", SENESCHAL_DATA=$($o.veri)" }))" 300 }
  if ($o.pet) { Adim 'Pet'; Bekle 'Pet paketleri' 900; Bekle 'Electron (yaklaşık 100 MB)' 1200 }
  if ($o.whatsapp) { Adim 'WhatsApp tarayıcısı'; Bekle 'chrome-headless-shell (yaklaşık 265 MB)' 1500 }
  if ($o.ollama) { Adim 'Ollama'; Bekle 'Ollama winget ile kuruluyor' 1200 }
  Adim 'Kısayollar'
  Bekle 'Başlat menüsü: Seneschal, Seneschal''ı kaldır' 400
  if ($o.masaustu) { Bekle 'Masaüstü: Seneschal' 300 }
  if ($o.acilis) { Bekle 'Windows açılışında başlatma' 300 }
  try {
    $surucu = [IO.Path]::GetPathRoot($(if ($o.veri) { $o.veri } else { $o.klasor })).TrimEnd('\')
    $bl = (New-Object -ComObject Shell.Application).NameSpace("$surucu\").Self.ExtendedProperty('System.Volume.BitLockerProtection')
    if ($bl -ne 1 -and $bl -ne 3 -and $bl -ne 5) { Write-Warning "$surucu sürücüsü şifreli değil. Tam koruma için: Ayarlar > Gizlilik ve güvenlik > Cihaz şifreleme." }
  } catch { }
  Write-Host "`nKuruldu: $($o.klasor)" -ForegroundColor Green
  Write-Host 'Kaldırmak için: Başlat menüsü > Seneschal''ı kaldır'
  Write-Host "`nProva bitti; hiçbir şey kurulmadı." -ForegroundColor DarkGray
  exit 0
}

Adim 'Node.js'
$gerekli = [version]'24.11.0'
$nodeSurum = $null
if (Get-Command node -ErrorAction SilentlyContinue) { $nodeSurum = [version](& node -p 'process.versions.node') }
if (-not $nodeSurum -or $nodeSurum -lt $gerekli) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw "Node.js $gerekli ya da üstü gerekli: https://nodejs.org" }
  Write-Host "Node.js $gerekli+ yok; winget ile kuruluyor (onay isteyebilir)."
  Calistir 'Node.js kurulumu' { winget install -e --id OpenJS.NodeJS }
  YoluYenile
  $nodeSurum = [version](& node -p 'process.versions.node')
  if ($nodeSurum -lt $gerekli) { throw "Node.js $nodeSurum kuruldu ama $gerekli gerekli." }
}
Write-Host "Node.js $nodeSurum"

Adim 'Dosyalar'
if ($yerinde) {
  Write-Host "Bu klasöre kuruluyor: $($o.klasor)"
} else {
  if (-not $kaynakKlasor) {
    $zip = Join-Path $env:TEMP "seneschal-$([guid]::NewGuid().ToString('n')).zip"
    $acik = "$zip-acik"
    Write-Host "İndiriliyor: $Kaynak"
    Invoke-WebRequest -Uri $Kaynak -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $acik -Force
    $kaynakKlasor = (Get-ChildItem $acik -Directory | Select-Object -First 1).FullName
  }
  New-Item -ItemType Directory -Force -Path $o.klasor | Out-Null
  # Guncellemede veri, ayarlar ve indirilmis paketler korunur.
  # Kaynak bir git deposuysa yalniz depodaki (ve yeni eklenmis, yok sayilmayan) dosyalar gelir:
  # WhatsApp onbellegi, ses kayitlari gibi kisisel ve gecici dosyalar kopyalanmaz.
  $disari = '^(site|test|tanitim|\.github|\.claude)/|^Prova\.cmd$|^scripts/prova\.ps1$'
  if ((Test-Path (Join-Path $kaynakKlasor '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
    $liste = & git -c core.quotepath=false -C $kaynakKlasor ls-files --cached --others --exclude-standard
    if ($LASTEXITCODE) { throw 'Depo dosyaları listelenemedi.' }
    foreach ($f in $liste) {
      if ($f -match $disari) { continue }
      $k = Join-Path $kaynakKlasor $f
      if (-not (Test-Path -LiteralPath $k -PathType Leaf)) { continue }
      $h = Join-Path $o.klasor $f
      New-Item -ItemType Directory -Force -Path (Split-Path $h) | Out-Null
      Copy-Item -LiteralPath $k -Destination $h -Force
    }
  } else {
    robocopy $kaynakKlasor $o.klasor /E /NFL /NDL /NJH /NJS /NP /XD node_modules data .git .claude tanitim site test .github coverage .tarayici .ses .wwebjs_cache .wwebjs_auth /XF *.zip lcov.info .env .kurulum Prova.cmd prova.ps1 | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Dosyalar kopyalanamadı (robocopy $LASTEXITCODE)." }
    $global:LASTEXITCODE = 0
  }
  if ($zip) { Remove-Item $zip, $acik -Recurse -Force -ErrorAction SilentlyContinue }
}

Push-Location $o.klasor
try {
  Adim 'Paketler'
  $env:PUPPETEER_SKIP_DOWNLOAD = 'true'
  Calistir 'npm ci' { npm ci --omit=dev --no-fund --no-audit }

  # .env: kurucunun bildigi anahtarlar guncellenir, sahibinin yazdigi diger satirlar korunur
  $envDosya = Join-Path $o.klasor '.env'
  $satirlar = @(); if (Test-Path $envDosya) { $satirlar = @(Get-Content $envDosya | Where-Object { $_ -notmatch '^\s*(PORT|SENESCHAL_DATA)\s*=' }) }
  if ($o.port -ne 7900) { $satirlar += "PORT=$($o.port)" }
  if ($o.veri) { $satirlar += "SENESCHAL_DATA=$($o.veri)" }
  if ($satirlar.Count) { [IO.File]::WriteAllLines($envDosya, [string[]]$satirlar, [Text.UTF8Encoding]::new($false)) }
  elseif (Test-Path $envDosya) { Remove-Item $envDosya }

  if ($o.pet) {
    Adim 'Pet'
    Push-Location (Join-Path $o.klasor 'pet')
    try {
      Calistir 'Pet paketleri' { npm ci --no-fund --no-audit }
      Calistir 'Electron' { node node_modules\electron\install.js }
    } finally { Pop-Location }
  }

  if ($o.whatsapp) {
    Adim 'WhatsApp tarayıcısı'
    Remove-Item Env:PUPPETEER_SKIP_DOWNLOAD
    $env:PUPPETEER_CACHE_DIR = Join-Path $o.klasor '.tarayici'
    Calistir 'Tarayıcı indirme' { npx --no-install puppeteer browsers install chrome-headless-shell }
  }

  if ($o.ollama) {
    Adim 'Ollama'
    Calistir 'Ollama kurulumu' { winget install -e --id Ollama.Ollama }
    YoluYenile
  }

  $kisayollar = @()
  if (-not $Deneme) {
    Adim 'Kısayollar'
    $sh = New-Object -ComObject WScript.Shell
    $ikon = Join-Path $o.klasor 'pet\icon.ico'
    $kisayol = {
      param($yer, $hedef, $aciklama)
      $l = $sh.CreateShortcut($yer)
      $l.TargetPath = $hedef; $l.WorkingDirectory = $o.klasor; $l.Description = $aciklama; $l.WindowStyle = 7
      if (Test-Path $ikon) { $l.IconLocation = "$ikon,0" }
      $l.Save()
    }
    $menu = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
    & $kisayol (Join-Path $menu 'Seneschal.lnk') (Join-Path $o.klasor 'Seneschal.cmd') 'Seneschal'
    & $kisayol (Join-Path $menu 'Seneschal''ı kaldır.lnk') (Join-Path $o.klasor 'Kaldır.cmd') 'Seneschal''ı kaldır'
    $kisayollar += (Join-Path $menu 'Seneschal.lnk'), (Join-Path $menu 'Seneschal''ı kaldır.lnk')
    if ($o.masaustu) {
      $ms = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Seneschal.lnk'
      & $kisayol $ms (Join-Path $o.klasor 'Seneschal.cmd') 'Seneschal'
      $kisayollar += $ms
    }
    if ($o.acilis) { Calistir 'Açılış kaydı' { node -e "import('./src/core/autostart.js').then((m) => m.setEnabled(true))" } }
  }

  # Kaldirici bu kayda bakar: kisayollari bilir; "yerinde" kurulumda program klasorunu silmez
  $kayit = [ordered]@{
    surum = (Get-Content (Join-Path $o.klasor 'package.json') -Raw | ConvertFrom-Json).version
    tarih = (Get-Date).ToString('s'); yerinde = [bool]$yerinde
    port = $o.port; veri = $o.veri; pet = $o.pet; whatsapp = $o.whatsapp; ollama = $o.ollama; kisayollar = $kisayollar
  }
  [IO.File]::WriteAllText((Join-Path $o.klasor '.kurulum'), ($kayit | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
} finally { Pop-Location }

# Disk sifreli degilse soyle: veritabani sifreleme yerine Windows'un cihaz sifrelemesi tum veriyi korur
try {
  $surucu = [IO.Path]::GetPathRoot($(if ($o.veri) { $o.veri } else { $o.klasor })).TrimEnd('\')
  $bl = (New-Object -ComObject Shell.Application).NameSpace("$surucu\").Self.ExtendedProperty('System.Volume.BitLockerProtection')
  if ($bl -ne 1 -and $bl -ne 3 -and $bl -ne 5) { Write-Warning "$surucu sürücüsü şifreli değil. Tam koruma için: Ayarlar > Gizlilik ve güvenlik > Cihaz şifreleme." }
} catch { }

Write-Host "`nKuruldu: $($o.klasor)" -ForegroundColor Green
if (-not $Deneme) {
  Write-Host 'Kaldırmak için: Başlat menüsü > Seneschal''ı kaldır'
  Start-Process -FilePath (Join-Path $o.klasor 'Seneschal.cmd') -WorkingDirectory $o.klasor -WindowStyle Minimized
}
