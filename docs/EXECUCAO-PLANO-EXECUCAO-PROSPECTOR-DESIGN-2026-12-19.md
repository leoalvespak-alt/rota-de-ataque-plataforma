# Registro de execução — plano complementar de auditoria (19/12/2026)

**Escopo:** execução do [plano complementar](../../Docs/PLANO-COMPLEMENTAR-AUDITORIA-PROSPECTOR-DESIGN-2026-12-19.md) sobre o código entregue e não commitado do plano de execução de 19/12/2026. **Sem deploy, sem migration aplicada, sem mutação de produção, sem navegador.** Tudo abaixo é **código local validado por teste e typecheck**.

> **Atualização de 19/12/2026:** os quatro gates deste registro foram executados. Resultado em [plano dos gates](../../Docs/PLANO-GATES-PUBLICACAO-2026-12-19.md): release `4cfd45898c554cfd45898c55` em produção com `0058`/`0059` aplicadas e prontidão verde; expiração ligada (31 itens vencidos); reconciliação `publication.reconcile` ativa; canal permanece desligado porque o token Meta está invalidado.

## Resumo por fase

| Fase | Status | Entrega principal | Pendência / causa |
|---|---|---|---|
| **C0** Registro e documentação | **concluída** | Este registro; `docs/ARQUITETURA_FINAL.md` separando código local de ação em produção; runbook de tarefas atualizado; `Docs/PROSPECTOR.md`, `Docs/DESIGN-SYSTEM.md` e `Docs/ARQUITETURA-UNIFICADA.md` com seção datada do estado implementado; índice `Docs/README.md` já atualizado. | Evidência operacional de backup/restore da execução anterior continua **não comprovada no repositório** (rebaixada para pendente). |
| **C1** Máquina de estados única e verdade de estado | **concluída (código)** | Design deixou de reimplementar regras: `apps/design-system/src/server/editorial/lifecycle.ts` importa o contrato canônico de `packages/shared`; escrita atômica única por app (`apps/web/src/lib/editorial-command.ts` e `apps/design-system/src/server/editorial/apply-command.ts`) com bloqueio `FOR UPDATE`, estado, revisão, aprovação, trilha, auditoria e **enfileiramento de `publication.due`** na mesma transação; `publication.due` grava estado canônico + trilha e recusa item expirado, aprovação de revisão anterior e canal desconhecido; expiração implementada como handler `editorial.expiry.sweep` com agenda **desligada** na `0059`. | Migration `0058`/`0059` aplicada e deploy: exigem janela e autorização. |
| **C2** Ponte com mídia verificada | **parcial** | Retorno exige manifesto `assets` (não existe mais `storageRef` digitado); checksum precisa ser SHA-256; chave idempotente calculada no servidor a partir do conteúdo do manifesto; novo `POST /api/creative-uploads` grava no storage, calcula checksum/tamanho e **confirma o objeto**; o painel do editor envia arquivos e usa o manifesto verificado. | Persistência do projeto editorial no servidor (`design.creative_projects`) com importação assistida do IndexedDB segue pendente (C2.5). |
| **C3** Fatos, copy e lote | **parcial** | `extractFactualPacket` alimenta o prompt do `slot.compose` e `verifyCopyAgainstPacket` passa a ser **gate determinístico** da copy gerada; bloqueio grava `slot_decisions.status='blocked'` com o motivo por alegação e não é tratado como falha de provedor. | Falta persistir o pacote por achado no Radar, contrato de copy por formato (arte x legenda, alt text), geração real de copy/render no lote, deduplicação e retificação, avaliação em modo sombra. |
| **C4** Render e QA | **não iniciada** | — | Exige prova de Chromium/Playwright na imagem de implantação e credencial de storage em execução. |
| **C5** Recibos, reconciliação e limites | **parcial** | Migration `0059_publication_attempts`: `editorial.publication_attempts` (tentativa persistida **antes** da chamada externa, container/external id, permalink, estado, desfecho) e `editorial.publication_channel_controls` (**desligado por padrão**, kill switch por canal/conta) aplicado no handler; tentativa anterior sem desfecho vira `uncertain_result` em vez de reenvio. | Consumidor de reconciliação que consulte o canal pelo identificador, prova de exclusividade do publicador legado e habilitação de canais dependem de acesso externo e autorização. |
| **C6** Inbox e métricas | **não iniciada** | — | Exige inscrição de webhook em conta de teste e credencial de métricas. |
| **C7** Pulso, Sistema e operação | **não iniciada** | — | Depende de dados reais observados após deploy. |
| **C8** Verificação executável e release | **parcial** | Suítes e typecheck executados e verdes (ver abaixo); `check:compose-runtime` atualizado para a `0059`. | PostgreSQL descartável para os 9 testes de integração ignorados, Playwright autenticado e janela de deploy não executados. |
| **C9** Governança de autorizações | **concluída (registro)** | Nenhuma ação de produção foi executada nesta rodada; nenhuma evidência de produção foi afirmada sem comprovação. | — |

## Achados da auditoria: o que foi corrigido

| Achado | Situação | Correção aplicada |
|---|---|---|
| **E-01** duas verdades de estado | **corrigido** | `publication.due` passa a gravar `editorial_state`, `published_evidence`, `external_permalink`, `published_at` e a trilha na mesma instrução do `status`. |
| **E-02** máquina de estados duplicada e divergente | **corrigido** | Design importa o contrato canônico; teste de paridade cobre 12 estados × 9 comandos comparando o resultado com `validateEditorialTransition`. |
| **E-03** agendar pelo Design não criava tarefa | **corrigido** | Escrita atômica do Design enfileira `publication.due` com a mesma chave idempotente do Prospector. |
| **E-04** pacote factual sem consumidor | **parcial** | Ligado ao `slot.compose` como contexto e gate; falta persistência no Radar e uso no lote. |
| **E-05** lote sem copy/render | **pendente** | Depende de C4 e do contrato de copy (C3). |
| **E-06** idempotência da Ponte por correlação e checksum fabricado | **corrigido** | Chave derivada do hash do manifesto no servidor; checksum SHA-256 obrigatório; upload verificado. |
| **E-07** nada expirava / publicava vencido | **corrigido (código)** | Guarda de vencimento no handler (carência configurável) + handler `editorial.expiry.sweep` com agenda desligada. |
| **E-08** sem tentativas nem recibos | **parcial** | Tabela e persistência antes/depois da chamada; falta consumidor de reconciliação. |
| **E-09** capacidade por canal não validada | **corrigido (código)** | `publication_channel_controls` desligado por padrão e verificado antes de qualquer envio. |
| **E-10** `COPY_MATRIX_V1` apontando para v2 e matriz duplicada | **pendente** | Exige decisão de congelamento/remoção dos leitores legados; fora do escopo desta rodada. |
| **E-11** e-mail do operador no payload e na trilha | **corrigido** | `operator_email` removido do contrato e do payload; `actor_id` usa identificador estável (`user.id`/`userId`). |
| **E-12** regra de item sem campanha não documentada | **parcial** | Documentada na seção datada dos docs canônicos; rótulo de escopo na UI segue pendente. |
| **E-13** views `SELECT *` congelam colunas | **pendente** | Precisa de definição explícita por coluna; registrar como dívida conhecida. |
| **E-14** executor sem `EDITORIAL_SCHEMA` | **corrigido** | Overlay define `EDITORIAL_SCHEMA: editorial` no `editorial-executor`; `check-compose-runtime` passa a exigir. |
| **E-15** Playwright/Inbox/Performance sem consumidor | **pendente** | C4, C6. |
| **E-16** listas fixas no Pulso | **pendente** | C7. |
| **P-01** afirmação de produção sem evidência | **corrigido na documentação** | `ARQUITETURA_FINAL.md` separa "código local" de "ação de produção"; backup/restore da rodada anterior figuram como **pendentes de evidência**. |
| **P-02** efeito prático do `approve-all` | **corrigido na documentação** | Registrado que nada é aprovado sem `render_id`. |
| **P-03** sem registro de execução | **corrigido** | Este documento. |
| **P-04** docs canônicos desatualizados | **corrigido** | Seções datadas em `Docs/PROSPECTOR.md`, `Docs/DESIGN-SYSTEM.md` e `Docs/ARQUITETURA-UNIFICADA.md`; índice atualizado. |
| **P-05** status por etapa ausente | **corrigido** | Tabela de status abaixo. |
| **P-06** integração PostgreSQL ignorada | **pendente** | C8. |

## Arquivos alterados nesta execução

**Banco e deploy**
- `packages/db/migrations/0059_publication_attempts.up.sql` / `.down.sql` (novo): tentativas de publicação, controles de canal desligados, agenda de expiração desligada, `slot_decisions.status='blocked'`, grants.
- `docker/docker-compose.editorial-shared.yml`: `MIGRATIONS_TO`/`EXPECTED_DB_MIGRATION` = `0059_publication_attempts`; `EDITORIAL_SCHEMA=editorial` no `editorial-executor`.
- `scripts/check-compose-runtime.mjs`: exige a `0059` e o schema do executor no compose renderizado.
- `apps/web/src/lib/health.ts`, `apps/design-system/src/server/api/readiness.ts`: migration esperada = `0059_publication_attempts`.
- `packages/db/src/migrations.test.ts`: asserções da `0059`.

**Ciclo editorial (C1)**
- `packages/shared/src/editorial-lifecycle.ts`: contrato único (sem reimplementação no Design).
- `apps/design-system/src/server/editorial/lifecycle.ts`: adaptador que importa o contrato canônico.
- `apps/design-system/src/server/editorial/lifecycle.test.ts` (novo): paridade 12 × 9 e guardas de mídia, expiração e revisão.
- `apps/web/src/lib/editorial-command.ts` (novo): escrita atômica canônica do Prospector.
- `apps/design-system/src/server/editorial/apply-command.ts` (novo): escrita atômica do Design com a mesma trilha e o mesmo enfileiramento.
- `apps/web/src/app/api/publications/[id]/command/route.ts`: rota fina sobre o repositório canônico; ator por `user.id`.
- `apps/design-system/src/server/api/routes/publications.ts`: comando usa a escrita atômica (não há mais SQL próprio de estado).
- `packages/shared/src/editorial-lifecycle.test.ts`: testes de estado de origem, expiração, canal/formato/conta/mídia/categoria/fuso.

**Publicação, recibos e limites (C1 + C5)**
- `workers/editorial-executor/src/publication.ts`: estado canônico + trilha, guarda de vencimento, aprovação de revisão anterior, canal habilitado, tentativa antes da chamada, tentativa aberta → incerto.
- `workers/editorial-executor/src/expiry.ts` (novo): `expireOverdueCreatives` + handler `editorial.expiry.sweep`.
- `workers/editorial-executor/src/main.ts`: handler de expiração, eventos novos na outbox, migration esperada.
- `workers/editorial-executor/src/publication.test.ts`: 10 cenários (recibo, idempotência, falha, duplicata, incerto, canal, vencido, aprovação vencida, tentativa aberta).
- `packages/task-runtime/src/index.ts`: tarefa `editorial.expiry.sweep`.

**Ponte Criativa (C2)**
- `apps/web/src/app/api/creative-bridge/[id]/return/route.ts`: manifesto obrigatório, SHA-256 exigido, chave idempotente do servidor, ator por id.
- `apps/web/src/app/api/content-opportunities/[id]/creative/route.ts`: `operator_email` removido do payload.
- `packages/organic-intelligence/src/index.ts`: contrato sem `operator_email`; checksum SHA-256.
- `apps/design-system/src/server/api/routes/creative-uploads.ts` (novo) + montagem em `src/server/api/index.ts`.
- `apps/design-system/src/features/editor/CreativeBridgeListener.tsx`: upload de arquivos e manifesto verificado no lugar da referência digitada.

**Fatos e copy (C3)**
- `workers/content-item-orchestrator/src/slot-job.ts`: pacote factual no prompt e gate determinístico da copy.
- `workers/content-item-orchestrator/src/slot-job.test.ts`: bloqueio por número fora do pacote e aceite de copy aderente.
- `workers/editorial-executor/src/slot-compose.ts`: extrai o pacote do achado, registra `blocked` e não trata bloqueio factual como falha de provedor.

**Documentação (C0)**
- `docs/ARQUITETURA_FINAL.md`: afirmações de produção reclassificadas; seção da execução complementar.
- `docs/runbooks/task-runtime.md`: handlers, `0059`, expiração, tentativas e controles de canal.
- `docs/EXECUCAO-PLANO-EXECUCAO-PROSPECTOR-DESIGN-2026-12-19.md`: este registro.
- `../../Docs/PROSPECTOR.md`, `../../Docs/DESIGN-SYSTEM.md`, `../../Docs/ARQUITETURA-UNIFICADA.md`: seção datada com o estado implementado.

## Testes e verificações executados

| Comando | Resultado |
|---|---|
| `pnpm --filter @plataforma/shared test` | 10 arquivos, **55** testes |
| `pnpm --filter @plataforma/db test` | 4 arquivos, **32** testes |
| `pnpm --filter @plataforma/organic-intelligence test` | 2 arquivos, **8** testes |
| `pnpm --filter @plataforma/social-publishing test` | 2 arquivos, **16** testes |
| `pnpm --filter @plataforma/task-runtime test` | 3 arquivos, **9** testes |
| `pnpm --filter ./workers/content-item-orchestrator test` | 4 arquivos, **14** testes |
| `pnpm --filter ./workers/editorial-executor test` | 4 arquivos, **18** testes (9 de integração PostgreSQL **ignorados**, sem banco) |
| `pnpm --filter ./workers/news-radar test` | 6 arquivos, **55** testes (rodada anterior da auditoria) |
| `pnpm --filter ./apps/web test` | 17 arquivos, **57** testes |
| `pnpm --filter ./apps/design-system test` | 45 arquivos, **169** testes |
| `pnpm --filter ./apps/web lint` (`tsc --noEmit`) | limpo |
| `npx tsc -b --force` em `apps/design-system` | limpo |
| `pnpm check:compose-runtime` | passa |

## Gates e o que continua bloqueado

1. **Migration e deploy:** `0058` e `0059` não aplicadas; o código exige `0059_publication_attempts` no ledger, então a prontidão dos dois produtos reporta `not_ready`/degradado até a janela autorizada.
2. **Publicação desligada por desenho:** `editorial.publication_channel_controls` nasce com `enabled=false` para `instagram` e `threads` no escopo de canal. Nenhum envio automático acontece até alguém habilitar por canal/conta com autorização registrada.
3. **Expiração desligada por desenho:** a agenda `editorial.expiry.sweep` nasce `enabled=false`; a guarda de vencimento no handler já impede publicar item vencido.
4. **Reconciliação de resultado incerto:** não existe consumidor que consulte o canal; o item fica em `uncertain_result` com `container_id` registrado em `editorial.publication_attempts` para consulta humana auditada.
5. **Sem credencial/navegador:** render (C4), Inbox e métricas (C6), diagnóstico real (C7) e Playwright (C8) não avançam sem credencial, banco descartável e autorização.
6. **Nada foi commitado:** esta execução está na árvore de trabalho; `git status` mostra o conjunto completo de alterações. O commit deve ser feito em `main` (regra do repositório), verificando fins de linha antes.
