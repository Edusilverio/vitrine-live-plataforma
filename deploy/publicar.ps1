# Publica (ou atualiza) a plataforma no Cloud Run. Rodar da raiz do projeto:
#   powershell -ExecutionPolicy Bypass -File deploy\publicar.ps1
# O build acontece no Cloud Build (nao precisa de Docker nem de npm no computador).
# O .env.local NAO sobe (ver .gcloudignore): segredos vem do Secret Manager.
# Previa (sem trocar a versao no ar): powershell -ExecutionPolicy Bypass -File deploy\publicar.ps1 -Previa
#   gera um endereco proprio (https://previa---...run.app). Para promover depois: deploy\promover-previa.ps1
# Relatorios com IA para mais alguem alem do root (teste ou piloto): -IaEmails "a@x.com,b@x.com"
param([switch]$Previa, [string]$IaEmails = "")

$ErrorActionPreference = "Continue"
$PROJETO  = "seu-projeto"
$REGIAO   = "southamerica-east1"
$SERVICO  = "plataforma"
$SA_EMAIL = "leitura-dashboards@$PROJETO.iam.gserviceaccount.com"

$envLocal = @{}
Get-Content ".env.local" | Where-Object { $_ -match "^\s*([A-Z0-9_]+)\s*=\s*(.*)$" } | ForEach-Object {
  $null = $_ -match "^\s*([A-Z0-9_]+)\s*=\s*(.*)$"; $envLocal[$Matches[1]] = $Matches[2].Trim()
}
$email = $envLocal["VL_ADMIN_EMAIL"]; $nome = $envLocal["VL_ADMIN_NOME"]
if (-not $email) { Write-Host "ERRO: VL_ADMIN_EMAIL vazio no .env.local" -ForegroundColor Red; exit 1 }

# Variaveis em arquivo YAML (o gcloud.cmd passa pelo cmd.exe, que estraga virgulas, espacos e "|").
$varsArq = [IO.Path]::GetTempFileName()
$linhas = @(
  "FONTE_DADOS: 'gcp'", "BQ_PROJETO: '$PROJETO'", "BQ_LOCAL: '$REGIAO'", "BQ_DATASET_EXTRACAO: 'tiktok_lives'", "BQ_CACHE_MIN: '30'",
  "VL_ADMIN_EMAIL: '$email'", "VL_ADMIN_NOME: '$nome'",
  # Consultas da IA com conta propria, so leitura no BigQuery (sem Firestore)
  "IA_CONTA: 'ia-relatorios@$PROJETO.iam.gserviceaccount.com'"
)
if ($IaEmails) { $linhas += "IA_EMAILS: '$IaEmails'" }
# Login com Google (opcional): ID do cliente no .env.local; o segredo vem do Secret Manager.
$googleId = $envLocal["GOOGLE_CLIENT_ID"]
$segredos = "AUTH_SECRET=vl-auth-secret:latest,VL_ADMIN_SENHA_HASH=vl-admin-senha-hash:latest"
if ($googleId) {
  $dominio = $envLocal["GOOGLE_DOMINIO"]; if (-not $dominio) { $dominio = "vitrinelive.demo" }
  $linhas += "GOOGLE_CLIENT_ID: '$googleId'", "GOOGLE_DOMINIO: '$dominio'"
  $segredos += ",GOOGLE_CLIENT_SECRET=vl-google-client-secret:latest"
}
[IO.File]::WriteAllText($varsArq, ($linhas -join "`n") + "`n")

$extra = @(); if ($Previa) { $extra = @("--no-traffic", "--tag", "previa") }

gcloud run deploy $SERVICO `
  --project $PROJETO --region $REGIAO --source . `
  --service-account $SA_EMAIL `
  --no-invoker-iam-check `
  --env-vars-file $varsArq `
  --set-secrets $segredos `
  --memory 1Gi --cpu 1 --min-instances 0 --max-instances 3 --concurrency 40 --timeout 600 `
  --labels "app=plataforma,time=dados" `
  @extra

$codigo = $LASTEXITCODE
Remove-Item $varsArq -Force
if ($codigo -eq 0) {
  $url = gcloud run services describe $SERVICO --project $PROJETO --region $REGIAO --format "value(status.url)"
  Write-Host "`nNo ar: $url" -ForegroundColor Green
}
