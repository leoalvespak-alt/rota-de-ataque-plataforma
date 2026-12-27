# Rota Motion Studio

Skill para direção, animação, edição e auditoria de motion graphics. O vídeo vai acompanhado da fonte editável e de evidências de revisão.

## Instalação

Extraia a pasta `rota-motion-studio` inteira. Mantenha o `SKILL.md` e seus recursos juntos.

| Ambiente | Conta pessoal | Projeto |
|---|---|---|
| Codex | `~/.agents/skills/rota-motion-studio/` | `.agents/skills/rota-motion-studio/` |
| Claude Code | `~/.claude/skills/rota-motion-studio/` | `.claude/skills/rota-motion-studio/` |

No Windows, `~` é a pasta de usuário. O pacote contém a skill em português e usa caminhos relativos. Abra uma sessão na pasta do projeto. No Codex, mencione `$rota-motion-studio`. No Claude Code, chame `/rota-motion-studio`.

Para auditoria de um MP4 já existente, bastam Python 3.10+, FFmpeg e FFprobe no PATH. Para criar e renderizar, adicione Node >=22.19.0. No diretório da skill, rode `npm ci --ignore-scripts`. No primeiro render o motor pode baixar o Chromium. Consulte `npm exec -- hyperframes doctor` se faltar navegador. Para Remotion, rode `npm ci --ignore-scripts` em `engines/remotion` e confirme os termos antes de renderizar. [Codex](https://developers.openai.com/codex/skills) · [Claude Code](https://code.claude.com/docs/en/skills)

Rode `python scripts/doctor.py audit` para conferir FFmpeg e FFprobe, ou passe `hyperframes` ou `remotion` para conferir também Node e os pacotes do motor.

Para pesquisa e referências de vídeo sob demanda, consulte [Firecrawl e yt-dlp](references/pesquisa-referencias.md). O Firecrawl usa a conexão existente. O yt-dlp pode ser instalado separadamente com `python -m pip install --user yt-dlp`.

## Começar

Para escolher recursos prontos, abra a [biblioteca visual](library/index.html). Veja [comandos e fluxo da seleção](references/biblioteca.md) para pesquisar o catálogo, exportar `proximo-video.json`, montar cenas e renderizar com os motores existentes.

Exemplo de pedido: “Use rota-motion-studio em modo dirigido. Quero um editorial de 15 s para Reels, com a narração e os dados anexos. Mostre roteiro e storyboard antes de animar.”

Copie `templates/projeto.json` e preencha o brief com intervalos alinhados ao FPS, fontes e direitos. Para um projeto original, valide o manifesto e rode `node scripts/new-project.mjs SEU_MANIFESTO PASTA-NOVA`. Edite `index.html` e `composition.js` conforme [motores](references/motores.md). Os estudos abaixo combinam Canvas e GSAP. Use os componentes conforme a cena.

```sh
node scripts/scaffold.mjs tide projeto-mare
python scripts/plan.py check projeto-mare/project.json
node scripts/engine.mjs hyperframes projeto-mare imagem.mp4 --fps 24 --workers 1 --no-browser-gpu
python examples/score.py tide score.wav
python scripts/media.py mix imagem.mp4 score.wav mare.mp4
python scripts/media.py inspect mare.mp4 revisao-mare --plan projeto-mare/project.json
```

Troque `tide` por `dial`, `wave` ou `audit` para repetir as outras demonstrações. `scaffold.mjs` pede uma pasta nova e copia GSAP da instalação local. Para Remotion:

```sh
node scripts/engine.mjs remotion engines/remotion/index.jsx Medida medida.mp4
```

Se mantiver dependências em outra pasta, a variável `ROTA_MOTION_RUNTIME` aponta para o diretório que contém `node_modules`. No Remotion a entrada JSX também precisa enxergar seus módulos no workspace. O código que compõe cada vídeo fica em `examples/scenes.js`; o score original fica em `examples/score.py`.

## Revisar

`inspect` grava `report.json`, uma prancha `sheet.png` e PNGs individuais. As células estão em ordem de linha e correspondem a `sheet_times`. `cut_candidates`, pretos, congelamentos e silêncio são marcas para investigação. `--interval` afeta a amostragem e `--scene-threshold` a sensibilidade a mudanças. O código de saída 1 indica divergência objetiva do manifesto. O laudo estético exige visualização e reprodução.

```sh
python scripts/media.py excerpt mare.mp4 recorte.mp4 --start 3.5 --end 6.4
python scripts/captions.py cues.json legendas.vtt
python scripts/media.py subtitle mare.mp4 legenda.srt mare-com-legenda.mp4
python scripts/plan.py gate projeto-mare/project.json laudo.json
python -m unittest discover -s tests
```

Abra [auditoria](references/auditoria.md) para preencher o laudo. [Áudio](references/audio.md) cobre stems, legendas e TTS. [O inventário](THIRD-PARTY-NOTICES.md) registra as fontes e [o relatório](RELATORIO.md) as verificações da entrega.

`python scripts/package.py` recria o ZIP com a versão de `package.json` e valida os links locais e a integridade do arquivo.

## Acervo de produção

Abra [a biblioteca local](library/index.html) para navegar pelos templates completos de vídeo e pelos recursos importados. Use [o guia da biblioteca](references/biblioteca.md) para preparar e renderizar uma seleção, obter o catálogo e repetir o processo de importação em lote. O [relatório do acervo](RELATORIO-ACERVO.md) resume as fontes, categorias e renderizações. O inventário individual fica em [library/import-report.json](library/import-report.json).
