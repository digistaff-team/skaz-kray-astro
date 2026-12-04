# Проверка: в HTML все новые имена из families-no-estate-final.tsv есть,
# старые (из .bak, у изменённых строк) отсутствуют.
$docs = 'c:\Projects\skaz-kray-astro\docs'
$hh = [IO.File]::ReadAllText((Join-Path $docs 'families-no-estate-final.html'))
$cur = @{}
$curLines = [IO.File]::ReadAllLines((Join-Path $docs 'families-no-estate-final.tsv'))
foreach ($l in ($curLines | Select-Object -Skip 1)) {
    if (-not $l.Trim()) { continue }
    $p = $l -split "`t"
    $cur[$p[0]] = $p[1]
}
$old = @{}
$oldLines = [IO.File]::ReadAllLines((Join-Path $docs 'families-no-estate-final.tsv.bak'))
foreach ($l in ($oldLines | Select-Object -Skip 1)) {
    if (-not $l.Trim()) { continue }
    $p = $l -split "`t"
    $old[$p[0]] = $p[1]
}
$missNew = @(); $leftOld = @(); $changed = 0
foreach ($id in $cur.Keys) {
    if ($hh.IndexOf('<td>' + $cur[$id] + '</td>') -lt 0) { $missNew += "$id $($cur[$id])" }
    if ($old[$id] -and $old[$id] -ne $cur[$id]) {
        $changed++
        if ($hh.IndexOf('<td>' + $old[$id] + '</td>') -ge 0) { $leftOld += "$id $($old[$id])" }
    }
}
$rows = ([regex]::Matches($hh, '<tr><td class="c">')).Count
Write-Output "html_rows=$rows"
Write-Output "changed_rows=$changed"
Write-Output ("missing_new=" + $(if ($missNew) { $missNew -join ' | ' } else { 'none' }))
Write-Output ("old_left=" + $(if ($leftOld) { $leftOld -join ' | ' } else { 'none' }))
