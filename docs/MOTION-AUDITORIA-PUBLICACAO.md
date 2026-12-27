# Auditoria de publicação Motion

Release `1.1.0-5ffa6d236ab113f8`, catálogo `1.1.0`.
SHA-256 do catálogo `0e09121e3ea640a90dc73e84daf364cc720f24d18175226b9c64bd814269bada`.

A lista por ID, com revisão, URL, hash, decisão e justificativa, está em [motion-publication-audit.json](../apps/design-system/motion-publication-audit.json).
O teste local de prévia em Chromium por file://, com rede externa bloqueada, passou em 469/518 recursos visuais. A projeção libera 471 recursos, incluindo 431 visuais. A projeção visual também foi testada por file://. A inspeção visual foi feita por amostra dos 12 templates. A origem de produção ainda exige aceite.
A coluna liberados indica a projeção estática após a auditoria. A publicação em produção permanece em zero nesta verificação. Render local por captura de quadros e FFmpeg aparece na coluna renderizados. O worker de produção ainda requer ensaio.

| Fonte | Categoria | Encontrados | Liberados | Publicados | Prévias automáticas | Renderizados locais | Pendentes |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Aaryan6/ai-video-library | Efeitos sonoros | 40 | 40 | 0 | 0 | 0 | 0 |
| Aaryan6/ai-video-library | Fundos | 25 | 2 | 0 | 4 | 0 | 23 |
| Aaryan6/ai-video-library | Ganchos visuais | 80 | 78 | 0 | 78 | 0 | 2 |
| Aaryan6/ai-video-library | Gráficos | 58 | 57 | 0 | 57 | 0 | 1 |
| Aaryan6/ai-video-library | Legendas | 18 | 16 | 0 | 16 | 0 | 2 |
| Aaryan6/ai-video-library | Temas | 16 | 13 | 0 | 13 | 0 | 3 |
| Aaryan6/ai-video-library | Tipografia animada | 12 | 12 | 0 | 12 | 0 | 0 |
| Aaryan6/ai-video-library | Transições | 19 | 19 | 0 | 19 | 0 | 0 |
| breslavsky/hyper-motion | Fundos | 1 | 0 | 0 | 1 | 0 | 1 |
| breslavsky/hyper-motion | Ganchos visuais | 1 | 0 | 0 | 1 | 0 | 1 |
| breslavsky/hyper-motion | Tipografia animada | 1 | 0 | 0 | 1 | 0 | 1 |
| breslavsky/hyper-motion | Transições | 1 | 0 | 0 | 1 | 0 | 1 |
| heygen-com/hyperframes | Fundos | 14 | 12 | 0 | 13 | 0 | 2 |
| heygen-com/hyperframes | Ganchos visuais | 105 | 97 | 0 | 104 | 0 | 8 |
| heygen-com/hyperframes | Gráficos | 48 | 42 | 0 | 47 | 0 | 6 |
| heygen-com/hyperframes | Legendas | 17 | 3 | 0 | 17 | 0 | 14 |
| heygen-com/hyperframes | Tipografia animada | 23 | 19 | 0 | 21 | 0 | 4 |
| heygen-com/hyperframes | Transições | 66 | 49 | 0 | 51 | 0 | 17 |
| local | Templates completos | 12 | 12 | 0 | 12 | 3 | 0 |
| reactvideoeditor/remotion-templates | Tipografia animada | 1 | 0 | 0 | 1 | 0 | 1 |

## Direitos e condições

Os objetos Git e avisos foram conferidos nas revisões fixadas. AI Video Library declara MIT para código original, temas, SFX sintetizados e assets gerados. Fontes vendorizadas conservam os avisos próprios. HyperFrames usa Apache-2.0, com itens de referência externa ou conteúdo incorporado retidos para revisão. Hyper Motion permanece pendente de conferência de SOURCE.json e avisos de componentes. React Video Editor declara MIT no README, com execução Remotion pendente.
A licença padrão do GSAP permite uso comercial em interfaces e restringe ferramentas que concorram com a criação visual de animações do Webflow. A Biblioteca Motion oferece cenas de vídeo predefinidas, com troca de texto, cores, mídia e ordem. Ela não oferece criação livre de animações de sites ou edição de keyframes. Esse escopo se enquadra no uso comercial permitido e na orientação para ferramentas de nicho. A confirmação deve ser revista se o produto passar a oferecer um construtor visual concorrente. Consulte a [licença e FAQ do GSAP](https://gsap.com/community/standard-license/).

O pacote Remotion 4 exige licença de empresa para organizações com fins lucrativos acima de três funcionários. Não foi localizada comprovação de elegibilidade ou contratação. A execução permanece desabilitada e o item correspondente segue retido. Consulte os [termos do pacote](../apps/design-system/motion-release/1.1.0-5ffa6d236ab113f8/engines/remotion/package-lock.json) e a [FAQ do Remotion](https://www.remotion.dev/docs/license/faq).
A origem dos arquivos de fonte e seus avisos constam em [manifest.json](../apps/design-system/scripts/motion-preview/vendor/ai-fonts/manifest.json). Avisos dos repositórios estão em [notices](../apps/design-system/scripts/motion-preview/vendor/notices/).

## Reprodução

Na pasta `apps/design-system`, execute `node scripts/verify-motion-release.mjs`, `node scripts/test-motion-preview-file.mjs <pasta-de-evidencias>` e `python scripts/audit-motion-publication.py <pasta-de-evidencias>/preview-file-results.json`. O teste de prévia lê arquivos locais e não inicia servidor.
A projeção pública é criada por `node scripts/stage-motion-public.mjs <diretório-novo>`. A API e o worker conferem a mesma lista e o hash do catálogo. As prévias e o render exigem a confirmação GSAP. Remotion permanece desligado.
