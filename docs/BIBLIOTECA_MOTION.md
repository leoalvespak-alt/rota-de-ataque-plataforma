# Biblioteca Motion do Design

## Estado da entrega

A rota `/biblioteca/motion` oferece busca, filtros, favoritos locais, detalhes, presets, seleção ordenável, mídia própria, importação e exportação. Os prompts Codex e Claude e o download usam o mesmo JSON. `/renders/video` lista os jobs da conta. O editor de artes, o Creative Bridge e os contratos do Prospector permanecem separados.

O catálogo de origem 1.1.0 conserva 558 IDs, 12 templates e quatro presets. A expansão 1.2.0 acrescenta 300 templates, 600 cenas e 250 sequências originais. A revisão de prévias recuperou 86 dos 87 itens antes retidos. A projeção local contém 1.707 dos 1.708 IDs. O item Remotion segue retido até a confirmação de licença do serviço. As releases 1.1.0 permanecem disponíveis para histórico e jobs anteriores. Consulte [o inventário da expansão](motion-expansao-inventario.json) para as contagens por fonte e categoria.

A importação aceita seleções 1.0.0 e completa parâmetros ausentes com os padrões atuais. IDs ainda liberados continuam válidos. Um ID retido pela auditoria impede a importação e a interface informa qual recurso precisa de revisão. O arquivo de origem permanece intacto. Para mídia local, importe o ZIP com a pasta `midia/`.

As decisões históricas estão em [motion-publication-audit.json](../apps/design-system/motion-publication-audit.json). A projeção expandida combina esse arquivo com [a revisão de prévias](../apps/design-system/motion-expansion/legacy-validation.json) e [os roteiros](../apps/design-system/motion-expansion/storyboards.txt). O estágio gera a auditoria efetiva da release. A [auditoria anterior](MOTION-AUDITORIA-PUBLICACAO.md) descreve a versão 1.1.0. A projeção expandida exige publicação e aceite piloto.

## Contratos

- `GET /api/motion/catalog` e `GET /api/motion/catalog/:id` exigem sessão e entregam apenas a projeção autorizada. `/api/motion/inventory`, `/api/motion/credits` e `/api/motion/publication` expõem inventário, avisos e decisões.
- `POST /api/motion/uploads` inspeciona o arquivo e grava no bucket privado. Mutações exigem CSRF.
- `POST /api/motion/jobs` recebe `selection`, `assets` e `Idempotency-Key`. `assets` associa caminhos relativos `midia/…` a uploads da conta. A seleção aceita as proporções declaradas por cada recurso. Os novos recursos aceitam 9:16, 16:9, 4:5 e 1:1. A mídia deve estar editada. Os tempos das palavras devem corresponder à mídia final.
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

As imagens de API e worker recebem uma cópia reduzida da release, criada por `scripts/stage-motion-runtime.mjs <diretório-novo>`. O catálogo completo permanece como metadado de auditoria. O CLI recusa recursos retidos. `scripts/verify-motion-runtime.mjs <diretório>` valida seleções autorizadas e confere o preparo de uma cena nativa e de um template. A imagem web recebe apenas a projeção pública. O build das imagens exige a janela autorizada.

## Expansão 1.2.0

As imagens de API e worker criam o diretório de auditorias durante o build e preservam a auditoria da release anterior antes de ativar a auditoria expandida. O diretório é gerado na imagem e não precisa existir no checkout.

Em produção, o Compose inicia o worker com `node --import tsx`. Assim, a inicialização com sistema de arquivos somente leitura usa a dependência já instalada na imagem e dispensa o cache gravável do Corepack.

O deploy recarrega o Caddy após a promoção. Se o arquivo montado divergir do checkout, o serviço do proxy é recriado antes da recarga. A origem de prévia depende dessa rota. Ao adicionar um item pelo editor, a seleção abre após a navegação para a galeria.

O projeto preparado para render usa uma sessão determinística no adaptador de cenas nativas. A prévia mantém uma sessão aleatória para validar as mensagens entre janelas.

Os roteiros são originais e usam dados identificados como fictícios. Cenas e sequências reaproveitam trechos dos templates, com IDs próprios. A expansão compartilha um renderizador SVG, CSS e GSAP. Os 3.000 recursos permanecem como meta. Os 1.292 ainda não catalogados exigem famílias úteis e revisão visual própria. Não foram preenchidos com variações de cor.

Na raiz da aplicação, `node scripts/test-motion-expansion.mjs <pasta-de-evidências> --write-proof` verifica os recursos em Edge por `file://`. `node scripts/test-motion-legacy-review.mjs <pasta-de-evidências> --write-proof` repete a revisão dos itens antigos com rede externa bloqueada. Os arquivos de prova fixam hashes. Alterações exigem nova execução.

`node scripts/test-motion-expansion-portability.mjs <release-preparada> <pasta-nova>` confere as quatro proporções, a mídia própria e a leitura das versões anteriores. `node scripts/render-motion-expansion-demos.mjs <release-preparada> <pasta-fora-do-repo>` gera os 15 exemplos locais. O render de demonstração usa quadros do navegador e FFmpeg. O áudio é um sinal sintetizado de teste. A tela demonstrativa é simulada e identificada como tal.

`node scripts/export-motion-expansion-plugin.mjs <runtime-stage> <pasta-nova>` gera o pacote da skill e do plugin. A busca na conta não identificou o plugin original. Ao aplicar o pacote, preserve as regras adicionais da instalação existente. A atualização remota permanece pendente.

As instruções, os modos, os scripts auxiliares e os avisos da skill 1.4.0 foram preservados a partir da pasta canônica, com o SHA registrado em `guidance-provenance.json`. `scripts/import-motion-guidance.mjs <pasta-canônica>` repete a importação após conferir esse SHA. O pacote encaminha os comandos de catálogo e render à release atual em `runtime/`. O catálogo em `library/` é uma cópia para consulta.

O worker aceita até 1.800 segundos por seleção e verifica espaço temporário antes do render. `MOTION_RENDER_TIMEOUT_MS` ajusta o prazo do processo entre um minuto e duas horas. A capacidade real depende do host. Os limites de upload, fila e retenção continuam aplicáveis.

### Fontes consultadas na expansão

As revisões abaixo servem à pesquisa. O catálogo da release mantém as revisões próprias de cada item, registradas na auditoria efetiva. Uma fonte pesquisada não aumenta a contagem de recursos disponíveis.

| Fonte | Revisão consultada | Decisão |
|---|---|---|
| [HyperFrames](https://github.com/heygen-com/hyperframes) | `d37b3e291ab9106dddae2f10a08c6039fd4ab981` | Apache 2.0 no arquivo LICENSE. A expansão usa a revisão já fixada na release. |
| [React Video Editor](https://github.com/reactvideoeditor/remotion-templates) | `6209b724798e48ff395f8df1a6fa2d26082372b5` | README declara MIT. O item Remotion segue retido pelo gate de execução do serviço. |
| [Ali Abassi](https://github.com/ali-abassi/remotion-templates) | `6c4f6f9b08aacd73469ad4471836356931ff092b` | README distingue direitos de terceiros. Sem licença geral comprovada na raiz, apenas referência. |
| [RenderComp Free](https://github.com/RenderComp/free-remotion-templates) | `f648980e528defb7594e24c6447055f0540f340b` | LICENSE MIT e ASSETS.md presentes. O projeto anuncia 50 templates. Nenhum foi incluído nesta expansão. Remotion tem licença própria. |
| [Remotion Bits](https://github.com/av/remotion-bits) | `de35fda84b7b6acbe549a0b302a82ef211e8ef1e` | README declara MIT. Revisão individual de assets e dependências pendente, sem importação. |
| [snapcn](https://github.com/snapcndev/snapcn) | Sem revisão fixada | GitHub respondeu com redirecionamento. Confirmar origem e licença antes de importar. |
| [Locomotion](https://www.locomotion.pro/) e [RemotionUI](https://remotionui.com/) | Sites consultados, sem revisão de código | Referências de componentes. Direitos de redistribuição de cada componente ainda não comprovados. |

Os itens anteriores de AI Video Library e Hyper Motion conservam suas revisões e avisos na [auditoria original](../apps/design-system/motion-publication-audit.json). Os arquivos de mídia, fontes e dependências mantêm seus avisos próprios. A licença de um template não concede automaticamente direitos sobre a execução do [Remotion](https://www.remotion.dev/license) no serviço. A [FAQ](https://www.remotion.dev/docs/license/faq) permite automação na licença gratuita para entidades elegíveis, incluindo organizações com até três pessoas. Para empresas fora dessa condição, a modalidade de automação tem mínimo mensal e cobrança por render conforme a [tabela oficial](https://www.remotion.dev/pricing). O serviço aceita seleções de modelos próprios e não recebe código Remotion enviado pelo usuário. O responsável pela conta precisa comprovar a elegibilidade ou o contrato aplicável antes de habilitar a flag.

As galerias de referência, incluindo CodePen, Motion Array, VideoHive, Pexels, Mixkit e Freesound, não entram automaticamente como assets. Cada arquivo exige verificação de licença, autoria e condições de hospedagem. Os demais endereços do plano seguem como pesquisa pendente de revisão individual.

Para refazer apenas a aula longa, defina `MOTION_DEMO_ONLY=aula-longa`. Ela usa quatro capítulos de 45 segundos. `node scripts/audit-motion-expansion-demos.mjs <pasta-dos-vídeos>` confere duração, streams, volume e quadros amostrados e grava uma folha de contato. A revisão visual da folha complementa as verificações automáticas.

## Serviços e gates

O Design serve posters versionados com cache imutável. A origem de prévia prevista é `motion-preview.rotadeataque.com.br`. O serviço separado restringe arquivos e aplica CSP. A origem de prévia é pública quando ligada. A confirmação operacional de GSAP é exigida antes de liberar prévias e render. A análise do uso atual consta na [auditoria](MOTION-AUDITORIA-PUBLICACAO.md). A licença Remotion para execução no serviço permanece pendente.

`MOTION_PREVIEW_ENABLED`, `MOTION_RENDER_ENABLED`, `MOTION_GSAP_CONFIRMED` e `MOTION_REMOTION_LICENSE_CONFIRMED` começam desligadas. Em `MOTION_AUDIENCE=pilot`, cada pessoa informa um código próprio após o login. `MOTION_ACCESS_USER_IDS` lista os IDs de teste e `MOTION_PILOT_CREDENTIALS` guarda no ambiente protegido um objeto JSON que associa cada ID a um código aleatório de pelo menos 32 caracteres. A sessão Motion assinada dura oito horas e cada consulta de mídia e job usa o ID piloto. Sem configuração válida, o acesso fica fechado. Isso separa os dados mesmo quando o login do Design usa uma senha compartilhada. Remova o ID da lista para revogar o acesso.

A migração aditiva `0034_motion_library.sql` cria as tabelas Motion. O worker requer Chromium, FFmpeg, fontes e bucket privado exclusivo em `S3_BUCKET_MOTION`. Configure uma conta de serviço restrita ao bucket por `S3_MOTION_ACCESS_KEY_ID` e `S3_MOTION_SECRET_ACCESS_KEY`, com permissão para consultar a política. A aplicação rejeita a chave compartilhada do Design. A fila limita dez jobs ativos, três por usuário, 1.800 segundos, 40 recursos e 256 MiB por job. Cada upload aceita até 64 MiB. O worker usa lease, recuperação de interrupções e limpeza periódica. Jobs e mídias vinculadas ficam por 30 dias, uploads sem vínculo por sete dias.

Com o bucket configurado, a limpeza periódica continua quando o render é desligado. Uma falha de armazenamento durante a remoção pode deixar arquivos sem vínculo. A operação deve conferir esses arquivos e a política de expiração do bucket no aceite.

Para R2, `S3_MOTION_ENDPOINT` pode apontar para uma conta diferente da usada pelo Design. O R2 não oferece `GetBucketPolicy` na API S3. Depois de conferir no painel Cloudflare que `domains/custom` está vazio e `domains/managed` está desabilitado, configure `MOTION_R2_PRIVATE_BUCKET` com o nome exato do bucket. A aplicação exige essa confirmação e verifica a existência do bucket. Reconfira a privacidade no painel se a configuração de domínio mudar. A credencial de objetos deve ficar restrita ao bucket Motion.

Antes da publicação, confirme licença GSAP, bucket e política privada, DNS, TLS, túnel, capacidade e janela autorizada. Para Remotion, confirme separadamente o direito de execução no serviço. Use o runbook [DEPLOY.md](../deploy/DEPLOY.md). Em falha, desligue novas submissões e preserve jobs e schema aditivo ao retornar à release anterior. O aceite exige sessão piloto, teste entre contas, upload e download privados, render web completo, cancelamento, retomada e limpeza. A ampliação da audiência depende do aceite e de autorização.

## Aceite piloto em 27 de dezembro de 2026

A release de catálogo `1.2.0-e42f904c2fc07328` está publicada para a audiência piloto. O SHA-256 do catálogo é `ade9805ddcec121f32ee5c3f49b0a17b56021d2373b0ec155eb862da7ccbba57`. A migração aditiva `0034_motion_library.sql` foi aplicada. Prévia, render e confirmação GSAP estão ativos. A confirmação Remotion permanece desligada. A audiência geral depende de autorização própria.

As imagens do Design API, Prospector e executor usam a tag `41b8c33bc6bfe3b0c44298fc`. Web e serviço de prévia usam `c06709bc7fdbe3b0c44298fc`. O worker Motion usa `7bd89156752be3b0c44298fc`, com a correção do preparador. A revisão anterior registrada é `285b57003b05e3b0c44298fc`. Preserve o schema e os jobs ao voltar as imagens. O backup validado anterior à publicação está fora do repositório.

O piloto confirmou busca com acentos, favoritos após recarga, seleção, cópia, ZIP com caminhos relativos, recusa de mídia ausente, isolamento entre contas, duplicidade, cancelamento e três downloads MP4. Os três vídeos têm 1080×1920 e 10 segundos. Um contém voz e legendas SRT/VTT, outro contém SFX e o terceiro não tem faixa de áudio. A comparação da voz com o MP4 mediu atraso global de 5 ms e correlação 0,992. A seleção baixada foi validada e preparada pela skill. O teste de download do navegador usou a leitura do Blob quando a gravação pelo navegador falhou no caminho de rede.

O mesmo ZIP foi reaberto pela skill e a composição inteira foi renderizada pelo comando `engine.mjs hyperframes`. O MP4 local tem H.264, AAC e 1080×1920. A inspeção incluiu quadros aos 2 e 7 segundos. O HyperFrames registrou um aviso de empilhamento e uma requisição 404 sem interromper o render. O arquivo de saída e o `ffprobe` foram conferidos.

O inventário contém 1.708 IDs, dos quais 1.707 publicados, incluindo 1.667 recursos visuais e 40 SFX. A validação automática de prévia cobre os visuais liberados. O render completo foi comprovado nos três exemplos, sem render individual de todo o catálogo. A meta de 3.000 recursos ainda requer 1.292 novos recursos com revisão própria. Os 300 templates originais da expansão estão disponíveis. O item Remotion segue retido até a confirmação de licença do serviço.

Durante o fechamento, o disco do host ficou sem espaço e o ext4 do WSL entrou em `emergency_ro`. O Docker parou e as rotas públicas responderam 502. Após reiniciar o Ubuntu, Docker, túnel e banco voltaram a ficar ativos. As rotas de saúde do Design e do Prospector, a prévia e a consulta autenticada ao catálogo e aos jobs passaram novamente. Antes de novas operações pesadas, confira o espaço livre no host Windows e no WSL. A validação do bucket e dos jobs deve considerar a capacidade real de cada host.
