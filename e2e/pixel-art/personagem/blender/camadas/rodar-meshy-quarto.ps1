# Roda meshy_para_o_quarto.py no Blender da Store e espera. Uso: powershell -File rodar-meshy-quarto.ps1   (SO=a,b no ambiente)
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
$pronto = "$aqui\saida\meshy-quarto\pronto.txt"; Remove-Item $pronto -ErrorAction SilentlyContinue
$blender = Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\blender-launcher.exe'
Start-Process -FilePath $blender -ArgumentList @('-b','--factory-startup','-P',"`"$aqui\meshy_para_o_quarto.py`"") -WindowStyle Hidden | Out-Null
$t = 0; while (-not (Test-Path $pronto) -and $t -lt 600) { Start-Sleep 2; $t += 2 }
Get-Content "$aqui\saida\meshy-quarto\log.txt"
