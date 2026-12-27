---
name: rota-motion-studio
description: Cria, edita, audita e refina vídeos com roteiro falado, gancho audiovisual, motion graphics, tipografia cinética e narração sincronizada. Use para animar Reels, Shorts e TikToks, criar peças editoriais, anúncios, demonstrações, aulas e títulos animados ou corrigir ritmo lento, copy genérica e voz artificial.
---

# Rota Motion Studio

Resolva caminhos a partir desta pasta. Trabalhe no projeto do usuário. Guarde brief, fontes, cenas, código editável, áudio e laudo junto do vídeo.

Leia [fluxo](references/fluxo.md), [direção](references/direcao.md) e [auditoria](references/auditoria.md). Abra apenas o guia pertinente no índice de [modos](references/modos.md). Abra [áudio](references/audio.md) com voz, música, efeitos ou legendas. Em [motores](references/motores.md), escolha HyperFrames por padrão e Remotion para React, dados ou continuidade de um projeto existente. Use FFmpeg para corte e composição de mídia quando o código de animação for desnecessário.

## Pesquisa e referências externas opcionais

Abra [pesquisa e referências](references/pesquisa-referencias.md) quando o briefing pedir pesquisa ou checagem de fatos, ou quando o usuário enviar um link de vídeo como referência. Para pesquisa, use a conexão Firecrawl existente, priorize fontes oficiais e registre cada dado do roteiro com a URL que o sustenta. Para um link de vídeo, consulte primeiro os metadados e as legendas disponíveis com yt-dlp. Recupere legendas quando úteis ao pedido e importe o arquivo de vídeo somente mediante solicitação explícita e com mídia autorizada. As duas ferramentas são opcionais e independentes do fluxo local de renderização.

## Biblioteca de recursos

Quando receber `proximo-video.json` ou um pedido copiado da Biblioteca, leia [biblioteca](references/biblioteca.md). Valide versão, IDs, ordem, motor, parâmetros e mídia com `node scripts/library.mjs validate SELECAO.json`. Consuma a seleção na ordem indicada, registre ajustes editoriais e prepare a composição pelo comando do guia. Se um ID começa com `rota-template-`, carregue a composição completa com as quatro cenas, transições e fechamento descritos em `library/catalog.json`. Ajuste cada campo de título, texto e dados e substitua os espaços de mídia pela gravação, recorte do apresentador, documento e capturas autorizados do briefing. Ajuste a duração e a paleta; use a narração fornecida e `palavras-final.json` sincronizadas quando houver voz. Os campos de legenda dos exemplos apenas demonstram o tratamento visual; as palavras finais governam a legenda de produção. Valide todos os caminhos antes do render. Quando receber apenas um briefing, consulte `library/catalog.json` ou `node scripts/library.mjs list BUSCA`, selecione os IDs compatíveis e monte o mesmo JSON. Use a gravação real, sincronize os efeitos e as legendas aos tempos da fala, e adapte a direção à Rota. Os templates completos, presets e prévias são dados fictícios e precisam de fontes oficiais para publicação sobre concurso real. O restante do fluxo de roteiro, voz, aprovação, auditoria e render se aplica aos dois usos.

- **Autônomo**. Resolva escolhas reversíveis pelo brief e registre-as. Tire do roteiro as afirmações sem fonte. Peça ao usuário evidência indispensável que esteja ausente.
- **Dirigido**. Obtenha aprovação do conceito e roteiro, depois do storyboard e frames-chave, depois da prévia corrigida. Registre a versão aprovada.
- Serviços pagos e envio de material a provedores dependem de autorização. Prefira mídia local. Logo, interface, número, depoimento e material de arquivo precisam de procedência ou marcação explícita de ficção. Preserve texto aprovado.

## Roteiro, voz e movimento antes do render

Para cortes, remoção de silêncio ou alteração de velocidade, siga o contrato de palavras em [áudio](references/audio.md). Finalize a edição e use `captions.py timeline` para gerar `palavras-final.json` uma única vez. Se a transcrição veio do bruto, aplique a mesma lista de cortes do `media.py assemble`. Se veio do editado, preserve os tempos diretamente. A legenda cinética, SRT, VTT e a auditoria devem ler as palavras finais, inclusive antes e depois de emendas. Confira o áudio e a faixa de legenda no MP4 exportado.

1. **Roteiro e primeiro segundo.** Para vídeo curto, mostre de saída o dado, gesto, conflito ou pergunta que o vídeo entrega. Trabalhe juntos fala, texto e imagem. A abertura deve fazer sentido no mudo. Escreva para ser lido em voz alta, avance uma ideia por batida e encerre com uma ação principal quando houver CTA. Na Rota de Ataque, aplique a Copy de Ataque (`copy-de-ataque`) à criação ou revisão de roteiro e legenda quando a skill estiver disponível. Em revisão de lote, avalie cada peça pelo próprio gancho, promessa e entrega. [Fluxo](references/fluxo.md) · [Social vertical](references/modos/social.md)
2. **Voz antes da montagem.** Use gravação natural adequada à peça ou TTS expressivo. Para Reels falados da Rota em português brasileiro, prefira Gemini TTS autorizado quando disponível. Puck é o ponto de partida já usado no lote aprovado, ajustável ao público e ao tom. Faça uma amostra com o gancho e o trecho mais difícil. Escute cadência, pronúncia e naturalidade antes de fixar os tempos. Se a voz soar mecânica, mude a direção, a voz ou o motor e confira outra tomada. [Áudio](references/audio.md)
3. **Animação que faz a cena avançar.** Marque por batida o objeto ou palavra em foco, o que muda na imagem e o ponto de fala, silêncio ou som que dispara a mudança. Use variação de escala, entrada, reação, corte ou transformação conforme a ideia de cada cena. Reserve repouso para leitura, escolha ou efeito dramático. Audite a prévia em movimento e corrija sequências que ficam paradas sem função. Preserve a arte aprovada ao corrigir voz, copy ou ritmo. [Direção](references/direcao.md) · [Auditoria](references/auditoria.md)

Valide o manifesto com `python scripts/plan.py check projeto.json`. Antes de animar, examine os frames-chave e aplique o teste da retirada. Durante a composição, derive cada estado do frame/tempo. Reproduza a prévia com áudio, abra a prancha e as passagens reportadas, corrija as causas e reavalie os trechos. Para um parecer independente, dê ao revisor o brief e as evidências, sem o diagnóstico de quem produziu. Registre a ausência desse parecer se indisponível.

Abra o [início rápido](README.md) para criar uma composição nova com `new-project.mjs`. Para medir textos e controles em HTML, marque os elementos no projeto e rode `measure-layout.mjs` nos quadros relevantes. Na etapa final rode `plan.py gate` para validar as decisões registradas, seguido de `media.py inspect` no MP4 de entrega para conferir as faixas e metadados.

A entrega exige o MP4 definitivo, fonte editável, relatório com cenas e timestamps, evidência das correções e identificação do que ficou pendente. A inspeção técnica complementa a escuta e a revisão visual.


## Biblioteca expandida 1.2

O runtime atual está em `runtime/current.json`. Consulte a revisão indicada em `runtime/<release>/library/catalog.json`. O catálogo resumido em `library/catalog.json` serve à consulta. Os comandos `scripts/library.mjs` e `scripts/engine.mjs` encaminham para a release atual.

Preserve IDs, ordem, motor, proporção e parâmetros de `proximo-video.json`. As composições novas aceitam 9:16, 16:9, 4:5 e 1:1. Consulte [a execução](references/execucao.md) e [os direitos](references/licencas.md). As regras de direção, voz, auditoria e os modos anteriores continuam em vigor.
