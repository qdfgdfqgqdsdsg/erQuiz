# Regenere BanqueQuestions/index.json a partir des fichiers .json presents dans le dossier,
# tries par date d'examen croissante. La date est lue a la fin du nom : Nom_JJMM.json
# (ex. tdo_0712.json = 7 decembre). Annee universitaire : septembre -> aout.
# Les fichiers sans date sont places a la fin.
# Utilisation : clic droit > "Executer avec PowerShell", ou dans un terminal : .\maj-index.ps1

$dossier = Join-Path $PSScriptRoot 'BanqueQuestions'

function Get-CleDate([string]$nom) {
    if ($nom -match '_(\d{2})(\d{2})\.json$') {
        $jour = [int]$Matches[1]; $mois = [int]$Matches[2]
        if ($mois -lt 8) { $mois += 12 }   # janvier-juillet = apres decembre
        return $mois * 100 + $jour
    }
    return 99999
}

$fichiers = @(Get-ChildItem -Path $dossier -Filter '*.json' |
    Where-Object { $_.Name -ne 'index.json' } |
    Sort-Object @{ Expression = { Get-CleDate $_.Name } }, Name |
    ForEach-Object { $_.Name })

$lignes = @($fichiers | ForEach-Object { '  "' + ($_ -replace '\\', '\\' -replace '"', '\"') + '"' })
$json = "[`n" + ($lignes -join ",`n") + "`n]`n"

# Ecriture en UTF-8 sans BOM
[System.IO.File]::WriteAllText((Join-Path $dossier 'index.json'), $json, (New-Object System.Text.UTF8Encoding $false))

Write-Host "index.json mis a jour avec $($fichiers.Count) cours :"
$fichiers | ForEach-Object { Write-Host "  - $_" }
