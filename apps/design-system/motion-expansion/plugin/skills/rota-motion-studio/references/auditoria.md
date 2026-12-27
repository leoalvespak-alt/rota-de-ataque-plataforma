# Auditoria com evidências

Inspecione prévia com som, prancha, frames de transição e amostra em tamanho de consumo. Anote cada achado em `templates/revisao.json`. O LEDGER pede cena, timestamp, evidência observável, causa, mudança, reteste e autor da revisão. Classifique como impeditivo, material ou polimento. Trate indicação automática como ponto de investigação. Sem uma evidência observada, deixe o item pendente.

Em revisão localizada, conserve a arte, a copy e a voz que já foram aprovadas e estão fora do pedido. Se um desses elementos limitar a correção, registre o trecho e o efeito sobre a cena.

- Cubra o texto na prancha. Se as cenas virarem cartões sobre fundo vazio, refaça a imagem. Elimine moldura de página, HUD, selos, rodapés publicitários, kickers automáticos, telas de métricas e rótulos redundantes. Faça dados e números aparecerem como parte de uma relação demonstrável.
- Retire em teste cada brilho, vidro, gradiente, contorno, partícula, ícone, emoji ou textura que disputa atenção. Se a compreensão e a identidade sobreviverem intactas, remova. Neon de interface sem motivo, adereços SaaS e provas inventadas bloqueiam entrega. Examine repetição de composições, primeiras associações óbvias, encerramento longo e texto de slogan genérico.
- Compare poses antes e depois do corte. Observe entradas em bloco, mesma transição em série, câmera sem destino, jitter em contornos, antecipação ausente e movimento que interrompe leitura. Confira sombras, mãos ou rostos artificiais, recortes, proporções esticadas e falhas de continuidade.
- Veja o primeiro segundo no mudo e depois com som. Identifique o assunto, o motivo para continuar e onde a promessa é cumprida. Se o início fica em fichas vazias, título genérico ou preparação longa, traga para a abertura a ação, a pergunta ou o dado que justifica assistir.
- Assista ao vídeo inteiro e marque o timestamp em que a fala avança e a imagem continua no mesmo estado. Decida se o repouso serve à leitura, à resposta ou à pausa dramática. Quando faltar ação, altere a composição ou o tempo do corte e reteste o trecho. Uma prancha com quadros bonitos verifica layout, e a reprodução verifica andamento.
- Confira legenda com a fala em velocidade real, palavra tônica e margem do aplicativo. Escute dicção, pronúncia, ruído, respiração, volume e mascaramento. Narração sintética com cadência mecânica exige ajuste, nova tomada ou troca de voz. Se a peça precisa de narração e a voz aceitável ainda está pendente, identifique o arquivo como prévia.
- Verifique o que dá valor positivo à peça: situação reconhecível, detalhe próprio do assunto, ideia narrativa legível, composição intencional e som desenhado para a ação. A ausência de clichês é apenas um requisito.

Para retrato, comece com guias conservadoras de 8% à esquerda, 18% à direita, 10% em cima e 23% embaixo para informações essenciais. São margens de trabalho, não requisitos oficiais. Confira com a interface e o CTA do destino efetivo. Elementos que sangram podem sair da área segura por intenção e registre o motivo.

Para conferir medidas no manifesto, defina `safeInsets: [esquerda, topo, direita, base]` em pixels. Cada item de `framingChecks` tem `time` e `boxes`. Exemplo de caixa: `{"id":"legenda","rect":[80,1300,720,86],"collisionGroup":"texto"}`. Retângulos do mesmo grupo são comparados no mesmo instante. Marque `safe:false` para uma sangria intencional. As áreas anotadas vêm da composição ou do inspetor visual. O script não estima a geometria de objetos a partir do MP4.

Em HTML, marque cada elemento que precisa ser medido com `data-audit-id="titulo"`. Use `data-audit-group="texto"` nos elementos que nunca devem sobrepor-se. Marque sangrias com `data-audit-safe="false"`. Rode `node scripts/measure-layout.mjs PROJETO projeto-medido.json CHROMIUM 0.5,1.25,3` e valide o JSON produzido com `plan.py check`. A medição usa o retângulo renderizado no Chromium. Para Canvas, SVG complexo, máscaras e recortes, confirme as bordas no quadro exportado.

O campo `signals` indica gradiente, filtro de fundo, borda arredondada preenchida e sombras do elemento marcado. Busque efeitos empilhados ou repetição entre elementos no mesmo tempo. Cada sinal isolado exige contexto visual. Registre defeito somente quando a função, a evidência e a correção estiverem claras.

Use `media.py inspect` para metadata, níveis, silêncio, frames escuros, congelamento e cortes. Verifique sobreposição e corte por inspeção de prévia, frames-chave e estados intermediários. Conteúdo deliberadamente imóvel, escuro ou mudo pode ser válido. Use `media.py excerpt` e revise o intervalo com uma folga antes e depois. Confira novamente no MP4 final.

Com `--plan`, a inspeção compara também o início das faixas e a duração da faixa exigida. Declare `audioTargets` se o trabalho tiver limites acordados, por exemplo `{"lufsRange":[-18,-14],"truePeakMax":-1.5}`. A tolerância temporal cobre um quadro e a janela de codificação AAC. Confirme os ataques audíveis e as falas vendo o trecho, pois o tempo nominal da faixa não mede a posição de cada palavra.

Peça um parecer independente baseado no mesmo brief e nos arquivos. Registre divergências por evidência. Um checklist artificial de aprovação, pontuação global de slop ou inferência de autoria tem pouca validade. Use `plan.py gate` para validar a completude do laudo e bloquear pendências materiais.
