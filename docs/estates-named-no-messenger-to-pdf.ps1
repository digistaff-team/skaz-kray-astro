# Генерация PDF-перечня поместий/участков с названием, НЕ привязанных к TG/MAX.
# Вход: docs/estates-named-no-messenger.tsv (колонки: hid, поляна, уч., поместье)
# Выход: docs/estates-named-no-messenger.html + .pdf (альбомная A4, headless Chrome)
$ErrorActionPreference = 'Stop'

$tsv     = 'c:\Projects\skaz-kray-astro\docs\estates-named-no-messenger.tsv'
$outHtml = 'c:\Projects\skaz-kray-astro\docs\estates-named-no-messenger.html'
$outPdf  = 'c:\Projects\skaz-kray-astro\docs\estates-named-no-messenger.pdf'

function Enc([string]$s) {
    if ($null -eq $s) { return '' }
    return $s.Replace('&', '&amp;').Replace('<', '&lt;').Replace('>', '&gt;').Replace('"', '&quot;')
}

$rows = New-Object System.Text.StringBuilder
$n = 0

# Уточнённые названия: id -> "Поместье Фамилии (исходное название)".
# Фамилия взята из справочника жителей (residents.full_name по household_id).
# Правила: один житель -> род. п. ед. ч. (Кодыркин -> Кодыркина), семья -> мн. ч.
# (Шалькевич -> Шалькевичей); если фамилия уже есть в исходном названии — не дублируем;
# без жителей и без фамилии в названии — оставляем как есть (128, 187, 204).
$renames = @{
    121 = 'Поместье Тютюнина (Сад мечты)'
    133 = 'Поместье Кодыркина (Ура)'
    135 = 'Поместье Шалькевичей (Рассвет)'
    137 = 'Поместье Вишняковых (Вишневый Сад)'
    138 = 'Поместье Шахназаровых (Процветания)'
    139 = 'Поместье Альховских (Мечта)'
    140 = 'Поместье Михаевичей (Отрада)'
    149 = 'Поместье Кравченко (Благородное)'
    160 = 'Поместье Тихоновых (Лучистое сердце)'
    161 = 'Поместье Грушко (Дубы колдуны)'
    169 = 'Поместье Кусакиных (Живая Вода)'
    177 = 'Поместье Станиных (Поющие сердца)'
}

foreach ($line in [System.IO.File]::ReadAllLines($tsv)) {
    if (-not $line.Trim()) { continue }
    $p = $line -split "`t"
    $hid = $p[0]; $glade = $p[1]; $plot = $p[2]; $estate = $p[3]
    $hidInt = 0
    [void][int]::TryParse($hid, [ref]$hidInt)
    $display = if ($renames.ContainsKey($hidInt)) { $renames[$hidInt] } else { $estate }
    $n++
    [void]$rows.AppendLine("<tr><td class=`"c`">$n</td><td>$(Enc $glade)</td><td class=`"c`">$plot</td><td>$(Enc $display)&nbsp;<span class=`"id`">id&nbsp;$hid</span></td><td>нет аккаунта</td></tr>")
}
if ($n -eq 0) { throw "TSV пуст: $tsv" }

$html = @"
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<title>Поместья с названием без привязки Telegram / MAX</title>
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
  .id { color: #888; font-size: 8pt; white-space: nowrap; }
  tfoot td { border: none; padding-top: 3mm; font-size: 9pt; color: #555; }
</style>
</head>
<body>
<h1>Поместья и участки с названием / фамилией, не привязанные к аккаунтам Telegram или MAX</h1>
<div class="meta">Раздел жителей skaz-kray.ru &middot; БД skazkray_residents &middot; выгрузка 23.10.2026 &middot; $n строк &middot; альбомная ориентация A4 &middot; фамилия владельца уточнена по справочнику жителей (residents)</div>
<table>
<thead>
<tr>
  <th class="c">№</th>
  <th>Поляна</th>
  <th class="c">Уч.</th>
  <th>Поместье / участок</th>
  <th>Привязка</th>
</tr>
</thead>
<tbody>
$($rows.ToString())
</tbody>
</table>
<tfoot>
<tr><td colspan="5">Критерий: есть название/фамилия (estate_name), но нет владельца с Telegram или MAX (у всех строк нет привязанного аккаунта вообще). Не учитываются: свободные участки, а также участки Першаковых, Радосвета, Моисеенко. Фамилия владельца в названии уточнена по справочнику жителей (residents.full_name): один житель — род. п. ед. ч., семья — мн. ч.; если фамилия уже есть в названии, она не дублируется; для участков без данных о жителях оставлено исходное название. Исходное название в скобках — только там, где фамилия добавлена.</td></tr>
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
$pages = ([regex]::Matches($txt, 'MediaBox\s*\[\s*0\s+0')).Count

Write-Output "rows=$n"
Write-Output "header=$header"
Write-Output "pages=$pages"
Write-Output ("mediabox={0} x {1} pt -> {2}" -f $w, $h, $orient)
Write-Output ("pdf={0} bytes" -f (Get-Item $outPdf).Length)
Write-Output "pdf=$outPdf"
