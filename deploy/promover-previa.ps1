# Coloca no ar a versao publicada como previa (deploy\publicar.ps1 -Previa).
#   powershell -ExecutionPolicy Bypass -File deploy\promover-previa.ps1
$PROJETO = "seu-projeto"; $REGIAO = "southamerica-east1"; $SERVICO = "plataforma"
$rev = gcloud run services describe $SERVICO --project $PROJETO --region $REGIAO --format "value(status.traffic.filter(tag=previa).extract(revisionName).flatten())"
if (-not $rev) { $rev = (gcloud run services describe $SERVICO --project $PROJETO --region $REGIAO --format json | ConvertFrom-Json).status.traffic | Where-Object { $_.tag -eq "previa" } | Select-Object -ExpandProperty revisionName }
if (-not $rev) { Write-Host "Nenhuma previa encontrada." -ForegroundColor Red; exit 1 }
gcloud run services update-traffic $SERVICO --project $PROJETO --region $REGIAO --to-revisions "$rev=100"
if ($LASTEXITCODE -eq 0) { Write-Host "No ar: $rev" -ForegroundColor Green }
