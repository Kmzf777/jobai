
$port = 6969
$process = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess -Unique

if ($process) {
    Write-Host "Matando processo $process que esta usando a porta $port..."
    Stop-Process -Id $process -Force
    Write-Host "Porta $port liberada com sucesso!"
} else {
    Write-Host "Nenhum processo encontrado usando a porta $port."
}
