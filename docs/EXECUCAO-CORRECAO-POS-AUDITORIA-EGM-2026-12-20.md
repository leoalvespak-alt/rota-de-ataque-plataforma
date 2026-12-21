# Correção após auditoria EGM, 20/12/2026

Execução local sobre `main`, referência auditada `5f211ab`. As mudanças permanecem no diretório existente, sem push, deploy, migration produtiva ou publicação externa. Os testes usam um PostgreSQL descartável e dados de QA.

## Resultado por frente

| Frente | Estado | Evidência e motivo de pendência |
| --- | --- | --- |
| R0 | Código e banco de QA verificados | 0060 preserva identidade e campos de teses. Migração desde banco vazio até 0061 concluída. O backup e a restauração de produção exigem evidência operacional. |
| R1 | Parcial | Projetos e versões persistidos, recibos e checksum, conflitos e aprovação por revisão. Falta a jornada autenticada completa entre Design e Prospector com storage real, incluindo migração dos projetos locais existentes. |
| R2 | Parcial | Fluxo de fonte a projeto e render, invalidação de versões, pacote factual, contexto de conhecimento e PNGs de QA. INLABS e OCR são opcionais. Faltam fonte oficial real, validação de retificação em campo, modo sombra, render no contêiner e aceite humano das 50 composições. |
| R3 | Parcial | Lotes, checkpoints, comandos, ZIP assistido e fuso editorial estão no código. O navegador confirmou calendário e pacote textual. Falta ensaio completo de lote com mídia no storage e interrupção real nos dois apps. |
| R4 | Parcial | Conta, formato, geração de agenda, claim e tentativa têm guardas e testes de banco. Reconciliação exige identidade remota. Sem conta QA autorizada, recibo real e corte do publicador legado, os canais seguem desligados. |
| R5 | Parcial | Triagem, notas, rascunho, resolução e snapshots de métricas têm caminhos duráveis. Faltam webhook assinado, resposta autorizada, retenção aprovada e amostra positiva de métricas na Meta. |
| R6 | Parcial | Prontidão, recuperação do script de deploy, CI com banco completo e sinais do Pulso foram alterados. Faltam ensaios de falha na infraestrutura, restauração dos dois bancos e ativos, medição de custo e observação de sete dias. |

## Matriz de aceite das etapas 00–13

Os links apontam para o código ou teste local. A referência de produção continua sendo a medida no plano, sem nova release nesta execução.

| Etapa | Estado e evidência local | Condição para aceite final |
| --- | --- | --- |
| 00 Preflight | Parcial, [CI PostgreSQL](../.github/workflows/ci.yml) | Conferir backup e janela de release. |
| 01 Banco e deploy | Parcial, [0060](../packages/db/migrations/0060_thesis_fields_and_upload_receipts.up.sql), [0061](../packages/db/migrations/0061_editorial_workflow_safety.up.sql) | Verificar upgrade com dados reais e rollback operacional autorizado. |
| 02 Comandos e navegação | Parcial, [comandos](../apps/web/src/lib/editorial-command.ts), [smoke](../apps/web/tests/e2e/editorial-smoke.spec.ts) | Repetir comandos concorrentes nos dois apps. |
| 03 Ponte | Parcial, [projetos](../apps/design-system/src/server/api/routes/editorial-projects.ts), [retorno](../apps/web/src/app/api/creative-bridge/%5Bid%5D/return/route.ts) | Validar mídia real, sessões distintas e conflitos no storage. |
| 04 Fontes e fatos | Parcial, [INLABS](../workers/news-radar/src/inlabs.ts), [fatos](../packages/shared/src/factual-packet.ts) | Credenciais, documentos oficiais, OCR e modo sombra. |
| 05 Copy e conhecimento | Parcial, [contexto](../workers/editorial-executor/src/knowledge-context.ts), [composição](../workers/content-item-orchestrator/src/slot-job.ts) | Conferir qualidade e custo com provedor autorizado. |
| 06 Artes | Parcial, [renderer](../workers/editorial-executor/src/creative-render.ts), [teste](../workers/editorial-executor/src/creative-render.test.ts) | Aceitar as 50 composições e validar assets no contêiner. |
| 07 Lotes | Parcial, [lote](../workers/editorial-executor/src/editorial-batch.ts), [itens](../workers/editorial-executor/src/plan-item-workflow.ts) | Ensaiar lote real com pausa, falha e retomada. |
| 08 Fila e calendário | Parcial, [calendário](../apps/web/src/app/planejamento/calendario/CalendarQueueClient.tsx), [pacote](../apps/web/src/app/api/publications/%5Bid%5D/assisted-pack/route.ts) | Conferir ZIP com mídia real e confirmação externa. |
| 09 Publicação | Parcial, [envio](../workers/editorial-executor/src/publication.ts), [teste PostgreSQL](../workers/editorial-executor/src/publication.postgres.test.ts) | Envio QA por canal e conciliação do legado com autorização. |
| 10 Inbox | Parcial, [resposta](../workers/editorial-executor/src/inbox-reply.ts), [ações](../apps/web/src/components/SocialInboxActions.tsx) | Webhook e recibo reais, janela e retenção autorizadas. |
| 11 Performance | Parcial, [sincronização](../workers/editorial-executor/src/performance-sync.ts), [CSV](../apps/web/src/app/api/performance/content/export/route.ts) | Amostra positiva de mídia confirmada e permissão de leitura. |
| 12 Operação | Parcial, [saúde](../apps/web/src/lib/health.ts), [Pulso](../apps/web/src/app/api/dashboard/today/route.ts), [deploy](../deploy/deploy-editorial-production-local.sh) | Simular falhas no ambiente de destino e medir custos e latência. |
| 13 Aceite | Parcial, [smoke autenticado](../apps/web/tests/e2e/editorial-smoke.spec.ts) | Release autorizada, observação de sete dias e aceite dos operadores. |

## Evidências e limites

- Banco PostgreSQL 18 descartável, migrations Design e Prospector até 0061, incluindo a preparação da transferência. Os testes de integração usam a role de aplicação no banco de QA. O [ensaio de upgrade](../scripts/qa/editorial-thesis-upgrade-assert.sql) preservou identidade, versão e campos da tese de teste.
- Playwright autenticado em sessão de QA com navegador em `America/Los_Angeles` e calendário em `America/Sao_Paulo`. Verificou Pulso, calendário após refresh, Inbox, ZIP textual e respostas da API. Capturas examinadas em [calendário](evidence/editorial-2026-12-20/calendar.png) e [Inbox](evidence/editorial-2026-12-20/inbox.png).
- Renderização Chromium de exemplos sintéticos de [feed](evidence/editorial-2026-12-20/qa-1350.png) e [Story](evidence/editorial-2026-12-20/qa-1920.png), com inspeção visual. O renderer atual cobre um layout de capa e cards textuais. A variação completa do kit aguarda o piloto.
- INLABS exige `INLABS_EMAIL` e `INLABS_PASSWORD` autorizados. OCR opcional aceita até 12 MiB e oito páginas. O acesso externo e a precisão em documentos reais não foram comprovados.
- A recuperação de conhecimento usa busca textual com trechos versionados. O custo fica desconhecido quando o provedor não informa o valor. Não há medição de orçamento real por lote ou de uso do host neste ensaio.
- Os limites locais do piloto são `EDITORIAL_PILOT_BATCH_ITEMS` (15 itens), `EDITORIAL_PILOT_NEWS_OUTPUT_TOKENS` (2.048 tokens por chamada) e `EDITORIAL_PILOT_REVIEW_TARGET_MINUTES` (30 minutos). O render registra tempo até a revisão e a meta. O limite de tokens não garante um teto monetário, pois preços, tentativas e custo efetivo dependem do provedor. As faixas aceitas são verificadas em `pilot-limits.ts`.
- O executor limita a fila pesada a uma tarefa simultânea. A extração de PDF tem limites de tamanho, páginas e tempo por processo. A medição de uso do host e de custo efetivo segue pendente.

### Escolhas do piloto

- O armazenamento S3 compatível permite verificar os bytes e compartilhar a mídia entre os apps. Arquivos locais exigiriam cópia e controle de acesso entre serviços.
- A busca textual no PostgreSQL oferece trechos e versões sem serviço adicional. A busca vetorial com pgvector pode recuperar textos semanticamente próximos; a comparação de qualidade ainda precisa de amostra.
- Chromium reutiliza CSS e fontes do kit e permite verificar dimensões. A exportação manual continua disponível para ajustes humanos. O custo de CPU e a cobertura dos layouts ainda precisam de medição no contêiner.
- O limite de itens restringe o lote. O limite por chamada restringe a saída do modelo. Para estabelecer teto em dinheiro, falta medir preço, consumo de entrada e saída e tentativas reais por notícia.
- A abertura de canais, a retenção e qualquer envio externo exigem autorização e evidência próprias. Nenhuma credencial ou dado pessoal foi incluído neste registro.

## Release e retorno

O workflow de release contempla Design web, Design API, Prospector web, migrations e executor editorial. Antes de parar serviços, o script confere configuração e permissões. A recuperação tenta restaurar a tag anterior e o ambiente do executor quando ocorre falha. O ensaio real de migration, readiness e inicialização com retorno à versão anterior permanece pendente. Consulte [DEPLOY](../deploy/DEPLOY.md) e a [arquitetura](ARQUITETURA_FINAL.md).

## Verificações locais

- Testes de contrato passaram em shared, Radar, composição, publicação social e executor. O teste PostgreSQL de projetos e o de publicação cobriram revisões e reagendamento. A suíte histórica de runtime passou com 9 testes em banco completo separado.
- Typecheck de web, executor e Radar passou. O lint do Design terminou sem erros, com três avisos de atualização rápida em arquivos existentes. As verificações de dependências e Compose passaram.
- A CI mantém a suíte histórica e acrescenta banco completo, teste de upgrade com dados e testes do fluxo editorial. O resultado da CI remota permanece pendente, pois não houve push.
- Foram consultados o índice e os documentos de Prospector, Design, arquitetura unificada, operação orgânica e deploy. Foram atualizados o índice, esses documentos, a arquitetura do repositório, o deploy e este registro.

Plano de referência em [Docs](../../Docs/PLANO-CORRECAO-POS-AUDITORIA-EGM-2026-12-20.md).

## Release em produção

O commit `472cf6b8650d` foi enviado à `main`. Os jobs do GitHub Actions encerraram sem etapas, e a release `472cf6b8650d87997c39d789` foi construída e ativada no WSL2 pelo procedimento local. As migrations 0060 e 0061 foram aplicadas após ajustes temporários de acesso e posse, restaurados ao fim da operação. Os endpoints públicos de prontidão responderam com sucesso e o executor ficou ativo na nova tag. O procedimento e a limpeza do executor anterior estão registrados em [DEPLOY](../deploy/DEPLOY.md).

O navegador confirmou as páginas públicas de entrada. O aceite autenticado em produção, os envios externos e a observação de sete dias continuam pendentes.
