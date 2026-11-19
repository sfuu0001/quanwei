$ErrorActionPreference = 'Stop'
$f = 'print-bridge\print_raw.ps1'
$lines = [System.IO.File]::ReadAllLines($f, [System.Text.Encoding]::UTF8)

# ---- 1) 循环顶部：收尾上一行 + 记录本行起点 (无需改动任何分支) ----
$i = -1
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($lines[$k].Trim() -eq '$scale = [double](Get-Prop $ln ''size'' 1.0)' -and $lines[$k - 1].Trim().StartsWith('if ($null -eq $ln)')) { $i = $k; break }
}
if ($i -lt 0) { throw '循环起点定位失败' }
$head = @(
  '    # 动态行框编码：进入本行前先收尾上一行 (y 已推进到上一行末尾)',
  '    if ($script:recordBoxes -and $script:boxKey) {',
  '      [void]$script:lineBoxes.Add(@{ key = [string]$script:boxKey; y = $script:boxY0; h = ($y - $script:boxY0) })',
  '    }',
  '    $script:boxKey = Get-Prop $ln ''key'' $null',
  '    $script:boxY0 = $y',
  ''
)
$lines = @($lines[0..($i - 1)]) + $head + @($lines[$i..($lines.Count - 1)])

# ---- 2) 循环结束后收尾最后一行 ----
$j = -1
for ($k = 0; $k -lt $lines.Count; $k++) {
  if ($lines[$k].Trim() -eq 'return $y' -and $lines[$k - 1].Trim() -eq '}') {
    # 找到 Invoke-DrawLayout 内的 return $y
    $j = $k; break
  }
}
if ($j -lt 0) { throw 'return $y 定位失败' }
$tail = @(
  '  if ($script:recordBoxes -and $script:boxKey) {',
  '    [void]$script:lineBoxes.Add(@{ key = [string]$script:boxKey; y = $script:boxY0; h = ($y - $script:boxY0) })',
  '    $script:boxKey = $null',
  '  }',
  ''
)
$lines = @($lines[0..($j - 1)]) + $tail + @($lines[$j..($lines.Count - 1)])

# ---- 3) 状态初始化 ----
$s = -1
for ($k = 0; $k -lt $lines.Count; $k++) { if ($lines[$k].Contains('$script:pageGeo = @{}')) { $s = $k; break } }
if ($s -lt 0) { throw 'pageGeo 定位失败' }
$lines = @($lines[0..$s]) + @(
  '  $script:lineBoxes = New-Object System.Collections.ArrayList',
  '  $script:recordBoxes = $true',
  '  $script:boxKey = $null',
  '  $script:boxY0 = 0'
) + @($lines[($s + 1)..($lines.Count - 1)])

# ---- 4) 绘制后换算为页面百分比并入结果 ----
$g = -1
for ($k = 0; $k -lt $lines.Count; $k++) { if ($lines[$k].Contains('function Get-GeoResult')) { $g = $k; break } }
if ($g -lt 0) { throw 'Get-GeoResult 定位失败' }
$geo = @(
  'function Get-LineBoxPct {',
  '  $out = @()',
  '  try {',
  '    $pagePx = $script:pageHmm / 25.4 * $dpiY',
  '    $topPx = $marginT / 25.4 * $dpiY',
  '    if ($pagePx -gt 0) {',
  '      foreach ($b in $script:lineBoxes) {',
  '        $out += @{',
  '          key      = $b.key',
  '          topPct   = [Math]::Round((($topPx + [double]$b.y) / $pagePx) * 100, 3)',
  '          heightPct = [Math]::Round(([double]$b.h / $pagePx) * 100, 3)',
  '        }',
  '      }',
  '    }',
  '  } catch { }',
  '  return $out',
  '}',
  ''
)
$lines = @($lines[0..($g - 1)]) + $geo + @($lines[$g..($lines.Count - 1)])

# ---- 5) 结果里带上 lineBoxes ----
$lines = $lines | ForEach-Object {
  if ($_.Trim() -eq '$geo = Get-GeoResult') { $_; '  $res["lineBoxes"] = Get-LineBoxPct' } else { $_ }
}

[System.IO.File]::WriteAllLines($f, $lines, (New-Object System.Text.UTF8Encoding($false)))
Write-Output "print_raw.ps1 已注入动态行框编码 ($($lines.Count) 行)"
