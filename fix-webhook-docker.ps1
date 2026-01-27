# Script para reconfigurar webhook removendo a configuração antiga primeiro

$apiKey = "9791b90c-6694-4057-8fd6-da9a8ce619c5"
$instanceName = "agentvistra"
$baseUrl = "http://localhost:8080"

Write-Host "===== Reconfiguração do Webhook =====" -ForegroundColor Cyan

# 1. Deletar webhook existente
Write-Host "`n1. Removendo webhook antigo..." -ForegroundColor Yellow
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/webhook/delete/$instanceName" `
        -Headers @{"apikey"=$apiKey} `
        -Method DELETE
    Write-Host "✓ Webhook removido" -ForegroundColor Green
    Start-Sleep -Seconds 2
} catch {
    Write-Host "Aviso: $_" -ForegroundColor Yellow
}

# 2. Criar novo webhook com URL correta
Write-Host "`n2. Criando novo webhook..." -ForegroundColor Yellow

# Tentar primeiro com localhost
$webhookConfig = @{
    url = "http://localhost:6969/webhook/message"
    enabled = $true
    events = @("MESSAGES_UPSERT")
    webhookByEvents = $true
    webhookBase64 = $false
}

try {
    $body = $webhookConfig | ConvertTo-Json -Depth 10
    $result = Invoke-RestMethod -Uri "$baseUrl/webhook/set/$instanceName" `
        -Headers @{"apikey"=$apiKey; "Content-Type"="application/json"} `
        -Method POST `
        -Body $body
    
    Write-Host "✓ Webhook criado com localhost" -ForegroundColor Green
} catch {
    Write-Host "Tentativa com localhost falhou, tentando com IP..." -ForegroundColor Yellow
    
    # Se falhar, tentar com IP da máquina host
    $hostIp = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object {$_.IPAddress -like "192.168.*" -or $_.IPAddress -like "10.*"} | Select-Object -First 1).IPAddress
    
    if (-not $hostIp) {
        # Fallback para 172.17.0.1 (gateway padrão do Docker)
        $hostIp = "172.17.0.1"
    }
    
    Write-Host "Usando IP: $hostIp" -ForegroundColor Cyan
    
    $webhookConfig.url = "http://${hostIp}:6969/webhook/message"
    $body = $webhookConfig | ConvertTo-Json -Depth 10
    
    try {
        $result = Invoke-RestMethod -Uri "$baseUrl/webhook/set/$instanceName" `
            -Headers @{"apikey"=$apiKey; "Content-Type"="application/json"} `
            -Method POST `
            -Body $body
        
        Write-Host "✓ Webhook criado com IP $hostIp" -ForegroundColor Green
    } catch {
        Write-Host "✗ Erro ao criar webhook: $_" -ForegroundColor Red
        exit 1
    }
}

# 3. Verificar configuração
Write-Host "`n3. Verificando configuração..." -ForegroundColor Yellow
Start-Sleep -Seconds 1

try {
    $webhook = Invoke-RestMethod -Uri "$baseUrl/webhook/find/$instanceName" -Headers @{"apikey"=$apiKey} -Method GET
    Write-Host "✓ Webhook configurado:" -ForegroundColor Green
    Write-Host "  URL: $($webhook.url)" -ForegroundColor White
    Write-Host "  Enabled: $($webhook.enabled)" -ForegroundColor White
    Write-Host "  Events: $($webhook.events -join ', ')" -ForegroundColor White
} catch {
    Write-Host "✗ Erro ao verificar: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`n===== Configuração concluída! =====" -ForegroundColor Green
Write-Host "`nEnvie uma mensagem no WhatsApp para testar." -ForegroundColor Cyan
