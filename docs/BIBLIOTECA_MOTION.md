# Biblioteca Motion do Design

## Estado da entrega

A rota `/biblioteca/motion` oferece busca, filtros, favoritos locais, detalhes, presets, seleção ordenável, mídia própria, importação e exportação. Os prompts Codex e Claude e o download usam o mesmo JSON. `/renders/video` lista os jobs da conta. O editor de artes, o Creative Bridge e os contratos do Prospector permanecem separados.

O catálogo canônico 1.1.0 conserva os 558 IDs, os 12 templates e os quatro presets. A release `1.1.0-5ffa6d236ab113f8` conserva a lista completa para auditoria e preparo. A projeção autorizada contém 471 recursos, sendo 431 visuais e 40 SFX. Outros 87 ficam fora da galeria e do runtime público até revisão. A release anterior `1.1.0-34c4935a76970e50` permanece no repositório. Seleções usam versão de catálogo, IDs e parâmetros, sem renumerar recursos.

A importação aceita seleções 1.0.0 e completa parâmetros ausentes com os padrões atuais. IDs ainda liberados continuam válidos. Um ID retido pela auditoria impede a importação e a interface informa qual recurso precisa de revisão. O arquivo de origem permanece intacto. Para mídia local, importe o ZIP com a pasta `midia/`.

As decisões por item, revisões, hashes e motivos estão em [motion-publication-audit.json](../apps/design-system/motion-publication-audit.json). As contagens por fonte e categoria e as condições de licença estão na [auditoria de publicação](MOTION-AUDITORIA-PUBLICACAO.md). A projeção é uma candidata à publicação. A publicação em produção e o aceite piloto continuam pendentes.

## Contratos

- `GET /api/motion/catalog` e `GET /api/motion/catalog/:id` exigem sessão e entregam apenas a projeção autorizada. `/api/motion/inventory`, `/api/motion/credits` e `/api/motion/publication` expõem inventário, avisos e decisões.
- `POST /api/motion/uploads` inspeciona o arquivo e grava no bucket privado. Mutações exigem CSRF.
- `POST /api/motion/jobs` recebe `selection`, `assets` e `Idempotency-Key`. `assets` associa caminhos relativos `midia/…` a uploads da conta. A seleção aceita 9:16 e mídia já editada. Os tempos das palavras devem corresponder à mídia final.
- `GET /api/motion/jobs` e `GET /api/motion/jobs/:id` consultam jobs próprios. Cancelamento e repetição usam os respectivos endpoints `cancel` e `retry`. O download privado aceita MP4, SRT e VTT quando houver legendas.

O ZIP contém `proximo-video.json` e os arquivos em `midia/`. Favoritos e rascunho usam armazenamento local. Mídia local usa IndexedDB. A skill canônica valida e prepara a mesma seleção. O mapa de cortes da evidência local registra duas remoções de silêncio e um trecho acelerado. O fluxo web recebe mídia já editada.

## Release e reprodução

O manifesto fixa hashes dos arquivos. `scripts/export-motion-release.mjs <pasta-motion-studio>` gera a release a partir da skill fixada. O exportador inclui fontes verificadas, avisos e o runtime GSAP local. Os arquivos de fontes e avisos conservam seus bytes de origem. A versão pública é criada por `scripts/stage-motion-public.mjs <diretório-novo>`. A API confere o hash do catálogo e a lista auditada. O worker confere a auditoria de cada release. Em futuras releases, arquive a auditoria anterior em `motion-publication-audits/<releaseId>.json` e conserve os arquivos enquanto houver jobs ou retenção aplicável.

[Proveniência](../apps/design-system/motion-source-provenance.json) registra os hashes do catálogo, da skill 1.4.0, dos manifestos e do ZIP do plugin. O catálogo e o `SKILL.md` foram comparados com o pacote. `node scripts/verify-motion-source.mjs <pasta-da-skill>` repete a comparação com a pasta canônica. A projeção web e a API expõem `releaseId`, `version` e o SHA do catálogo canônico. O worker verifica o mesmo SHA na auditoria.

Na pasta `apps/design-system`, execute os comandos abaixo. A instalação usa os lockfiles distribuídos na release.

```text
node scripts/verify-motion-release.mjs
cd motion-release/<releaseId>
npm ci --ignore-scripts --omit=dev --no-audit --no-fund
cd engines/remotion
npm ci --ignore-scripts --omit=dev --no-audit --no-fund
```

De volta a `apps/design-system`, execute `node scripts/test-motion-portability.mjs`. O teste prepara seleções dos dois motores sem executar Remotion. Firecrawl e yt-dlp são opcionais para pesquisa e referências, fora do render.

Para guardar exemplos com mídia própria, execute `node scripts/prepare-motion-examples.mjs <diretório-de-saída> <imagem-png>`. O comando salva JSONs e projetos preparados. O exemplo Remotion usa o item retido `rve-slide-text` para conferir o contrato local. Nenhum item Remotion está liberado na projeção pública atual. A publicação exige revisar os direitos por item e confirmar a licença do serviço.

`node scripts/test-motion-preview-file.mjs <diretório-de-evidências>` verifica cenas por `file://`, com rede externa bloqueada. Para testar a projeção, informe seu diretório em `MOTION_TEST_STAGE`. `node scripts/verify-motion-public.mjs <diretório-da-projeção>` confere IDs, posters, hashes e streams dos SFX. `node scripts/render-motion-evidence.mjs <runtime> <diretório-de-evidências>` produz MP4s locais por captura de quadros e FFmpeg. Esse método não comprova execução do worker ou do motor Remotion no serviço.

`node scripts/verify-motion-evidence.mjs <diretório-de-renders>` mede os tempos na fala bruta e editada, confere SRT e VTT, streams e presença do SFX no MP4. `node scripts/test-motion-ui-file.mjs <diretório-de-evidências>` executa a interface no Edge com API simulada e dois tamanhos de tela. O teste não abre uma conta piloto nem inicia servidor.

`node scripts/test-motion-audio-file.mjs <diretório-de-evidências>` verifica a reprodução sob demanda dos SFX no Edge. Para conferir os quatro momentos de cada template, use `MOTION_TEMPLATE_ONLY=1` e `MOTION_BROWSER_CHANNEL=msedge` com o teste de prévia. Os templates HyperFrames já desenham as palavras da narração. O worker conserva SRT e VTT sem desenhar uma segunda legenda sobre esses templates.

`node scripts/render-motion-ui-roundtrip.mjs <zip-da-interface> <json-da-interface> <diretório-de-saída>` reabre o ZIP, compara a seleção com o JSON, valida e prepara o projeto pela skill e renderiza a seleção HyperFrames por captura local de quadros e FFmpeg. O exemplo exige uma seleção sem narração. O teste completo do Design exclui `motion-release`, arquivos públicos gerados e `node_modules` aninhados da descoberta do Vitest, evitando executar testes internos dos runtimes distribuídos.

As imagens de API e worker recebem uma cópia reduzida da release, criada por `scripts/stage-motion-runtime.mjs <diretório-novo>`. O catálogo completo permanece como metadado de auditoria. Arquivos de recursos retidos ficam fora desse runtime. `scripts/verify-motion-runtime.mjs <diretório>` valida seleções autorizadas e confere o preparo de uma cena nativa e de um template. A imagem web recebe apenas a projeção pública. O build das imagens ainda exige a janela autorizada.

## Serviços e gates

O Design serve posters versionados com cache imutável. A origem de prévia prevista é `motion-preview.rotadeataque.com.br`. O serviço separado restringe arquivos e aplica CSP. A origem de prévia é pública quando ligada. A confirmação operacional de GSAP é exigida antes de liberar prévias e render. A análise do uso atual consta na [auditoria](MOTION-AUDITORIA-PUBLICACAO.md). A licença Remotion para execução no serviço permanece pendente.

`MOTION_PREVIEW_ENABLED`, `MOTION_RENDER_ENABLED`, `MOTION_GSAP_CONFIRMED` e `MOTION_REMOTION_LICENSE_CONFIRMED` começam desligadas. Em `MOTION_AUDIENCE=pilot`, cada pessoa informa um código próprio após o login. `MOTION_ACCESS_USER_IDS` lista os IDs de teste e `MOTION_PILOT_CREDENTIALS` guarda no ambiente protegido um objeto JSON que associa cada ID a um código aleatório de pelo menos 32 caracteres. A sessão Motion assinada dura oito horas e cada consulta de mídia e job usa o ID piloto. Sem configuração válida, o acesso fica fechado. Isso separa os dados mesmo quando o login do Design usa uma senha compartilhada. Remova o ID da lista para revogar o acesso.

A migração aditiva `0034_motion_library.sql` cria as tabelas Motion. O worker requer Chromium, FFmpeg, fontes e bucket privado exclusivo em `S3_BUCKET_MOTION`. Configure uma conta de serviço restrita ao bucket por `S3_MOTION_ACCESS_KEY_ID` e `S3_MOTION_SECRET_ACCESS_KEY`, com permissão para consultar a política. A aplicação rejeita a chave compartilhada do Design. A fila limita dez jobs ativos, três por usuário, 120 segundos, 40 recursos e 256 MiB por job. Cada upload aceita até 64 MiB. O worker usa lease, recuperação de interrupções e limpeza periódica. Jobs e mídias vinculadas ficam por 30 dias, uploads sem vínculo por sete dias.

Com o bucket configurado, a limpeza periódica continua quando o render é desligado. Uma falha de armazenamento durante a remoção pode deixar arquivos sem vínculo. A operação deve conferir esses arquivos e a política de expiração do bucket no aceite.

Para R2, `S3_MOTION_ENDPOINT` pode apontar para uma conta diferente da usada pelo Design. O R2 não oferece `GetBucketPolicy` na API S3. Depois de conferir no painel Cloudflare que `domains/custom` está vazio e `domains/managed` está desabilitado, configure `MOTION_R2_PRIVATE_BUCKET` com o nome exato do bucket. A aplicação exige essa confirmação e verifica a existência do bucket. Reconfira a privacidade no painel se a configuração de domínio mudar. A credencial de objetos deve ficar restrita ao bucket Motion.

Antes da publicação, confirme licença GSAP, bucket e política privada, DNS, TLS, túnel, capacidade e janela autorizada. Para Remotion, confirme separadamente o direito de execução no serviço. Use o runbook [DEPLOY.md](../deploy/DEPLOY.md). Em falha, desligue novas submissões e preserve jobs e schema aditivo ao retornar à release anterior. O aceite exige sessão piloto, teste entre contas, upload e download privados, render web completo, cancelamento, retomada e limpeza. A ampliação da audiência depende do aceite e de autorização.
