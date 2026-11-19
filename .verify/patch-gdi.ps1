$ErrorActionPreference = 'Stop'
$f = 'print-bridge\print_raw.ps1'
$lines = [System.IO.File]::ReadAllLines($f, [System.Text.Encoding]::UTF8)

# ---- (a) 可打印宽度可被作业覆盖 ----
$i = -1
for ($k = 0; $k -lt $lines.Count; $k++) { if ($lines[$k].Contains('$printableWmm = $paperWmm')) { $i = $k; break } }
if ($i -lt 0) { throw 'printableWmm 定位失败' }
$insert = @(
  'try {',
  '  $ov = Get-Prop $job ''printableWidthMm'' $null',
  '  if ($null -ne $ov) {',
  '    $ovv = [double]$ov',
  '    if ($ovv -gt 10) { $printableWmm = [Math]::Min([double]$printableWmm, $ovv) }',
  '  }',
  '} catch { }'
)
$lines = @($lines[0..$i]) + $insert + @($lines[($i + 1)..($lines.Count - 1)])

# ---- (b) 排版过程记录元素框位 ----
# 循环起始处记录 y 起点
$j = -1
for ($k = 0; $k -lt $lines.Count; $k++) { if ($lines[$k].Trim() -eq '$scale = [double](Get-Prop $ln ''size'' 1.0)') { $j = $k; break } }
if ($j -lt 0) { throw '循环起点定位失败' }
$lines = @($lines[0..($j - 1)]) + @('    $lineY0 = $y', '    $lineKey = Get-Prop $ln ''key'' $null') + @($lines[$j..($lines.Count - 1)])

# 在每个 continue 前落地框位 (仅 Invoke-DrawLayout 内)
$start = -1; $end = -1
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($lines[$k] -eq 'function Invoke-DrawLayout {') { $start = $k }
  elseif ($start -ge 0 -and $lines[$k] -eq 'function Invoke-DrawTitle {') { $end = $k; break }
}
if ($start -lt 0 -or $end -lt 0) { throw "Invoke-DrawLayout 范围定位失败 $start $end" }
$rec = 'if ($script:recordBoxes -and $lineKey) { [void]$script:lineBoxes.Add(@{ key = [string]$lineKey; y = $lineY0; h = ($y - $lineY0) }) }'
$out = New-Object System.Collections.ArrayList
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($k -gt $start -and $k -lt $end -and $lines[$k].Trim() -eq 'continue') {
    [void]$out.Add('    ' + $rec)
  }
  [void]$out.Add($lines[$k])
  if ($k -eq $end - 2) { [void]$out.Add('    ' + $rec) }   # 末尾 {t} 分支无 continue
}
$lines = $out.ToArray()

# ---- (c) 描边框支持双线 ----
$b = -1
for ($k = 0; $k -lt $lines.Count; $k++) { if ($lines[$k].Contains('$dashed = [bool](Get-Prop $ln ''dash'' $false)') -and $k -gt $start) { $b = $k; break } }
if ($b -ge 0) {
  $lines = @($lines[0..$b]) + @('      $doubleBox = [bool](Get-Prop $ln ''doubleBox'' $false)') + @($lines[($b + 1)..($lines.Count - 1)])
  for ($k = $b; $k -lt $lines.Count; $k++) {
    if ($lines[$k].Contains('DrawRectangle($pen, [float]$rect.X')) {
      $lines[$k] = $lines[$k]
      $ins = @(
        '          if ($doubleBox) {',
        '            $pen2 = Get-Pen ''solid'' 1.0',
        '            [void]$G.DrawRectangle($pen2, [float]($rect.X + 3), [float]($rect.Y + 3), [float]([Math]::Max(2, $rect.Width - 6)), [float]([Math]::Max(2, $rect.Height - 6)))',
        '            $pen2.Dispose()',
        '          }'
      )
      $lines = @($lines[0..$k]) + $ins + @($lines[($k + 1)..($lines.Count - 1)])
      break
    }
  }
}

[System.IO.File]::WriteAllLines($f, $lines, (New-Object System.Text.UTF8Encoding($false)))
Write-Output 'print_raw.ps1 patched'
