# ============================================================================
#  VUSLAT GSM - Kurulum
#  Dukkan bilgisayarinda PowerShell'e su satiri yapistirin:
#    irm https://raw.githubusercontent.com/alangpt2/vuslat-gsm/main/launcher/kur.ps1 | iex
#  - Dukkan verisine (vuslat.db, yedekler) ASLA dokunmaz. Tekrar calistirmak guvenlidir.
#  - Node.js'i resmi sitesinden indirir ve dijital imzasini dogrular.
#  - Program paketinin imzasini ve SHA-256 ozetini dogrular.
# ============================================================================
param([string]$Kaynak = $env:VUSLAT_KAYNAK)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Repo = 'alangpt2/vuslat-gsm'
$PubKey = @'
-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAdhLab/2B+R4AaIohS1KPMwHCFkPKD3ac2/lXB+JjuTU=
-----END PUBLIC KEY-----
'@

$Data = Join-Path $env:LOCALAPPDATA 'Vuslat GSM'
$App = Join-Path $Data 'uygulama'
$Ver = Join-Path $App 'surumler'
$NodeDir = Join-Path $App 'node'
$Utf8 = New-Object System.Text.UTF8Encoding $false

function Adim($m) { Write-Host "  > $m" -ForegroundColor Gray }
function Metin($url) {
  $r = Invoke-WebRequest $url -UseBasicParsing -Headers @{ 'User-Agent' = 'VuslatGSM-Kurulum' }
  if ($r.Content -is [byte[]]) { return [Text.Encoding]::UTF8.GetString($r.Content) }
  return [string]$r.Content
}

Write-Host ''
Write-Host '  =============================================' -ForegroundColor White
Write-Host '     VUSLAT GSM  -  Kurulum' -ForegroundColor White
Write-Host '  =============================================' -ForegroundColor White
Write-Host ''

try {
  New-Item -ItemType Directory -Force $Ver, $NodeDir | Out-Null

  # 1) Node.js (imzali, Akilli Uygulama Denetimi ile uyumlu)
  $node = Join-Path $NodeDir 'node.exe'
  if (-not (Test-Path $node)) {
    Adim 'Node.js indiriliyor (yaklasik 80 MB)...'
    $tmp = "$node.indir"
    Invoke-WebRequest 'https://nodejs.org/dist/latest-v24.x/win-x64/node.exe' -OutFile $tmp -UseBasicParsing
    $sig = Get-AuthenticodeSignature $tmp
    if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch 'OpenJS Foundation') {
      Remove-Item $tmp -Force
      throw 'Node.js dijital imzasi dogrulanamadi, kurulum durduruldu.'
    }
    Move-Item $tmp $node -Force
  } else { Adim 'Node.js zaten kurulu.' }

  # 2) Guncel surum bilgisi
  Adim 'Guncel surum bilgisi aliniyor...'
  if ($Kaynak) { $latestText = [IO.File]::ReadAllText((Join-Path $Kaynak 'latest.json')) }
  else {
    if (-not $Repo) { throw 'Depo adresi ayarlanmamis.' }
    $latestText = Metin "https://github.com/$Repo/releases/latest/download/latest.json"
  }
  $latest = $latestText | ConvertFrom-Json
  $m = $latest.manifest | ConvertFrom-Json
  $v = $m.version

  # Imza dogrulama (Ed25519, Node.js ile)
  if ($PubKey.Trim()) {
    $vf = Join-Path $env:TEMP 'vuslat-imza.json'
    [IO.File]::WriteAllText($vf, (@{ m = $latest.manifest; s = $latest.signature; k = $PubKey } | ConvertTo-Json -Compress), $Utf8)
    $js = "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));process.exit(require('crypto').verify(null,Buffer.from(j.m),j.k,Buffer.from(j.s,'base64'))?0:3)"
    & $node -e $js $vf
    $code = $LASTEXITCODE
    Remove-Item $vf -Force -ErrorAction SilentlyContinue
    if ($code -ne 0) { throw 'GUVENLIK: Paket imzasi gecersiz, kurulum durduruldu.' }
  }

  # 3) Paketi indir ve dogrula
  $dest = Join-Path $Ver $v
  if (-not (Test-Path (Join-Path $dest 'server\index.js'))) {
    Adim "Vuslat GSM $v indiriliyor..."
    $pkg = Join-Path $env:TEMP $m.file
    if ($Kaynak) { Copy-Item (Join-Path $Kaynak $m.file) $pkg -Force }
    else { Invoke-WebRequest $m.url -OutFile $pkg -UseBasicParsing }
    $hash = (Get-FileHash $pkg -Algorithm SHA256).Hash.ToLower()
    if ($hash -ne $m.sha256) { Remove-Item $pkg -Force; throw 'GUVENLIK: Paket ozeti (SHA-256) uyusmuyor.' }
    $tmpDir = "$dest.tmp"
    if (Test-Path $tmpDir) { Remove-Item $tmpDir -Recurse -Force }
    New-Item -ItemType Directory -Force $tmpDir | Out-Null
    & "$env:SystemRoot\System32\tar.exe" -xzf $pkg -C $tmpDir
    if ($LASTEXITCODE -ne 0) { throw 'Paket acilamadi.' }
    Rename-Item $tmpDir $v
    Remove-Item $pkg -Force
    [IO.File]::WriteAllText((Join-Path $dest 'NOTLAR.txt'), [string]$m.notes, $Utf8)
  } else { Adim "Surum $v zaten mevcut." }

  # 3b) Acik olan Vuslat GSM'i kapat (yeni surum acilsin diye; veri guvende)
  $acik = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue | Where-Object {
    ($_.ExecutablePath -eq $node) -or ($_.CommandLine -and $_.CommandLine -like "*$Data\pencere*") })
  if ($acik.Count) {
    Adim 'Acik olan Vuslat GSM kapatiliyor...'
    foreach ($p in $acik) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop } catch {} }
    Start-Sleep -Seconds 2
  }
  # 4) Durum dosyasi (veriye dokunmaz)
  $stateFile = Join-Path $App 'durum.json'
  $st = @{}
  if (Test-Path $stateFile) {
    try { $o = [IO.File]::ReadAllText($stateFile) | ConvertFrom-Json; foreach ($p in $o.PSObject.Properties) { $st[$p.Name] = $p.Value } } catch {}
  }
  if ($st.current -and $st.current -ne $v) { $st.previous = $st.current }
  $st.current = $v
  $st.pending = $null
  $st.staged = $null
  [IO.File]::WriteAllText($stateFile, ($st | ConvertTo-Json), $Utf8)

  # 5) Baslatici ve simge
  Copy-Item (Join-Path $dest 'launcher\baslat.mjs') (Join-Path $App 'baslat.mjs') -Force
  $ico = Join-Path $dest 'launcher\simge.ico'
  if (Test-Path $ico) { Copy-Item $ico (Join-Path $App 'simge.ico') -Force }

  # 6) Kisayollar
  if ($env:VUSLAT_KISAYOL -ne '0') {
  Adim 'Kisayollar olusturuluyor...'
  $sh = New-Object -ComObject WScript.Shell
  $places = @([Environment]::GetFolderPath('Desktop'), (Join-Path ([Environment]::GetFolderPath('StartMenu')) 'Programs'))
  foreach ($dir in $places) {
    $lnk = $sh.CreateShortcut((Join-Path $dir 'Vuslat GSM.lnk'))
    $lnk.TargetPath = $node
    $lnk.Arguments = '"' + (Join-Path $App 'baslat.mjs') + '"'
    $lnk.WorkingDirectory = $App
    $lnk.IconLocation = (Join-Path $App 'simge.ico') + ',0'
    $lnk.WindowStyle = 7
    $lnk.Description = 'Vuslat GSM - Stok, Satis ve Teknik Servis'
    $lnk.Save()
  }
  }

  Write-Host ''
  Write-Host "  Kurulum tamamlandi: Vuslat GSM $v" -ForegroundColor Green
  Write-Host '  Masaustundeki "Vuslat GSM" simgesiyle acabilirsiniz. Program simdi aciliyor...' -ForegroundColor Green
  Write-Host '  Guvenlik duvari izin sorarsa "Ozel aglar" icin izin verin.' -ForegroundColor Gray
  Write-Host ''
  Start-Process $node -ArgumentList ('"' + (Join-Path $App 'baslat.mjs') + '"') -WorkingDirectory $App -WindowStyle Hidden
}
catch {
  Write-Host ''
  Write-Host "  KURULUM HATASI: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host ''
}
