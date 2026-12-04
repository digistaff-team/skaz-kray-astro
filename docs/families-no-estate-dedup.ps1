# 1. Добавляет к выгрузке families-no-estate.tsv пометки «похоже на дубликат»
#    существующего привязанного аккаунта (эвристики ниже).
# 2. Пишет families-no-estate-dedup.tsv и печатает сводку.
$ErrorActionPreference = 'Stop'

$docs = 'c:\Projects\skaz-kray-astro\docs'
$srcTsv = Join-Path $docs 'families-no-estate.tsv'
$outTsv = Join-Path $docs 'families-no-estate-dedup.tsv'

# --- данные по привязанным поместьям (households.family_id + household_owners) ---
$q = @"
SELECT h.id, h.estate_name, IFNULL(h.claim_surname,''), h.glade, h.plot, f.id, f.name, f.email
FROM households h JOIN families f ON f.id = h.family_id
UNION
SELECT h.id, h.estate_name, IFNULL(h.claim_surname,''), h.glade, h.plot, f.id, f.name, f.email
FROM household_owners o JOIN households h ON h.id = o.household_id JOIN families f ON f.id = o.family_id
"@
$qB64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($q))
$b64 = ssh abconsult "echo $qB64 | base64 -d | mysql -B --default-character-set=utf8mb4 skazkray_residents | base64 -w0"
if (-not $b64) { throw 'Пустой ответ по привязанным поместьям' }
$linkedRaw = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64.Trim()))

$linked = @()
$seen = @{}
foreach ($line in ($linkedRaw -split "`r?`n" | Select-Object -Skip 1)) {
    if (-not $line.Trim()) { continue }
    $p = $line -split "`t"
    $key = "$($p[0])|$($p[5])"
    if ($seen.ContainsKey($key)) { continue }
    $seen[$key] = $true
    $linked += [pscustomobject]@{
        HId = [int]$p[0]; Estate = $p[1]; Surname = $p[2]; Glade = $p[3]; Plot = $p[4]
        FId = [int]$p[5]; FName = $p[6]; FEmail = $p[7]
    }
}
Write-Host ('linked estates: ' + $linked.Count)

# --- нормализация для сравнения имён/названий ---
$stopWords = @('поместье', 'участок', 'дом', 'сад', 'имени')
function Get-Norm([string]$s) {
    if (-not $s) { return '' }
    $s = $s.ToLowerInvariant()
    $s = $s -replace '[«»""`'']', ' '
    $s = $s -replace '(?i)\b(поместье|участок|дом|сад|имени)\b', ' '
    $s = $s -replace '[^0-9a-zа-яё]', ' '
    $s = $s -replace '\s+', ' '
    return $s.Trim()
}
function Get-Tokens([string]$norm) {
    @($norm -split ' ' | Where-Object { $_.Length -ge 3 -and $stopWords -notcontains $_ })
}

# предвычисленные признаки привязанных записей
$linkedInfo = foreach ($l in $linked) {
    [pscustomobject]@{
        L = $l
        EstateNorm = Get-Norm $l.Estate
        SurnameNorm = if ($l.Surname) { $l.Surname.ToLowerInvariant() } else { '' }
        NameNorm = Get-Norm $l.FName
        Tokens = Get-Tokens (Get-Norm $l.FName)
        Email = if ($l.FEmail) { $l.FEmail.ToLowerInvariant() } else { '' }
    }
}

# --- обход 75 непривязанных аккаунтов ---
$lines = [IO.File]::ReadAllLines($srcTsv)
$rows = @()
foreach ($line in ($lines | Select-Object -Skip 1)) {
    if (-not $line.Trim()) { continue }
    $p = $line -split "`t"
    $name = if ($p.Count -gt 1) { $p[1] } else { '' }
    $rows += [pscustomobject]@{ Id = [int]$p[0]; Name = $name; Email = $p[2]; Created = $p[3] }
}

# группы одноимённых внутри самого списка (оба аккаунта не привязаны)
$byName = @{}
foreach ($r in $rows) {
    $n = Get-Norm $r.Name
    if (-not $n) { continue }
    if (-not $byName.ContainsKey($n)) { $byName[$n] = @() }
    $byName[$n] += $r.Id
}

$results = foreach ($r in $rows) {
    $nameNorm = Get-Norm $r.Name
    $tokens = Get-Tokens $nameNorm
    $email = $r.Email.ToLowerInvariant()
    $flag = ''; $match = ''; $weak = ''; $weakCount = 0
    foreach ($li in $linkedInfo) {
        if ($flag) { break }
        # 1) имя = названию привязанного поместья («Просторное» у Бобкова)
        if ($li.EstateNorm -and $nameNorm -and
            ($nameNorm -eq $li.EstateNorm -or
             ($nameNorm.Length -ge 4 -and $li.EstateNorm.Contains($nameNorm)) -or
             ($li.EstateNorm.Length -ge 4 -and $nameNorm.Contains($li.EstateNorm)))) {
            $flag = 'yes'
            $match = "estate h$($li.L.HId) '$($li.L.Estate)' -> f$($li.L.FId) $($li.L.FName)"
            break
        }
        # 2) имя содержит фамилию владельца привязанного поместья
        if ($li.SurnameNorm.Length -ge 3 -and $nameNorm -match [regex]::Escape($li.SurnameNorm)) {
            $flag = 'yes'
            $match = "surname '$($li.L.Surname)' -> estate h$($li.L.HId) '$($li.L.Estate)' -> f$($li.L.FId) $($li.L.FName)"
            break
        }
        # 3) точное совпадение имени с именем привязанного аккаунта
        if ($nameNorm -and $li.NameNorm -and $nameNorm -eq $li.NameNorm) {
            $flag = 'yes'
            $match = "exact name -> f$($li.L.FId) $($li.L.FName)"
            break
        }
        # 4) точное совпадение email
        if ($li.Email -and $li.Email -eq $email) {
            $flag = 'yes'
            $match = "email -> f$($li.L.FId) $($li.L.FName)"
            break
        }
        # 5) пересечение слов — СЛАБЫЙ признак (одно имя «Сергей/Ольга» не доказательство)
        $common = @($tokens | Where-Object { $li.Tokens -contains $_ })
        if ($common.Count -gt $weakCount) {
            $weakCount = $common.Count
            $weak = "name tokens [$($common -join ',')] -> f$($li.L.FId) $($li.L.FName)"
        }
    }
    if (-not $flag -and $weak) { $flag = 'maybe'; $match = $weak }
    # 6) одноимённый с другими непривязанными (дубль внутри списка)
    if (-not $flag -and -not $weak -and $nameNorm -and $byName[$nameNorm].Count -gt 1) {
        $others = @($byName[$nameNorm] | Where-Object { $_ -ne $r.Id })
        $flag = 'maybe'
        $match = "same name as id $($others -join ',') (both unlinked)"
    }
    [pscustomobject]@{
        id = $r.Id; name = $r.Name; email = $r.Email; created_at = $r.Created
        likely_duplicate = $flag; match_type = $match
    }
}

# --- запись результата ---
$sb = New-Object Text.StringBuilder
[void]$sb.AppendLine("id`tname`temail`tcreated_at`tlikely_duplicate`tmatch_type")
foreach ($x in $results) {
    [void]$sb.AppendLine("$($x.id)`t$($x.name)`t$($x.email)`t$($x.created_at)`t$($x.likely_duplicate)`t$($x.match_type)")
}
[IO.File]::WriteAllText($outTsv, $sb.ToString(), [Text.UTF8Encoding]::new($false))

$yes = @($results | Where-Object { $_.likely_duplicate -eq 'yes' })
$maybe = @($results | Where-Object { $_.likely_duplicate -eq 'maybe' })
Write-Host "total=$($results.Count) duplicates_yes=$($yes.Count) maybe=$($maybe.Count)"
Write-Host '--- yes ---'
foreach ($x in $yes) { Write-Host "$($x.id)`t$($x.name)`t$($x.match_type)" }
Write-Host '--- maybe ---'
foreach ($x in $maybe) { Write-Host "$($x.id)`t$($x.name)`t$($x.match_type)" }
Write-Host "out=$outTsv"
