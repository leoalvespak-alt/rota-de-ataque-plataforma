# Biblioteca Motion do Design

## Estado

A versão local contém a rota `/biblioteca/motion`, detalhes por ID, acesso pelo menu e pela Biblioteca de Modelos, filtros, favoritos locais, seleção ordenável, presets, importação, prompts e exportação. A rota `/renders/video` lista os jobs do usuário. O editor de artes e o Creative Bridge mantêm seus contratos.

O catálogo 1.1.0 contém 558 IDs, 12 templates, 40 SFX e quatro presets. O release local `1.1.0-34c4935a76970e50` contém manifesto com SHA-256, fontes e inventário. Foram conferidos 518 posters, incluindo 12 gerados por leitura local da galeria, e os arquivos dos 558 itens. O inventário de pendências e repetidos fica disponível na interface.

O código de prévia e render está presente. A publicação e o aceite operacional seguem pendentes. As flags de prévia e render começam desligadas. A licença de execução Remotion precisa de confirmação específica.

## Contratos

- `GET /api/motion/catalog` entrega o índice sem parâmetros. `GET /api/motion/catalog/:id` entrega o detalhe. Ambos exigem sessão.
- `GET /api/motion/inventory` lista pendências e repetidos por origem e motivo.
- `GET /api/motion/credits` entrega os avisos distribuídos com o release. Os detalhes de cada recurso mostram a origem e a revisão quando há repositório público.
- `POST /api/motion/uploads` recebe um arquivo por formulário, inspeciona os bytes e grava em bucket privado exclusivo. Mutações exigem CSRF.
- `POST /api/motion/jobs` recebe `selection` e `assets`, além de `Idempotency-Key`. A seleção usa versão, proporção 9:16, motor visual e itens ordenados. `assets` associa caminhos portáveis `midia/…` a IDs de upload pertencentes ao usuário.
- `GET /api/motion/jobs` e `GET /api/motion/jobs/:id` consultam os jobs do usuário. `POST /api/motion/jobs/:id/cancel` solicita cancelamento e `POST /api/motion/jobs/:id/retry` cria nova tentativa com chave de idempotência.
- `GET /api/motion/jobs/:id/download` entrega MP4 privado. Quando há palavras finais, `?format=srt` e `?format=vtt` entregam as legendas.

Os prompts Codex e Claude e o JSON usam a mesma serialização. O ZIP inclui `proximo-video.json` e `midia/`. O rascunho e os favoritos ficam no navegador com chaves próprias. Arquivos locais ficam no IndexedDB. Recursos de outra proporção podem ser consultados na galeria, mas a composição desta versão aceita 9:16.

## Arquivos e prévia

`apps/design-system/scripts/export-motion-release.mjs <pasta-motion-studio>` gera o release a partir do catálogo local fixado. O manifesto inclui arquivos, prévia adaptada e posters derivados. `scripts/verify-motion-release.mjs` confere hashes e referências. O gerador de posters lê a galeria local por `file://`, sem servidor.

O Nginx do Design serve posters versionados em `/motion-assets/` com cache imutável e 404 para arquivos ausentes. O runtime é servido pelo serviço `design-motion-preview` em origem separada. O host previsto é `motion-preview.rotadeataque.com.br`. A rota exige DNS e túnel configurados. O Nginx de prévia limita arquivos à árvore `library`, aplica CSP e aceita frames apenas do Design e do próprio host. As mensagens verificam origem, janela e sessão. Os frames nativos verificam também o ID.

## Jobs e armazenamento

O serviço `design-motion-worker` usa a imagem `rota-design-motion`, Chromium, FFmpeg e as versões fixadas pelo lockfile do release. A migration `0034_motion_library.sql` cria `motion_assets`, `motion_jobs` e `motion_job_assets` no schema configurado. A API verifica titularidade, hashes e tipos. O worker valida o release, prepara o projeto, renderiza e confere o MP4 com FFprobe. Ele mistura SFX e narração por ordem e pode gerar legendas a partir dos tempos recebidos. Cortes e mudanças de velocidade ficam fora desta versão.

A fila limita dez jobs ativos no total e três por usuário. A duração máxima é 120 segundos, com até 40 recursos e 256 MiB de mídias por job. Cada arquivo aceita até 64 MiB. O worker processa um job por vez, mantém lease e recupera interrupções até duas tentativas. O prazo de execução é 20 minutos. Cancelamento encerra o grupo do processo filho. Resultados e mídias ligadas a jobs ficam por 30 dias. Uploads sem vínculo expiram em sete dias. A limpeza roda a cada hora enquanto o worker está habilitado.

O bucket `S3_BUCKET_MOTION` deve existir, ser privado e distinto dos buckets já usados pelo Design e pelo Prospector. O serviço precisa ler a política do bucket. A aplicação rejeita permissões públicas explícitas. A verificação de ACL e das regras de rede do ambiente permanece a cargo do operador. O Chromium recebe um proxy de bloqueio para destinos externos. A política de saída de rede do contêiner ainda precisa ser validada no host.

## Liberação e recuperação

### Revisão de direitos

O inventário registra as licenças declaradas nas revisões de [AI Video Library](https://github.com/Aaryan6/ai-video-library), [HyperFrames](https://github.com/heygen-com/hyperframes/blob/main/LICENSE), [Hyper Motion](https://github.com/breslavsky/hyper-motion) e [React Video Editor](https://github.com/reactvideoeditor/remotion-templates). A declaração de origem exige conferência adicional dos arquivos de mídia, fontes e dependências antes da hospedagem pública. Os avisos seguem no release.

As condições de [GSAP](https://gsap.com/community/standard-license/) e de [Remotion para sistemas de design](https://www.remotion.dev/docs/design-systems) devem ser verificadas para o uso efetivo do serviço. A [licença de execução Remotion](https://www.remotion.dev/docs/license/mcp) pode exigir chave privada conforme o enquadramento. A confirmação jurídica e operacional permanece pendente.

1. Revisar direitos de hospedagem de posters, fontes, scripts, GSAP e fontes de terceiros. Confirmar a licença Remotion para execução em serviço antes de habilitá-lo.
2. Conferir DNS, túnel, bucket privado, capacidade de disco e memória e política de rede. A medição de 27/12/2026 encontrou quatro CPUs e cerca de 7,5 GiB disponíveis no WSL compartilhado. O worker proposto limita um CPU e 3 GiB, com temporários limitados pela memória do contêiner. O ensaio de carga continua pendente.
3. Seguir o fluxo de release em [DEPLOY.md](../deploy/DEPLOY.md). `MOTION_PREVIEW_ENABLED` libera a origem de prévia. `MOTION_RENDER_ENABLED` libera uploads e jobs. `MOTION_REMOTION_LICENSE_CONFIRMED` libera Remotion após revisão. As três flags começam em `false`. `MOTION_AUDIENCE=pilot` restringe a API aos IDs de sessão em `MOTION_ACCESS_USER_IDS`, separados por vírgula. Sem IDs, o acesso fica fechado. Após o aceite, `MOTION_AUDIENCE=all` libera a área às contas autenticadas.
4. Liberar primeiro para a equipe, conferir prévias e exportações, depois testar um job HyperFrames com mídia e SFX. Testar Remotion após a licença. Conferir cancelamento, repetição, reinício, isolamento entre usuários e download. Liberar para os usuários autorizados após o aceite.
5. Em falha de render, desligar a submissão e preservar os jobs para diagnóstico. Para reverter a release, seguir o runbook de deploy e manter o schema aditivo. Releases usados por jobs ativos devem permanecer no artefato até o fim da retenção.

O login por senha compartilhada usa o mesmo ID de operador para suas sessões. Nesse modo, a lista piloto não distingue pessoas que compartilham a senha. A origem estática de prévia é pública quando habilitada e exige revisão dos arquivos antes da liberação.

## Evidências locais

Em 27/12/2026, o Design publicado respondeu com a release `285b57003b05e3b0c44298fc`. Os endpoints de saúde de Design e Prospector responderam. No Edge autenticado, o editor e a biblioteca estática abriram, com 50 modelos, e o retorno ao editor funcionou. A nova interface ainda não foi verificada no navegador em ambiente autorizado. Não houve publicação, render produtivo ou teste de carga.

Na cópia local, a suíte Vitest do Design passou com 172 testes e um teste ignorado. TypeScript e ESLint passaram nos arquivos novos. A verificação do catálogo conferiu 558 IDs e 518 posters. Os 2.397 arquivos do manifesto também tiveram seus hashes conferidos no commit. O preparo de seleções HyperFrames e Remotion com SFX passou. A renderização real dos dois motores segue pendente de ensaio no ambiente autorizado.
