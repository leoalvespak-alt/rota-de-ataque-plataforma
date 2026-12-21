# Inbox social da Meta

O banco editorial de produção está na migration `0061_editorial_workflow_safety`. O Prospector recebe webhooks do Instagram e o executor encaminha os eventos à revisão humana.

## Comportamento atual

- A rota fica em `/prospector/api/webhooks/meta`.
- `GET` responde ao desafio de verificação da Meta com `META_WEBHOOK_VERIFY_TOKEN`.
- `POST` valida `X-Hub-Signature-256` sobre os bytes originais, limita o corpo a 1 MiB e grava cada revisão do evento junto da tarefa `inbox.message` na mesma transação.
- Comentários e mensagens recebidos entram em `/prospector/inbox`, acessível a operadores. O fluxo de resposta pelo Inbox exige rascunho e aprovação de operador e atende a Direct dentro de 24 horas do evento. Comentários seguem para revisão humana.
- Como a credencial JEV ainda será adicionada, o handler coloca cada evento em `needs_human_review` com o motivo `jev_credential_pending`.
- A rotina `inbox.retention.cleanup` remove texto e identificadores pessoais após 30 dias e apaga a linha de deduplicação após 180 dias. A agenda é criada desativada.
- URLs temporárias de anexos não são armazenadas nem escritas em logs.

## Configuração

Defina os segredos no ambiente protegido do Prospector, nunca no Git ou nos logs:

- `META_APP_SECRET`: segredo da aplicação Meta usado para conferir assinaturas.
- `META_WEBHOOK_VERIFY_TOKEN`: token aleatório definido também no painel Meta para o desafio `GET`.
- `DATABASE_URL`: conexão da aplicação ao banco editorial depois do corte aprovado.
- `META_GRAPH_BASE_URL=https://graph.facebook.com`: no Facebook Login, o executor usa `META_PAGE_ACCESS_TOKEN`. Para Direct, envia por `META_FACEBOOK_PAGE_ID/messages`; para métricas, consulta os insights da mídia. O ID recebido deve corresponder a `META_INSTAGRAM_ACCOUNT_ID` para uma resposta.
- `META_GRAPH_BASE_URL=https://graph.instagram.com`: no Instagram Login, o executor usa `META_INSTAGRAM_ACCESS_TOKEN` e envia Direct por `META_INSTAGRAM_ACCOUNT_ID/messages`.
- `META_INBOX_REPLIES_ENABLED` é entregue ao Prospector e ao executor. `META_SOCIAL_PUBLISHING_ENABLED` é entregue ao executor. O padrão das duas flags no Compose é `false`. Ative cada fluxo após conferir permissões, os ativos da Meta e os gates editoriais.

O endpoint deve estar disponível por HTTPS no domínio confirmado. O caminho externo esperado é `/prospector/api/webhooks/meta`.

## Sequência para ativação

1. Confirmar o ledger do banco compartilhado e o estado das agendas.
2. Conferir que há apenas um executor ativo para `inbox.message`, `inbox.reply` e `inbox.retention.cleanup`.
3. Conferir as credenciais atuais com a Graph API, o tipo de login, a Página vinculada, a conta profissional e os escopos de cada fluxo. Preservar as credenciais válidas e suficientes.
4. Validar HTTPS e concluir o desafio `GET` sem registrar o token.
5. Configurar no painel Meta apenas os campos de webhook aprovados para a conta conectada. Confirmar o recebimento assinado de um evento de ensaio, sua revisão, a tarefa única e a linha correspondente na tela.
6. Reenviar o mesmo evento e confirmar que a combinação conta, tipo, ID e hash de revisão evita duplicação; uma revisão editada deve gerar outra linha.
7. Ligar a agenda diária de retenção somente depois de confirmar o executor e verificar os limites de 30 e 180 dias.
8. Quando a credencial JEV estiver disponível, validar a rubrica e a triagem com exemplos rotulados. Manter respostas automáticas desligadas até existir validação editorial, janela vigente e receipt verificável.

## Operação e falhas

- `503 webhook_not_configured`: conferir presença dos segredos e da conexão, sem imprimir seus valores.
- `403 invalid_signature`: conferir o segredo configurado e a preservação do corpo original pelo proxy.
- `503 webhook_persistence_unavailable` ou `503 webhook_persistence_failed`: conferir a saúde do banco e repetir a entrega pelo mecanismo da Meta; a deduplicação protege uma repetição aceita.
- Eventos que aguardam decisão aparecem em revisão humana. Em Direct, aguarde o recibo do executor. Quando o resultado for incerto, confira a conversa antes de tentar outro envio.
- A tela apresenta a janela de resposta registrada para comentários. Ela não substitui a confirmação das regras e permissões vigentes no painel da conta.

## Verificações locais

Os testes unitários cobrem assinatura, desafio, limite de corpo, parsing, eco e deduplicação. O ensaio PostgreSQL descartável cobre a aplicação de `0050`, agenda desativada, aceite de revisões e expurgo.

## Estado observado em 21/12/2026

- A Graph API aceitou a credencial de aplicativo do RotaSystem. O token geral e os tokens de Página e Instagram existentes falharam na consulta autenticada. Para Página e Instagram, a Meta retornou código 190, subcódigo 460. A inspeção registrou ambos como tokens de Página.
- A rota pública devolveu o desafio exato por HTTPS e rejeitou um POST sem assinatura. O primeiro POST sintético assinado gravou um comentário de ensaio no PostgreSQL. O replay devolveu uma duplicata e o executor concluiu uma tarefa. Pela API autenticada do Inbox, apareceu um evento de ensaio em revisão humana.
- O callback ngrok respondia HTTP 502. O RotaSystem passou a usar o endpoint público do Prospector. A Meta verificou o desafio e confirmou a assinatura de aplicativo ativa para `instagram`, campos `comments` e `messages`. A assinatura no ativo e uma entrega real seguem pendentes. As regras do Cloudflare foram preservadas.
- O Business Suite confirmou o RotaSystem no portfólio configurado e mostrou a Página Rota de Ataque vinculada ao Instagram profissional. O ID do Instagram já coincidia com produção. O ID da Página foi corrigido no ambiente protegido e conferido nos processos Prospector e executor. O perfil do Edge ainda precisa concluir a verificação de desenvolvedor por SMS para abrir o painel de apps e conferir o modo de produção e as permissões avançadas. No banco, a única conta `actor` estava em `AUTH_REQUIRED` e não correspondia ao ID do Instagram configurado. O vínculo de publicação continua pendente de uma consulta autenticada com credencial válida.
- Publicação, respostas, métricas e reconciliação dependem de tokens válidos e de ensaios com os ativos autorizados. O código atual recebe eventos do Instagram, publica em Instagram e Threads e envia respostas a Direct com aprovação de operador. As agendas de publicação e métricas permanecem desligadas.
- A release `285b57003b05e3b0c44298fc` foi ativada no WSL2. Após o deploy, os quatro endpoints públicos de saúde responderam HTTP 200. O webhook retornou uma duplicata no replay do ensaio, o desafio público respondeu com o valor esperado e o Inbox mostrou no Edge uma única entrada em revisão humana. As flags de publicação e de resposta permaneceram em `false` no executor.
