# Biblioteca visual Rota Motion Studio

Abra [a biblioteca](../library/index.html) no navegador depois de instalar as dependências da skill. Ela funciona com arquivos locais e não precisa de servidor. No diretório da skill:

```sh
npm ci --ignore-scripts
node scripts/library.mjs build
node scripts/library.mjs check-catalog
```

## Seleção e briefing

- Abra Templates completos, uma categoria ou busque pelo assunto e pelas tags. Os cards de origem exibem quadros reais gravados nas prévias locais. A galeria carrega os quadros conforme a navegação e pagina em lotes de 48. Abra o recurso e acione a prévia para reproduzir. Ao abrir um template, selecione cada uma das quatro cenas para revisar a sequência e edite os campos antes de adicionar ao próximo vídeo.
- Ordene as cenas pelos botões Subir e Descer. Efeitos sonoros entram no início da cena visual anterior, ou no início da composição se estiverem na primeira posição. O ajuste de volume fica no item.
- Copiar pedido para o Codex e Exportar seleção compartilham a mesma estrutura `catalogVersion`, `aspect`, `renderer` e `items` (cada entrada tem `id`, `order` e `params`). O JSON é a seleção editável, inclusive quando um ID se repete.
- A interface estática usa o resultado do último exame dos caminhos locais. Rode `build` após alterar o catálogo, mover seus recursos ou instalar a biblioteca. O comando local de validação examina os arquivos novamente, incluindo as mídias informadas. As mídias podem ser PNG, JPG, WebP ou MP4/WebM/MOV locais. Informe caminhos relativos à pasta da seleção. Para gravações em outra pasta, use uma pasta de projeto como base no preparo.
- Com um briefing, consulte `node scripts/library.mjs list edital`. Escolha IDs pelo efeito desejado e use os parâmetros declarados no catálogo. Os presets dentro do catálogo já trazem uma lista de IDs, ordem e valores. Guarde uma seleção específica do projeto antes do preparo.
- Confirme os direitos da gravação, imagens e documentos. Substitua o texto fictício pelo texto aprovado a partir das fontes oficiais. Retire a identificação de demonstração apenas para uma peça documental com fontes verificadas.

## Templates completos

Os doze IDs `rota-template-*` representam uma composição inteira em 9:16, com quatro cenas editáveis e ritmo inicial de 2, 3, 3 e 2 segundos. São seis formatos com duas propostas cada. O catálogo declara a sequência, layout, transição e parâmetros de cada cena. Ao preparar um template, o manifesto gerado contém as quatro cenas e a linha de tempo ajustada à duração escolhida.

- `media`: gravação principal ou imagem. O vídeo mantém seu áudio se nenhuma narração externa for indicada. Use recorte do apresentador (`subjectMedia`, PNG/WebP transparente) para o título em profundidade.
- `documentMedia`, `detailMedia` e `screenMedia`: substituem recortes de documento, imagem de apoio e captura da plataforma. Capturas de tela aceitam vídeo. Para um documento, recorte a página real antes de preparar a composição.
- `title1` a `title4`, `body1` a `body4`, valores dos indicadores e cores ajustam os dados e a identidade. O primeiro plano, o ritmo e o fechamento podem ser refinados no código editável.
- `narration`: WAV, MP3, M4A, AAC ou OGG local. `wordsFile`: arquivo `palavras-final.json`, com os tempos da edição final em segundos. Use a mesma lista de cortes do fluxo de áudio para palavras transcritas no bruto.
- As legendas `caption1` a `caption4` servem à demonstração visual. Com gravação ou narração de produção, forneça as palavras finais da versão editada. O template usa esses timestamps para destacar cada palavra.
- O material fictício vem marcado na arte. Substitua os dados, use as fontes do briefing, revise a duração de gravação e as margens de segurança antes da entrega.

## Preparar, editar e renderizar

```sh
node scripts/library.mjs validate proximo-video.json
node scripts/library.mjs prepare proximo-video.json projeto-video
python scripts/plan.py check projeto-video/project.json
node scripts/engine.mjs hyperframes projeto-video proximo-video.mp4 --fps 30 --workers 1 --no-browser-gpu
python scripts/media.py inspect proximo-video.mp4 revisao --plan projeto-video/project.json
```

O preparo preserva `selection.json`, gera um manifesto e uma composição editável de 1080 × 1920 a 30 fps. Os caminhos de código são resolvidos a partir da skill, e os arquivos do projeto são copiados para a pasta nova. Quando houver uma mídia em cada cena, o adaptador disponibiliza uma camada de fundo. A filmagem é base da edição. Defina cortes, enquadramento, matte, posição, nível de áudio e sobreposições adequados à peça. Use `media.py` e os motores existentes para encaixar a voz original sem duplicar áudio. Sincronize por palavra quando houver legendas. Os campos de duração geram uma linha de tempo contígua, arredondada para 30 fps. Ajuste a posição dos efeitos sonoros de acordo com o movimento e a fala.

Para um projeto React, escolha o motor Remotion na seleção. Instale as dependências de `engines/remotion` com `npm ci --ignore-scripts` e confirme a elegibilidade de uso da licença do motor. O preparo gera `props.json` e a pasta `public`. Use caminhos absolutos para as opções de CLI abaixo, ou a partir do diretório do motor:

```sh
node scripts/engine.mjs remotion engines/remotion/library.jsx BibliotecaRota proximo-video.mp4 --props=CAMINHO_ABSOLUTO_DO_PROJETO/props.json --public-dir=CAMINHO_ABSOLUTO_DO_PROJETO/public
```

O componente de texto deslizante usa o spring do template React adaptado. A prévia HTML mostra o gesto equivalente. O render oficial Remotion é a referência de timing para essa categoria. A composição automática exige um motor visual por seleção. Recursos FFmpeg de áudio podem ser usados com ambos. Quando houver uma necessidade editorial de combinar motores, prepare blocos separados, renderize e edite pelo fluxo existente.

Confirme a cor, tipografia, largura e margem de segurança de cada texto em tamanho de celular. O manifesto de preparo é o ponto de partida. Complete o brief, as fontes, os direitos, as evidências e o laudo conforme [fluxo](fluxo.md) e [auditoria](auditoria.md). Para produção, execute também `plan.py gate` e revise o MP4 em movimento com o som real.

## Procedência e manutenção

[catalog.json](../library/catalog.json) é o contrato comum à galeria, skill e plugin. A versão 1.1.0 preserva os quinze IDs anteriores; a validação aceita seleções 1.0.0 com IDs e campos ainda válidos. `catalog-base.json` guarda os itens e presets originais, `templates.json` descreve as composições Rota. `catalog-data.js` é gerado do catálogo e inclui as verificações de arquivo e contagens de procedência.

Os recursos nativos preservam o código original, parâmetros, arquivos locais, proporção original, revisão e licença. `nativeConfig` apresenta os campos originais em JSON. A prévia do iframe isolado executa o mesmo HTML e a timeline nativa usada na renderização da seleção. Em 9:16, uma peça horizontal é enquadrada integralmente; adapte a composição quando o briefing pedir ocupação vertical. Previews dos recursos importados mantêm a estética de origem; ajuste texto, marca, cores e mídia a partir dos campos e código no projeto preparado.

`library/import-report.json` lista cada registro encontrado, importado, repetido ou pendente, com motivo, e separa quadros renderizados da comprovação em MP4. O importador lê o catálogo do AI Video Library, o registro e índice de documentação do HyperFrames e os dois índices do Hyper Motion. Os índices e os READMEs/LICENÇAS estão em `library/sources/`, fixados pelas revisões em `revisions.json`. Fontes de terceiros sem licença conferida usam a pilha de fallback na prévia. Arquivos de demo e código dispensam dependência de internet na reprodução final. Recursos com direitos ou dependências ainda pendentes permanecem no relatório.

Para regenerar o catálogo de uma máquina com Node, Python, Chrome e dependências da skill:

```sh
npm ci --ignore-scripts
python scripts/import-library.py
```

A importação consulta as revisões fixadas, baixa o lote elegível, gera os adaptadores e testará cada prévia no Chrome local. O comando pode levar minutos. `--offline` reaproveita os arquivos de origem já presentes; itens não distribuídos no pacote podem precisar da atualização online. A planilha de procedência inclui a razão de uma entrada ainda indisponível. Para apenas conferir e atualizar o índice estático dos arquivos presentes, use `node scripts/library.mjs check-catalog` e `node scripts/library.mjs build`.

Firecrawl e yt-dlp seguem opcionais: leia [pesquisa e referências](pesquisa-referencias.md) quando o briefing pedir pesquisa, checagem ou referência por link.
