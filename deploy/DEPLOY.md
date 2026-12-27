# Deploy — Design System + Prospector

## Release Motion local

O workflow inclui a imagem `rota-design-motion`. O Compose inicia o worker e a origem de prévia com flags desligadas por padrão. Antes de liberar, confira direitos, bucket privado, DNS, capacidade e política de rede. Consulte [Biblioteca Motion](../docs/BIBLIOTECA_MOTION.md) para gates, retenção e recuperação. O script local de build inclui a imagem do worker quando a alternativa de release local for autorizada.

A projeção pública contém apenas os IDs liberados em [auditoria](../docs/MOTION-AUDITORIA-PUBLICACAO.md). Confirme os direitos de execução de GSAP antes de definir `MOTION_GSAP_CONFIRMED=true`. Remotion exige confirmação própria e revisão dos itens retidos antes de alterar `MOTION_REMOTION_LICENSE_CONFIRMED`. Configure `MOTION_AUDIENCE=pilot`, `MOTION_ACCESS_USER_IDS` e `MOTION_PILOT_CREDENTIALS` no ambiente protegido conforme o contrato da [biblioteca](../docs/BIBLIOTECA_MOTION.md). Habilite `MOTION_PREVIEW_ENABLED` e `MOTION_RENDER_ENABLED` somente na janela autorizada. O bucket `S3_BUCKET_MOTION` deve ser exclusivo e privado.

Antes da janela, registre a tag ativa e a tag candidata, verifique o backup do banco e o impacto da migração aditiva `0034_motion_library.sql`. Confira DNS, TLS e túnel do host de prévia. Após o deploy autorizado, teste a sessão piloto, a fila, o download privado e o isolamento entre contas. Em falha, desligue novas submissões, retorne à tag anterior pelo runbook e preserve schema, jobs e objetos para diagnóstico. A ampliação da audiência exige aceite e autorização.

Configure `S3_MOTION_ACCESS_KEY_ID` e `S3_MOTION_SECRET_ACCESS_KEY` em segredo no ambiente do serviço. A conta deve ter acesso restrito ao bucket Motion e à leitura da política desse bucket. A aplicação recusa a chave compartilhada do Design.

Este stack tem produção no host WSL2, com imagens construídas pelo GitHub
Actions e publicadas no GHCR. O WSL2 é o host de produção, não uma cópia de
desenvolvimento: o Cloudflare Tunnel publica o serviço sem expor PostgreSQL,
Docker ou portas administrativas.

## Fluxo de produção

1. Push para `main` dispara `.github/workflows/deploy.yml`.
2. O workflow constrói e publica quatro imagens no GHCR, todas com a tag curta
   do commit:
   - `rota-design-web`;
   - `rota-design-api`;
   - `prospector-platform-web`;
   - `prospector-platform-migrations`.
3. No host WSL2, o script faz pull da tag SHA, executa migrations idempotentes,
   sobe o Compose de produção e valida os healthchecks.
4. O hostname `design.rotadeataque.com.br` deve estar configurado no túnel
   Cloudflare ativo para `http://127.0.0.1:8080`.

O workflow não usa SSH para a VPS antiga, Dokploy, Redis, BullMQ, Qdrant ou
workers legados. A Rota principal continua com o próprio fluxo e stack.

## Primeiro setup do host

O arquivo de ambiente é root-only e não é versionado. Pode ficar, por exemplo,
em `/etc/rota-editorial/production.env`, ou continuar no caminho local legado
`docker/.env.phase7.local` durante a transição.

```bash
chmod 600 /etc/rota-editorial/production.env
export ROTA_EDITORIAL_ENV_FILE=/etc/rota-editorial/production.env
docker login ghcr.io
```

O arquivo deve conter os segredos usados pelo Compose de produção: credenciais
de PostgreSQL/PgBouncer, autenticação do Prospector e sessão/autorização da API
do Design. Os nomes públicos e URLs são definidos no Compose de produção.

## Deploy e rollback

O resumo da execução do GitHub Actions informa a tag SHA. Promova-a no WSL2:

```bash
./deploy/deploy-editorial-production-local.sh <sha-curto>
```

O script:

- valida o Compose compartilhado (`docker-compose.production.yml` + `docker-compose.editorial-shared.yml`) e recusa configuração que aponte para `rota_design` ou omita os schemas `design`/`editorial`;
- faz pull das imagens imutáveis no GHCR;
- executa as migrations do Prospector e do Design no database `prospector`;
- promove os serviços no mesmo projeto Compose da Fase 7, evitando dois stacks
  disputando a porta `127.0.0.1:8080`;
- confirma os endpoints locais `/prospector/api/health/live`, `/prospector/api/health/ready`, `/api/health` e `/api/ready`.

Pré-requisito de migration: as views de compatibilidade de `public`/`design` (`public.unified_creatives`, `design.unified_creatives`, entre outras) precisam pertencer à role que executa as migrations (`prospector_app`), porque `CREATE OR REPLACE VIEW` exige posse. Em 19/12/2026 a `0058_editorial_state_machine` falhou com `must be owner of view unified_creatives` até a posse ser alinhada com `ALTER VIEW ... OWNER TO prospector_app`; a transação reverteu sozinha e o ledger permaneceu em `0057_pauta_registry`.

Rollback de release é executar o mesmo comando com a tag SHA da release anterior compatível com o schema vigente. Se houver divergência de dados após um corte, manter escritas e envios suspensos no escopo afetado, executar `node packages/db/scripts/reconcile-design-delta.mjs` para inventariar o delta e só restaurar backup após capturar e conciliar o que foi escrito depois do corte.

### Build e deploy local quando o GitHub Actions estiver sem cota

Em 19/12/2026 o `plataforma-ci` e o `build-and-push` terminaram em ~7 s com `failure`, sem passos executados, sem logs e sem runner atribuído — sintoma de conta sem execução de Actions, não de código. Nesse cenário o caminho válido é `deploy/build-and-deploy-editorial-local.sh`, que constrói as imagens localmente e chama o deploy oficial com a tag imutável `<sha12><sourcehash12>`. Passe `ROTA_EDITORIAL_SOURCE_HASH` explicitamente: o cálculo automático percorre o repositório em `/mnt/c` e é lento.

No WSL2, a partir deste checkout, rode:

```bash
bash ./deploy/build-and-deploy-editorial-local.sh
```

O script cria uma tag hexadecimal a partir do commit e do hash de origem, compila as cinco imagens no Docker do WSL2 sem enviá-las ao GHCR, executa as migrations e promove os serviços com o overlay do banco editorial compartilhado. Ele usa `docker/.env.phase7.local`, que deve conter `DEEPSEEK_API_KEY_DESIGN_SYSTEM` junto das demais variáveis protegidas. O resumo informa a tag e o resultado dos healthchecks.

## Validação pública

No host:

```bash
curl -fsS http://127.0.0.1:8080/prospector/api/health/live
curl -fsS http://127.0.0.1:8080/api/health
```

Externamente, depois de configurar o hostname do túnel:

```bash
curl -fsS https://design.rotadeataque.com.br/prospector/api/health/live
curl -fsS https://design.rotadeataque.com.br/api/health
```

Se o endereço público resolver para `187.127.249.22` e expirar, o problema é
DNS/túnel externo ao repositório. O registro não deve apontar para a VPS antiga;
deve usar o hostname público do túnel Cloudflare já ativo.

## Segurança e operação

- Nunca commitar `.env.*.local`, tokens GHCR, senhas, chaves SSH ou credenciais.
- Não expor PostgreSQL, PgBouncer ou Docker na Internet.
- Não apagar migrations históricas; o deploy só aplica migrations idempotentes.
- O Compose de desenvolvimento continua em `docker/docker-compose.phase7.yml`.
- O Compose de produção é `docker/docker-compose.production.yml` e nunca faz
  build local.

## Release editorial e recuperação

O workflow prevê cinco artefatos, Design web, Design API, Prospector web, migrations e executor editorial. O script `deploy-editorial-production-local.sh` usa a configuração compartilhada e tenta restaurar a tag anterior e o ambiente do executor em caso de falha. A unidade systemd lê a raiz configurada em `ROTA_EDITORIAL_ROOT`.

Antes da janela autorizada, confira o banco compartilhado, a role, a posse das relações e o ledger de migrations. Faça backup dos dois bancos e dos ativos e ensaie a restauração. As migrations 0060 e 0061 foram verificadas em banco descartável. A recuperação da infraestrutura ainda requer ensaio no ambiente de destino. Consulte o [registro de execução](../docs/EXECUCAO-CORRECAO-POS-AUDITORIA-EGM-2026-12-20.md).

### Registro da release de 20/12/2026

A release local `472cf6b8650d87997c39d789`, baseada no commit `472cf6b8650d`, foi ativada após os jobs do GitHub Actions encerrarem sem etapas. Os backups dos bancos foram conferidos com `pg_restore --list`. A migração 0060 precisou de leitura temporária da tabela histórica `design.editorial_theses_legacy`; o acesso foi revogado após sua aplicação. Para a 0061, a posse de `editorial.social_inbox_events` foi transferida temporariamente à role de migration e restaurada ao proprietário original, com os privilégios de aplicação e leitura conferidos.

Os endpoints públicos de prontidão de Design e Prospector responderam com as migrations esperadas. O executor ficou ativo na tag nova. Um contêiner do executor anterior, remanescente de uma tentativa interrompida, foi parado após confirmar sua tag. Em futuras interrupções, confira se há contêineres avulsos de `docker compose run` antes de iniciar outro executor.

### Registro da release de 21/12/2026

A release `285b57003b05e3b0c44298fc` foi ativada pelo script local depois que o job de build do GitHub Actions encerrou com zero etapas. O Docker recebeu como contexto os arquivos versionados do commit `285b57003b05`. O roteiro manteve o deploy no WSL2 e executou as migrations de rotina. O ledger de prontidão continuou em `0061_editorial_workflow_safety`.

Design e Prospector passaram nos quatro endpoints públicos de saúde, e um único executor ficou ativo na mesma tag. O [runbook da Inbox Meta](../docs/runbooks/meta-social-inbox.md) registra os ensaios da integração e os bloqueios de credenciais.
