# Cree un raccourci "ErQuiz" sur le bureau qui lance le site (lancer.ps1).
# A executer une seule fois : clic droit > "Executer avec PowerShell".

$bureau = [Environment]::GetFolderPath('Desktop')
$lanceur = Join-Path $PSScriptRoot 'lancer.ps1'

$shell = New-Object -ComObject WScript.Shell
$raccourci = $shell.CreateShortcut((Join-Path $bureau 'ErQuiz.lnk'))
$raccourci.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$raccourci.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$lanceur`""
$raccourci.WorkingDirectory = $PSScriptRoot
$raccourci.WindowStyle = 7   # demarre reduit (evite le flash de la console)
$raccourci.IconLocation = Join-Path $env:SystemRoot 'System32\shell32.dll,23'
$raccourci.Description = 'Lancer ErQuiz'
$raccourci.Save()

Write-Host "Raccourci cree : $(Join-Path $bureau 'ErQuiz.lnk')"
