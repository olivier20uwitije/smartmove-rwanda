# Generates the SmartMove Rwanda PWA icon set from the brand mark.
# Requires Windows PowerShell / System.Drawing. Run: powershell -File scripts/generate-pwa-icons.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\public'))
if (-not (Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $d = $r * 2
  if ($d -gt [Math]::Min($w, $h)) { $d = [Math]::Min($w, $h) }
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function New-SmartMoveIcon([int]$size, [string]$file, [double]$logoScale) {
  $bmp = New-Object System.Drawing.Bitmap $size, $size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  # Brand navy background (full bleed so OS masks work cleanly)
  $navy = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 23, 35, 55))
  $g.FillRectangle($navy, 0, 0, $size, $size)

  $logo = $size * $logoScale
  $ox = ($size - $logo) / 2
  $oy = ($size - $logo) / 2
  $s = $logo / 64.0

  # Bus body
  $sky = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 14, 165, 233))
  $body = New-RoundedPath ($ox + 12 * $s) ($oy + 20 * $s) (40 * $s) (26 * $s) (5 * $s)
  $g.FillPath($sky, $body)

  # Windows
  $light = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 223, 242, 255))
  $g.FillRectangle($light, $ox + 17 * $s, $oy + 25 * $s, 30 * $s, 9 * $s)

  # Wheels
  $dark = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 7, 21, 40))
  $g.FillEllipse($dark, $ox + 18 * $s, $oy + 38 * $s, 8 * $s, 8 * $s)
  $g.FillEllipse($dark, $ox + 38 * $s, $oy + 38 * $s, 8 * $s, 8 * $s)

  # Orange accent (branches of the mark)
  $orange = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 249, 115, 22))
  $points = [System.Drawing.PointF[]]@(
    [System.Drawing.PointF]::new($ox + 38 * $s, $oy + 12 * $s),
    [System.Drawing.PointF]::new($ox + 50 * $s, $oy + 12 * $s),
    [System.Drawing.PointF]::new($ox + 46 * $s, $oy + 17 * $s),
    [System.Drawing.PointF]::new($ox + 38 * $s, $oy + 17 * $s)
  )
  $g.FillPolygon($orange, $points)

  $body.Dispose(); $sky.Dispose(); $light.Dispose(); $dark.Dispose(); $orange.Dispose(); $navy.Dispose()
  $g.Dispose()

  $target = Join-Path $outDir $file
  $bmp.Save($target, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output ("wrote {0} ({1}x{1})" -f $file, $size)
}

$anySizes = @(72, 96, 128, 144, 152, 192, 384, 512)
foreach ($size in $anySizes) {
  New-SmartMoveIcon -size $size -file ("pwa-{0}x{0}.png" -f $size) -logoScale 0.86
}

# Maskable icons: keep the mark inside the safe zone (~80% diameter)
New-SmartMoveIcon -size 192 -file 'maskable-192x192.png' -logoScale 0.60
New-SmartMoveIcon -size 512 -file 'maskable-512x512.png' -logoScale 0.60

# Favicons + iOS touch icon
New-SmartMoveIcon -size 16 -file 'favicon-16x16.png' -logoScale 0.90
New-SmartMoveIcon -size 32 -file 'favicon-32x32.png' -logoScale 0.90
New-SmartMoveIcon -size 180 -file 'apple-touch-icon.png' -logoScale 0.86

Write-Output 'SmartMove PWA icons generated.'
