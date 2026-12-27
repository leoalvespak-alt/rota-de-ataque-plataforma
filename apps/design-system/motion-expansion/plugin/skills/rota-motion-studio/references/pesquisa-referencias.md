# Pesquisa e referências externas

## Quando acionar

| Pedido | Recurso |
| --- | --- |
| Briefing com pesquisa, dados atuais ou checagem de fatos | Firecrawl pela conexão existente |
| URL de página oficial ou documento para conferir fatos | Firecrawl scrape |
| Link de vídeo de referência | yt-dlp, começando pelos metadados e legendas disponíveis |
| Pedido explícito de importação de vídeo autorizado | yt-dlp, após a consulta inicial |
| Material suficiente no briefing, mídia local ou render de uma composição pronta | Fluxo local habitual |

## Firecrawl para fatos e fontes

Use a conexão MCP existente do Firecrawl. Descubra as operações disponíveis pelo mecanismo de ferramentas do ambiente. Para pesquisar, use `firecrawl_search`. Para ler uma URL conhecida, use `firecrawl_scrape`. Siga a skill do conector quando estiver disponível e preserve as regras de custo e autorização da conexão. Se a conexão falhar, registre a falha e siga pela fonte oficial acessível, quando possível. O renderer e os comandos de mídia permanecem independentes do serviço.

Em concursos, priorize o edital vigente e suas retificações, o diário oficial, o portal do órgão e a página oficial da banca. Confira data, abrangência, unidade e contexto do dado. Quando houver divergência, identifique o documento mais recente aplicável e registre a divergência. Uma notícia ou vídeo pode orientar a busca. Confirme o fato com o documento oficial antes de incluí-lo no roteiro.

Guarde `fontes.json` junto do roteiro. Registre uma entrada para cada afirmação factual usada, com os campos `id`, `dado`, `url`, `titulo`, `publicadoEm` (se disponível), `consultadoEm` e `localizacao` (página, item ou seção). Exemplo de estrutura, com valores fictícios para preencher:

```json
[
  {
    "id": "F01",
    "dado": "Quantidade de vagas prevista no edital",
    "url": "URL oficial consultada",
    "titulo": "Título do documento oficial",
    "publicadoEm": null,
    "consultadoEm": "AAAA-MM-DD",
    "localizacao": "Item ou página que comprova o dado"
  }
]
```

Inclua o ID da fonte na anotação editorial da fala ou cena que usa o dado e a URL no manifesto em `references` ou no registro `fontes.json`. Preserve a copy aprovada e as regras de checagem de fatos. Quando faltarem evidências, indique a lacuna no briefing e retire do roteiro as afirmações sem suporte. Se o pedido for apenas animar material fornecido, reaproveite a pesquisa existente.

## yt-dlp para referências de vídeo

O yt-dlp é uma ferramenta opcional de linha de comando. Confira a disponibilidade com `python -m yt_dlp --version` ou `yt-dlp --version`. Caso precise instalar, use `python -m pip install --user yt-dlp`. A documentação oficial está em [yt-dlp](https://github.com/yt-dlp/yt-dlp).

Ao receber um link, faça a consulta inicial sem download de mídia. Escolha uma pasta de referência no projeto e execute, substituindo `URL` pelo endereço enviado e usando um nome de arquivo livre:

```sh
python -m yt_dlp --ignore-config --no-playlist --skip-download --write-info-json -o "referencia.%(ext)s" "URL"
python -m yt_dlp --ignore-config --no-playlist --skip-download --list-subs "URL"
```

Registre o título, canal, duração, URL, data, disponibilidade e idioma das legendas oficiais ou automáticas. Se o pedido exigir leitura do conteúdo falado, recupere apenas o idioma pertinente disponível e identifique se a legenda foi automática. Para legendas do autor:

```sh
python -m yt_dlp --ignore-config --no-playlist --skip-download --write-subs --sub-langs "pt.*" --sub-format vtt -o "referencia.%(ext)s" "URL"
```

Se houver apenas legendas automáticas, substitua `--write-subs` por `--write-auto-subs` e restrinja o idioma ao necessário. Marque trechos ausentes e erros de transcrição. Se o link for uma playlist, delimite os vídeos solicitados antes de trabalhar. Se o acesso ou a extração falhar, informe o problema e continue a partir do material que o usuário forneceu.

A importação do vídeo exige pedido explícito e mídia autorizada para o uso pretendido. Confira origem e direitos antes de importar, inclusive os da trilha. Para material autorizado e com áudio permitido, use uma pasta nova e preserve o original:

```sh
python -m yt_dlp --ignore-config --no-playlist --no-overwrites -f "bv*+ba/b" --merge-output-format mp4 -o "referencia/%(id)s.%(ext)s" "URL"
```

Depois da importação, documente a origem, os direitos e o caminho local no projeto. Analise a referência pelo fluxo de direção, marque os timestamps úteis e respeite a identidade da Rota. Quando o link servir apenas como referência de conteúdo ou direção, trabalhe com metadados, legendas e as informações fornecidas. Se houver música protegida no material externo, solicite ao usuário um arquivo autorizado ou uma versão sem essa música. A análise de uma legenda externa não substitui a transcrição da gravação do vídeo final da Rota.
