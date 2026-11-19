$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function Show-Geometry($label, [System.Drawing.Printing.PageSettings]$page) {
  $h2mm = 25.4 / 100.0
  Write-Output "--- $label ---"
  Write-Output ("  PaperSize      : {0}  {1} x {2} (1/100in)  = {3:N1} x {4:N1} mm" -f `
      $page.PaperSize.PaperName, $page.PaperSize.Width, $page.PaperSize.Height, `
      ($page.PaperSize.Width * $h2mm), ($page.PaperSize.Height * $h2mm))
  Write-Output ("  PrintableArea  : X={0} Y={1} W={2} H={3}  = W {4:N2} mm, H {5:N2} mm" -f `
      $page.PrintableArea.X, $page.PrintableArea.Y, $page.PrintableArea.Width, $page.PrintableArea.Height, `
      ($page.PrintableArea.Width * $h2mm), ($page.PrintableArea.Height * $h2mm))
  Write-Output ("  HardMargin     : X={0} Y={1} (1/100in) = {2:N2} mm / {3:N2} mm" -f `
      $page.HardMarginX, $page.HardMarginY, ($page.HardMarginX * $h2mm), ($page.HardMarginY * $h2mm))
  Write-Output ("  Margins        : L={0} R={1} T={2} B={3}" -f `
      $page.Margins.Left, $page.Margins.Right, $page.Margins.Top, $page.Margins.Bottom)
}

$ps = New-Object System.Drawing.Printing.PrinterSettings
$ps.PrinterName = 'POS-80'
Write-Output ("IsValid = " + $ps.IsValid)
$res = $ps.DefaultPageSettings.PrinterResolution
Write-Output ("PrinterResolution = {0} x {1} ({2})" -f $res.X, $res.Y, $res.Kind)

Show-Geometry '驱动默认纸 (DefaultPageSettings)' $ps.DefaultPageSettings

# 复刻打印桥当前的自定义纸设置
$page2 = $ps.DefaultPageSettings
$paper = New-Object System.Drawing.Printing.PaperSize('UrbanRadar Receipt', [int](80 * 100 / 25.4), [int](250 * 100 / 25.4))
$page2.PaperSize = $paper
Show-Geometry '自定义纸 80 x 250mm (打印桥当前做法)' $page2

Write-Output ''
Write-Output '--- 驱动预设纸各自的 PrintableArea ---'
foreach ($p in $ps.PaperSizes) {
  $tmp = New-Object System.Drawing.Printing.PageSettings($ps)
  try {
    $tmp.PaperSize = $p
    Write-Output ("  {0,-28} paperW={1,4}  printableW={2,7:N1} ({3:N1} mm)  hardX={4:N1} mm" -f `
        $p.PaperName, $p.Width, $tmp.PrintableArea.Width, ($tmp.PrintableArea.Width * 25.4 / 100), ($tmp.HardMarginX * 25.4 / 100))
  } catch {
    Write-Output ("  {0,-28} <无法应用: {1}>" -f $p.PaperName, $_.Exception.Message)
  }
}
