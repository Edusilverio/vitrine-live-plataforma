# Vitrine Live · Plataforma

Plataforma web de uma agência de live commerce (fictícia) que opera lives no TikTok Shop para marcas e lojas de shopping. Junta num lugar só os **resultados das lives** (GMV, audiência, conversão, tráfego, produtos, vídeos e lojas) e a **operação dos estúdios** (agenda, equipe, solicitações, pós-live, alertas e performance).

Este repositório é uma versão de demonstração: **todos os nomes, marcas, pessoas e números são fictícios**, gerados por um script. O código é o mesmo da versão que roda em produção com BigQuery e Firestore; aqui, um modo demo troca os dois por arquivos locais.

![Visão geral](docs/telas/visao-geral.png)

## Rodar a demonstração

Requisito: Node 20.9 ou mais novo. Não precisa de conta no Google Cloud.

```bash
npm install
npm run dev          # gera os dados fictícios na primeira vez e abre em http://localhost:3000
```

Na tela de login aparecem os acessos de exemplo (senha `demo1234` para todos):

| Acesso | O que vê |
|---|---|
| `admin@vitrinelive.demo` | tudo, inclusive usuários e perfis |
| `operacoes@vitrinelive.demo` | agenda, estúdios, equipe, pós-live, painel da operação |
| `comercial@vitrinelive.demo` | dashboards e solicitações de live |
| `estudio@vitrinelive.demo` | pós-live dos estúdios em que trabalha |
| `cliente@vitrinelive.demo` | só os dados da própria marca |

`npm run demo:dados` gera os dados de novo. As datas são relativas ao dia de hoje: sempre há lives de ontem, a agenda da semana e o histórico dos últimos meses.

## O que tem

**Resultados (dados do TikTok Shop)**
- Visão geral executiva com variação contra o período anterior, GMV por fonte (live, vídeo, vitrine), funil e mapa de horários.
- Vendas e conversão, audiência, eficiência operacional (GMV por hora, ocupação), carteira de contas.
- Creators, lives (com o painel de cada live: tráfego, seguidores, GMV Max, produtos e público), lojas, produtos e vídeos.
- Catálogo de KPIs: definição, fórmula e fonte de cada métrica, usado pelas próprias telas.
- Exportação de qualquer página para Excel e PDF.

**Operação dos estúdios**
- Cadastros de estúdios (expediente, capacidade), equipe, marcas e feriados.
- Agenda por dia, semana ou lista, com bloqueios de horário, histórico de alterações e comentários.
- Solicitações de live, alteração e cancelamento, com pré-reserva do horário.
- Pós-live: feedback da equipe e ocorrências, com prazo.
- Painel da operação, alertas com prazo (equipe a definir, feedback atrasado) e performance da equipe.
- Agenda × TikTok: liga cada live da agenda à live real no TikTok pelo horário e pela conta.

**Acesso**
- Login por e-mail e senha (bcrypt, sessão JWT em cookie httpOnly) e, em produção, login com Google.
- Perfis editáveis com permissões por ação e por estúdio; o cliente só enxerga as próprias contas, e as consultas já filtram por escopo no servidor.
- Modo férias, senha provisória no primeiro acesso, limite de tentativas.

Em produção há também um assistente de relatórios com IA (Gemini no Vertex AI) e a exportação para o Google Sheets, desligados na demo porque dependem do Google Cloud.

| Agenda | Painel da operação |
|---|---|
| ![Agenda](docs/telas/agenda.png) | ![Painel da operação](docs/telas/painel-operacao.png) |

## Arquitetura

- **Next.js 16** (App Router, Server Components e Server Actions), **React 19**, **TypeScript**, **Tailwind 4** e Recharts.
- **Dados de resultado:** BigQuery, somente leitura. As tabelas são carregadas todo dia pelo [coletor](https://github.com/Edusilverio/vitrine-live-coletor) (repositório à parte), que exporta as telas do TikTok Shop Partner Center. Consultas parametrizadas no servidor, com cache em memória.
- **Dados da operação e usuários:** Firestore, acessado pela API REST com a identidade do próprio servidor (sem chave baixada).
- **Hospedagem:** Cloud Run (imagem do `Dockerfile`), segredos no Secret Manager. Scripts em `deploy/`.
- **Modo demo** (`FONTE_DADOS` diferente de `gcp`, o padrão):
  - o Firestore vira um arquivo JSON (`.demo/firestore.json`) com as mesmas operações (`src/lib/demo/armazem.ts`);
  - o BigQuery vira um banco **DuckDB** local (`.demo/dados.duckdb`). As consultas são as mesmas da produção, e um tradutor converte o dialeto do BigQuery para o do DuckDB (`src/lib/demo/tradutor.ts`);
  - `scripts/gerar-demo.mjs` cria os dois a partir de uma semente por data.

```
src/
  app/login/           login (senha e Google)
  app/(painel)/        páginas protegidas: resultados, agenda, estúdios, usuários
  components/          interface e gráficos
  lib/auth/            usuários, perfis, permissões, sessão
  lib/bq/              cliente do BigQuery (ou DuckDB na demo) + cache
  lib/gcp/             Firestore, Drive
  lib/dados/           consultas e regras (macro, lojas, agenda, operação, pós-live...)
  lib/demo/            modo demonstração
  lib/metricas.ts      catálogo de KPIs
  proxy.ts             proteção das rotas
```

Decisões que valem para o projeto todo:
- Taxas sempre ponderadas (soma dos numeradores ÷ soma dos denominadores), nunca média de taxas.
- Datas no fuso de São Paulo.
- A plataforma nunca grava nas tabelas da extração; o que ela produz vai para o Firestore ou para um dataset próprio.

## Rodar com o Google Cloud

Com `FONTE_DADOS=gcp` a plataforma usa o BigQuery e o Firestore de verdade. Copie `.env.example` para `.env.local`, preencha e faça `gcloud auth application-default login`.

| Variável | O que é |
|---|---|
| `FONTE_DADOS` | `gcp` para usar os serviços do Google Cloud |
| `AUTH_SECRET` | segredo da sessão (32 caracteres ou mais) |
| `VL_ADMIN_EMAIL`, `VL_ADMIN_NOME`, `VL_ADMIN_SENHA_HASH` | acesso principal (fora do banco); o hash sai de `npm run senha -- "senha"` |
| `BQ_PROJETO`, `BQ_LOCAL`, `BQ_DATASET_EXTRACAO` | projeto, região e dataset da extração |
| `FIRESTORE_PROJETO`, `FIRESTORE_BANCO` | opcionais (padrão: o projeto do BigQuery e `(default)`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DOMINIO` | login com Google (opcional) |

Publicar no Cloud Run: `deploy/configurar-gcp.ps1` uma vez (APIs, conta de serviço só de leitura, Firestore, segredos) e `deploy/publicar.ps1` a cada versão (build no Cloud Build; `-Previa` publica uma prévia sem tráfego).

O que está previsto e ainda não foi feito está em [docs/planejamento.md](docs/planejamento.md).
