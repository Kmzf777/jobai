# Script para reconfigurar o webhook da Evolution API

$apiKey = "9791b90c-6694-4057-8fd6-da9a8ce619c5"
$instanceName = "agentvistra"
$baseUrl = "http://localhost:8080"
$webhookUrl = "http://localhost:6969/webhook/message"

Write-Host "===== Configuração do Webhook da Evolution API =====" -ForegroundColor Cyan

# 1. Verificar instância
Write-Host "`n1. Verificando instância '$instanceName'..." -ForegroundColor Yellow
try {
    $instances = Invoke-RestMethod -Uri "$baseUrl/instance/fetchInstances" -Headers @{"apikey"=$apiKey} -Method GET
    Write-Host "✓ Instância encontrada" -ForegroundColor Green
} catch {
    Write-Host "✗ Erro ao buscar instância: $_" -ForegroundColor Red
    exit 1
}

# 2. Verificar webhook atual
Write-Host "`n2. Verificando webhook atual..." -ForegroundColor Yellow
try {
    $currentWebhook = Invoke-RestMethod -Uri "$baseUrl/webhook/find/$instanceName" -Headers @{"apikey"=$apiKey} -Method GET
    Write-Host "Webhook atual:" -ForegroundColor Cyan
    Write-Host "  URL: $($currentWebhook.url)" -ForegroundColor White
    Write-Host "  Enabled: $($currentWebhook.enabled)" -ForegroundColor White
    Write-Host "  Events: $($currentWebhook.events -join ', ')" -ForegroundColor White
} catch {
    Write-Host "Nenhum webhook configurado" -ForegroundColor Yellow
}

# 3. Configurar webhook
Write-Host "`n3. Configurando novo webhook..." -ForegroundColor Yellow
$webhookConfig = @{
    url = $webhookUrl
    enabled = $true
    events = @("MESSAGES_UPSERT")
    webhookByEvents = $true
    webhookBase64 = $false
} | ConvertTo-Json

try {
    $result = Invoke-RestMethod -Uri "$baseUrl/webhook/set/$instanceName" `
        -Headers @{"apikey"=$apiKey} `
        -Method POST `
        -ContentType "application/json" `
        -Body $webhookConfig
    
    Write-Host "✓ Webhook configurado com sucesso!" -ForegroundColor Green
    Write-Host "  URL: $webhookUrl" -ForegroundColor White
} catch {
    Write-Host "✗ Erro ao configurar webhook: $_" -ForegroundColor Red
    Write-Host "Response: $($_.Exception.Response)" -ForegroundColor Red
    exit 1
}

# 4. Verificar nova configuração
Write-Host "`n4. Verificando nova configuração..." -ForegroundColor Yellow
try {
    $newWebhook = Invoke-RestMethod -Uri "$baseUrl/webhook/find/$instanceName" -Headers @{"apikey"=$apiKey} -Method GET
    Write-Host "✓ Webhook verificado:" -ForegroundColor Green
    Write-Host "  URL: $($newWebhook.url)" -ForegroundColor White
    Write-Host "  Enabled: $($newWebhook.enabled)" -ForegroundColor White
    Write-Host "  Events: $($newWebhook.events -join ', ')" -ForegroundColor White
} catch {
    Write-Host "✗ Erro ao verificar webhook: $_" -ForegroundColor Red
    exit 1
}

# 5. Testar endpoint do webhook
Write-Host "`n5. Testando endpoint do webhook..." -ForegroundColor Yellow
try {
    $testResult = Invoke-RestMethod -Uri "http://localhost:6969/webhook/test" -Method GET
    Write-Host "✓ Endpoint respondendo:" -ForegroundColor Green
    Write-Host "  Status: $($testResult.status)" -ForegroundColor White
    Write-Host "  Message: $($testResult.message)" -ForegroundColor White
    Write-Host "  Buffer Size: $($testResult.bufferSize)" -ForegroundColor White
} catch {
    Write-Host "✗ Erro ao testar endpoint: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`n===== Configuração concluída com sucesso! =====" -ForegroundColor Green
Write-Host "`nAgora o webhook está configurado para receber mensagens." -ForegroundColor Cyan
Write-Host "Envie uma mensagem no WhatsApp para testar." -ForegroundColor Cyan
