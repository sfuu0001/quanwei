$ErrorActionPreference = 'Stop'
$f = 'src\components\merchant\printer\PrintStyleTunerModal.tsx'
$lines = [System.IO.File]::ReadAllLines($f, [System.Text.Encoding]::UTF8)

function Find-Line([string]$needle, [int]$from = 0) {
  for ($i = $from; $i -lt $lines.Count; $i++) {
    if ($lines[$i].Contains($needle)) { return $i }
  }
  return -1
}

# 1) 补 useMemo 导入
$idx = Find-Line "import React, { useState, useEffect, useRef, useCallback } from 'react';"
if ($idx -ge 0) {
  $lines[$idx] = $lines[$idx].Replace('useRef, useCallback }', 'useRef, useCallback, useMemo }')
}

# 2) 摘出 elementInfos 块
$start = Find-Line '/** 当前票别的元素清单 (供调校面板) */'
$end = -1
for ($i = $start; $i -lt $lines.Count; $i++) {
  if ($lines[$i].Contains('const selectedOverride = selectedElementKey')) { $end = $i + 1; break }
}
if ($start -lt 0 -or $end -lt 0) { throw "elementInfos 块定位失败 start=$start end=$end" }
$elemBlock = $lines[$start..$end]
$lines = @($lines[0..($start - 1)]) + @($lines[($end + 1)..($lines.Count - 1)])

# 3) 摘出 withTemplate + stageLines 块
$wStart = Find-Line '/** 给排版行补上稳定元素 key，并套用当前激活模板的元素覆盖 */'
$wEnd = -1
for ($i = $wStart; $i -lt $lines.Count; $i++) {
  if ($lines[$i].Contains('const stageLines = useMemo')) { $wEnd = $i + 1; break }
}
if ($wStart -lt 0 -or $wEnd -lt 0) { throw "withTemplate 块定位失败 $wStart $wEnd" }
$withBlock = $lines[$wStart..$wEnd]
$lines = @($lines[0..($wStart - 1)]) + @($lines[($wEnd + 1)..($lines.Count - 1)])

# 4) withTemplate 必须早于 getSample
$gs = Find-Line '// 动态构建当前票别的结构化排版行'
if ($gs -lt 0) { throw 'getSample 注释定位失败' }
$lines = @($lines[0..($gs - 1)]) + $withBlock + @('') + @($lines[$gs..($lines.Count - 1)])

# 5) elementInfos 块放到 getSample 依赖数组之后
$dep = Find-Line '[styles, sampleOrder, sampleTemplate, sampleChannel, autoPrintEnabled, layoutPreset, withTemplate]'
if ($dep -lt 0) { throw 'getSample 依赖数组定位失败' }
$lines = @($lines[0..$dep]) + @('') + $elemBlock + @($lines[($dep + 1)..($lines.Count - 1)])

# 6) 修正 ReceiptLinePreview 的相对导入层级
$l2 = [System.IO.File]::ReadAllText($f, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllLines($f, $lines, (New-Object System.Text.UTF8Encoding($false)))

$p = 'src\components\merchant\printer\ReceiptLinePreview.tsx'
$t = [System.IO.File]::ReadAllText($p, [System.Text.Encoding]::UTF8)
$t = $t.Replace("from '../../utils/localPrintBridge'", "from '../../../utils/localPrintBridge'")
[System.IO.File]::WriteAllText($p, $t, (New-Object System.Text.UTF8Encoding($false)))

Write-Output 'rewired OK'
