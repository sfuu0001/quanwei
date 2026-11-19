<#
  Urban Radar 打印桥 · GDI 排版渲染器 (print_raw.ps1)

  与网页端「打印样式调校」共用同一绘制函数：
    - preview 模式：203dpi 位图预览（不消耗纸张）
    - print   模式：Windows 打印队列 (GDI PrintDocument) 直出热敏机
  保证「预览 = 纸面」。

  行协议（BridgeLayoutLine）：
    { t, a:'left'|'center'|'right', b }            单栏文本
    { l, r, b }                                    两栏行（桥端精确右对齐，不用空格补位）
    { rule:'solid'|'dashed'|'double', w }          绘制分割线（替代 '----' 字符拼线）
    { t|l/r, size:1.0~3.0 }                        相对字号倍率
    { t, invert:true, size }                       反白强调块（黑底白字）
    { t, box:true, size, a }                       带边框区块
    { l, r, dots:true }                            两栏点线引导（菜单式）
    { qr: [[0,1,..],..], qrScale }                 二维码模块矩阵
    { gap: n }                                     垂直留白（正文行高倍数）

  图片模式（mode='image'，2026-09-30 转图片打印新增）：
    作业 { mode:'image', imageBase64 } —— 网页端点阵化 PNG (576px @203dpi) 1:1 直出，
    缩放恒 100%、关闭自适应页面；详见下方 0.2 节。

  关键设计（沿用打印桥方法论沉淀）：
    · 不用空格补位对齐：雅黑是比例字体，两栏行由 GDI MeasureString 精确计算右对齐坐标
    · 真粗体原则：YaHei Light 无粗体字重，加粗一律切换 regular 字族取真粗体，避免热敏发虚
    · 窄纸自动换行：两栏放不下时自动拆成「标签一行 + 数值右对齐下一行」
    · 单位换算：GDI Margins = 百分之一英寸 (mm × 100 / 25.4)；203dpi 像素 = mm / 25.4 × 203

  用法:
    powershell -NoProfile -STA -ExecutionPolicy Bypass -File print_raw.ps1 -JobPath job.json
  结果 (与作业同目录 result.json): { ok, mode, error, pngPath, ms, lines, dpiX }
#>
param(
  [Parameter(Mandatory = $true)][string]$JobPath
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$sw = [System.Diagnostics.Stopwatch]::StartNew()
$JobPath = [System.IO.Path]::GetFullPath($JobPath)
$JobDir = [System.IO.Path]::GetDirectoryName($JobPath)
$ResultPath = [System.IO.Path]::Combine($JobDir, 'result.json')

function Write-Result {
  param([hashtable]$Payload)
  $Payload['ms'] = [int]$sw.ElapsedMilliseconds
  $json = $Payload | ConvertTo-Json -Depth 8 -Compress
  [System.IO.File]::WriteAllText($ResultPath, $json, (New-Object System.Text.UTF8Encoding($false)))
}

function Get-Prop {
  param($Obj, [string]$Name, $Default)
  if ($null -eq $Obj) { return $Default }
  $v = $Obj.$Name
  if ($null -eq $v) { return $Default }
  return $v
}

# ---------------------------------------------------------------------------
# 0. 读取作业
# ---------------------------------------------------------------------------
try {
  $job = [System.IO.File]::ReadAllText($JobPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
} catch {
  Write-Result @{ ok = $false; error = "作业 JSON 解析失败: $($_.Exception.Message)" }
  exit 1
}

$mode = [string](Get-Prop $job 'mode' 'print')
$printerName = [string](Get-Prop $job 'printerName' 'POS-80')

# ---------------------------------------------------------------------------
# 0.0 枚举本机已安装打印机 (PRD-PRT-2026-002)
# ---------------------------------------------------------------------------
# 为什么需要它：USB 打印类设备一旦被 Windows 安装，spooler 就持有其端口，
# 浏览器 WebUSB 必然抢不到（claimInterface 失败）。对这类设备，**GDI 经本机
# 打印桥才是正解**。此模式让网页端能列出桥所在机器上真正可用的打印机，
# 从而把「已安装的 Windows 打印机」作为一种可链接设备登记进来。
if ($mode -eq 'list-printers') {
  $list = @()
  try {
    # 注意：InstalledPrinters 与 DefaultPrinter 都是**静态**成员，
    # 必须在类型上取用（在实例上取会得到空集合，实测踩过）。
    $names = [System.Drawing.Printing.PrinterSettings]::InstalledPrinters
    $defaultName = [string][System.Drawing.Printing.PrinterSettings]::DefaultPrinterName
    if ($null -eq $defaultName -or $defaultName -eq '') {
      try { $defaultName = [string](New-Object System.Drawing.Printing.PrinterSettings).PrinterName } catch { }
    }
    foreach ($n in $names) {
      $p = @{ name = [string]$n; valid = $false; isDefault = ([string]$n -eq $defaultName) }
      try {
        $t = New-Object System.Drawing.Printing.PrinterSettings
        $t.PrinterName = [string]$n
        $p.valid = $t.IsValid
        if ($t.IsValid) {
          $pa = $t.DefaultPageSettings.PrintableArea
          if ($null -ne $pa -and $pa.Width -gt 0) {
            $p.printableWidthMm = [math]::Round([double]$pa.Width * 25.4 / 100.0, 2)
          }
          $ps2 = $t.DefaultPageSettings.PaperSize
          if ($null -ne $ps2 -and $ps2.Width -gt 0) {
            $p.nominalWidthMm = [math]::Round([double]$ps2.Width * 25.4 / 100.0, 2)
          }
        }
      } catch { }
      $list += $p
    }
  } catch {
    Write-Result @{ ok = $false; mode = 'list-printers'; error = "枚举打印机失败: $($_.Exception.Message)" }
    exit 1
  }
  Write-Result @{ ok = $true; mode = 'list-printers'; printers = $list; defaultPrinter = $defaultName }
  exit 0
}

# ---------------------------------------------------------------------------
# 0.1 几何探测模式: 只回报驱动真实可打印宽度 (供网页端按真实纸面宽度渲染仿真)
# ---------------------------------------------------------------------------
if ($mode -eq 'geometry') {
  $gps = New-Object System.Drawing.Printing.PrinterSettings
  $gps.PrinterName = $printerName
  if (-not $gps.IsValid) {
    Write-Result @{ ok = $false; mode = 'geometry'; error = "打印机不可用或未安装: $printerName" }
    exit 1
  }
  $printable = 0.0; $nominal = 0.0; $gdpi = 203
  $paX = 0.0; $paY = 0.0
  try {
    $gpa = $gps.DefaultPageSettings.PrintableArea
    if ($null -ne $gpa -and $gpa.Width -gt 0) {
      $printable = [double]$gpa.Width * 25.4 / 100.0
      $paX = [double]$gpa.X * 25.4 / 100.0
      $paY = [double]$gpa.Y * 25.4 / 100.0
    }
  } catch { }
  try {
    $gp = $gps.DefaultPageSettings.PaperSize
    if ($null -ne $gp -and $gp.Width -gt 0) { $nominal = [double]$gp.Width * 25.4 / 100.0 }
  } catch { }
  try {
    $gr = $gps.DefaultPageSettings.PrinterResolution
    if ($gr.X -ge 50) { $gdpi = $gr.X }
  } catch { }
  $paperList = @()
  try {
    foreach ($pp in $gps.PaperSizes) {
      $paperList += @{ name = [string]$pp.PaperName; widthHundredths = [int]$pp.Width; heightHundredths = [int]$pp.Height }
    }
  } catch { }
  Write-Result @{
    ok           = $true
    mode         = 'geometry'
    printer      = $printerName
    printableWmm = [Math]::Round($printable, 2)
    nominalWmm   = [Math]::Round($nominal, 2)
    dpiX         = $gdpi
    paXmm        = [Math]::Round($paX, 2)
    paYmm        = [Math]::Round($paY, 2)
    paperSizes   = $paperList
  }
  exit 0
}

$style = $job.style

# ---------------------------------------------------------------------------
# 0.2 转图片打印模式 (Raster Image Print, 2026-09-30 新增)
# ---------------------------------------------------------------------------
# 网页端「转图片打印引擎」已把小票点阵化为 PNG（80mm 机 576px 宽 @203dpi、
# 纯黑 #000000 / 纯白 #FFFFFF、无抗锯齿、粗体 ≥24px）。桥端职责只有一条：
# **1 画布像素 = 1 打印头点，1:1 直出，缩放恒 100%，关闭一切自适应缩放。**
#
# 实现要点：
#   · PaperSize 按图像纵横比自算（图像高 + 底部走纸），避免整卷空走；
#   · OriginAtMargins=false + 零边距，Graphics.PageUnit=Pixel 时 DrawImage
#     目标尺寸 = 图像像素尺寸 → 驱动层无缩放；
#   · InterpolationMode=NearestNeighbor：点阵图绝不做插值平滑，黑点保持锐利。
# ---------------------------------------------------------------------------
if ($mode -eq 'image') {
  $b64 = [string](Get-Prop $job 'imageBase64' '')
  if ([string]::IsNullOrWhiteSpace($b64)) {
    Write-Result @{ ok = $false; mode = 'image'; error = 'imageBase64 为空' }
    exit 1
  }
  $bmp = $null
  try {
    $imgTmp = [System.IO.Path]::Combine($JobDir, 'raster.png')
    [System.IO.File]::WriteAllBytes($imgTmp, [Convert]::FromBase64String($b64))
    $bmp = New-Object System.Drawing.Bitmap($imgTmp)

    # -----------------------------------------------------------------
    # 位图健全性守卫（2026-10-01 卡纸事故加固）：
    #   严禁把垃圾位图（测试点/空白/异常尺寸）投进真实打印队列 ——
    #   页高几毫米的作业会让打印机「空走纸即落刀」，在切刀位卡纸。
    # -----------------------------------------------------------------
    if ($bmp.Width -lt 64 -or $bmp.Height -lt 16) {
      Write-Result @{ ok = $false; mode = 'image'; error = "位图尺寸异常 ($($bmp.Width)x$($bmp.Height))，疑似垃圾作业已拦截：宽须≥64px、高须≥16px" }
      exit 1
    }
    if ($bmp.Width -gt 1200 -or $bmp.Height -gt 8000) {
      Write-Result @{ ok = $false; mode = 'image'; error = "位图尺寸超限 ($($bmp.Width)x$($bmp.Height))：宽≤1200px、高≤8000px" }
      exit 1
    }

    $ips = New-Object System.Drawing.Printing.PrinterSettings
    $ips.PrinterName = $printerName
    if (-not $ips.IsValid) {
      Write-Result @{ ok = $false; mode = 'image'; error = "打印机不可用或未安装: $printerName" }
      exit 1
    }

    $iDpiX = 203; $iDpiY = 203
    try {
      $ires = $ips.DefaultPageSettings.PrinterResolution
      if ($ires.X -ge 50) { $iDpiX = $ires.X }
      if ($ires.Y -ge 50) { $iDpiY = $ires.Y }
    } catch { }

    # 纸张：宽 = 标称纸宽，高 = 图像物理高 + 底部走纸（默认 8mm，可由作业 feedMm 调）
    # 走纸过短会让切刀贴着打印头落刀 → 切刀位卡纸（2026-10-01 事故根因之一）
    $nominalWmm = 80.0
    try {
      $ipw = $ips.DefaultPageSettings.PaperSize
      if ($null -ne $ipw -and $ipw.Width -gt 0) { $nominalWmm = [double]$ipw.Width * 25.4 / 100.0 }
    } catch { }
    $imgHmm = ([double]$bmp.Height / [double]$iDpiY) * 25.4
    $feedHmm = [double](Get-Prop $job 'feedMm' 8.0)
    if ($feedHmm -lt 0) { $feedHmm = 0 }
    if ($feedHmm -gt 30) { $feedHmm = 30 }
    $pageHmmImg = $imgHmm + $feedHmm

    $pd = New-Object System.Drawing.Printing.PrintDocument
    $pd.PrinterSettings = $ips
    $pd.DocumentName = 'UrbanRadar Raster Image'
    $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController
    try {
      $imgPaper = New-Object System.Drawing.Printing.PaperSize('UrbanRadar Raster',
        [int][Math]::Round($nominalWmm * 100 / 25.4),
        [int][Math]::Round($pageHmmImg * 100 / 25.4))
      $pd.DefaultPageSettings.PaperSize = $imgPaper
    } catch { }
    # 100% 缩放铁律：绝不让驱动做「适应页面」缩放；页面设置对齐文字通道
    $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(
      [int][Math]::Round(2.0 * 100 / 25.4), [int][Math]::Round(2.0 * 100 / 25.4), 0, 0)
    $pd.OriginAtMargins = $true

    $script:imgPageCount = 0
    # 复用文字排版通道已验证的页面几何（2026-10-01 右侧裁切修复 v3）：
    # 校准票实测：自创页面设置（零边距/OriginAtMargins=false）下驱动光栅在
    # ~360-430 点处被裁且裁切面随画法漂移；文字通道满宽正常。
    # 故图片作业完全对齐文字通道：OriginAtMargins=true + 左右 2mm 边距 +
    # PageUnit=Pixel，目标宽 = 与文字相同的内容宽（printable - 边距 - 安全内缩）。
    # 图片按该宽等比出图（约 0.94×，属刻意安全区收窄，非驱动自适应缩放）。
    # 注意：$printableWmm 等在脚本后段才赋值，此处必须用 $ips 就地计算。
    $imgMarginLmm = 2.0; $imgMarginRmm = 2.0
    $imgPrintableMm = 71.95
    try {
      $ipa = $ips.DefaultPageSettings.PrintableArea
      if ($null -ne $ipa -and $ipa.Width -gt 0) {
        $cand = [double]$ipa.Width * 25.4 / 100.0
        if ($cand -gt 10) { $imgPrintableMm = [Math]::Min(71.95, $cand) }
      }
    } catch { }
    $imgContentMm = $imgPrintableMm - $imgMarginLmm - $imgMarginRmm - 0.4
    if ($imgContentMm -lt 30) { $imgContentMm = 30 }
    $imgDestW = [int][Math]::Round($imgContentMm / 25.4 * $iDpiX)
    $imgDestH = [int][Math]::Round([double]$imgDestW * [double]$bmp.Height / [double]$bmp.Width)
    $pd.add_PrintPage({
        param($sender, $e)
        $script:imgPageCount++
        $g = $e.Graphics
        $g.PageUnit = [System.Drawing.GraphicsUnit]::Pixel
        $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::NearestNeighbor
        $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::Half
        $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
        # 安全区等比直出：宽 = 文字通道内容宽，1:1 点密度不变
        [void]$g.DrawImage($bmp, 0, 0, [float]$imgDestW, [float]$imgDestH)
        $e.HasMorePages = $false
      })

    $imgW = $bmp.Width
    $imgH = $bmp.Height
    $pd.Print()
    $bmp.Dispose(); $bmp = $null

    Write-Result @{
      ok             = $true
      mode           = 'image'
      printer        = $printerName
      pages          = $script:imgPageCount
      imageWidthPx   = $imgW
      imageHeightPx  = $imgH
      dpiX           = $iDpiX
      pageHmm        = [Math]::Round($pageHmmImg, 1)
    }
    exit 0
  } catch {
    if ($null -ne $bmp) { try { $bmp.Dispose() } catch {} }
    Write-Result @{ ok = $false; mode = 'image'; error = "图片打印失败: $($_.Exception.Message)" }
    exit 1
  }
}

# ---------------------------------------------------------------------------
# 0.3 RAW 直发模式 (mode='image-raw', 2026-10-01)
# ---------------------------------------------------------------------------
# Why: the Windows GDI path on this POS driver rescales/clips the raster
# (observed ~1.4x zoom, both edges cut, clip plane drifting with drawing style).
# The correct channel for thermal image printing is ESC/POS raster (GS v 0)
# pushed straight to the port with WritePrinter(datatype=RAW) -- the driver is
# fully bypassed, 1 dot in the PNG = 1 dot on the print head, true 100% scale.
# ASCII only below (PowerShell 5.1 reads .ps1 as ANSI without BOM).
# ---------------------------------------------------------------------------
if ($mode -eq 'image-raw') {
  $b64 = [string](Get-Prop $job 'imageBase64' '')
  if ([string]::IsNullOrWhiteSpace($b64)) {
    Write-Result @{ ok = $false; mode = 'image-raw'; error = 'imageBase64 is empty' }
    exit 1
  }
  $feedLines = [int](Get-Prop $job 'feedLines' 6)
  if ($feedLines -lt 0) { $feedLines = 0 }
  if ($feedLines -gt 30) { $feedLines = 30 }
  try {
    $rawTmp = [System.IO.Path]::Combine($JobDir, 'raster_raw.png')
    [System.IO.File]::WriteAllBytes($rawTmp, [Convert]::FromBase64String($b64))

    $chk = New-Object System.Drawing.Bitmap($rawTmp)
    $cw = $chk.Width; $chh = $chk.Height
    $chk.Dispose()
    if ($cw -lt 64 -or $chh -lt 16 -or $cw -gt 1200 -or $chh -gt 8000) {
      Write-Result @{ ok = $false; mode = 'image-raw'; error = "bitmap size rejected: ${cw}x${chh}" }
      exit 1
    }

    $cs = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class RawPosHelper {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public struct DOC_INFO_1 { public string pDocName; public string pOutputFile; public string pDatatype; }

  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "OpenPrinterW")]
  public static extern bool OpenPrinter(string src, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError = true, CharSet = CharSet.Unicode, EntryPoint = "StartDocPrinterW")]
  public static extern int StartDocPrinter(IntPtr hPrinter, int level, ref DOC_INFO_1 di);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, byte[] pBytes, int dwCount, out int dwWritten);

  public static byte[] BuildRaster(string pngPath, int feedLines, int threshold) {
    using (Bitmap src = new Bitmap(pngPath)) {
      int w = src.Width, h = src.Height;
      int bpr = (w + 7) / 8;
      using (MemoryStream ms = new MemoryStream()) {
        ms.Write(new byte[] { 0x1B, 0x40 }, 0, 2);
        ms.Write(new byte[] { 0x1D, 0x76, 0x30, 0x00,
          (byte)(bpr & 0xFF), (byte)((bpr >> 8) & 0xFF),
          (byte)(h & 0xFF), (byte)((h >> 8) & 0xFF) }, 0, 8);
        BitmapData bd = src.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format24bppRgb);
        try {
          int stride = bd.Stride;
          byte[] buf = new byte[stride * h];
          Marshal.Copy(bd.Scan0, buf, 0, buf.Length);
          byte[] row = new byte[bpr];
          for (int y = 0; y < h; y++) {
            for (int i = 0; i < bpr; i++) row[i] = 0;
            int off = y * stride;
            for (int x = 0; x < w; x++) {
              int p = off + x * 3;
              int b = buf[p], g = buf[p + 1], r = buf[p + 2];
              int lum = (r * 299 + g * 587 + b * 114) / 1000;
              if (lum < threshold) row[x >> 3] |= (byte)(0x80 >> (x & 7));
            }
            ms.Write(row, 0, bpr);
          }
        } finally { src.UnlockBits(bd); }
        if (feedLines > 0) ms.Write(new byte[] { 0x1B, 0x64, (byte)feedLines }, 0, 3);
        ms.Write(new byte[] { 0x1D, 0x56, 0x42, 0x00 }, 0, 4);
        return ms.ToArray();
      }
    }
  }

  public static string SendRaw(string printer, byte[] data) {
    IntPtr h;
    if (!OpenPrinter(printer, out h, IntPtr.Zero)) return "OpenPrinter failed: " + Marshal.GetLastWin32Error();
    try {
      DOC_INFO_1 di = new DOC_INFO_1();
      di.pDocName = "UrbanRadar Raw Raster";
      di.pDatatype = "RAW";
      if (StartDocPrinter(h, 1, ref di) == 0) return "StartDocPrinter failed: " + Marshal.GetLastWin32Error();
      try {
        if (!StartPagePrinter(h)) return "StartPagePrinter failed: " + Marshal.GetLastWin32Error();
        try {
          int written;
          if (!WritePrinter(h, data, data.Length, out written)) return "WritePrinter failed: " + Marshal.GetLastWin32Error();
          return "OK:" + written;
        } finally { EndPagePrinter(h); }
      } finally { EndDocPrinter(h); }
    } finally { ClosePrinter(h); }
  }
}
'@

    Add-Type -TypeDefinition $cs -Language CSharp -ReferencedAssemblies 'System.Drawing' -ErrorAction Stop

    $bytes = [RawPosHelper]::BuildRaster($rawTmp, $feedLines, 128)
    $send = [RawPosHelper]::SendRaw($printerName, $bytes)

    if ($send -like 'OK:*') {
      $written = [int]($send.Substring(3))
      Write-Result @{
        ok            = $true
        mode          = 'image-raw'
        printer       = $printerName
        pages         = 1
        imageWidthPx  = $cw
        imageHeightPx = $chh
        bytesTotal    = $bytes.Length
        bytesWritten  = $written
        dpiX          = 203
        note          = 'ESC/POS GS v 0 raw raster, 1px = 1dot'
      }
      exit 0
    } else {
      Write-Result @{ ok = $false; mode = 'image-raw'; error = "RAW channel rejected: $send" }
      exit 1
    }
  } catch {
    Write-Result @{ ok = $false; mode = 'image-raw'; error = "RAW image print failed: $($_.Exception.Message)" }
    exit 1
  }
}

$fontKey = [string](Get-Prop $style 'fontFamily' 'light')
$fontSizePt = [double](Get-Prop $style 'fontSizePt' 9)
$marginL = [double](Get-Prop $style 'marginLeftMm' 3)
$marginR = [double](Get-Prop $style 'marginRightMm' 3)
$marginT = [double](Get-Prop $style 'marginTopMm' 4)
$marginB = [double](Get-Prop $style 'marginBottomMm' 3)
$paperWmm = [double](Get-Prop $style 'paperWidthMm' 80)
$lineSpacing = [string](Get-Prop $style 'lineSpacing' 'normal')
$headerScale = [double](Get-Prop $style 'headerScale' 1.5)
$feedLines = [int](Get-Prop $style 'feedLines' 3)

if ($fontSizePt -lt 6) { $fontSizePt = 6 }
if ($fontSizePt -gt 16) { $fontSizePt = 16 }
$factor = if ($lineSpacing -eq 'compact') { 1.25 } elseif ($lineSpacing -eq 'relaxed') { 1.6 } else { 1.4 }

$contentWmm = $paperWmm - $marginL - $marginR
if ($contentWmm -lt 20) { $contentWmm = 20 }
# 注意: 这里只是暂定值。真实可打印宽度在下方取得 PrinterSettings 后按驱动能力重算
# (80mm 标称卷纸实测仅 71.95mm 可打印, 直接用 80 会导致右端被物理裁切)

# ---------------------------------------------------------------------------
# 1. 字体解析 (含降级链 + 真粗体原则 + 按倍率缓存)
# ---------------------------------------------------------------------------
$installed = @{}
foreach ($f in [System.Drawing.FontFamily]::Families) { $installed[$f.Name] = $true }

$fontChains = @{
  'light'   = @('Microsoft YaHei Light', 'Microsoft YaHei UI Light', 'Microsoft YaHei')
  'regular' = @('Microsoft YaHei', 'Microsoft YaHei UI', 'SimHei')
  'simsun'  = @('SimSun', 'NSimSun', 'STSong')
}

function Resolve-Family {
  param([string]$Key)
  $chain = $fontChains[$Key]
  if (-not $chain) { $chain = $fontChains['regular'] }
  foreach ($n in $chain) { if ($installed.ContainsKey($n)) { return $n } }
  return 'Microsoft YaHei'
}

# 正文用用户选择的字族；加粗行一律切 regular 字族取真粗体 (Light 无粗体字重，合成粗体会发虚)
$bodyFamily = Resolve-Family $fontKey
$boldFamily = Resolve-Family 'regular'
if ($fontKey -eq 'simsun') { $boldFamily = Resolve-Family 'simsun' }

$script:fontCache = @{}
function Get-Font {
  param([bool]$Bold, [double]$Scale)
  if ($Scale -lt 0.6) { $Scale = 0.6 }
  if ($Scale -gt 4.0) { $Scale = 4.0 }
  $key = "$Bold|$Scale"
  if ($script:fontCache.ContainsKey($key)) { return $script:fontCache[$key] }
  $fam = if ($Bold) { $boldFamily } else { $bodyFamily }
  $st = if ($Bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  $f = New-Object System.Drawing.Font($fam, [float]($fontSizePt * $Scale), $st, [System.Drawing.GraphicsUnit]::Point)
  $script:fontCache[$key] = $f
  return $f
}

$fontNormal = Get-Font $false 1.0
$fontBold = Get-Font $true 1.0
$fontTitle = Get-Font $true $headerScale

$brush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::Black)
$whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)

$script:fmtCache = @{}
function Get-Fmt {
  param([string]$Align)
  if ($script:fmtCache.ContainsKey($Align)) { return $script:fmtCache[$Align] }
  $sf = New-Object System.Drawing.StringFormat
  if ($Align -eq 'center') { $sf.Alignment = [System.Drawing.StringAlignment]::Center }
  elseif ($Align -eq 'right') { $sf.Alignment = [System.Drawing.StringAlignment]::Far }
  else { $sf.Alignment = [System.Drawing.StringAlignment]::Near }
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Near
  $script:fmtCache[$Align] = $sf
  return $sf
}

function Get-Pen {
  param([string]$Kind, [double]$Width)
  $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::Black, [float]$Width)
  if ($Kind -eq 'dashed') { $pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash }
  elseif ($Kind -eq 'dotted') { $pen.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dot }
  return $pen
}

# 用与 DrawString 完全相同的 StringFormat 与可用宽度测量。
# 直接用 MeasureString(text, font, maxWidth) 会因 StringFormat 不同而在换行高度上产生偏差，
# 表现为「量一行、画两行」的挤压/重叠 —— 必须成对使用同一 StringFormat。
function Measure-Wrapped {
  param(
    [System.Drawing.Graphics]$G,
    [string]$Text,
    [System.Drawing.Font]$Font,
    [double]$MaxW,
    [System.Drawing.StringFormat]$Fmt
  )
  $w = [float]([Math]::Max(8, $MaxW))
  $area = New-Object System.Drawing.SizeF($w, [float]100000)
  return $G.MeasureString($Text, $Font, $area, $Fmt)
}

# ---------------------------------------------------------------------------

# ---------------------------------------------------------------------------
# 1.5 文本换行引擎 (CJK 避头尾 + 西文词边界)
#   GDI+ 自带换行是「逐字硬切」：中文会在行首出现「。，）」等禁则字符，
#   西文会从单词中间断开，长句末尾常留 1~2 个字 (寡行)。
#   这里自己按 token 填行，并施加中日韩避头尾规则。
# ---------------------------------------------------------------------------
$script:NO_LINE_START = '。，、；：！？）〕］｝》」』】〉·…—％%!,.;:?)]}℃′″'
$script:NO_LINE_END = '（〔［｛《「『【〈([{￥$'

function Split-TextLines {
  param(
    [System.Drawing.Graphics]$G,
    [string]$Text,
    [System.Drawing.Font]$Font,
    [double]$MaxW
  )

  $out = New-Object System.Collections.ArrayList
  if ([string]::IsNullOrEmpty($Text)) { [void]$out.Add(''); return $out.ToArray() }

  foreach ($para in ($Text -split "`n")) {
    if ($para.Length -eq 0) { [void]$out.Add(''); continue }

    # 分词：CJK/全角字符各成一个 token；西文按空格切词 (修复：整句西文曾聚成
    # 一个超宽 token，填行循环对首 token 不设防 → Split 判 1 行、DrawString 画 2 行，
    # 第二行叠进下一行 —— 法文套系全灭的根因)；连续西文单词内部不切断。
    $tokens = New-Object System.Collections.ArrayList
    $buf = ''
    $pendingSp = ''      # 词间空格，挂到下一个西文词的头部，保证 join 后与原文逐字一致
    foreach ($ch in $para.ToCharArray()) {
      $code = [int][char]$ch
      if ($ch -eq ' ') {
        if ($buf.Length -gt 0) { [void]$tokens.Add($buf); $buf = '' }
        $pendingSp += ' '
        continue
      }
      if ($code -ge 0x2E80) {
        if ($buf.Trim().Length -gt 0) { [void]$tokens.Add($buf) }
        $buf = ''
        if ($pendingSp.Length -gt 0) { [void]$tokens.Add($pendingSp); $pendingSp = '' }
        [void]$tokens.Add([string]$ch)
      }
      else {
        if ($buf.Length -eq 0 -and $pendingSp.Length -gt 0) { $buf = $pendingSp; $pendingSp = '' }
        $buf += $ch
      }
    }
    if ($buf.Trim().Length -gt 0) { [void]$tokens.Add($buf) }
    $pendingSp = ''
    if ($tokens.Count -eq 0) { [void]$out.Add(''); continue }

    $tokenW = @{}
    foreach ($tk in $tokens) { $tk = [string]$tk; if (-not $tokenW.ContainsKey($tk)) { $tokenW[$tk] = $G.MeasureString($tk, $Font).Width } }

    # ---- 贪心填行 (含避头尾) ----
    $lineList = New-Object System.Collections.ArrayList      # 每行 = token 数组
    $lineTokens = New-Object System.Collections.ArrayList
    $curW = [double]0
    foreach ($tk in $tokens) {
      $tk = [string]$tk
      $tw = [double]$tokenW[$tk]

      # ---- 超宽单词硬断行：空行上仍放不下的 token（长 URL/无空格长句）按字符累计切分 ----
      if ($lineTokens.Count -eq 0 -and $tw -gt $MaxW) {
        $acc = ''
        foreach ($ch2 in $tk.ToCharArray()) {
          $probe = $acc + $ch2
          if ($acc.Length -gt 0 -and ($G.MeasureString($probe, $Font).Width) -gt $MaxW) {
            $doneArr = New-Object System.Collections.ArrayList
            [void]$doneArr.Add($acc)
            [void]$lineList.Add($doneArr)
            $acc = [string]$ch2
          }
          else { $acc = $probe }
        }
        if ($acc.Length -gt 0) {
          $lineTokens = New-Object System.Collections.ArrayList
          [void]$lineTokens.Add($acc)
          $curW = [double]$G.MeasureString($acc, $Font).Width
        }
        continue
      }

      if ($lineTokens.Count -gt 0 -and ($curW + $tw) -gt $MaxW) {
        $firstCh = if ($tk.Length -gt 0) { $tk.Substring(0, 1) } else { '' }
        $lastTk = [string]$lineTokens[$lineTokens.Count - 1]
        $lastCh = if ($lastTk.Length -gt 0) { $lastTk.Substring(0, 1) } else { '' }

        $pullDown = $false
        if ($firstCh.Length -gt 0 -and $script:NO_LINE_START.IndexOf($firstCh) -ge 0 -and $lineTokens.Count -gt 1) {
          $pullDown = $true          # 下一 token 不能行首 → 行末 token 一起带下去
        }
        elseif ($lastCh.Length -gt 0 -and $script:NO_LINE_END.IndexOf($lastCh) -ge 0 -and $lineTokens.Count -gt 1) {
          $pullDown = $true          # 行末 token 不能行尾 → 推到下一行
        }

        if ($pullDown) {
          $moved = [string]$lineTokens[$lineTokens.Count - 1]
          $lineTokens.RemoveAt($lineTokens.Count - 1)
          [void]$lineList.Add($lineTokens)
          $lineTokens = New-Object System.Collections.ArrayList
          [void]$lineTokens.Add($moved)
          $curW = [double]$tokenW[$moved]
        }
        else {
          [void]$lineList.Add($lineTokens)
          $lineTokens = New-Object System.Collections.ArrayList
          $curW = [double]0
        }
      }
      [void]$lineTokens.Add($tk)
      $curW += $tw
    }
    if ($lineTokens.Count -gt 0) { [void]$lineList.Add($lineTokens) }

    # ---- 寡行治理：末行过短时从上一行末尾搬 token 过来 (最多 6 次) ----
    if ($lineList.Count -ge 2) {
      $guard = 0
      while ($guard -lt 6) {
        $guard++
        $lastArr = $lineList[$lineList.Count - 1]
        $prevArr = $lineList[$lineList.Count - 2]
        if ($prevArr.Count -le 3) { break }
        $lastW = [double]0
        foreach ($x in $lastArr) { $lastW += [double]$tokenW[[string]$x] }
        if ($lastW -ge ($MaxW * 0.32)) { break }
        $moved = $prevArr[$prevArr.Count - 1]
        $prevArr.RemoveAt($prevArr.Count - 1)
        $lastArr.Insert(0, $moved)
      }
    }

    foreach ($arr in $lineList) {
      [void]$out.Add((($arr | ForEach-Object { [string]$_ }) -join '').Trim())
    }
  }

  return $out.ToArray()
}

function Invoke-DrawLayout {
  param(
    [System.Drawing.Graphics]$G,
    [object[]]$Lines,
    [double]$WrapW,
    [bool]$MeasureOnly
  )

  $y = [double]0

  foreach ($ln in $Lines) {
    if ($null -eq $ln) { continue }

    if ($script:recordBoxes -and $script:boxKey) {
      [void]$script:lineBoxes.Add(@{ key = [string]$script:boxKey; y = $script:boxY0; h = ($y - $script:boxY0) })
    }
    $script:boxKey = Get-Prop $ln 'key' $null
    $script:boxY0 = $y
    $scale = [double](Get-Prop $ln 'size' 1.0)
    $bold = [bool](Get-Prop $ln 'b' $false)

    # ---- 纯留白 ----
    if ($null -ne $ln.gap -and $null -eq $ln.t -and $null -eq $ln.l -and $null -eq $ln.rule -and $null -eq $ln.qr) {
      $y += $fontNormal.GetHeight($G) * [double]$ln.gap
      continue
    }

    # ---- 绘制分割线 ----
    if ($null -ne $ln.rule) {
      $kind = [string]$ln.rule
      $w = [double](Get-Prop $ln 'w' 1.2)
      $h = $fontNormal.GetHeight($G) * 0.75 * [double](Get-Prop $ln 'lh' 1.0)
      if (-not $MeasureOnly) {
        $pen = Get-Pen $kind $w
        if ($kind -eq 'double') {
          [void]$G.DrawLine($pen, 0, [float]($y + $h * 0.30), [float]$WrapW, [float]($y + $h * 0.30))
          [void]$G.DrawLine($pen, 0, [float]($y + $h * 0.62), [float]$WrapW, [float]($y + $h * 0.62))
        }
        else {
          [void]$G.DrawLine($pen, 0, [float]($y + $h * 0.45), [float]$WrapW, [float]($y + $h * 0.45))
        }
        $pen.Dispose()
      }
      $y += $h
      continue
    }

    # ---- 二维码模块矩阵（带 l/r 时走下方「左文右码」组合行）----
    if ($null -ne $ln.qr -and $null -eq $ln.l -and $null -eq $ln.r) {
      $matrix = @($ln.qr)
      $n = $matrix.Count
      if ($n -gt 0) {
        $module = [double](Get-Prop $ln 'qrScale' 4)
        $quiet = 4 * $module
        $side = $n * $module
        $total = $side + $quiet * 2
        $qx = [Math]::Max(0, ($WrapW - $total) / 2) + $quiet
        if (-not $MeasureOnly) {
          for ($r = 0; $r -lt $n; $r++) {
            $row = @($matrix[$r])
            for ($c = 0; $c -lt $row.Count; $c++) {
              if ([int]$row[$c] -ne 0) {
                [void]$G.FillRectangle($brush, [float]($qx + $c * $module), [float]($y + $quiet + $r * $module), [float]$module, [float]$module)
              }
            }
          }
        }
        $y += $total + 4
      }
      continue
    }

    $font = Get-Font $bold $scale
    $lhMul = [double](Get-Prop $ln 'lh' 1.0)        # 该元素独立行距倍率 (所见即所得调校)
    $baseLineH = $font.GetHeight($G) * $factor * $lhMul

    # ---- 反白强调块 (保留能力，正常模板已改用描边区块) ----
    if ([bool](Get-Prop $ln 'invert' $false)) {
      $txt = [string](Get-Prop $ln 't' '')
      $padX = 10.0; $padY = 4.0
      $fmt = Get-Fmt 'center'
      $vis = Split-TextLines -G $G -Text $txt -Font $font -MaxW ($WrapW - $padX * 2)
      $maxW = 0.0
      foreach ($v in $vis) { $w = $G.MeasureString($v, $font).Width; if ($w -gt $maxW) { $maxW = $w } }
      $boxW = [Math]::Min($WrapW, $maxW + $padX * 2)
      $boxH = $baseLineH * $vis.Count + $padY * 2
      $bx = ($WrapW - $boxW) / 2
      if (-not $MeasureOnly) {
        [void]$G.FillRectangle($brush, [float]$bx, [float]$y, [float]$boxW, [float]$boxH)
        $ty = $y + $padY
        foreach ($v in $vis) {
          $vw = $G.MeasureString($v, $font).Width
          $rect = New-Object System.Drawing.RectangleF([float]($bx + ($boxW - $vw) / 2), [float]$ty, [float]($vw + 2), [float]($baseLineH + 2))
          [void]$G.DrawString($v, $font, $whiteBrush, $rect, $fmt)
          $ty += $baseLineH
        }
      }
      $y += $boxH + 3
      continue
    }

    # ---- 描边区块 (白底 + 黑框 + 黑字，对应屏幕的浅灰/淡彩圆角胶囊) ----
    if ([bool](Get-Prop $ln 'box' $false)) {
      $txt = [string](Get-Prop $ln 't' '')
      $align = [string](Get-Prop $ln 'a' 'center')
      $padX = [double](Get-Prop $ln 'boxPadX' 8)
      $padY = [double](Get-Prop $ln 'boxPadY' 5)
      $radius = [double](Get-Prop $ln 'radius' 0)
      $dashed = [bool](Get-Prop $ln 'dash' $false)
      $boxFit = [bool](Get-Prop $ln 'boxFit' $false)
      $fmt = Get-Fmt $align

      # 盒内上下小字（样张保真 2026-09-30：主文案上方/下方的辅助行，恒用 1.0 倍字号）
      $topTxt = Get-Prop $ln 'boxTop' $null
      $botTxt = Get-Prop $ln 'boxBottom' $null
      $fontSmall = Get-Font $false 1.0
      $smallH = $fontSmall.GetHeight($G) * $factor

      # 支持 \n 显式分行 (WiFi 卡这类「标题行 + 明细行」结构)
      $vis = Split-TextLines -G $G -Text $txt -Font $font -MaxW ($WrapW - $padX * 2)
      $maxW = 0.0
      foreach ($v in $vis) { $w = $G.MeasureString($v, $font).Width; if ($w -gt $maxW) { $maxW = $w } }
      foreach ($sw in (@($topTxt, $botTxt) | Where-Object { $null -ne $_ })) {
        foreach ($v in (Split-TextLines -G $G -Text ([string]$sw) -Font $fontSmall -MaxW ($WrapW - $padX * 2))) {
          $w2 = $G.MeasureString($v, $fontSmall).Width; if ($w2 -gt $maxW) { $maxW = $w2 }
        }
      }
      $topH = 0.0; $botH = 0.0
      if ($topTxt) { $topH = $smallH * (Split-TextLines -G $G -Text ([string]$topTxt) -Font $fontSmall -MaxW ($WrapW - $padX * 2)).Count + 2 }
      if ($botTxt) { $botH = $smallH * (Split-TextLines -G $G -Text ([string]$botTxt) -Font $fontSmall -MaxW ($WrapW - $padX * 2)).Count + 2 }
      $boxW = if ($boxFit) { [Math]::Min($WrapW, $maxW + $padX * 2) } else { $WrapW }
      $boxH = $baseLineH * $vis.Count + $padY * 2 + $topH + $botH
      $bx = ($WrapW - $boxW) / 2

      if (-not $MeasureOnly) {
        $pen = Get-Pen ($(if ($dashed) { 'dashed' } else { 'solid' })) 1.4
        $rect = New-Object System.Drawing.RectangleF([float]($bx + 0.7), [float]($y + 0.7), [float]([Math]::Max(2, $boxW - 1.4)), [float]([Math]::Max(2, $boxH - 1.4)))
        if ($radius -gt 0.5) {
          $d = [float][Math]::Min($radius * 2, [Math]::Min($rect.Width, $rect.Height))
          $path = New-Object System.Drawing.Drawing2D.GraphicsPath
          $path.AddArc([float]$rect.X, [float]$rect.Y, $d, $d, 180, 90)
          $path.AddArc([float]($rect.Right - $d), [float]$rect.Y, $d, $d, 270, 90)
          $path.AddArc([float]($rect.Right - $d), [float]($rect.Bottom - $d), $d, $d, 0, 90)
          $path.AddArc([float]$rect.X, [float]($rect.Bottom - $d), $d, $d, 90, 90)
          $path.CloseFigure()
          [void]$G.DrawPath($pen, $path)
          $path.Dispose()
        }
        else {
          [void]$G.DrawRectangle($pen, [float]$rect.X, [float]$rect.Y, [float]$rect.Width, [float]$rect.Height)
          if ([bool](Get-Prop $ln 'doubleBox' $false)) {
            $pen2 = Get-Pen 'solid' 1.0
            [void]$G.DrawRectangle($pen2, [float]($rect.X + 3), [float]($rect.Y + 3), [float]([Math]::Max(2, $rect.Width - 6)), [float]([Math]::Max(2, $rect.Height - 6)))
            $pen2.Dispose()
          }
        }
        $pen.Dispose()

        $ty = $y + $padY
        if ($topTxt) {
          foreach ($v in (Split-TextLines -G $G -Text ([string]$topTxt) -Font $fontSmall -MaxW ($WrapW - $padX * 2))) {
            $vw = $G.MeasureString($v, $fontSmall).Width
            $rectS = New-Object System.Drawing.RectangleF([float]($bx + ($boxW - $vw) / 2), [float]$ty, [float]($vw + 2), [float]($smallH + 2))
            [void]$G.DrawString($v, $fontSmall, $brush, $rectS, $fmt)
            $ty += $smallH
          }
          $ty += 2
        }
        foreach ($v in $vis) {
          $rectT = New-Object System.Drawing.RectangleF([float]($bx + $padX), [float]$ty, [float]($boxW - $padX * 2), [float]($baseLineH + 2))
          [void]$G.DrawString($v, $font, $brush, $rectT, $fmt)
          $ty += $baseLineH
        }
        if ($botTxt) {
          $ty += 2
          foreach ($v in (Split-TextLines -G $G -Text ([string]$botTxt) -Font $fontSmall -MaxW ($WrapW - $padX * 2))) {
            $vw = $G.MeasureString($v, $fontSmall).Width
            $rectS = New-Object System.Drawing.RectangleF([float]($bx + ($boxW - $vw) / 2), [float]$ty, [float]($vw + 2), [float]($smallH + 2))
            [void]$G.DrawString($v, $fontSmall, $brush, $rectS, $fmt)
            $ty += $smallH
          }
        }
      }
      $y += $boxH + 4
      continue
    }

    $l = Get-Prop $ln 'l' $null
    $r = Get-Prop $ln 'r' $null
    $t = Get-Prop $ln 't' $null

    if ($null -ne $l -or $null -ne $r) {
      # ---- 左文右码组合行（样张保真 2026-09-30）：{ l, qr } → 左侧多行文本 + 右侧二维码 ----
      $qrMatrix = Get-Prop $ln 'qr' $null
      if ($null -ne $qrMatrix) {
        $qrMod = [double](Get-Prop $ln 'qrScale' 4)
        $qrN = @($qrMatrix).Count
        $qrQuiet = 4 * $qrMod
        $qrSide = $qrN * $qrMod + $qrQuiet * 2
        $fontQ = Get-Font ([bool](Get-Prop $ln 'b' $false)) ([double](Get-Prop $ln 'size' 1.0))
        $qBaseH = $fontQ.GetHeight($G) * $factor
        $textW = [Math]::Max(40, $WrapW - $qrSide - 6)
        $visQ = Split-TextLines -G $G -Text ([string]$l) -Font $fontQ -MaxW $textW
        if (-not $MeasureOnly) {
          $qx = $WrapW - $qrSide
          $tyQ = $y
          foreach ($v in $visQ) {
            $rectL = New-Object System.Drawing.RectangleF(0, [float]$tyQ, [float]$textW, [float]($qBaseH + 2))
            [void]$G.DrawString($v, $fontQ, $brush, $rectL, (Get-Fmt 'left'))
            $tyQ += $qBaseH
          }
          $m = @($qrMatrix)
          for ($ri = 0; $ri -lt $m.Count; $ri++) {
            $row = @($m[$ri])
            for ($ci = 0; $ci -lt $row.Count; $ci++) {
              if ([int]$row[$ci] -ne 0) {
                [void]$G.FillRectangle($brush, [float]($qx + $qrQuiet + $ci * $qrMod), [float]($y + $qrQuiet + $ri * $qrMod), [float]$qrMod, [float]$qrMod)
              }
            }
          }
        }
        $textH = $qBaseH * $visQ.Count
        $y += [Math]::Max($textH, $qrSide) + 4
        continue
      }

      # ---- 两栏行：左标签 + 右值 (精确右对齐，不用空格补位) ----
      $ls = if ($null -ne $l) { [string]$l } else { '' }
      $rs = if ($null -ne $r) { [string]$r } else { '' }
      $useDots = [bool](Get-Prop $ln 'dots' $false)
      $sizeL = $G.MeasureString($ls, $font)
      $sizeR = $G.MeasureString($rs, $font)
      $fmtL = Get-Fmt 'left'
      $fmtR = Get-Fmt 'right'

      # 样张保真（2026-09-30）：两栏放不下先微缩字号（下限 0.75×）保持单行，
      # 仍放不下才走窄纸「标签若干行 + 数值右对齐」堆叠
      $rowFont = $font
      $rowBaseH = $baseLineH
      if (($sizeL.Width + $sizeR.Width + 6) -gt $WrapW) {
        $tryS = $scale
        while (($sizeL.Width + $sizeR.Width + 6) -gt $WrapW -and $tryS -gt ($scale * 0.75)) {
          $tryS = $tryS - 0.04
          $rowFont = Get-Font $bold $tryS
          $sizeL = $G.MeasureString($ls, $rowFont)
          $sizeR = $G.MeasureString($rs, $rowFont)
        }
        $rowBaseH = $rowFont.GetHeight($G) * $factor * $lhMul
      }

      if (($sizeL.Width + $sizeR.Width + 6) -le $WrapW) {
        if (-not $MeasureOnly) {
          $rectL = New-Object System.Drawing.RectangleF(0, [float]$y, [float]($sizeL.Width + 2), [float]($rowBaseH + 2))
          [void]$G.DrawString($ls, $rowFont, $brush, $rectL, $fmtL)
          $rx = [float]([Math]::Max(0, $WrapW - $sizeR.Width - 1))
          $rectR = New-Object System.Drawing.RectangleF($rx, [float]$y, [float]($sizeR.Width + 2), [float]($rowBaseH + 2))
          [void]$G.DrawString($rs, $rowFont, $brush, $rectR, $fmtL)
          if ($useDots) {
            $dx1 = [float]($sizeL.Width + 5)
            $dx2 = [float]($rx - 5)
            if ($dx2 -gt $dx1 + 4) {
              $pen = Get-Pen 'dotted' 1.0
              [void]$G.DrawLine($pen, $dx1, [float]($y + $rowBaseH * 0.62), $dx2, [float]($y + $rowBaseH * 0.62))
              $pen.Dispose()
            }
          }
        }
        $y += $rowBaseH
      }
      else {
        # 窄纸放不下 → 标签若干行 + 数值右对齐若干行 (同样走避头尾换行)
        $visL = Split-TextLines -G $G -Text $ls -Font $font -MaxW $WrapW
        foreach ($v in $visL) {
          if (-not $MeasureOnly) {
            $w = $G.MeasureString($v, $font).Width
            $rectL = New-Object System.Drawing.RectangleF(0, [float]$y, [float]($w + 2), [float]($baseLineH + 2))
            [void]$G.DrawString($v, $font, $brush, $rectL, $fmtL)
          }
          $y += $baseLineH
        }
        $visR = Split-TextLines -G $G -Text $rs -Font $font -MaxW $WrapW
        foreach ($v in $visR) {
          if (-not $MeasureOnly) {
            $rectR = New-Object System.Drawing.RectangleF(0, [float]$y, [float]$WrapW, [float]($baseLineH + 2))
            [void]$G.DrawString($v, $font, $brush, $rectR, $fmtR)
          }
          $y += $baseLineH
        }
      }
      continue
    }

    if ($null -ne $t) {
      # ---- 单栏行：文本 + 对齐 (left/center/right)，逐行绘制以支持独立行距 ----
      $ts = [string]$t
      if ($ts.Length -eq 0) { continue }
      $align = [string](Get-Prop $ln 'a' 'left')
      $fmt = Get-Fmt $align

      # fit: 宁可微缩字号也不折行 (票头标题/单号/桌号等强调元素用)。
      # 判定直接问换行引擎 —— 保证「判定为单行」与「实际单行」严格一致
      if ([bool](Get-Prop $ln 'fit' $false)) {
        $floor = $scale * 0.62
        $try = $scale
        while ($try -ge $floor) {
          $f2 = Get-Font $bold $try
          $probe = Split-TextLines -G $G -Text $ts -Font $f2 -MaxW $WrapW
          if ($probe.Count -le 1) {
            $font = $f2
            $baseLineH = $font.GetHeight($G) * $factor * $lhMul
            break
          }
          $try = $try - 0.02
        }
      }

      $vis = Split-TextLines -G $G -Text $ts -Font $font -MaxW $WrapW
      foreach ($v in $vis) {
        if (-not $MeasureOnly) {
          $rect = New-Object System.Drawing.RectangleF(0, [float]$y, [float]$WrapW, [float]($baseLineH + 2))
          [void]$G.DrawString($v, $font, $brush, $rect, $fmt)
        }
        $y += $baseLineH
      }
    }
  }

  if ($script:recordBoxes -and $script:boxKey) {
    [void]$script:lineBoxes.Add(@{ key = [string]$script:boxKey; y = $script:boxY0; h = ($y - $script:boxY0) })
    $script:boxKey = $null
  }
  return $y
}

function Invoke-DrawTitle {
  param([System.Drawing.Graphics]$G, [double]$WrapW, [string]$Text, [bool]$MeasureOnly)
  if ([string]::IsNullOrWhiteSpace($Text)) { return [double]0 }
  $fmt = Get-Fmt 'center'
  $vis = Split-TextLines -G $G -Text $Text -Font $fontTitle -MaxW $WrapW
  $lineH = $fontTitle.GetHeight($G) * $factor
  $ty = [double]0
  if (-not $MeasureOnly) {
    foreach ($v in $vis) {
      $rect = New-Object System.Drawing.RectangleF(0, [float]$ty, [float]$WrapW, [float]($lineH + 2))
      [void]$G.DrawString($v, $fontTitle, $brush, $rect, $fmt)
      $ty += $lineH
    }
  }
  return $lineH * $vis.Count * 1.15
}

# ---------------------------------------------------------------------------
# 3. 组装绘制内容
# ---------------------------------------------------------------------------
$lines = @()
if ($null -ne $job.lines) { $lines = @($job.lines) }

# title 仅在 text 模式下作为票头 (layout 模式的 lines 已自带票头，避免纸面重复)
$titleText = ''
if ($mode -eq 'text') {
  $titleText = [string](Get-Prop $job 'title' '')
  $raw = [string](Get-Prop $job 'text' '')
  $lines = @()
  foreach ($ln in ($raw -split "`r?`n")) {
    if ($ln.Length -eq 0) { $lines += @{ t = ' ' } }
    else { $lines += @{ t = $ln } }
  }
}

# ---------------------------------------------------------------------------
# 4. 打印机与分辨率
# ---------------------------------------------------------------------------
$ps = New-Object System.Drawing.Printing.PrinterSettings
$ps.PrinterName = $printerName
if (-not $ps.IsValid) {
  Write-Result @{ ok = $false; mode = $mode; error = "打印机不可用或未安装: $printerName" }
  exit 1
}

$dpiX = 203; $dpiY = 203
try {
  $res = $ps.DefaultPageSettings.PrinterResolution
  if ($res.X -ge 50) { $dpiX = $res.X }
  if ($res.Y -ge 50) { $dpiY = $res.Y }
} catch { }

# ---------------------------------------------------------------------------
# 4.1 真实可打印宽度 (关键)
#   热敏机标称纸宽 ≠ 可打印宽度: 80mm 卷纸实测 PrintableArea 仅 71.95mm。
#   若按标称宽度排版, 右端会被物理裁切 (实物小票丢失 1~2 个汉字)。
#   预览与打印共用此处算出的同一几何, 保证「预览 = 纸面」。
# ---------------------------------------------------------------------------
$headWmm = $paperWmm
$printableWmm = $paperWmm
try {
  $pa = $ps.DefaultPageSettings.PrintableArea
  if ($null -ne $pa -and $pa.Width -gt 0) {
    $cand = [double]$pa.Width * 25.4 / 100.0
    if ($cand -gt 10) { $printableWmm = [Math]::Min([double]$paperWmm, $cand) }
  }
} catch { }

# 0.4mm 安全内缩: 吸收驱动取整与热敏头机械偏差
$SAFETY_MM = 0.4
# 非打印区可调：允许作业用 style.printableWidthMm 覆盖 (只可收窄，不可超过驱动物理上限)
$ovPrint = Get-Prop $style 'printableWidthMm' $null
if ($null -ne $ovPrint) {
  $ovv = [double]$ovPrint
  if ($ovv -gt 10) { $printableWmm = [Math]::Min([double]$printableWmm, $ovv) }
  $headWmm = [Math]::Min([double]$paperWmm, $printableWmm)
}


$contentWmm = $printableWmm - $marginL - $marginR - $SAFETY_MM
if ($contentWmm -lt 20) { $contentWmm = 20 }
$headWmm = [Math]::Min([double]$paperWmm, $printableWmm)

$contentWpx = [int][Math]::Round($contentWmm / 25.4 * $dpiX)
if ($contentWpx -lt 64) { $contentWpx = 64 }

function New-ProbeGraphics {
  $probe = New-Object System.Drawing.Bitmap($contentWpx, 16)
  $probe.SetResolution([float]$dpiX, [float]$dpiY)
  $pg = [System.Drawing.Graphics]::FromImage($probe)
  $pg.PageUnit = [System.Drawing.GraphicsUnit]::Pixel
  $pg.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $pg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
  return @{ bmp = $probe; g = $pg }
}

# ---------------------------------------------------------------------------
# 5. 统一文档构建 (预览与打印共用同一页面设置、同一绘制函数、同一 GDI 路径)
# ---------------------------------------------------------------------------
function New-ReceiptDocument {
  param([bool]$ForPaper)

  $pd = New-Object System.Drawing.Printing.PrintDocument
  $pd.PrinterSettings = $ps
  if ($ForPaper) {
    $pd.DocumentName = 'UrbanRadar Receipt'
    $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController
  }
  else {
    $pd.DocumentName = 'UrbanRadar Receipt Preview'
    # PreviewPrintController 走与真实打印完全相同的 GDI 路径 (同一驱动 DPI / 边距原点 / 可打印区),
    # 只是把页面渲染到内存位图而不投递到打印队列 —— 从机制上保证「预览 = 纸面」
    $pd.PrintController = New-Object System.Drawing.Printing.PreviewPrintController
  }

  # 先按打印分辨率量出内容高度，据此裁出「刚好一张」的自定义纸高，避免整卷空走
  $p = New-ProbeGraphics
  $pg = $p.g
  $hTitle = Invoke-DrawTitle -G $pg -WrapW $contentWpx -Text $titleText -MeasureOnly $true
  $hBody = Invoke-DrawLayout -G $pg -Lines $lines -WrapW $contentWpx -MeasureOnly $true
  $pg.Dispose(); $p.bmp.Dispose()

  $feedPx = $feedLines * ($fontSizePt * $factor * $dpiY / 72)
  $contentHmm = ($hTitle + $hBody + $feedPx) / $dpiY * 25.4
  $script:pageHmm = $marginT + $contentHmm + $marginB

  try {
    $paper = New-Object System.Drawing.Printing.PaperSize('UrbanRadar Receipt',
      [int][Math]::Round($paperWmm * 100 / 25.4),
      [int][Math]::Round($script:pageHmm * 100 / 25.4))
    $pd.DefaultPageSettings.PaperSize = $paper
  }
  catch {
    # 驱动拒绝自定义纸高时退回驱动预设，仅保证边距正确
  }

  $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(
    [int][Math]::Round($marginL * 100 / 25.4),
    [int][Math]::Round($marginR * 100 / 25.4),
    [int][Math]::Round($marginT * 100 / 25.4),
    [int][Math]::Round($marginB * 100 / 25.4))
  $pd.OriginAtMargins = $true

  $script:printPageCount = 0
  $script:pageGeo = @{}
  $script:lineBoxes = New-Object System.Collections.ArrayList
  $script:recordBoxes = $true
  $script:boxKey = $null
  $script:boxY0 = 0
  $pd.add_PrintPage({
      param($sender, $e)
      $script:printPageCount++
      if ($script:printPageCount -eq 1) {
        $clip = $e.Graphics.VisibleClipBounds
        $script:pageGeo = @{
          dpiY       = $e.Graphics.DpiY
          pageBounds = ('{0}x{1}' -f $e.PageBounds.Width, $e.PageBounds.Height)
          marginBox  = ('{0},{1} {2}x{3}' -f $e.MarginBounds.X, $e.MarginBounds.Y, $e.MarginBounds.Width, $e.MarginBounds.Height)
          clipBox    = ('{0},{1} {2}x{3}' -f [Math]::Round($clip.X, 1), [Math]::Round($clip.Y, 1), [Math]::Round($clip.Width, 1), [Math]::Round($clip.Height, 1))
          wrapWpx    = $contentWpx
        }
      }
      $e.Graphics.PageUnit = [System.Drawing.GraphicsUnit]::Pixel
      $e.Graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
      $e.Graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
      if ($hTitle -gt 0) {
        [void](Invoke-DrawTitle -G $e.Graphics -WrapW $contentWpx -Text $titleText -MeasureOnly $false)
        $e.Graphics.TranslateTransform(0, [float]$hTitle)
      }
      [void](Invoke-DrawLayout -G $e.Graphics -Lines $lines -WrapW $contentWpx -MeasureOnly $false)
      $e.HasMorePages = $false
    })

  return $pd
}

function Get-LineBoxPct {
  $out = @()
  try {
    $pagePx = $script:pageHmm / 25.4 * $dpiY
    $topPx = $marginT / 25.4 * $dpiY
    if ($pagePx -gt 0) {
      foreach ($b in $script:lineBoxes) {
        $out += @{ key = $b.key; topPct = [Math]::Round((($topPx + [double]$b.y) / $pagePx) * 100, 3); heightPct = [Math]::Round(([double]$b.h / $pagePx) * 100, 3) }
      }
    }
  } catch { }
  return $out
}

function Get-GeoResult {
  $g = $script:pageGeo
  return @{
    printDpiY    = $g.dpiY
    pageBounds   = $g.pageBounds
    marginBox    = $g.marginBox
    clipBox      = $g.clipBox
    wrapWpx      = $g.wrapWpx
    headWmm      = [Math]::Round($headWmm, 2)
    printableWmm = [Math]::Round($printableWmm, 2)
    contentWmm   = [Math]::Round($contentWmm, 2)
    pageHmm      = [Math]::Round($script:pageHmm, 1)
  }
}

# ---------------------------------------------------------------------------
# 6. 预览模式：走打印路径渲染 (不消耗纸张)
# ---------------------------------------------------------------------------
function Invoke-Preview {
  $pd = New-ReceiptDocument -ForPaper $false
  $pd.Print()

  $infos = $pd.PrintController.GetPreviewPageInfo()
  if ($null -eq $infos -or $infos.Count -eq 0) { throw '打印路径预览未产出任何页面' }

  $img = $infos[0].Image
  $pngPath = [System.IO.Path]::Combine($JobDir, 'preview.png')
  $img.Save($pngPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $w = $img.Width; $h = $img.Height
  $img.Dispose()

  $res = @{
    ok       = $true
    mode     = 'preview'
    pngPath  = $pngPath
    lines    = $lines.Count
    widthPx  = $w
    heightPx = $h
  }
  $geo = Get-GeoResult
  $res["lineBoxes"] = Get-LineBoxPct
  foreach ($k in $geo.Keys) { $res[$k] = $geo[$k] }
  return $res
}

# ---------------------------------------------------------------------------
# 7. 打印模式：GDI PrintDocument 直出 Windows 打印队列
# ---------------------------------------------------------------------------
function Invoke-Print {
  $pd = New-ReceiptDocument -ForPaper $true
  $pd.Print()

  $res = @{
    ok      = $true
    mode    = 'print'
    printer = $printerName
    pages   = $script:printPageCount
    lines   = $lines.Count
  }
  $geo = Get-GeoResult
  $res["lineBoxes"] = Get-LineBoxPct
  foreach ($k in $geo.Keys) { $res[$k] = $geo[$k] }
  return $res
}

# ---------------------------------------------------------------------------
# 8. 执行
# ---------------------------------------------------------------------------
try {
  if ($mode -eq 'preview') {
    $res = Invoke-Preview
  } else {
    $res = Invoke-Print
  }
  Write-Result $res
}
catch {
  Write-Result @{ ok = $false; mode = $mode; error = "$($_.Exception.Message)" }
  exit 1
}
