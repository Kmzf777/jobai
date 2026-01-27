
$body = @{
    event = "messages.upsert"
    instance = "agentvistra"
    data = @{
        key = @{
            remoteJid = "5534996652412@s.whatsapp.net"
            fromMe = $false
            id = "TEST_PS_001"
        }
        pushName = "Tester PowerShell"
        message = @{
            conversation = "Ola Julia, gostaria de saber mais sobre a VistraIA"
        }
        messageType = "conversation"
        messageTimestamp = 1706018000
    }
} | ConvertTo-Json -Depth 5

Write-Host "Sending payload:"
Write-Host $body

try {
    $response = Invoke-RestMethod -Uri "http://localhost:6969/webhook/message" -Method Post -Body $body -ContentType "application/json"
    Write-Host "Success!"
    Write-Host $response
} catch {
    Write-Host "Error:"
    Write-Host $_.Exception.Response.StatusCode.value__
    $stream = $_.Exception.Response.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($stream)
    $responseBody = $reader.ReadToEnd()
    Write-Host $responseBody
}
