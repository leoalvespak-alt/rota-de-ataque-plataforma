# Fluxo

1. Escreva objetivo, público, canal, proporção, duração, mensagem central, ação e limites. Confirme a variante do fluxo.
   Quando o briefing pedir pesquisa, checagem factual ou trouxer link de referência de vídeo, siga [pesquisa e referências](pesquisa-referencias.md). Registre a relação entre os dados usados e as fontes consultadas antes de fechar o roteiro.
2. Para cada referência, marque início, corte, escala, ponto de atenção, pausa, transição e acento sonoro. Separe técnica de identidade e reúna fontes e direitos dos materiais. `media.py inspect` gera os candidatos a corte e a prancha.
3. Proponha uma ideia que faça sentido para esse tema mesmo com o logotipo coberto. Anote o que ela comunica por imagem.
4. Roteirize ação e reação. Leia a narração em voz alta e confira se a abertura promete o que o vídeo entrega, se cada batida acrescenta algo e se os dados têm fonte. Quando revisar, registre trecho anterior, problema observado e nova frase ou ação. Em lote, confira também se as aberturas repetem a mesma fórmula ou cena.
5. Faça a amostra de locução e resolva as falhas de voz antes da montagem. Preencha `templates/projeto.json` com intervalos contíguos e intenção de cada cena. No storyboard, anote tempo, fala, foco, ação visível e acento sonoro. Ajuste a duração à voz e às pausas de leitura. Use os tempos do áudio real para fechar a montagem.
6. Faça stills do primeiro instante legível, ápice e saída. Abra em tamanho de celular ou de destino.
7. Revise hierarquia, realismo dos materiais e teste do deck. No dirigido, aprove os stills.
8. Anime os estados iniciais e finais primeiro, depois transições e microgestos.
9. Alinhe cortes, efeitos, voz, pausas e legendas pelos tempos reais do áudio.
10. Gere prévia leve ou cenas afetadas. Preserve geometria, fonte e proporção no proxy.
11. Audite a prévia em movimento, com som e no mudo. Revise a abertura, a evolução de cada cena, a sincronia de voz e legenda e o fechamento. Busque revisão externa quando disponível.
12. Ordene correções por conteúdo, leitura, continuidade e acabamento. Refaça os frames relevantes. Antes de remontar, confira vizinhos do corte e continuidade do áudio.
13. Renderize a exportação final. Confira o arquivo codificado, inclusive última fala, último frame, duração e formato.

Para vídeo existente, copie a mídia para o projeto ou referencie-a localmente e preserve o original. Marque os pontos de corte. Separe perdas já presentes no material de perdas do novo render. Substitua cena completa quando o conceito ou o enquadramento falha. Nos demais casos, ajuste só o intervalo e suas transições.

Quando o pedido for só de motion e o roteiro e a voz já estiverem aprovados, trabalhe com os tempos da faixa existente. Localize as pausas, reações e acentos que podem ganhar nova ação na imagem. Peça nova tomada apenas se o usuário ampliar o escopo ou se uma limitação da faixa impedir o efeito pedido.

No fluxo dirigido, registre cada decisão em `approvals` no manifesto. Exemplo de entrada: `{"stage":"conceito","version":"v02","decision":"aprovado","evidence":"brief.md#aprovação"}`. Use `storyboard` e `previa` nas duas etapas seguintes. Acrescente novas decisões em ordem cronológica. Se uma revisão volta a ficar pendente, registre a pendência como a decisão mais recente.
