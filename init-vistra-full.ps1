# Script de Inicialização Completa do Agent Vistra
# Autor: VistraIA
# Data: 2026-01-24

$ErrorActionPreference = "Stop"

Write-Host ">>> INICIANDO O PROCESSO DE STARTUP DO AGENT VISTRA <<<" -ForegroundColor Cyan

# 1. Verificar e Iniciar Docker Desktop
Write-Host "1. Verificando Docker Desktop..." -ForegroundColor Yellow
$dockerProcess = Get-Process "Docker Desktop" -ErrorAction SilentlyContinue

if (-not $dockerProcess) {
    Write-Host "   Docker não está rodando. Iniciando..." -ForegroundColor Green
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    
    # Loop de espera até o Docker responder
    Write-Host "   Aguardando Docker iniciar (pode levar alguns minutos)..." -ForegroundColor Yellow
    $dockerReady = $false
    $retries = 0
    while (-not $dockerReady -and $retries -lt 30) {
        Start-Sleep -Seconds 5
        $dockerCheck = docker ps 2>&1
        if ($LASTEXITCODE -eq 0) {
            $dockerReady = $true
            Write-Host "   Docker iniciado com sucesso!" -ForegroundColor Green
        } else {
            Write-Host "   ... aguardando Docker ($retries/30)" -ForegroundColor Gray
            $retries++
        }
    }
    
    if (-not $dockerReady) {
        Write-Error "FALHA CRITICA: O Docker não iniciou a tempo. Verifique manualmente."
        exit 1
    }
} else {
    Write-Host "   Docker já está rodando." -ForegroundColor Green
}

# 2. Iniciar Evolution API
Write-Host "2. Verificando Evolution API..." -ForegroundColor Yellow
$evolutionPath = "C:\Users\kelwi\evolution-api"
if (Test-Path $evolutionPath) {
    Set-Location $evolutionPath
    Write-Host "   Iniciando containers na pasta: $evolutionPath"
    docker compose up -d
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   Evolution API iniciada/verificada com sucesso." -ForegroundColor Green
    } else {
        Write-Error "   Erro ao iniciar Evolution API."
    }
} else {
    Write-Error "   Pasta da Evolution API não encontrada em: $evolutionPath"
}

# 3. Iniciar/Verificar Agent Vistra (PM2)
Write-Host "3. Verificando Agent Vistra (PM2)..." -ForegroundColor Yellow
$agentPath = "C:\Users\kelwi\Documents\Agent da VistraIA\agent-vistra"
Set-Location $agentPath

# Verifica se o PM2 está conhecendo o processo
$pm2Status = pm2 status vistra-agent 2>&1 | Out-String

if ($pm2Status -match "online") {
    Write-Host "   Agent Vistra já está ONLINE." -ForegroundColor Green
} else {
    Write-Host "   Agent não está online. Tentando ressuscitar/iniciar..." -ForegroundColor Yellow
    pm2 resurrect
    Start-Sleep -Seconds 5
    
    # Verificação dupla
    $pm2StatusAfter = pm2 status vistra-agent 2>&1 | Out-String
    if ($pm2StatusAfter -match "online") {
         Write-Host "   Agent Vistra iniciado com sucesso via PM2 Resurrect." -ForegroundColor Green
    } else {
         Write-Host "   Resurrect falhou ou não existe dump. Iniciando do zero..." -ForegroundColor Yellow
         pm2 start ecosystem.config.js
    }
}

Write-Host ">>> STARTUP CONCLUÍDO COM SUCESSO! <<<" -ForegroundColor Cyan
Write-Host "Dica: Monitore com 'pm2 logs vistra-agent'"
Start-Sleep -Seconds 5
