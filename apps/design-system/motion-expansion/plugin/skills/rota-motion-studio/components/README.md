# Componentes

`motion.js` expõe funções Canvas em `window.RotaMotion`. Carregue antes da cena. As funções aceitam tempo absoluto, coordenadas do projeto e parâmetros visuais. Refaça estado e posição do Canvas a cada frame. O diretório de exemplo mostra quais funções cada cena combina.

- `map`, `cubic`, `smooth`, `spring`: rampas e resposta elástica. Limite a mola em máscaras e indicadores que jamais podem exceder o alvo.
- `label`, `caption`, `line` e `disc`: lettering, legendas, caminhos, gráficos e formas.
- `mask`: janela de revelação com restauração do estado.
- `graphics.js`: números e palavras por tempo, transição com matte e projeção de objetos em coordenadas do mundo.
- `engines/remotion/measure.jsx`: indicador de quantidade com progresso dirigido pelo frame. Insira escala e unidade conforme o dado original.

Carregue `graphics.js` após `motion.js`. Para um caminho de câmera 3D, passe `project` a cada frame e desenhe as faces de trás para frente pela profundidade retornada. Em produção com iluminação 3D, o adaptador pode receber uma cena Three.js externa. Preserve o arquivo original do logo, recorte ou vídeo; use `mask` para revelar por gesto e derivar cada máscara pelo tempo.

`mesh(ctx, vertices, faces, camera, focal)` desenha objetos pequenos de Canvas em perspectiva. Cada face tem `indices` e `color`. Funciona para malhas simples sem interseções. Faces que cruzam o plano próximo são descartadas. Para um enquadramento com arrasto, chame `motionBlur(ctx, desenharFundoEOObjeto, t, {fps, samples:5, exposure:0.5, end:duracao})` e desenhe texto estático depois. A função de desenho recebe o contexto da amostra e retorna um fundo opaco em toda a tela.
