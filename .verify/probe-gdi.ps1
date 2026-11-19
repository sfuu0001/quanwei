Add-Type -AssemblyName System.Drawing
Write-Output ("PSVersion: " + $PSVersionTable.PSVersion.ToString())
Write-Output ("FontFamilies: " + [System.Drawing.FontFamily]::Families.Count)
Write-Output "--- 中文字体 ---"
[System.Drawing.FontFamily]::Families | Where-Object { $_.Name -match 'YaHei|SimSun|SimHei|Song|Hei' } | ForEach-Object { Write-Output ("  " + $_.Name) }
Write-Output "--- 打印机 (System.Drawing) ---"
[System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { Write-Output ("  " + $_) }
Write-Output "--- POS-80 是否有效 ---"
$ps = New-Object System.Drawing.Printing.PrinterSettings
$ps.PrinterName = 'POS-80'
Write-Output ("IsValid: " + $ps.IsValid)
Write-Output ("IsDefault: " + $ps.IsDefaultPrinter)
Write-Output ("PaperSizes: " + ($ps.PaperSizes | ForEach-Object { $_.PaperName }) -join ' | ')
