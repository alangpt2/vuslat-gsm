# Vuslat GSM - etiket yazicisi yardimcisi. Sunucu bunu -EncodedCommand ile calistirir; parametreler ortam degiskenlerinden gelir.
#   VS_ISLEM  = liste | ham | gdi
#   VS_YAZICI = yazici adi
#   VS_DOSYA  = ham: TSPL komut dosyasi | gdi: JSON [{ png: "dosya yolu", adet: n }]
#   VS_GEN_MM, VS_YUK_MM = gdi icin etiket olcusu
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

function Cikis($o) { [Console]::Out.Write(($o | ConvertTo-Json -Compress -Depth 4)); exit 0 }

try {
  switch ($env:VS_ISLEM) {
    'liste' {
      $list = @(Get-CimInstance Win32_Printer | ForEach-Object {
        [pscustomobject]@{ ad = $_.Name; surucu = $_.DriverName; port = $_.PortName; varsayilan = [bool]$_.Default; cevrimdisi = [bool]$_.WorkOffline }
      })
      Cikis @{ ok = $true; yazicilar = $list }
    }
    'ham' {
      if (-not ('VsRaw' -as [type])) {
        Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class VsRaw {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFO { public string pDocName; public string pOutputFile; public string pDataType; }
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool OpenPrinter(string n, out IntPtr h, IntPtr d);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool ClosePrinter(IntPtr h);
  [DllImport("winspool.drv", CharSet = CharSet.Unicode, SetLastError = true)] static extern int StartDocPrinter(IntPtr h, int level, [In] DOCINFO di);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndDocPrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool StartPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool EndPagePrinter(IntPtr h);
  [DllImport("winspool.drv", SetLastError = true)] static extern bool WritePrinter(IntPtr h, byte[] b, int n, out int w);
  public static void Send(string printer, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) throw new Exception("Yazici acilamadi (" + Marshal.GetLastWin32Error() + ")");
    try {
      DOCINFO di = new DOCINFO(); di.pDocName = "Vuslat GSM Etiket"; di.pDataType = "RAW";
      if (StartDocPrinter(h, 1, di) == 0) throw new Exception("Yazdirma baslatilamadi (" + Marshal.GetLastWin32Error() + ")");
      try {
        StartPagePrinter(h);
        int w;
        if (!WritePrinter(h, data, data.Length, out w) || w != data.Length) throw new Exception("Veri yaziciya gonderilemedi (" + Marshal.GetLastWin32Error() + ")");
        EndPagePrinter(h);
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@
      }
      [VsRaw]::Send($env:VS_YAZICI, [IO.File]::ReadAllBytes($env:VS_DOSYA))
      Cikis @{ ok = $true }
    }
    'gdi' {
      Add-Type -AssemblyName System.Drawing
      $jobs = [IO.File]::ReadAllText($env:VS_DOSYA) | ConvertFrom-Json
      $pages = New-Object System.Collections.ArrayList
      foreach ($j in $jobs) {
        $img = [Drawing.Image]::FromFile($j.png)
        for ($k = 0; $k -lt [int]$j.adet; $k++) { [void]$pages.Add($img) }
      }
      if ($pages.Count -eq 0) { throw 'Basilacak etiket yok' }
      $w = [int][Math]::Round([double]$env:VS_GEN_MM / 25.4 * 100)
      $h = [int][Math]::Round([double]$env:VS_YUK_MM / 25.4 * 100)
      $pd = New-Object Drawing.Printing.PrintDocument
      $pd.DocumentName = 'Vuslat GSM Etiket'
      $pd.PrinterSettings.PrinterName = $env:VS_YAZICI
      if (-not $pd.PrinterSettings.IsValid) { throw 'Yazici bulunamadi (1801)' }
      $pd.DefaultPageSettings.PaperSize = New-Object Drawing.Printing.PaperSize('Etiket', $w, $h)
      $pd.DefaultPageSettings.Margins = New-Object Drawing.Printing.Margins(0, 0, 0, 0)
      $pd.DefaultPageSettings.Landscape = $false
      $script:i = 0
      $pd.add_PrintPage({
        param($s, $e)
        $e.Graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
        $e.Graphics.PixelOffsetMode = [Drawing.Drawing2D.PixelOffsetMode]::Half
        $hx = $e.PageSettings.HardMarginX; $hy = $e.PageSettings.HardMarginY
        $e.Graphics.DrawImage($pages[$script:i], [single](-$hx), [single](-$hy), [single]$w, [single]$h)
        $script:i++
        $e.HasMorePages = $script:i -lt $pages.Count
      })
      $pd.Print()
      Cikis @{ ok = $true }
    }
    default { throw "Bilinmeyen islem: $($env:VS_ISLEM)" }
  }
} catch {
  $ex = $_.Exception
  while ($ex.InnerException) { $ex = $ex.InnerException }
  $msg = $ex.Message
  if ($msg -match '\((1801|1797)\)') { $msg = "Yazici bulunamadi: '$($env:VS_YAZICI)'. Yazici takili ve acik mi? Ayarlar > Etiket Yazicisi'ndan tekrar secin." }
  Cikis @{ ok = $false; hata = $msg }
}
