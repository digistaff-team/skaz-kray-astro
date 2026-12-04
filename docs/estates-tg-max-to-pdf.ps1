# Генерация PDF-перечня поместий с TG/MAX-аккаунтами (альбомная ориентация).
# Вход: docs/estates-tg-max.tsv (колонки: hid, поляна, уч., поместье, fam_id, имя, tg, mx, primary)
# Выход: docs/estates-tg-max.html + docs/estates-tg-max.pdf (headless Chrome)
$ErrorActionPreference = 'Stop'

$tsv     = 'c:\Projects\skaz-kray-astro\docs\estates-tg-max.tsv'
$outHtml = 'c:\Projects\skaz-kray-astro\docs\estates-tg-max.html'
$outPdf  = 'c:\Projects\skaz-kray-astro\docs\estates-tg-max.pdf'

function Enc([string]$s) {
    if ($null -eq $s) { return '' }
    return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;')
}

$rows = New-Object System.Text.StringBuilder
$n = 0
foreach ($line in [System.IO.File]::ReadAllLines($tsv)) {
    if (-not $line.Trim()) { continue }
    $p = $line -split "`t"
    $hid = $p[0]; $glade = $p[1]; $plot = $p[2]; $estate = $p[3]
    $famId = $p[4]; $name = $p[5]; $tg = $p[6]; $mx = $p[7]; $primary = $p[8]
    $n++
    $tgTxt = if ($tg -eq '1')   { '✓' } else { '—' }
    $mxTxt = if ($mx -eq '1')   { '✓' } else { '—' }
    $role  = if ($primary -eq '1') { 'первичный' }
             elseif ($primary -eq '0') { 'совладелец' }
             else { 'совладелец ⚠ нет первичного' }
    $cls = if ($primary -eq '1') { 'primary' } else { 'co' }
    [void]$rows.AppendLine("<tr class=`"$cls`"><td class=`"c`">$n</td><td>$(Enc $glade)</td><td class=`"c`">$plot</td><td>$(Enc $estate)&nbsp;<span class=`"id`">id&nbsp;$hid</span></td><td>$(Enc $name)&nbsp;<span class=`"id`">id&nbsp;$famId</span></td><td class=`"c`">$tgTxt</td><td class=`"c`">$mxTxt</td><td>$role</td></tr>")
}
if ($n -eq 0) { throw "TSV пуст: $tsv" }

$html = @"
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Поместья с привязкой Telegram / MAX</title>
<style>
  @page { size: A4 landscape; margin: 10mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", "Arial Unicode MS", sans-serif; font-size: 10pt; color: #1a1a1a; margin: 0; }
  h1 { font-size: 15pt; margin: 0 0 2mm 0; }
  .meta { font-size: 9pt; color: #555; margin-bottom: 3mm; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { background: #2f5496; color: #fff; font-weight: 600; text-align: left; }
  th, td { border: 0.6pt solid #999; padding: 1.6mm 2mm; vertical-align: top; }
  tbody tr:nth-child(even) { background: #f2f5fa; }
  tr.co { background: #fff8e6 !important; }
  td.c, th.c { text-align: center; white-space: nowrap; }
  .id { color: #888; font-size: 8pt; white-space: nowrap; }
  tfoot td { border: none; padding-top: 3mm; font-size: 9pt; color: #555; }
</style>
</head>
<body>
<h1>Поместья и участки, привязанные к аккаунтам Telegram / MAX</h1>
<div class="meta">Раздел жителей skaz-kray.ru &middot; БД skazkray_residents &middot; выгрузка 23.10.2026 &middot; $n строк &middot; альбомная ориентация A4</div>
<table>
<thead>
<tr>
  <th class="c">№</th>
  <th>Поляна</th>
  <th class="c">Уч.</th>
  <th>Поместье</th>
  <th>Аккаунт-семья</th>
  <th class="c">Telegram</th>
  <th class="c">MAX</th>
  <th>Роль</th>
</tr>
</thead>
<tbody>
$($rows.ToString())
</tbody>
</table>
<tfoot>
<tr><td colspan="8">Строки с жёлтым фонтом — совладельцы (одно поместье может иметь несколько аккаунтов). ⚠ — у поместья нет первичного владельца (households.family_id).</td></tr>
</tfoot>
</body>
</html>
"@

[System.IO.File]::WriteAllText($outHtml, $html, (New-Object System.Text.UTF8Encoding($false)))

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) { throw "Chrome не найден: $chrome" }
$fileUrl = 'file:///' + ($outHtml -replace '\\', '/')
if (Test-Path $outPdf) { Remove-Item $outPdf -Force }
& $chrome --headless=new --disable-gpu --no-first-run `
    --user-data-dir="$env:TEMP\chromepdf-profile" `
    --no-pdf-header-footer `
    --print-to-pdf="$outPdf" $fileUrl 2>&1 | Out-Null
# Chrome (GUI-бинарь) не всегда выставляет $LASTExitCode — критерий успеха: файл есть и свежий
if (-not (Test-Path $outPdf)) { throw "PDF не создан: $outPdf" }
if ((Get-Item $outPdf).LastWriteTime -lt (Get-Date).AddMinutes(-2)) { throw "PDF не обновился: $outPdf" }

# Проверка: заголовок %PDF и альбомная ориентация (MediaBox: ширина > высота)
$bytes = [System.IO.File]::ReadAllBytes($outPdf)
$header = [System.Text.Encoding]::ASCII.GetString($bytes[0..7])
$txt = [System.Text.Encoding]::ASCII.GetString($bytes)
$box = [regex]::Match($txt, 'MediaBox\s*\[\s*0\s+0\s+([0-9.]+)\s+([0-9.]+)')
$w = if ($box.Success) { [double]$box.Groups[1].Value } else { 0 }
$h = if ($box.Success) { [double]$box.Groups[2].Value } else { 0 }
$orient = if ($w -gt $h) { 'LANDSCAPE (альбомная) OK' } elseif ($box.Success) { 'PORTRAIT — ОШИБКА' } else { 'MediaBox не найден' }

Write-Output "rows=$n"
Write-Output "header=$header"
Write-Output ("mediabox={0} x {1} pt -> {2}" -f $w, $h, $orient)
Write-Output ("pdf={0} bytes" -f (Get-Item $outPdf).Length)
Write-Output "html=$outHtml"
Write-Output "pdf=$outPdf"
