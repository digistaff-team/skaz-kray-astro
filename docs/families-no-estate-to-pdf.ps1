# Генерация PDF-перечня аккаунтов жителей БЕЗ привязанного поместья/участка («чистые» 33).
# Вход: docs/families-no-estate-final.tsv (колонки: id, name, email, created_at — строго 4)
# Выход: docs/families-no-estate-final.html + .pdf (альбомная A4, headless Chrome)
$ErrorActionPreference = 'Stop'

$tsv     = 'c:\Projects\skaz-kray-astro\docs\families-no-estate-final.tsv'
$outHtml = 'c:\Projects\skaz-kray-astro\docs\families-no-estate-final.html'
$outPdf  = 'c:\Projects\skaz-kray-astro\docs\families-no-estate-final.pdf'

function Enc([string]$s) {
    if ($null -eq $s) { return '' }
    return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;')
}

$rows = New-Object System.Text.StringBuilder
$n = 0
foreach ($line in [System.IO.File]::ReadAllLines($tsv)) {
    if (-not $line.Trim()) { continue }
    $p = $line -split "`t"
    if ($p[0] -eq 'id') { continue }          # заголовок TSV
    if ($p.Count -lt 4) { continue }
    $n++
    $created = if ($p[3]) { $p[3].Substring(0, 10) } else { '' }
    [void]$rows.AppendLine("<tr><td class=`"c`">$n</td><td class=`"c`">$(Enc $p[0])</td><td>$(Enc $p[1])</td><td>$(Enc $p[2])</td><td class=`"c`">$created</td></tr>")
}
if ($n -eq 0) { throw "TSV пуст: $tsv" }

$html = @"
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Аккаунты жителей без привязанного поместья / участка</title>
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
  td.c, th.c { text-align: center; white-space: nowrap; }
  .mono { font-family: Consolas, "Courier New", monospace; }
  tfoot td { border: none; padding-top: 3mm; font-size: 9pt; color: #555; }
</style>
</head>
<body>
<h1>Аккаунты жителей без привязанного поместья / участка</h1>
<div class="meta">Раздел жителей skaz-kray.ru &middot; БД skazkray_residents &middot; выгрузка 23.10.2026 &middot; $n аккаунтов &middot; альбомная ориентация A4</div>
<table>
<thead>
<tr>
  <th class="c">№</th>
  <th class="c">id</th>
  <th>Название семьи / ФИО</th>
  <th>Email</th>
  <th class="c">Дата регистрации</th>
</tr>
</thead>
<tbody>
$($rows.ToString())
</tbody>
</table>
<tfoot>
<tr><td colspan="5">Критерий: активный аккаунт (families.status='active'), не привязанный ни к одному поместью/участку (нет ни households.family_id, ни household_owners). Из исходных 75 непривязанных исключены 24 прочных дубля уже привязанных аккаунтов и 18 возможных дублей (см. families-no-estate-dedup.tsv); здесь — оставшиеся $n без признаков дублирования. Колонки: id, название семьи/ФИО, email, дата регистрации.</td></tr>
</tfoot>
</body>
</html>
"@

[System.IO.File]::WriteAllText($outHtml, $html, (New-Object System.Text.UTF8Encoding($false)))

$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
if (-not (Test-Path $chrome)) { throw "Chrome не найден: $chrome" }
$fileUrl = 'file:///' + ($outHtml -replace '\\', '/')
if (Test-Path $outPdf) { Remove-Item $outPdf -Force }
# Chrome пишет прогресс в stderr; при 2>&1 PowerShell 5.1 превращает это в
# ErrorRecord, что при ErrorActionPreference='Stop' обрывает скрипт — гасим EAP.
$eap = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
& $chrome --headless=new --disable-gpu --no-first-run `
    --user-data-dir="$env:TEMP\chromepdf-profile" `
    --no-pdf-header-footer `
    --print-to-pdf="$outPdf" $fileUrl 2>&1 | Out-Null
$ErrorActionPreference = $eap
# Chrome (GUI-бинарь) не всегда выставляет $LASTEXITCode — критерий успеха: файл есть и свежий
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
$pages = ([regex]::Matches($txt, 'MediaBox\s*\[\s*0\s+0')).Count

Write-Output "rows=$n"
Write-Output "header=$header"
Write-Output "pages=$pages"
Write-Output ("mediabox={0} x {1} pt -> {2}" -f $w, $h, $orient)
Write-Output ("pdf={0} bytes" -f (Get-Item $outPdf).Length)
Write-Output "pdf=$outPdf"
