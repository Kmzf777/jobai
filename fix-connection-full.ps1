# Script de Reparo Completo - Agent Vistra
# Corrige Firewall e Autenticação do Webhook

$apiKey = "9791b90c-6694-4057-8fd6-da9a8ce619c5"
$instanceName = "agentvistra"
$baseUrl = "http://localhost:8080"
$localPort = 6969
$firewallRuleName = "Vistra Agent Webhook"

Write-Host "===== INICIANDO REPARO DE CONEXÃO =====" -ForegroundColor Cyan

# 1. Detectar IP Local
Write-Host "`n1. Detectando IP Local..." -ForegroundColor Yellow
$interface = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -like "192.168.*" } | Select-Object -First 1
if (!$interface) {
    $interface = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne "127.0.0.1" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1
}

if (!$interface) {
    Write-Host "✗ Erro: Não foi possível detectar um IP local válido." -ForegroundColor Red
    Read-Host "Pressione Enter para sair"
    exit 1
}

$ip = $interface.IPAddress
Write-Host "✓ IP Local detectado: $ip" -ForegroundColor Green

# 2. Configurar Firewall
Write-Host "`n2. Configurando Firewall do Windows..." -ForegroundColor Yellow
try {
    # Remover regra existente para evitar duplicatas
    Remove-NetFirewallRule -DisplayName $firewallRuleName -ErrorAction SilentlyContinue
    
    # Criar nova regra
    New-NetFirewallRule -DisplayName $firewallRuleName `
        -Direction Inbound `
        -LocalPort $localPort `
        -Protocol TCP `
        -Action Allow `
        -ErrorAction Stop
        
    Write-Host "✓ Regra de Firewall criada: Porta $localPort liberada (TCP)" -ForegroundColor Green
} catch {
    Write-Host "✗ Erro ao configurar firewall: $_" -ForegroundColor Red
    Write-Host "  Verifique se você executou como Administrador." -ForegroundColor Yellow
}

# 3. Reconfigurar Webhook com Autenticação
Write-Host "`n3. Atualizando Webhook na Evolution API..." -ForegroundColor Yellow

# Deletar anterior
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/webhook/delete/$instanceName" -Headers @{"apikey"=$apiKey} -Method DELETE -ErrorAction SilentlyContinue
} catch {}

# Configurar novo com HEADERS
$webhookUrl = "http://${ip}:${localPort}/webhook/message"

$config = @{
    "webhook" = @{
        "url" = $webhookUrl
        "enabled" = $true
        "events" = @("MESSAGES_UPSERT")
        "webhookByEvents" = $true
        "webhookBase64" = $false
        "headers" = @{
            "apikey" = $apiKey
        }
    }
}

try {
    $body = $config | ConvertTo-Json -Depth 5
    $result = Invoke-RestMethod -Uri "$baseUrl/webhook/set/$instanceName" `
        -Headers @{"apikey"=$apiKey; "Content-Type"="application/json"} `
        -Method POST `
        -Body $body
        
    Write-Host "✓ Webhook configurado com sucesso!" -ForegroundColor Green
    Write-Host "  URL: $webhookUrl" -ForegroundColor White
    Write-Host "  Auth Header: Configurado" -ForegroundColor White
} catch {
    Write-Host "✗ Erro ao configurar webhook: $_" -ForegroundColor Red
}

Write-Host "`n===== REPARO CONCLUÍDO =====" -ForegroundColor Cyan
Write-Host "Agora a instância deve receber mensagens normalmente." -ForegroundColor Cyan
Write-Host "`nPressione Enter para fechar esta janela..." -ForegroundColor Yellow
Read-Host
