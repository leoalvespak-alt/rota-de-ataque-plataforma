# Motores

## HyperFrames

Use Node >=22.19, FFmpeg e Chromium. `index.html` declara `data-composition-id`, `data-start`, `data-duration`, `data-width` e `data-height`. Registre `window.__timelines[id]` com uma timeline GSAP pausada. Use seletores por cena e tempos absolutos. Clipes de mídia carregam tempo e duração. `npm exec -- hyperframes lint DIRETORIO`, depois `inspect DIRETORIO`. Para quadro isolado use `snapshot --help` e escolha tempos explícitos. O wrapper `scripts/engine.mjs` chama a CLI instalada nesta pasta.

Em Canvas, derive cada desenho do instante e redesenhe todas as camadas. Em CSS, ligue os efeitos ao tempo da timeline, inclusive o início dos clipes. Não dependa de relógio, autoplay, transições de interação nem callbacks com efeitos cumulativos. Fixe fonte e assets. [Documentação](https://hyperframes.heygen.com/).

Para revisar um intervalo das demonstrações Canvas, rode `node scripts/canvas-preview.mjs PASTA recorte.mp4 CAMINHO_CHROMIUM 36 60`. A ferramenta captura 60 quadros a partir do frame 36 da mesma timeline em Chromium e envia para FFmpeg. Requer um único Canvas, sem sobreposições DOM nem faixas HTML de áudio e vídeo. Faça o mix em seguida quando precisar de som. Para composições HTML completas use o render oficial.

## Remotion

Use o adaptador React e o manifesto separado em `engines/remotion`. Instale só quando necessário. Confirme os termos da versão e a elegibilidade para o uso. Registre um único `Root` com `registerRoot`. Use `Sequence`, `useCurrentFrame`, `useVideoConfig`, `interpolate` e `spring` com limites coerentes. `scripts/engine.mjs remotion ENTRADA ID SAIDA [--frames=...]` chama a CLI dentro do workspace do motor. Use os comandos oficiais de still e Studio quando necessários. [Licença](https://www.remotion.dev/docs/license).

## Casos específicos

- Use Three.js se a geometria 3D e a iluminação importarem. Calcule a posição do objeto e câmera a cada seek, fixe seed e confirme GPU e anti-aliasing. Lote GLB e texturas autorizados.
- Para Lottie local e licenciado, use frame explícito com o player pausado. Confira máscaras e fontes em três instantes.
- WebGL e shaders entram quando a cena depende de comportamento de material ou volume. Teste o primeiro carregamento e repetição do mesmo frame. CSS e Canvas servem para diagramas, lettering, máscaras e movimento planar.
- Use FFmpeg para recorte, proxy, mix, concatenação e arquivos de entrega. FFprobe fornece os metadados. OpenCV pode acrescentar optical flow e análise espacial quando cortes por diferença de imagem não explicarem a referência. O pacote funciona com FFmpeg sem OpenCV.
