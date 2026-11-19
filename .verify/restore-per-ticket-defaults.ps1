$ErrorActionPreference = 'Stop'
$api = 'http://127.0.0.1:17778'

# 旧扁平出厂值签名 —— 与之一致的字段即为被 bug 抹平的字段
$flat = @{ fontFamily='light'; fontSizePt=9; marginLeftMm=3; marginRightMm=3; marginTopMm=4; marginBottomMm=3; paperWidthMm=80; lineSpacing='normal'; headerScale=1.5; feedLines=3 }

$factory = @{
  dine_in         = @{ fontFamily='light';   fontSizePt=9;    marginLeftMm=3; marginRightMm=3; marginTopMm=4; marginBottomMm=3; lineSpacing='normal';  headerScale=1.5; feedLines=3 }
  pickup          = @{ fontFamily='light';   fontSizePt=9;    marginLeftMm=3; marginRightMm=3; marginTopMm=4; marginBottomMm=3; lineSpacing='compact'; headerScale=2.0; feedLines=3 }
  delivery        = @{ fontFamily='light';   fontSizePt=9;    marginLeftMm=3; marginRightMm=3; marginTopMm=4; marginBottomMm=4; lineSpacing='normal';  headerScale=1.5; feedLines=4 }
  kitchen_station = @{ fontFamily='regular'; fontSizePt=10.5; marginLeftMm=2; marginRightMm=2; marginTopMm=3; marginBottomMm=3; lineSpacing='compact'; headerScale=1.5; feedLines=3 }
  pass_check      = @{ fontFamily='regular'; fontSizePt=9.5;  marginLeftMm=3; marginRightMm=3; marginTopMm=3; marginBottomMm=3; lineSpacing='compact'; headerScale=1.5; feedLines=3 }
  shift_settle    = @{ fontFamily='light';   fontSizePt=8.5;  marginLeftMm=3; marginRightMm=3; marginTopMm=4; marginBottomMm=4; lineSpacing='compact'; headerScale=1.5; feedLines=3 }
  selftest        = @{ fontFamily='light';   fontSizePt=9;    marginLeftMm=4; marginRightMm=4; marginTopMm=4; marginBottomMm=4; lineSpacing='normal';  headerScale=1.0; feedLines=3 }
}

Write-Output '=== 还原被抹平的分票别排版参数 ==='
foreach ($t in $factory.Keys) {
  $cur = (Invoke-RestMethod -Uri "$api/api/style?type=$t" -TimeoutSec 10).style
  $changed = New-Object System.Collections.ArrayList
  foreach ($k in $factory[$t].Keys) {
    $isFabricated = ($cur.$k -eq $flat[$k]) -and ($cur.$k -ne $factory[$t][$k])
    if ($isFabricated) {
      [void]$changed.Add(('{0}: {1} -> {2}' -f $k, $cur.$k, $factory[$t][$k]))
      $cur.$k = $factory[$t][$k]
    }
  }
  $body = @{ ticketType = $t; style = $cur } | ConvertTo-Json -Depth 6
  Invoke-RestMethod -Uri "$api/api/style" -Method Post -ContentType 'application/json; charset=utf-8' -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 10 | Out-Null
  if ($changed.Count -gt 0) { Write-Output ("  {0} 还原: {1}" -f $t, ($changed -join '; ')) }
  else { Write-Output ("  {0} 无需还原 (已是显式调校值)" -f $t) }
}
