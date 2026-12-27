# Pesquisa, créditos e licenças

Clones rasos do HEAD de cada upstream. A inspeção incluiu inventário de arquivos rastreados e leitura dirigida das skills, contratos de runtime, scripts, exemplos, manifestos e licenças pertinentes. Os monorepos contêm milhares de arquivos, testes, duplicatas geradas e material alheio a vídeo. A leitura humana não foi linha a linha nesses monorepos. Nenhum instalador copiado das skills foi executado.

| Fonte fixada | Licença observada | Caminhos de referência | Aplicação |
|---|---|---|---|
| [Tejashmakwana/motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing/tree/8c8ec0f2a6f6c9a0da15cd24f7b1298ab298368c) | Apache-2.0 e NOTICE | references/slop.md, sound-sync.md, runtime/ | teste do deck, mundo visual e ataque sonoro no gesto |
| [unclejobs-ai/motion-video-skill](https://github.com/unclejobs-ai/motion-video-skill/tree/e26b9d48248786170656bf6e6c54e37a9dd23657) | MIT e NOTICE | skills/motion-video-production/ | medidas de referência, marcos de história, keyframes e mix antes da validação |
| [Liamrjohnston/remotion-motion-graphics-skill](https://github.com/Liamrjohnston/remotion-motion-graphics-skill/tree/b860c7921f2220b9e2a84e815ba0ae7b10858f08) | MIT | skills/motion-graphics/, cinematic-camera/, examples/ | prova autêntica, ausência de neon genérico e câmera com foco em coordenadas do mundo |
| [NewTurn2017/make-awesome-video](https://github.com/NewTurn2017/make-awesome-video/tree/f339689b5f8faccf3bc673c13119971eadfa3804) | MIT e LICENSES | references/critic-loop.md, reference-analysis.md, scripts/ | crítica independente por etapa e decomposição de planos |
| [hculap/skill-motion-graphic](https://github.com/hculap/skill-motion-graphic/tree/8f710eeef1aad6468286848a391638bc2ad7b3f2) | MIT e NOTICE | scripts/render.mjs, finalize.py, references/critique.md | seek determinístico, som procedural e rechecagem de frames |
| [mos-ski/motion-video-skill](https://github.com/mos-ski/motion-video-skill/tree/9d0c6669632adba1f74a29cc23c4db39377b5792) | MIT | engine/, reference/, scripts/motion.py | molas parametrizadas, cadências discretas motivadas e ducking |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable/tree/ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f) | Apache-2.0 e NOTICE com exceções | skill/, crates/, tests/ | hierarquia, diagnóstico com evidência, consistência e ajustes pontuais |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill/tree/bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb) | MIT | skills/taste-skill/, examples/v2.6/ | seleção por assunto, equilíbrio de escala, testar legibilidade em tamanho de consumo |
| [MengTo/Skills](https://github.com/MengTo/Skills/tree/b94a46da91b50358f961db38ad27c37ac10beb69) | MIT | agent-skills/ui/audit-ai-design-slop/ | teste da retirada, priorização pelo impacto, prova falsa e teatro de movimento |
| [shivam-eth/ai-slop-detector](https://github.com/shivam-eth/ai-slop-detector/tree/3f4ab7e269d0fff26f157b54549269ef4f1dae2e) | MIT com material CC BY 4.0 em CREDITS | skills/ai-slop-detector/, tests/ | scanner como triagem e revisão contextual de padrões recorrentes |
| [heygen-com/hyperframes](https://github.com/heygen-com/hyperframes/tree/4ce36b1c27114a2093c4e803841b95a6bf83eeb6) | Apache-2.0 no CLI | skills/, packages/cli/, packages/core/, registry/ | CLI oficial 0.10.58 e contrato de timeline local |
| [remotion-dev/skills](https://github.com/remotion-dev/skills/tree/5aa7ec5dea3e3f8dcb97345393b05a4f43648e1a) | sem licença raiz localizada. Motor sob Remotion License | skills/remotion-render/, remotion-license/, remotion-best-practices/ | composição por frame, CLI alternativa e termos do motor |

A distribuição inclui código original, exemplos da própria skill e referências por link. Assets, regras verbatim, scripts de upstream e módulos npm ficam fora do ZIP. HyperFrames, GSAP, React, Remotion e Chromium são dependências externas, cada qual sob seus próprios termos. FFmpeg e FFprobe vêm da instalação local, sob os termos da build escolhida. Mantêm-se válidos os arquivos NOTICE e as licenças dos respectivos repositórios para qualquer reutilização direta futura.

## Biblioteca 1.0.0 (skill 1.3.0)

Os recursos autorizados a seguir fazem parte do pacote da biblioteca. A revisão exata e o caminho por item constam em [catalog.json](library/catalog.json) e [revisions.json](library/sources/revisions.json). Os READMEs e licenças das três primeiras fontes estão preservados localmente. O quarto repositório declara a concessão MIT no README e no cabeçalho do template, sem arquivo de licença separado nessa revisão.

| Fonte | Revisão fixada | Licença declarada | Uso |
|---|---|---|---|
| [AI Video Library](https://github.com/Aaryan6/ai-video-library/tree/e433443b2a048e624c53441867b5652064d5c8d0) | `e433443b2a048e624c53441867b5652064d5c8d0` | MIT | Receitas de animação e três SFX sintetizados originais |
| [HyperFrames](https://github.com/heygen-com/hyperframes/tree/1d6a8392ec771cc74550b8f9c9b1359dc66b277e) | `1d6a8392ec771cc74550b8f9c9b1359dc66b277e` (`v0.10.58`) | Apache-2.0 | Primitivas de tipografia e barras animadas |
| [Hyper Motion](https://github.com/breslavsky/hyper-motion/tree/47411eca638880a6d02b4ac6b6b977b413034e3a) | `47411eca638880a6d02b4ac6b6b977b413034e3a` | MIT | Cronograma determinista de digitação |
| [React Video Editor](https://github.com/reactvideoeditor/remotion-templates/tree/6209b724798e48ff395f8df1a6fa2d26082372b5) | `6209b724798e48ff395f8df1a6fa2d26082372b5` | MIT (README) | Adaptação de SlideText para Remotion |

As fontes Rajdhani Bold e IBM Plex Sans vieram do kit visual local Rota. Os textos de licença SIL OFL 1.1 estão em `library/brand/`, junto às fontes. Consulte as respectivas fontes de licença [Rajdhani](https://github.com/google/fonts/blob/main/ofl/rajdhani/OFL.txt) e [IBM Plex Sans](https://github.com/google/fonts/blob/main/ofl/ibmplexsans/OFL.txt). O logo `rota.png` é o arquivo `Logotipos - Rota de Ataque/ATAQUE.png` do usuário. A escolha visual segue o documento existente `Sistema de Design/Base/MARCA.md`.

### Acervo expandido

A importação em lote segue os mesmos commits fixados. Cada ID tem a licença, revisão, caminho e dependências em `library/catalog.json`. O [relatório por item](library/import-report.json) documenta os candidatos e as pendências. A distribuição inclui os HTML originais aprovados e a arte de demonstração gerada sob a licença MIT declarada no README do AI Video Library, o código Apache-2.0 do registro HyperFrames e os kits independentes MIT do Hyper Motion. As peças do kit Hyper Motion com procedência compartilhada restrita permanecem pendentes. Para Thinking Orbs, a licença e os hashes específicos acompanham o código em `library/sources/hyper-motion/components/thinking-orbs/vendor/`.

O runtime local GSAP 3.15.0 é preparado pelas dependências npm fixadas e registra a [Standard License](https://gsap.com/standard-license). Os caminhos de preview são gerados pelo comando `node scripts/library.mjs build` após `npm ci --ignore-scripts`. Não são baixadas trilhas musicais ou vídeos dos índices de origem.
