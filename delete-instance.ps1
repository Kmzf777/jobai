$baseUrl = "http://localhost:8080"
$apiKey = "9791b90c-6694-4057-8fd6-da9a8ce619c5"

try {
    Write-Host "Fetching instances..."
    $instances = Invoke-RestMethod -Uri "$baseUrl/instance/fetchInstances" -Headers @{"apikey" = $apiKey} -Method GET
    Write-Host "Current instances:"
    $instances | ConvertTo-Json | Write-Host

    $instanceToDelete = "agentvistra"
    $found = $instances | Where-Object { $_.instanceName -eq $instanceToDelete -or $_.name -eq $instanceToDelete }

    if ($found) {
        $id = $found.id
        Write-Host "`nFound instance '$instanceToDelete' with ID '$id'. Sending DELETE request with ID..."
        $response = Invoke-RestMethod -Uri "$baseUrl/instance/delete/$id" -Headers @{"apikey" = $apiKey} -Method DELETE
        Write-Host "`nResponse:"
        $response | ConvertTo-Json | Write-Host
        Write-Host "`nInstance deleted successfully." -ForegroundColor Green
    } else {
        Write-Host "`nInstance '$instanceToDelete' not found in the list." -ForegroundColor Yellow
    }
} catch {
    Write-Host "Error: $_" -ForegroundColor Red
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $respBody = $reader.ReadToEnd()
        Write-Host "Server Response: $respBody" -ForegroundColor Yellow
    }
}

