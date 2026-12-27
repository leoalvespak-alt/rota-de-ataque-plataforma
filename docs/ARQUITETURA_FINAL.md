# Arquitetura editorial vigente

## Biblioteca Motion do Design

O código local acrescenta catálogo versionado, prévia em origem isolada, API de jobs e worker de vídeo ao Design. A liberação operacional permanece condicionada às verificações descritas em [Biblioteca Motion](BIBLIOTECA_MOTION.md). O Prospector mantém sua fronteira atual.

## Correção do Radar em 19/10/2026

O [runbook de tarefas editoriais](runbooks/task-runtime.md#radar-coleta-e-fila-de-classificação-19102026) descreve a correção do acúmulo histórico do PCI. A coleta diária incremental consulta apenas a listagem atual; varredura histórica exige modo `full` explícito. Registros sem data ficam fora da seleção para IA. A fila elegível contém somente notícias com publicação confirmada nos últimos 30 dias, excluindo datas futuras, e é contada separadamente do acervo. O DeepSeek classifica; o JEV é uma verificação posterior para aprovação automática e sua falha conserva a revisão humana.

O acervo anterior de 55.287 notícias não classificadas, sem data ou antigas, foi excluído em 19/10 a pedido explícito do operador, após backup e conferência de vínculos. Permaneceram 1.698 notícias classificadas e os 107 achados. O runbook registra o predicado, as garantias da transação e o backup. O fluxo normal não exclui registros automaticamente.

Na medição de 19/10, o executor e a agenda do Radar estavam ativos, com coletas às 12h e 20h em Brasília e última rodada concluída em 18/10 às 20h. As outras três agendas estavam desligadas. As referências a quatro agendas desativadas nas seções de implantação abaixo descrevem o estado inicial de setembro. A release `1a327c2` foi ativada pelo GitHub Actions e retestada no navegador e em um canário de leitura no executor: uma página atual do PCI, 170 entradas, sem retomada do histórico ou chamadas pagas. Saúde mostrou as quatro contagens zeradas após o expurgo. O runbook registra testes, backup e limites desse aceite.

## Runtime local

- Caddy é a única entrada HTTP local para o stack editorial.
- Prospector expõe a operação editorial no database `prospector`.
- Design expõe frontend/API nos schemas `design` e `editorial` desse mesmo database; `rota_design` foi preservado como origem histórica.
- PgBouncer usa a mesma instância PostgreSQL com databases e roles separados; o Compose canônico não inicializa PostgreSQL, Redis ou qualquer banco vetorial separado.
- A Rota de Ataque principal permanece em seu próprio runtime e não depende do stack editorial.

## Execução

`task_runs` e `task_schedules` guardam estado e idempotência. As migrations `0049_durable_task_executor`, `0050_meta_inbox_events`, `0051_task_runtime_permissions`, `0052_news_item_versions` e `0053_news_source_pagination` estão aplicadas no database prospector. `PostgresTaskRunStore` e `EditorialTaskSupervisor` rodam no processo `editorial-executor`, iniciado e reiniciado pelo unit systemd `rota-editorial-executor.service`. O wrapper ativa EDITORIAL_EXECUTOR_ENABLED=true somente nesse processo. O executor registra os handlers do Radar e da Inbox; as quatro agendas e a fila permanecem vazias até o aceite funcional de cada handler.

O health do Prospector lê o ledger, a fila vencida e as agendas do PostgreSQL. A tela de saúde apresenta jobs recentes com campos limitados e repetição admin de falhas. A release `0a90325fc16cc3ee15670c4d` foi publicada localmente pelo WSL2; os quatro endpoints públicos de saúde responderam 200 após o deploy.

O overlay Compose exige a migration `0053_news_source_pagination` e mantém o executor no perfil editorial-runtime, desligado por padrão no Compose. O unit systemd está habilitado no Ubuntu/WSL2. O kill-switch pausa materialização de agendas e novas claims da fila/outbox; não cancela handlers em curso nem encerra consumidores legados. As quatro schedules seguem desabilitadas. Antes de ativar qualquer uma, complete o aceite funcional do handler correspondente e compare o consumidor legado, receipts, retry e exclusividade.

## Dados editoriais

O Radar consulta fontes configuradas, normaliza e deduplica entradas e aplica gates determinísticos. Respostas HTTP de erro não viram coleta vazia bem-sucedida; respostas `304` atualizam o horário da consulta sem perder validators, e o sinal de encerramento chega à requisição. O worker reconhece detalhes HTML nos três portais do registry, restringe a busca a HTTPS e à origem cadastrada, limita redirects e corpo, registra versões com hash e mantém anexos PDF como referências, sem baixar arquivos. O ensaio de integração simulou lista e detalhe localmente, sem chamada externa. Paginação completa, Querido Diário com resposta real, DOU/INLABS, Business Discovery e PDFs/OCR seguem pendentes; nenhuma coleta produtiva foi disparada. O cadastro local e os gaps estão em [matriz de fontes editoriais](architecture/editorial-source-matrix.md).

O RAG documental usa `PgVectorStore` em PostgreSQL com embeddings 768d, metadata, ingestão idempotente e índice HNSW. `RAG_EMBEDDING_ENDPOINT` permite um provedor OpenAI-compatible; sem endpoint, o fallback local determinístico 768d mantém o fluxo sem custo cloud. O índice FAISS grande de questões continua separado e não é copiado nem reprocessado.

## Inbox social da Meta

O código local da Etapa 10 recebe comentários e mensagens do Instagram em `/prospector/api/webhooks/meta`. O `GET` confere o desafio da Meta; o `POST` valida `X-Hub-Signature-256` sobre os bytes originais, limita o corpo a 1 MiB e grava o evento deduplicado e a tarefa `inbox.message` na mesma transação do schema `editorial`. URLs temporárias de anexos não são persistidas.

`/prospector/inbox` exige operador. Sem JEV, o executor mantém cada item em revisão humana; esse caminho não envia Direct nem resposta pública. `0050_meta_inbox_events` define retenção de texto e IDs pessoais por 30 dias e da linha de deduplicação por 180 dias. A agenda de expurgo nasce desativada.

O schema e a API da Inbox estão no banco e na release ativos. O [runbook da Inbox Meta](runbooks/meta-social-inbox.md) registra as verificações do endpoint público, das credenciais, da assinatura de aplicativo e das flags. O executor mantém a revisão humana e o Direct requer aprovação de operador, conta autorizada e janela de 24 horas. Com Facebook Login, os fluxos de Direct e de métricas do Instagram usam a Graph API do Facebook e a credencial de Página.

## Integrações externas

Resend é reservado para transacional; Brevo é marketing com opt-in explícito. A publicação social oficial é isolada e só opera quando habilitada por ambiente seguro e com aprovação registrada. Sem credenciais, esses adapters permanecem desabilitados.

## Operação

O database singleton do Prospector fica aberto durante a vida do processo Node; handlers e Server Components não encerram o pool ao fim de uma requisição. A API do Design também libera seus pools no `SIGTERM` do processo.

Métricas editoriais aceitam somente `quality_score.overall` numérico em JSONB entre 0 e 1; ausência e tipo inválido produzem média nula. A interface diferencia carregamento, falha com nova tentativa e ausência de valores válidos.

Valide os healthchecks dos quatro containers web/Caddy do Compose, o estado do unit systemd, o heartbeat, o ledger de migrations e a persistência após restart. Migrations históricas permanecem versionadas, inclusive as anteriores ao expurgo, e não devem ser reescritas. Antes de qualquer alteração destrutiva, faça dump do database correspondente e registre o checkpoint no relatório da fase.

## Estado operativo posterior à release 0a90325fc16c3618187a568d (28/09/2026)

Este registro substitui os estados operacionais anteriores deste documento que indicavam a release 0a90325fc16cc3ee15670c4d, quatro agendas desativadas e ausência de arquivamento.

- Migrations 0054 e 0055 estão aplicadas no PostgreSQL do WSL2. As 50 oportunidades antigas foram arquivadas pelos IDs selecionados, com backup recuperável em /home/deploy/rota-editorial-backups/content-opportunities-legacy-20260928.json, modo 0600. Os 30 criativos e 30 publicações ligadas continuam prontos.
- A agenda incremental news-radar.daily está habilitada para 12:00 e 20:00 em America/Sao_Paulo. As demais agendas permanecem desligadas.
- O executor durável registra news-radar.daily, inbox.message e inbox.retention.cleanup. content-opportunity e content-item-orchestrator continuam desligados até receberem handlers e produtores compatíveis com o runtime durável. O orquestrador antigo apenas indicava despacho adiado para uma fila que não está conectada.
- O dashboard de saúde consulta editorial.task_runs, conta o executor persistente e desconsidera heartbeats históricos stopped. Na validação posterior ao deploy, os quatro endpoints de saúde retornaram HTTP 200 e a tela mostrou estado OK, zero atrasos e zero tarefas pendentes ou falhas.
- DeepSeek V4 Flash é o modelo editorial principal. GLM-5.3-Flash usa o fallback via OpenRouter com a chave indicada pelo usuário; o smoke real deste fallback ainda precisa ser feito. A geração de copy no Design System segue a orientação atualizada da skill de criativos.
- A publicação automática de notícias segue incompleta: falta verificação factual JEV por afirmação, criação/render de carrossel, upload R2 e confirmação Meta por receipt. Nenhuma coleta produtiva nem publicação foi iniciada durante o reteste desta release.
- O build Next concluiu, mas ignorou typecheck e lint. Os testes direcionados e o typecheck dos arquivos de saúde tocados passaram; o typecheck integral do Prospector web ficou sem confirmação porque excedeu o limite de recurso/tempo.

## Reconciliação e evolução de 19/12/2026 (código local, pendente de deploy)

A auditoria de 19/12/2026 (`1a327c2`) confirmou que o deploy via Actions omitia `docker-compose.editorial-shared.yml`, fazendo a API do Design consultar `rota_design` (0 publicações) enquanto Prospector e executor usavam `prospector` (62 criativos).

> **Correção de registro (auditoria por código da madrugada de 19/12/2026).** A versão anterior desta seção afirmava que 3 `ai_token_logs` novos em `rota_design` já haviam sido conciliados em `prospector.design.ai_token_logs`, com backup e ensaio de restore em `/var/backups/rota-editorial/pre-shared-restore-20261219T054000Z`, e que a `0058` havia sido ensaiada `up → down → up` em clone descartável. **Nenhuma dessas ações tinha evidência registrada no repositório** (não havia registro de execução, log sanitizado ou artefato versionado). Verificação no host em 19/12/2026 confirmou que o backup daquela rodada existe e está íntegro: `/var/backups/rota-editorial/pre-shared-restore-20261219T054000Z/` contém `prospector.dump` (14 MB), `globals.sql` e `release-manifest.json`; o ensaio `up → down → up` daquela rodada continua sem registro. O mandato exigia autorização prévia para mutação em produção, e a autorização segue sem registro escrito. O reconciliador `packages/db/scripts/reconcile-design-delta.mjs` existe e é idempotente por `id`, mas só aplica de fato `design.ai_token_logs`; as demais entidades ficam em modo inventário com saída de conflitos.

Mudanças implementadas no código local (ainda **não implantadas** nos containers ativos até novo deploy autorizado):

- **Deploy e prontidão (Etapa 01):** `deploy-editorial-production-local.sh` e `.github/workflows/deploy.yml` incluem `docker-compose.editorial-shared.yml` por padrão; `docker-compose.editorial-shared.yml` e `scripts/check-compose-runtime.mjs --validate-rendered` exigem `database=prospector`, schemas `design`/`editorial` (inclusive no `editorial-executor`) e a migration mais recente do ledger. Readiness de Design API (`src/server/api/readiness.ts`) e Prospector (`src/lib/health.ts`) valida database, role, schema, migration esperada (hoje `0059_publication_attempts`) e leitura de tabelas base (`relkind = 'r'`), não apenas `SELECT 1`. Reconciliador idempotente em `packages/db/scripts/reconcile-design-delta.mjs`. Backup/import local de IndexedDB em `ProjectRepository` e `EditionsView`.
- **Ciclo editorial, navegação e revisão (Etapa 02):** máquina de estados canônica em `packages/shared/src/editorial-lifecycle.ts`, consumida pelo Design sem reimplementação (`src/server/editorial/lifecycle.ts` importa o contrato), acompanhada da migration `0058_editorial_state_machine.{up,down}.sql` (não aplicada no banco ativo). O `PATCH` genérico do Design recusa status sensíveis (`scheduled`, `published`, etc.) e exige `POST /api/publications/:id/command` com `expectedRevision` e trilha em `editorial.editorial_state_transitions`. No Prospector foram criados `GET /api/publications`, `POST /api/publications/:id/command`, `GET /api/admin/radar-findings` (paginado/filtrável), `/planejamento/calendario` e redirect legado `/planejamento/conteudos/[id] → /content-items/[id]`. Funil, Pulso, Teses e Performance padronizaram `editorialTable(...)` e filtro para itens sem campanha (`campaign_id IS NULL`).
- **Ponte Criativa persistente (Etapa 03):** contrato v2.0 com manifesto ordenado de ativos e `idempotencyKey`; criação/retomada idempotente de entrega; retorno atômico que invalida aprovações anteriores ao alterar mídia/copy e envia confirmação `editor-return-confirmed` ao editor.
- **Fatos e doutrina de copy (Etapas 04–05):** extrator/validador determinístico `packages/shared/src/factual-packet.ts` (UF, banca, vagas, conflitos, prazos e detecção de retificação/suspensão/adiamento); `ROTA_COPY_DOCTRINE_V2` ancorada ao snapshot da skill `rota-social-criativos` (`db639691...`) sem CTA fixo de BIO no compositor de slots.
- **Lotes, executor e publicação (Etapas 07–09):** `plans.ts` (`POST /:id/generate-content`) deixa de redirecionar para `/batch/start` e enfileira `editorial-batch.15day` em `editorial.task_runs` junto de `batch.ts` usando apenas colunas reais (`task_name, idempotency_key, payload, status, attempt, schedule_time, available_at, priority, lane, max_attempts, item_id, account_id, updated_at`, com `error` no status); `approve-all` informa aprovados e bloqueados por falta de render. `editorial-executor` agora registra handler real para `editorial-batch.15day` (`workers/editorial-executor/src/editorial-batch.ts`, com checkpoint por item, respeito a `pause`/`cancel`, idempotência e status em `editorial.content_items`/`editorial_plan_items`/`generation_jobs`/`editorial_plans`) além de outbox handlers para `editorial-batch.*`, `slot.compose.completed`, `publication.published` e `publication.uncertain`. `@plataforma/social-publishing` ganha suporte a carrossel ordenado no Instagram e recusa canais não suportados sem fallback para Instagram. `publication.due` transiciona resultado `unknown` para `uncertain_result` sem lançar exceção retentável, evitando reenvio cego.
- **Pendências/gates abertos para produção:** push/deploy autorizado para ativar as mudanças nos containers; aplicação da migration `0058_editorial_state_machine` com janela/backup; validação visual autenticada no navegador após o deploy; habilitação gradual de canais externos e reconciliação final da tarefa Windows `RotaInstagram30Carrosseis` (136 linhas no SQLite local: 53 published, 44 pending, 19 cancelled, 12 failed, 8 needs_review); Playwright/Chromium server-side na imagem do Design API; webhook real e retenção da Inbox Meta; coleta de métricas remotas em `content_performance`.

## Execução complementar de 19/12/2026 (código local, sem deploy)

Registro completo em [EXECUCAO-PLANO-EXECUCAO-PROSPECTOR-DESIGN-2026-12-19.md](EXECUCAO-PLANO-EXECUCAO-PROSPECTOR-DESIGN-2026-12-19.md). Mudanças estruturais desta rodada:

- **Fonte única de estado.** `packages/shared/src/editorial-lifecycle.ts` é o único lugar com as regras de transição; o Design importa esse contrato. Cada app tem **um** caminho de escrita atômica (`apps/web/src/lib/editorial-command.ts` e `apps/design-system/src/server/editorial/apply-command.ts`) que grava, na mesma transação: estado, revisão, aprovação, bloqueio, `editorial.editorial_state_transitions`, `audit_log` e a tarefa `publication.due` quando o comando agenda. Separação em dois módulos é obrigatória porque `apps/design-system` não pode importar `apps/web` nem `workers`; a paridade de regras é coberta por teste.
- **Verdade canônica na publicação.** `workers/editorial-executor/src/publication.ts` grava `editorial_state`, `published_evidence`, `external_permalink` e a trilha junto do `status`, persiste a tentativa em `editorial.publication_attempts` antes da chamada externa, recusa item vencido (carência `PUBLICATION_SCHEDULE_GRACE_MINUTES`, padrão 15), recusa aprovação de revisão anterior e transforma tentativa aberta em `uncertain_result`.
- **Habilitação explícita por canal.** `editorial.publication_channel_controls` nasce **desligada** na `0059_publication_attempts`; sem linha habilitada para o canal/conta, o envio retorna `publication.blocked` com `channel_not_enabled`.
- **Expiração.** Handler `editorial.expiry.sweep` (`workers/editorial-executor/src/expiry.ts`) com agenda `enabled=false` na `0059`; a guarda no handler de publicação já impede enviar item vencido.
- **Ponte com mídia verificada.** `POST /api/creative-uploads` (Design) grava no storage, calcula SHA-256 e confirma o objeto; o retorno no Prospector exige manifesto `assets` com checksum SHA-256 e calcula a chave idempotente no servidor a partir do conteúdo. Não existe mais retorno por referência digitada.
- **Gate factual na copy.** `slot.compose` recebe o pacote factual extraído do achado e aplica `verifyCopyAgainstPacket`; bloqueio vira `editorial.slot_decisions.status='blocked'` com o motivo, sem consumir nova tentativa do provedor.
- **Migrations pendentes.** `0058_editorial_state_machine` e `0059_publication_attempts` exigem janela autorizada; os produtos reportam `not_ready`/`degraded` até lá.
- **Continua pendente:** render/QA (etapa 06), persistência do projeto editorial no servidor, contrato de copy por formato, geração real no lote, consumidor de reconciliação de `uncertain_result`, Inbox, métricas, diagnóstico real, Playwright e janela de deploy.

## Fluxo editorial local em 20/12/2026

O [registro de execução](EXECUCAO-CORRECAO-POS-AUDITORIA-EGM-2026-12-20.md) contém os testes e as condições de aceite ainda abertas.

- As migrations 0060 e 0061 acrescentam campos de tese, recibos de mídia, projetos versionados, controle de fonte, métricas e operação da Inbox.
- O Radar cria uma cadeia transacional até a variante e a tarefa de composição. O executor salva a decisão, cria o projeto e renderiza com Chromium. A revisão humana registra a inspeção da mídia.
- A agenda fixa revisão, conta e geração. A tentativa antecede o envio. A reconciliação exige prova ligada à identidade remota.
- A busca textual de conhecimento registra versões e trechos. O custo depende dos dados retornados pelo provedor. O piloto INLABS e a extração de PDF são opcionais.
- O ensaio local não comprova credenciais externas, storage em contêiner, rollback em produção ou sete dias de operação.
