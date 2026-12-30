# Makes app.ico from Logo.cs (the same drawing the window uses). Run it again only when the logo changes:
#   powershell -ExecutionPolicy Bypass -File windows\FamilyMdmSetup\make-icon.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
Add-Type -AssemblyName System.Drawing
Add-Type -Path (Join-Path $here 'Logo.cs') -ReferencedAssemblies System.Drawing
$pngs = foreach ($size in 16, 20, 24, 32, 40, 48, 64, 256) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    # Small icons get a larger shield, or the padlock turns into a dot.
    $share = if ($size -le 24) { 0.88 } elseif ($size -le 48) { 0.80 } else { 0.70 }
    [FamilyMdmSetup.Logo]::Tile($g, (New-Object System.Drawing.RectangleF 0, 0, $size, $size), $share)
    $ms = New-Object System.IO.MemoryStream
    $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    [pscustomobject]@{ Size = $size; Bytes = $ms.ToArray() }
}
$out = New-Object System.IO.MemoryStream
$w = New-Object System.IO.BinaryWriter $out
$w.Write([uint16]0); $w.Write([uint16]1); $w.Write([uint16]$pngs.Count)
$at = 6 + 16 * $pngs.Count
foreach ($p in $pngs) {
    $dim = [byte]($p.Size % 256) # 256 is written as 0
    $w.Write($dim); $w.Write($dim); $w.Write([byte]0); $w.Write([byte]0); $w.Write([uint16]1); $w.Write([uint16]32)
    $w.Write([uint32]$p.Bytes.Length); $w.Write([uint32]$at)
    $at += $p.Bytes.Length
}
foreach ($p in $pngs) { $w.Write([byte[]]$p.Bytes) }
[System.IO.File]::WriteAllBytes((Join-Path $here 'app.ico'), $out.ToArray())
"app.ico: $($pngs.Count) sizes, $($out.Length) bytes"
