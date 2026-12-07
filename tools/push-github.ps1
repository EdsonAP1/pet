<#
.SYNOPSIS
    Sube el repositorio local a GitHub pidiendo el token de forma segura.

.DESCRIPTION
    Solicita el token con Read-Host -AsSecureString (no se muestra en pantalla),
    lo usa solo para este envío y no lo guarda en la configuración de Git.

.EXAMPLE
    powershell -ExecutionPolicy Bypass -File tools\push-github.ps1
#>
param(
    [string]$Repo = 'https://github.com/EdsonAP1/pet.git',
    [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'

# Sitúa el script en la raíz del proyecto.
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

Write-Host ''
Write-Host '  PlasticSim 3D - subida a GitHub' -ForegroundColor Cyan
Write-Host "  Destino: $Repo (rama $Branch)"
Write-Host ''

$secure = Read-Host -AsSecureString '  Pega tu token de GitHub (no se mostrará)'

$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
}

if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Host '  No se introdujo ningún token: operación cancelada.' -ForegroundColor Red
    exit 1
}

# El token se incrusta solo en esta orden; el remoto guardado no se toca.
$url = $Repo -replace '^https://', "https://${token}@"

Write-Host '  Subiendo commits...' -ForegroundColor Yellow
& git -c credential.helper= -c http.sslBackend=openssl push $url "${Branch}:${Branch}"

if ($LASTEXITCODE -eq 0) {
    Write-Host ''
    Write-Host '  Listo. El repositorio está en GitHub.' -ForegroundColor Green
    Write-Host '  Recuerda revocar el token si lo compartiste por otro medio.' -ForegroundColor DarkYellow
    Write-Host ''
    exit 0
}

Write-Host ''
Write-Host "  La subida falló (código $LASTEXITCODE)." -ForegroundColor Red
Write-Host '  Comprueba que el token tenga el permiso "repo" y que no haya caducado.'
exit $LASTEXITCODE
