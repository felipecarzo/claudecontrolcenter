# Central de sessões de agente: o que já existe pronto

Pesquisa de 17/12/2026. Estrelas, data do último commit (campo pushed_at), licença e linguagem vieram da API do GitHub no mesmo dia. O que o README não deixa claro está marcado "não confirmado". Nenhum projeto foi instalado ou testado, então "faz X" quer dizer "o README diz que faz X".

## Os seis pontos

1. Ler TODAS as sessões (inclusive interativas), identificar o agente, mostrar entrada e saída.
2. Responder as perguntas dos agentes pela central.
3. Andamento de cada processo como lista de estados.
4. Print, imagem e contexto dentro da sessão.
5. Regras e hooks aplicados em todas as sessões e projetos.
6. Tela simples.

## Quadro geral (quem resolve o quê)

Legenda: sim, parcial, não, nc (não confirmado).

| Projeto | 1 ler tudo | 2 responder | 3 lista de estados | 4 imagem/contexto | 5 hooks globais | 6 simples | Windows |
|---|---|---|---|---|---|---|---|
| agentsview | sim, 15+ agentes | não | parcial | parcial | não | sim | sim |
| Claude-Code-Agent-Monitor | sim (Claude, Cursor, Codex) | parcial | sim | parcial (anexos) | parcial | não, pesado | sim (app desktop) |
| claude-control | só Claude | sim (aprovar/rejeitar) | sim | parcial | não | sim | não, só macOS |
| claudectl | só Claude | sim (aprovar) | sim | nc | parcial | médio (TUI) | não, macOS/Linux |
| agent-deck | só o que ele mesmo lança | parcial (envia texto) | sim | nc | não | sim (TUI e web) | só via WSL |
| claudecodeui (CloudCLI) | Claude, Cursor, Codex | sim (chat) | parcial | nc | não | sim | sim |
| happy | só o que roda por `happy claude` | sim (celular) | parcial | nc | não | sim | sim |
| agents-observe | Claude e Codex, via hooks | não | parcial | não | não | médio | exige Docker e Bash |
| disler/...observability | só Claude, via hooks | não | parcial | não | só emite eventos | médio | nc |
| vibe-kanban | só o que ele lança | sim | sim | sim (preview) | não | médio | nc |

## Projetos que chegam perto

### 1. agentsview, o mais próximo do ponto 1
- https://github.com/kenn-io/agentsview
- 6.732 estrelas, último commit 17/12/2026, MIT, Go.
- Descobre sozinho as sessões de todos os agentes instalados na máquina (Claude Code em `~/.claude/projects/`, Codex, OpenCode, Cursor, Gemini CLI, Goose e outros), joga num SQLite local e serve uma web em 127.0.0.1:8080. Tem busca, custo por dia, atividade e filtro por branch do git.
- Roda local, sem nuvem. Instalador para Windows (PowerShell), Mac, Linux e Docker. App desktop para Windows e Mac. Tem modo de leitura remota (hub) para juntar PC e VPS.
- Não responde pergunta de agente. É leitor e arquivo, não painel de decisão. Hooks: não se aplica. Imagens coladas na sessão: não confirmado.
- Licença MIT, dá para copiar código.

### 2. Claude-Code-Agent-Monitor (CCAM), o mais completo
- https://github.com/hoangsonww/Claude-Code-Agent-Monitor
- 1.260 estrelas, último commit 11/12/2026, MIT, TypeScript (React, Express, SQLite, WebSocket).
- Combina hooks nativos com leitura de transcrito. Cobre Claude Code, Cursor e Codex em tempo real: conversa renderizada, ferramentas, anexos, hierarquia de subagentes, custo. Explorador de configuração (hooks, skills, MCP, regras). Permite iniciar, retomar e mandar follow-up em agentes que ele lança. Instala os hooks pelo painel.
- Roda local (127.0.0.1), app desktop para Windows e Mac, Docker e Kubernetes. OpenCode: o README não cita (nc).
- Responder a pergunta de uma sessão que já estava aberta em outro terminal: não confirmado, o README só fala de agentes que ele roda. Tela: carregada, muita coisa.
- Licença MIT.

### 3. claude-control, o melhor no ponto 2 (mas só Mac)
- https://github.com/sverrirsig/claude-control
- 139 estrelas, último commit 07/09/2026, MIT, TypeScript.
- Descobre processos `claude` pela tabela de processos, usa eventos de hook para estado (trabalhando, ocioso, esperando entrada, erro, terminou). Mostra a última mensagem, a ferramenta ativa, git e PR. Aprova ou rejeita pedido de permissão pelo painel, sem ir ao terminal.
- App nativo de macOS. Não serve no Windows nem na VPS. Só Claude Code.
- Útil como ideia: estado por evento de hook mais aprovar/rejeitar.

### 4. claudectl
- https://github.com/mercurialsolo/claudectl
- 207 estrelas, último commit 02/11/2026, MIT, Rust.
- Painel de terminal que acha as sessões do Claude Code, avisa agente bloqueado, aprova ação, controla gasto de token. Tem um "cérebro" local que aprende com as decisões dele e aprova sozinho o que é seguro. macOS e Linux. Só Claude.

### 5. agent-deck
- https://github.com/asheshgoplani/agent-deck
- 1.411 estrelas, último commit 17/12/2026, MIT, Go.
- Lista única de sessões em tmux, com estado (rodando, esperando você, ocioso, erro), de Claude Code, Codex, OpenCode, Gemini e outros. `session send` digita texto em qualquer sessão. TUI, CLI e web, incluindo layout de celular. Conecta hosts SSH (PC e VPS na mesma lista).
- Limite: só enxerga sessão que nasceu dentro dele (tmux). Windows só por WSL. Não lê as sessões que já estão abertas soltas.

### 6. claudecodeui / CloudCLI
- https://github.com/siteboon/claudecodeui
- 15.042 estrelas, último commit 17/12/2026, AGPL-3.0, TypeScript.
- UI web e mobile para Claude Code, Cursor CLI e Codex. Descobre as sessões existentes sozinho (`localhost:3001`), tem chat, terminal embutido, retomar sessão. Windows tem instalador.
- AGPL: copiar código para um produto fechado obriga a abrir o seu. Para uso pessoal não pesa.

### 7. happy
- https://github.com/slopus/happy
- 25.104 estrelas, último commit 17/12/2026, MIT.
- Usa `happy claude` no lugar de `claude`, e a sessão aparece no celular, criptografada de ponta a ponta, com aprovação e resposta. Suporta Claude, Codex, OpenCode e outros. Limite: precisa lançar a sessão pelo wrapper, não pega sessão já aberta. Peso de produto (app de loja, servidor de relay).

### 8. Observabilidade por hooks (só olham, não respondem)
- simple10/agents-observe: https://github.com/simple10/agents-observe, 747 estrelas, 04/09/2026, MIT, TypeScript. Plugin do Claude Code, serve em localhost:4981, cobre Claude e Codex, com replay e tokens. Exige Docker, Node e Bash.
- disler/claude-code-hooks-multi-agent-observability: https://github.com/disler/claude-code-hooks-multi-agent-observability, 1.601 estrelas, 08/02/2026, SEM licença declarada (não dá para copiar código com segurança), Python e Bun e Vue. É a referência original do padrão "hook manda evento HTTP, servidor guarda em SQLite, WebSocket para a tela". Ideia aproveitável, código não.

### 9. Orquestradores (rodam os agentes, não observam os que já existem)
- vibe-kanban: https://github.com/BloopAI/vibe-kanban, 29.033 estrelas, 05/12/2026, Apache-2.0, Rust e TypeScript. Quadro kanban, cada tarefa num workspace com branch, 10+ agentes (Claude, Codex, OpenCode...), revisão de diff e preview. O README diz que o projeto está sendo encerrado ("sunsetting"). Apache-2.0 permite copiar.
- claude-squad: https://github.com/smtg-ai/claude-squad, 8.993 estrelas, 13/11/2026, AGPL-3.0, Go. TUI sobre tmux e git worktree, Claude, Codex, OpenCode. Mesma limitação: só o que ele lança.
- cline/kanban: https://github.com/cline/kanban, 1.402 estrelas, 13/11/2026, Apache-2.0, TypeScript. Quadro agnóstico de CLI. Detalhes de leitura de sessões alheias: não confirmado.
- agtx: https://github.com/fynnfluegge/agtx, 1.769 estrelas, 29/11/2026, Apache-2.0, Rust. Quadro em terminal, modelos diferentes por etapa.
- crystal (stravu): https://github.com/stravu/crystal, 3.133 estrelas, 26/02/2026, MIT, TypeScript. Desktop para vários Claude em worktrees. Parado há 10 meses.
- Conductor (conductor.build): app de Mac, fechado. Fora de questão.
- laneconductor: 15 estrelas, 04/12/2026, licença não identificada. Irrelevante.

### 10. Visualizadores e utilitários menores
- claude-dashboard (seunggabi): https://github.com/seunggabi/claude-dashboard, 40 estrelas, 12/12/2026, MIT, Go. TUI estilo k9s, detecta sessões por tmux e processo.
- claude-session-dashboard (dlupiak): https://github.com/dlupiak/claude-session-dashboard, 82 estrelas, 14/12/2026, MIT, TypeScript. Web que lê os JSONL do Claude. Só Claude.
- claude-code-viewer (d-kimuson): https://github.com/d-kimuson/claude-code-viewer, 1.313 estrelas, 18/08/2026, MIT, TypeScript. Visualizador de sessão.
- cctop (DeanLa): https://github.com/DeanLa/cctop, 71 estrelas, 05/10/2026, MIT, Python. Monitor estilo htop.
- claude-code-monitor (onikan27): https://github.com/onikan27/claude-code-monitor, 316 estrelas, 29/01/2026, MIT. Só macOS, parado.
- ccusage: https://github.com/ccusage/ccusage, 19.936 estrelas, 17/12/2026, MIT, Rust. Só custo e uso por sessão, não mostra conversa.
- cltop (1 estrela), opsdeck (0), ccmon (0), kansh (0): sem tração, ignorar.

### 11. Observabilidade geral de LLM (serve para app com agente, não para sessão de CLI)
- Langfuse: https://github.com/langfuse/langfuse, 38.763 estrelas, 17/12/2026. Núcleo MIT, pastas `ee/` sob licença própria (o GitHub marca "não identificada"). TypeScript. Self-host. Tem integração oficial com Claude Code por hook de Stop que lê o transcrito e manda turnos e chamadas de ferramenta, e também com Codex. Traz traço, custo e avaliação. Não responde pergunta e não é tela simples (precisa de Postgres, ClickHouse, Redis, em geral Docker).
- AgentOps: https://github.com/AgentOps-AI/agentops, 6.015 estrelas, 25/06/2026, MIT, Python. SDK para agentes escritos em código. Não lê sessão de CLI. Parado há 6 meses.
- Helicone: https://github.com/Helicone/helicone, 6.319 estrelas, 17/12/2026, Apache-2.0, TypeScript. Proxy de chamadas de API. Para assinatura do Claude Code não serve bem, pois não passa pela chave de API. Cenário de uso com plano: não confirmado.
- LangSmith: produto fechado da LangChain, não há código para copiar. Não verificado em detalhe.

### 12. Agent Inbox e humano no circuito
- langchain-ai/agent-inbox: https://github.com/langchain-ai/agent-inbox, 1.093 estrelas, 18/09/2026, MIT, TypeScript. Caixa de entrada para aprovar, editar e responder agentes. Repositório arquivado, e funciona só com agentes LangGraph. Serve de ideia de desenho, não de código.
- Placet (https://dev.to/kesimo/placet-an-open-source-human-in-the-loop-platform-for-ai-agents-and-automation-workflows-4bf9): plataforma HITL com API REST, botões de aprovação e formulário, para qualquer agente que chame HTTP. Endereço do repositório, estrelas e data: não confirmados.
- awaithumans: biblioteca que pausa agente e pergunta por Slack, email ou web. 24 estrelas segundo uma listagem de terceiros, não confirmado no GitHub.

### 13. Gerenciar hooks e configuração
- webdevtodayjason/claude-hooks: https://github.com/webdevtodayjason/claude-hooks, 75 estrelas, 31/10/2026, MIT, Python. CLI para instalar hooks. Não é painel.
- claude-code-config-manager e Claude Config Manager (npm): interface web ou desktop para editar `settings.json`, hooks, subagentes e MCP, com Windows. Repositório, estrelas e data: não confirmados.
- Nenhum deles faz o que importa no ponto 5: aplicar uma política de comportamento em todos os projetos e provar que está disparando. Todos só editam o arquivo.

## Ponto por ponto: quem resolve, quem não

1. Ler todas as sessões, inclusive interativas, de vários agentes: agentsview (melhor, por leitura de arquivo) e CCAM (hooks mais transcrito). claude-control e claudectl só Claude. agent-deck, happy e os orquestradores só veem o que eles mesmos lançaram. "Qual agente está falando" sai do diretório de origem em agentsview e do campo de provedor em CCAM.
2. Responder: ninguém faz isso para a sessão interativa que já está aberta, em Windows e Linux, para os três agentes. claude-control faz para Claude no Mac, claudectl para Claude no Mac e Linux, claudecodeui para chat em sessões que ele retoma, happy para o que sobe por ele, agent-deck por injeção de texto no tmux.
3. Andamento como lista de estados: estado macro (trabalhando, esperando você, ocioso, erro) existe em claude-control, claudectl, agent-deck, CCAM. Uma lista curta de passos do que cada processo está fazendo, sem resumo longo: não existe pronto. É o mesmo problema do `todos` que o cockpit já resolve.
4. Print, imagem e contexto: CCAM mostra anexos e conversa renderizada, claude-control mostra última mensagem e git. Galeria de imagens por sessão: não confirmado em nenhum.
5. Hooks e regras em todas as sessões: ninguém. Os projetos de hooks só observam. O mecanismo real é o `~/.claude/settings.json` do Claude Code (global) e o equivalente de cada agente.
6. Tela simples: agentsview, claude-control e agent-deck são os mais enxutos. CCAM e Langfuse são pesados.

## Recomendação

1. Aproveitar agentsview (MIT, Windows, Linux, Claude, Codex e OpenCode) como a camada de leitura em vez de escrever parser de transcrito de cada agente, e a ideia do claude-control (estado por evento de hook mais aprovar ou rejeitar no painel) para o ponto 2.
2. Pegar de CCAM e disler só o padrão (hook envia evento, servidor guarda, WebSocket atualiza a tela), sem copiar disler (sem licença).
3. Não existe pronto, e precisa ser construído: responder pergunta de sessão interativa já aberta nos três agentes em Windows e Linux, a lista curta de estados por processo no lugar do resumo, e a política de hooks única aplicada e conferida em todos os projetos.
