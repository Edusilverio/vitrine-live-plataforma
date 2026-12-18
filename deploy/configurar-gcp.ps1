# Configuração única do GCP para a Plataforma Vitrine Live (rodar uma vez, da raiz do projeto):
#   powershell -ExecutionPolicy Bypass -File deploy\configurar-gcp.ps1
# Pode rodar de novo sem problema: o que já existe é mantido.
# Pré-requisito: gcloud logado com uma conta que seja Owner (ou IAM Admin) do projeto: gcloud auth login

$ErrorActionPreference = "Continue"
$PROJETO  = "seu-projeto"
$REGIAO   = "southamerica-east1"
$SA       = "leitura-dashboards"
$SA_EMAIL = "$SA@$PROJETO.iam.gserviceaccount.com"
$DATASET  = "tiktok_lives"

function Passo($t) { Write-Host "`n== $t" -ForegroundColor Cyan }
function Falhou($t) { if ($LASTEXITCODE -ne 0) { Write-Host "ERRO: $t" -ForegroundColor Red; exit 1 } }

gcloud config set project $PROJETO | Out-Null

Passo "1/6 APIs (Cloud Run, Cloud Build, Artifact Registry, Firestore, Secret Manager)"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com `
  firestore.googleapis.com secretmanager.googleapis.com bigquery.googleapis.com
Falhou "ativar APIs"

Passo "2/6 Conta de servico $SA_EMAIL"
gcloud iam service-accounts describe $SA_EMAIL 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  gcloud iam service-accounts create $SA `
    --display-name "Plataforma Vitrine Live (dashboards)" `
    --description "Cloud Run da plataforma: le o BigQuery (tiktok_lives) e guarda usuarios no Firestore. Nao grava no BigQuery."
  Falhou "criar conta de servico"
} else { Write-Host "ja existe" }

Passo "3/6 Permissoes da conta de servico"
# Rodar consultas (o job roda no projeto; a leitura de dados e liberada so no dataset abaixo)
gcloud projects add-iam-policy-binding $PROJETO --member "serviceAccount:$SA_EMAIL" --role roles/bigquery.jobUser --condition None | Out-Null
Falhou "bigquery.jobUser"
# Firestore: ler e gravar documentos (cadastro de usuarios)
gcloud projects add-iam-policy-binding $PROJETO --member "serviceAccount:$SA_EMAIL" --role roles/datastore.user --condition None | Out-Null
Falhou "datastore.user"
# Leitura SO no dataset da extracao (nada de escrita, nada nos outros datasets)
$sql = 'GRANT `roles/bigquery.dataViewer` ON SCHEMA `' + $PROJETO + '.' + $DATASET + '` TO ''serviceAccount:' + $SA_EMAIL + ''''
bq query --location=$REGIAO --use_legacy_sql=false $sql
Falhou "dataViewer no dataset $DATASET"

Passo "4/6 Firestore (modo nativo, $REGIAO)"
$bancos = gcloud firestore databases list --format "value(name)" 2>$null
if (-not ($bancos -match "/databases/\(default\)$")) {
  gcloud firestore databases create --location $REGIAO --type firestore-native
  Falhou "criar Firestore"
} else { Write-Host "ja existe" }

Passo "5/6 Segredos (Secret Manager)"
# Le o .env.local sem mostrar valores na tela.
$envLocal = @{}
Get-Content ".env.local" | Where-Object { $_ -match "^\s*([A-Z0-9_]+)\s*=\s*(.*)$" } | ForEach-Object {
  $null = $_ -match "^\s*([A-Z0-9_]+)\s*=\s*(.*)$"; $envLocal[$Matches[1]] = $Matches[2].Trim()
}
function Gravar-Segredo($nome, $valor) {
  $tmp = [IO.Path]::GetTempFileName()
  [IO.File]::WriteAllText($tmp, $valor)   # sem quebra de linha no fim
  gcloud secrets describe $nome 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    gcloud secrets create $nome --replication-policy user-managed --locations $REGIAO --data-file $tmp | Out-Null
  } else {
    gcloud secrets versions add $nome --data-file $tmp | Out-Null
  }
  $ok = $LASTEXITCODE
  Remove-Item $tmp -Force
  if ($ok -ne 0) { Write-Host "ERRO ao gravar $nome" -ForegroundColor Red; exit 1 }
  gcloud secrets add-iam-policy-binding $nome --member "serviceAccount:$SA_EMAIL" --role roles/secretmanager.secretAccessor --condition None | Out-Null
  Write-Host "$nome ok"
}
# Segredo de sessao de producao: novo e aleatorio (diferente do local). So cria se ainda nao existir.
gcloud secrets describe vl-auth-secret 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  $bytes = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  Gravar-Segredo "vl-auth-secret" ([Convert]::ToBase64String($bytes))
} else { Write-Host "vl-auth-secret ja existe (mantido)" }
# Hash da senha do acesso principal: o mesmo do .env.local
if (-not $envLocal["VL_ADMIN_SENHA_HASH"]) { Write-Host "ERRO: VL_ADMIN_SENHA_HASH vazio no .env.local" -ForegroundColor Red; exit 1 }
Gravar-Segredo "vl-admin-senha-hash" $envLocal["VL_ADMIN_SENHA_HASH"]

Passo "6/6 Permissao do build (gcloud run deploy --source usa a conta padrao do Compute)"
$numero = gcloud projects describe $PROJETO --format "value(projectNumber)"
gcloud projects add-iam-policy-binding $PROJETO --member "serviceAccount:$numero-compute@developer.gserviceaccount.com" --role roles/run.builder --condition None | Out-Null
Falhou "run.builder"

Write-Host "`nPronto. Agora publique com: powershell -ExecutionPolicy Bypass -File deploy\publicar.ps1" -ForegroundColor Green
