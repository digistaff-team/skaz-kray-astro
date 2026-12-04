# Замена в families-no-estate-final.tsv названий поместий в колонке name
# на «Имя Фамилия» владельца (по справочнику residents).
#   -Report            : только отчёт о совпадениях (ничего не меняет)
#   -Apply             : применить замены к families-no-estate-final.tsv (с бэкапом)
$ErrorActionPreference = 'Stop'
# Режим: без аргументов — только отчёт; с аргументом Apply — применить замены.
$doApply = ($args -contains 'Apply')

$docs = 'c:\Projects\skaz-kray-astro\docs'

# --- загрузка поместий ---
$est = @()
foreach ($l in [IO.File]::ReadAllLines((Join-Path $docs 'households-all.tsv'))) {
    if (-not $l.Trim()) { continue }
    $p = $l -split "`t"
    if ($p[0] -eq 'id') { continue }
    $est += [pscustomobject]@{ id = [int]$p[0]; name = $p[1]; surname = $p[2] }
}

# --- загрузка жителей по поместьям (отсортированы в файле, берём первого по sort) ---
$res = @{}
foreach ($l in [IO.File]::ReadAllLines((Join-Path $docs 'residents-all.tsv'))) {
    if (-not $l.Trim()) { continue }
    $p = $l -split "`t"
    if ($p[0] -eq 'household_id') { continue }
    $hid = [int]$p[0]
    $sort = 0
    [void][int]::TryParse($p[2], [ref]$sort)
    if (-not $res.ContainsKey($hid)) { $res[$hid] = @() }
    $res[$hid] += [pscustomobject]@{ full = $p[1]; sort = $sort }
}

# нормализация: нижний регистр, ё->е, только буквы/цифры, без «поместье/участок»
function N([string]$s) {
    if (-not $s) { return '' }
    $s = $s.ToLowerInvariant()
    $s = $s.Replace([string][char]0x0451, [string][char]0x0435)
    $s = $s -replace '[^0-9a-zа-я]', ' '
    $s = $s -replace 'поместье', ' '
    $s = $s -replace 'участок', ' '
    $s = $s -replace '\s+', ' '
    return $s.Trim()
}

# --- сопоставление имён семей из финального списка с поместьями ---
$tsvPath = Join-Path $docs 'families-no-estate-final.tsv'
$lines = [IO.File]::ReadAllLines($tsvPath)
$rows = @()
$report = @()

foreach ($l in ($lines | Select-Object -Skip 1)) {
    if (-not $l.Trim()) { continue }
    $p = $l -split "`t"
    $fam = $p[1]
    $fn = N $fam
    $newName = $fam
    $status = ''
    if (-not $fn) {
        $status = 'EMPTY — без изменений'
    } else {
        $cands = @()
        $fnToks = @($fn -split ' ' | Where-Object { $_ })
        foreach ($e in $est) {
            $en = N $e.name
            if (-not $en) { continue }
            $enToks = @($en -split ' ' | Where-Object { $_ })
            if ($fn -eq $en) {
                $cands += $e                       # точное совпадение названия
                continue
            }
            # вхождение — только если все слова имени семьи есть в названии поместья
            # (иначе «Беззубенко Иван» = ФИО, а не поместье, и заменять нельзя)
            $subset = $true
            foreach ($t in $fnToks) { if ($enToks -notcontains $t) { $subset = $false; break } }
            if ($subset -and $fn.Length -ge 5 -and $en.Length -ge 5 -and ($fn.Contains($en) -or $en.Contains($fn))) {
                $cands += $e
            }
        }
        if (-not $cands.Count) {
            $status = 'не название поместья — без изменений'
        } else {
            # ближайший кандидат (по длине нормализованного названия)
            $cands = @($cands | Sort-Object { [Math]::Abs((N $_.name).Length - $fn.Length) })
            $e = $cands[0]
            $rlist = $res[[int]$e.id]
            if (-not $rlist -or -not $rlist.Count) {
                $status = "есть поместьё h$($e.id) '$($e.name)', но жителей нет — без изменений"
            } else {
                $r = ($rlist | Sort-Object { $_.sort } | Select-Object -First 1).full
                $fp = @($r -split '\s+' | Where-Object { $_ })
                if ($fp.Count -ge 2) {
                    $newName = "$($fp[1]) $($fp[0])"   # «Вишняков Андрей» -> «Андрей Вишняков»
                    $status = "ЗАМЕНА -> $newName (h$($e.id) '$($e.name)', жителей: $($rlist.Count))"
                } else {
                    $status = "одно слово в ФИО '$r' — без изменений"
                }
            }
        }
    }
    $report += [pscustomobject]@{ fam = $fam; status = $status; newName = $newName; changed = ($newName -ne $fam) }
    $rows += [pscustomobject]@{ id = $p[0]; fam = $fam; name = $newName; email = $p[2]; created = $p[3] }
}

Write-Host '--- ОТЧЁТ ---'
foreach ($x in $report) { Write-Host ("{0}`t{1}" -f $x.fam, $x.status) }
$changed = @($report | Where-Object { $_.changed })
Write-Host ("changed={0} unchanged={1} total={2}" -f $changed.Count, ($report.Count - $changed.Count), $report.Count)

if ($doApply -and $changed.Count) {
    $bak = $tsvPath + '.bak'
    Copy-Item $tsvPath $bak -Force
    $sb = New-Object Text.StringBuilder
    [void]$sb.AppendLine("id`tname`temail`tcreated_at")
    foreach ($x in $rows) { [void]$sb.AppendLine("$($x.id)`t$($x.name)`t$($x.email)`t$($x.created)") }
    [IO.File]::WriteAllText($tsvPath, $sb.ToString(), [Text.UTF8Encoding]::new($false))
    Write-Host "APPLIED: $tsvPath (backup: $bak)"
} elseif ($doApply) {
    Write-Host 'APPLIED: nothing to change'
}
