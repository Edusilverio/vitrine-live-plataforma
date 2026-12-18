# Troca a senha do acesso principal (VL_ADMIN_EMAIL) no .env.local E na plataforma publicada.
# Rodar da raiz do projeto, no PowerShell (nao no cmd):
#   powershell -ExecutionPolicy Bypass -File deploy\trocar-senha-principal.ps1
# A senha e digitada sem aparecer na tela e nunca e gravada em texto: so o hash bcrypt.

$ErrorActionPreference = "Continue"
$PROJETO = "seu-projeto"; $REGIAO = "southamerica-east1"; $SERVICO = "plataforma"; $SEGREDO = "vl-admin-senha-hash"

function Ler-Senha($rotulo) {
  $s = Read-Host $rotulo -AsSecureString
  [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}
$senha = Ler-Senha "Nova senha (min. 10 caracteres, letras e numeros)"
$conf  = Ler-Senha "Repita a nova senha"
if ($senha -ne $conf) { Write-Host "As senhas nao conferem." -ForegroundColor Red; exit 1 }
if ($senha.Length -lt 10 -or $senha -notmatch "[a-zA-Z]" -or $senha -notmatch "[0-9]") {
  Write-Host "Senha fraca: use pelo menos 10 caracteres, com letras e numeros." -ForegroundColor Red; exit 1
}

# Hash bcrypt em base64 (a senha vai por variavel de ambiente, nao aparece na linha de comando)
$env:VL_SENHA_NOVA = $senha
$hash = node -e "const b=require('bcryptjs');process.stdout.write(Buffer.from(b.hashSync(process.env.VL_SENHA_NOVA,12)).toString('base64'))"
Remove-Item Env:VL_SENHA_NOVA; $senha = $null; $conf = $null
if (-not $hash) { Write-Host "Falha ao gerar o hash (rode da raiz do projeto)." -ForegroundColor Red; exit 1 }

# 1. .env.local (uso local)
$linhas = Get-Content ".env.local" | ForEach-Object { if ($_ -match "^\s*VL_ADMIN_SENHA_HASH\s*=") { "VL_ADMIN_SENHA_HASH=$hash" } else { $_ } }
[IO.File]::WriteAllText((Resolve-Path ".env.local"), (($linhas -join "`n") + "`n"))
Write-Host ".env.local atualizado"

# 2. Secret Manager + nova revisao no Cloud Run (para o servidor ler a versao nova do segredo)
$tmp = [IO.Path]::GetTempFileName(); [IO.File]::WriteAllText($tmp, $hash)
gcloud secrets versions add $SEGREDO --project $PROJETO --data-file $tmp | Out-Null
$ok = $LASTEXITCODE; Remove-Item $tmp -Force
if ($ok -ne 0) { Write-Host "Falha ao gravar o segredo (gcloud auth login?)." -ForegroundColor Red; exit 1 }
Write-Host "Segredo $SEGREDO atualizado"
$versao = Get-Date -Format "yyyyMMddHHmmss"
gcloud run services update $SERVICO --project $PROJETO --region $REGIAO --update-env-vars "VL_SENHA_VERSAO=$versao" | Out-Null
if ($LASTEXITCODE -eq 0) { Write-Host "Pronto: a nova senha ja vale na plataforma publicada." -ForegroundColor Green }
