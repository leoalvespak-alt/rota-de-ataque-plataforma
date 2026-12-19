# Runtime de tarefas editoriais

## Radar: coleta e fila de classificação, 19/10/2026

Estado medido antes da correção: executor ativo, agenda `news-radar.daily` habilitada às 12h e 20h em `America/Sao_Paulo`; última rodada de 18/10 às 20h concluída. As demais três agendas continuam desabilitadas. Os relatos de quatro agendas desligadas abaixo descrevem os ensaios de setembro.

O PCI acumulou registros porque a coleta incremental retomava o cursor histórico, que chegou à página 370. Dos 55.287 registros não classificados medidos, 55.238 estavam sem publicação conhecida e 49 fora dos últimos 30 dias. Nenhum era elegível naquele instante. O booleano `classified=false` sozinho não representa a fila disponível para IA.

Comportamento corrigido no código:

- `incremental`, usado pela agenda diária, consulta somente a listagem atual do PCI e encerra o cursor histórico. `full` conserva a paginação limitada com cursor para uma execução histórica explícita. Não usar `full` no agendamento diário.
- Até 30 detalhes por portal são consultados por rodada. O PCI incremental consulta a listagem sem validators condicionais, permitindo completar os detalhes de artigos atuais mesmo sem mudança de listagem. As regras existentes de retry, versões, origem HTTPS e tamanho continuam aplicadas.
- A IA recebe até 100 itens com data confirmada entre agora menos 30 dias e agora. Sem data, antigos e futuros permanecem armazenados fora dessa seleção. Não substituir publicação por horário de coleta, não apagar registros e não marcar registros como classificados sem uma decisão.
- `readNewsRadarBacklog` mede toda a fila elegível, registros sem data, antigos e futuros. `classificationPending` no resultado da tarefa passa a medir toda a fila elegível restante, em vez de apenas o lote de até 100. `classificationBacklog` registra as quatro contagens.
- `verificationDeferred` e `verificationDeferredReason` distinguem a verificação JEV da classificação. HTTP 402 é registrado como `insufficient_credits`; outras respostas falhas geram códigos limitados sem corpo do provider. Após 402, a rodada não faz novas chamadas JEV. A classificação continua e os achados permanecem em revisão humana.
- Saúde apresenta as contagens, a última coleta concluída e a pendência JEV da última rodada. Radar e fila de revisão exibem os achados mais recentes primeiro; relevância é critério secundário.

O acervo sem data não é uma fila autorizada para chamadas pagas. Artigos atuais podem receber data pela busca de detalhes nas próximas rodadas. Recuperação histórica adicional exige uma execução delimitada e sua própria avaliação de custo. O limite de 30 detalhes pode adiar parte da listagem; o resultado informa `detailsDeferredByLimit`.

Em 19/10, após pedido explícito do operador para excluir o acervo, foram removidas em transação 55.287 notícias não classificadas: 55.238 sem data e 49 com publicação anterior a 30 dias. O predicado foi `classified=false AND (published_at IS NULL OR published_at < now()-interval '30 days')`. O preflight confirmou zero tarefas em execução e zero achados vinculados aos alvos. A transação abortaria se a população mudasse ou se surgisse vínculo com achado. Permaneceram 1.698 notícias classificadas, zero notícias pendentes e os 107 achados existentes.

Backup anterior ao expurgo: `/var/backups/rota-editorial/pre-radar-history-delete-20261019T041802Z/prospector.dump`, diretório 0700 e dump 0600. `pg_restore --list` reconheceu o arquivo. SHA-256: `12309b96709748cbed85a478a9775cf1ec7404e97a32ab33e0cd586f3603bdda`. O dump completo permite recuperação administrativa; um restore deste arquivo específico ainda não foi ensaiado. Não houve reclassificação em massa, alteração de credenciais ou autorização de publicação.

O código corrigido está no commit `1a327c2`. O CI de qualidade, regressão do Design e migrations passou; o pipeline de imagens e deploy também concluiu com sucesso. Prospector web, Design web/API e executor receberam essa tag. O executor foi conferido `active/running`, `Result=success`, `NRestarts=0`, com um container da nova imagem. O readiness público/local do Prospector confirmou banco e migrations.

Reteste em produção: Saúde apresentou zero nas quatro categorias; Radar e a aba Radar da revisão colocaram o achado de 18/10 às 20h acima dos itens de 16/10 e 15/10. As telas foram examinadas no Edge e o Console não registrou erros ou avisos na amostra. O canário dentro da imagem ativa consultou o PCI sem persistência ou IA paga: uma página, 170 entradas atuais, cursor histórico nulo e paginação encerrada. A leitura do banco retornou `eligible=0`, `undated=0`, `stale=0`, `future=0`. O controle de JEV sem créditos foi coberto por testes HTTP 402, preservando revisão humana e classificação, sem nova chamada real ao provider.

Validação local: 55 testes do Radar, 18 testes do executor com PostgreSQL descartável e 12 contratos de migrations passaram; o script confirmou a remoção dos objetos descartáveis. Typechecks do Radar e do Prospector web passaram. O primeiro build revelou uma exportação `.js` incompatível com o consumidor Next; a consulta foi movida para o entrypoint existente do pacote DB e a repetição no CI passou. O hook de push do Design ficou sem progresso no Windows e foi dispensado de forma pontual; a suíte equivalente passou no CI. O restore do dump específico e a observação de uma próxima rodada agendada continuam pendentes; nenhuma coleta produtiva adicional, publicação ou reclassificação em massa foi disparada pelo reteste.

## Estado de implantação

O runtime inclui store PostgreSQL, leases, heartbeat, checkpoints, tentativas, recuperação após lease vencido, outbox transacional e supervisor por lanes. Em 28/09/2026, as migrations 0046 a 0053 foram aplicadas no database prospector do PostgreSQL no WSL2, com backup anterior à migration 0053 e ensaio em database descartável. As migrations do Design foram aplicadas no schema design, e 53 tabelas com 62 linhas foram transferidas de rota_design. A release local `0a90325fc16cc3ee15670c4d` está ativa; Design e Prospector usam o banco compartilhado. O unit `rota-editorial-executor.service` está habilitado e ativo, com heartbeat recente. Após o deploy, `NRestarts=0`; os quatro endpoints públicos de saúde responderam 200. O ensaio persistente deixou dois jobs sintéticos concluídos, zero jobs em execução ou na fila, outbox ativa vazia, quatro agendas desativadas e 262 notícias preservadas. A migration 0051 concede ao prospector_app os privilégios do runtime; a 0052 registra versões de detalhes em editorial.news_item_versions e concede grants ao prospector_app e ao prospector_reader; a 0053 guarda o cursor e a conclusão da paginação.

O Compose mantém EDITORIAL_EXECUTOR_ENABLED=false por padrão. A unidade systemd inicia deploy/run-editorial-executor.sh, que ativa essa variável só para o processo supervisionado. O código registra news-radar.daily, inbox.message e inbox.retention.cleanup; cada handler só deve receber jobs depois do aceite funcional do respectivo fluxo. As quatro schedules ficam desativadas e a fila permanece vazia até esses gates. O overlay Compose mantém o executor no perfil editorial-runtime, com TLS verificado pelo certificado público do PgBouncer montado em modo somente leitura e migration esperada `0053_news_source_pagination`.

## Ensaio PostgreSQL descartável no WSL2

Na raiz de `plataforma`, execute:

```powershell
rtk powershell -NoProfile -File .\scripts\test-task-runtime-disposable.ps1
```

O script cria um database e uma role com nomes aleatórios sob o prefixo `codex_task_runtime_test_`, conecta ao IP atual da distribuição WSL2 e os remove no `finally`. A conexão usa o IP da distribuição porque `localhost:5432` no Windows chega a outro serviço PostgreSQL. O ensaio não usa `prospector`, `rota_design`, `rota_ataque` ou qualquer database persistente.

Os testes cobrem idempotência de publicação, recuperação de lease e checkpoint, retry, separação de lanes, agenda, singleton/kill-switch, shutdown, outbox e um job do Radar com RSS local. As chamadas ao classificador externo ficam desligadas nesse fixture.

## Ensaio persistente controlado

Em 28/09/2026, a `PostgresTaskRunStore` e a `EditorialTaskSupervisor` da imagem ativa foram exercitadas no database persistente com handler sintético isolado para `editorial-batch.15day`. O teste não chama o handler de domínio, fontes, Inbox, retenção ou provider externo. Deixou duas linhas concluídas para auditoria: `6ffcdff8-0576-47a4-8586-5c4adf4723d0` falhou antes do checkpoint e retomou sem checkpoint; `45fb8fad-eaa2-445b-b973-1ec94ceecd28` falhou após salvar checkpoint e retomou com o mesmo valor. Ambos concluíram na tentativa 2 após a troca de processo. Nenhuma schedule foi habilitada e a outbox permaneceu vazia.

## Operação do supervisor

- A inicialização exige a migration configurada em EXPECTED_DB_MIGRATION, por padrão `0053_news_source_pagination`.
- A conexão com o PgBouncer usa sslmode=verify-full e sslrootcert apontando ao certificado público montado em /run/pgbouncer/server.crt. Não definir NODE_TLS_REJECT_UNAUTHORIZED.
- A liderança é mantida por advisory lock PostgreSQL; apenas o processo líder reivindica jobs.
- A fila ordena por prioridade, vencimento e criação. `heavy`, `publishing`, `inbound` e `default` têm limites separados.
- Cada claim aumenta a tentativa e define lease. O heartbeat estende o lease; checkpoints só são aceitos pelo proprietário atual.
- Conclusão da tarefa e gravação dos eventos da outbox ocorrem na mesma transação. Entregas devem ser idempotentes por `event_key`, pois uma falha depois do envio externo pode exigir repetição.
- O encerramento aguarda o tick e os handlers em curso. Ao exceder a tolerância, cancela o sinal dos handlers; o handler do Radar propaga esse sinal à coleta e ao classificador.

## Kill-switch e repetição manual

O kill-switch global do executor impede materialização de agendas, claims de novas tarefas e claims da outbox. Não cancela trabalho em curso. O controle não encerra o consumidor legado; mantenha o procedimento operacional próprio desse consumidor até a troca comprovada.

`POST /api/task-runs/[id]/retry` é restrito a admin, aceita apenas UUID de job falho, conserva o checkpoint, registra auditoria e acrescenta uma tentativa ao limite. Repetir um job não aprova nem autoriza publicação. Confirme a revisão editorial, o estado de aprovação e a idempotência antes de qualquer ação externa.

## Operação após o corte

O corte da Etapa 2 foi aplicado em 28/09/2026, com backup/restauração, marcador de transferência, migrations e validação do banco compartilhado registrados no relatório de execução. O executor exige a migration `0053_news_source_pagination`, que sucede a `0052_news_item_versions`.

Confira estado e heartbeat antes de qualquer restart. Só reinicie com `task_runs` sem itens em processamento; mantenha as agendas desligadas enquanto os handlers, fontes e canais não tiverem aceite funcional. Os comandos de operação no Ubuntu/WSL2 são:

```bash
sudo systemctl status rota-editorial-executor.service --no-pager
sudo journalctl -u rota-editorial-executor.service -n 50 --no-pager
sudo systemctl restart rota-editorial-executor.service
sudo systemctl stop rota-editorial-executor.service
```

O wrapper usa `docker compose run --rm --no-deps editorial-executor`; `compose run` não aceita `--no-build`. Antes de desativar qualquer consumidor legado, compare estado, receipts, retry e exclusividade de execução.

## Observabilidade

A tela de Saúde apresenta status, tentativa, lane, prioridade, checkpoint e presença de erro, sem expor payload ou texto integral de erro. `p95_latency_ms` fica nulo até que exista uma medição real. Falhas repetíveis voltam a `retry_scheduled`; ao atingir `max_attempts`, ficam `failed` e emitem evento de falha na outbox.

## Atualização de handlers e reconciliação (19/12/2026 — código local)

- O executor (`workers/editorial-executor/src/main.ts`) registra os handlers `news-radar.daily`, `editorial-batch.15day`, `slot.compose`, `publication.due`, `inbox.message` e `inbox.retention.cleanup`, e possui handlers de outbox para `editorial-batch.*`, `slot.compose.completed`, `publication.published` e `publication.uncertain`.
- `publication.due` não transforma mais retorno `unknown` da Meta/Threads em exceção retentável: grava `status='uncertain_result'` com `reconciliationId` em `external_ref` e emite `publication.uncertain` na outbox. Itens já em `uncertain_result` não são republicados automaticamente, e canais desconhecidos são recusados explicitamente.
- As rotas de lote do Design API (`POST /api/plans/:id/generate-content` e `POST /api/batch/start`) e o agendamento do Prospector (`POST /api/publications/:id/command`) enfileiram tarefas usando o schema real de `editorial.task_runs` (sem `destination`, sem `error_code` e sem gravar inteiro em `revision_id` UUID).
- O Compose compartilhado, os probes de readiness e o executor exigem a migration mais recente do ledger. O ensaio `up → down → up` da `0058` em clone descartável **não tem evidência anexada no repositório** e passa a constar como pendente de comprovação. As agendas `editorial-batch.15day`, `inbox.retention.cleanup`, `publication.due` e `editorial.expiry.sweep` permanecem desligadas no banco até o aceite funcional de cada fluxo.

## Execução complementar (19/12/2026 — código local, sem deploy)

- **Migration exigida:** `0059_publication_attempts`. Ela cria `editorial.publication_attempts`, `editorial.publication_channel_controls` (desligado por padrão), a agenda `editorial.expiry.sweep` (`enabled=false`) e amplia `editorial.slot_decisions.status` com `blocked`. O Compose, o `check-compose-runtime`, o readiness dos dois produtos e o executor passam a exigir essa versão; até a janela autorizada, a prontidão reporta `not_ready`/`degraded`.
- **Handlers registrados:** além dos anteriores, `editorial.expiry.sweep` (`workers/editorial-executor/src/expiry.ts`), com eventos de outbox `publication.blocked`, `publication.expired` e `editorial.expired`.
- **Tentativa antes do envio:** `publication.due` grava a tentativa (`started`) e marca `editorial_state='dispatching'` antes de chamar o provedor; no sucesso grava `published`, `published_evidence`, `external_permalink`, a trilha e o recibo da tentativa; em `unknown` grava `uncertain_result`, `container_id` e `state='uncertain'`. Tentativa `started` de execução anterior bloqueia reenvio e leva o item para `uncertain_result`.
- **Recusas explícitas:** item com `scheduled_for` anterior à carência (`PUBLICATION_SCHEDULE_GRACE_MINUTES`, padrão 15) vira `expired`; aprovação de revisão anterior vira `blocked` com `stale_approval`; canal sem linha habilitada em `publication_channel_controls` vira `blocked` com `channel_not_enabled`; canal desconhecido continua recusado sem fallback.
- **Habilitar canal:** inserir/atualizar a linha em `editorial.publication_channel_controls` para o `channel` e o `account_id` (a linha do canal inteiro usa o UUID nulo `00000000-0000-0000-0000-000000000000`) com `enabled=true`, `reason` e `updated_by` — sempre com autorização registrada e teste em conta de teste.
- **Ligar a expiração:** `UPDATE editorial.task_schedules SET enabled=true, next_run_at=now() WHERE task_name='editorial.expiry.sweep';` somente depois do aceite da fila.
- **Reconciliação:** o handler de outbox `publication.uncertain` enfileira `publication.reconcile` com atraso (`PUBLICATION_RECONCILE_DELAY_MINUTES`, padrão 10). O handler lê o canal (`recentPosts`, somente leitura) e só confirma quando existe exatamente um post compatível com a legenda e posterior ao início da tentativa; caso contrário mantém `uncertain_result` com o motivo (`no_matching_post`, `ambiguous_matches`, `channel_unavailable`, `no_attempt_recorded`). A decisão humana auditada segue em `POST /api/publications/:id/command` com comprovante.
- **Execução real de 19/12/2026:** deploy da release `4cfd45898c554cfd45898c55`; `0058` e `0059` aplicadas; `editorial.expiry.sweep` habilitada e primeira execução concluída; `publication_channel_controls` segue desligado porque o probe de capacidade Meta retornou token invalidado.
