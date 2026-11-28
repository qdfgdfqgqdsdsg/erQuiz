# Lance ErQuiz : met a jour l'index des cours, demarre un mini serveur web local
# (sans Python ni Node) et ouvre le site dans le navigateur par defaut.
# Le serveur s'arrete tout seul apres 2 h sans activite.

param([switch]$SansNavigateur)

$port = 8765
$racine = $PSScriptRoot
$url = "http://localhost:$port/"
$inactiviteMax = [TimeSpan]::FromHours(2)

# 1. Mise a jour de BanqueQuestions/index.json
& (Join-Path $racine 'maj-index.ps1') | Out-Null

# 2. Demarrage du serveur (si le port est deja pris, c'est qu'ErQuiz tourne deja)
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add($url)
try {
    $listener.Start()
} catch {
    if (-not $SansNavigateur) { Start-Process $url }
    exit
}

if (-not $SansNavigateur) { Start-Process $url }

$types = @{
    '.html' = 'text/html; charset=utf-8'
    '.css'  = 'text/css; charset=utf-8'
    '.js'   = 'application/javascript; charset=utf-8'
    '.json' = 'application/json; charset=utf-8'
    '.svg'  = 'image/svg+xml'
    '.png'  = 'image/png'
    '.jpg'  = 'image/jpeg'
    '.ico'  = 'image/x-icon'
    '.webmanifest' = 'application/manifest+json'
}

$racinePleine = [System.IO.Path]::GetFullPath($racine).TrimEnd('\') + '\'
$derniereRequete = Get-Date

try {
    while ($listener.IsListening) {
        $tache = $listener.GetContextAsync()
        while (-not $tache.Wait(30000)) {
            if (((Get-Date) - $derniereRequete) -gt $inactiviteMax) { return }
        }
        $derniereRequete = Get-Date
        $ctx = $tache.Result
        $rep = $ctx.Response
        try {
            $chemin = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath)
            if ($chemin.EndsWith('/')) { $chemin += 'index.html' }
            $fichier = [System.IO.Path]::GetFullPath((Join-Path $racinePleine $chemin.TrimStart('/')))

            # Securite : on ne sert que les fichiers du dossier ErQuiz
            if ($fichier.StartsWith($racinePleine, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $fichier -PathType Leaf)) {
                $octets = [System.IO.File]::ReadAllBytes($fichier)
                $ext = [System.IO.Path]::GetExtension($fichier).ToLower()
                $rep.ContentType = if ($types.ContainsKey($ext)) { $types[$ext] } else { 'application/octet-stream' }
                $rep.Headers['Cache-Control'] = 'no-cache'
                $rep.ContentLength64 = $octets.Length
                $rep.OutputStream.Write($octets, 0, $octets.Length)
            } else {
                $rep.StatusCode = 404
            }
        } catch {
            $rep.StatusCode = 500
        } finally {
            $rep.Close()
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
