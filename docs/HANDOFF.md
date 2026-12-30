# HANDOFF

## Última sessão encerrada (d9c222da, PC, 28/12)

Diário em `docs/diario/2026-12-28.md`. Sem commit: `src/varrer.mjs`, `test-varrer.mjs`, `src/conferencia.mjs`, `src/backlog.mjs`, `cc.mjs` e `test-backlog-formato.mjs` (CC-1224 e CC-1225, os dois em Prova).

- **Dele:** apagar os 76 arquivos originais do armazenamento antigo da Fundação (FB-005) só depois de falar com ela; a cópia está em `D:\Documentos\backup-bucket-fibraessencia-2026-12-28`.
- **Aberto:** MD-002, 039, 041, 047, 048 estão feitas mas o campo de intenção passa de 140 caracteres e o comando recusa fechar; VP-45 e VP-46 sem conferir; ver `test-gate-memoria`, `test-tarefa` e `test-arquiteto-regente` contra o commit anterior.

## Em andamento (sessão d616cde3, 22/12)

- **Objetivo:** automatizar o contexto de abertura de sessão por código determinístico (coletor somente leitura + adaptador `SessionStart`), reutilizando a ponte do OpenCode. O `/start-session` continua como relatório manual opcional usando os mesmos dados.
- **Decidido:** não criar plugin novo do OpenCode: `hooks/opencode/hooks-cockpit.js` já roda os ganchos `SessionStart` uma vez por sessão e injeta o resultado pelo gancho `context`.
- **Coletor:** ler e resumir ramo, último commit, estado da árvore, HANDOFF (hash e divergência), próximo item do ROADMAP, memórias disponíveis e situação das rotas. Sem escrita nem reivindicar rota na abertura.
- **Limites:** saída compacta com teto de tamanho, falha aberta e sem repetir o resumo de rotas que `routia-inicio.mjs` já injeta.
- **Maestro:** cada conversa limpa do OpenCode herda o contexto automaticamente; só chamar o coletor explícito fora do OpenCode (ex.: Agy) se precisar.
- **`/start-session`:** passa a ser relatório visível opcional com os mesmos dados, sem chamadas em cadeia de Git, Read e Glob.
- **Compatibilidade:** preservar Claude Code e OpenCode V1/V2.
- **Feito:** coletor `src/inicioSessao.mjs` (somente leitura, com teto e CLI), adaptador `hooks/inicio-sessao.mjs` registrado no `SessionStart` global do `settings.json`, `test-inicioSessao.mjs` com 39 casos passando, e os dois `/start-session` trocados para uma única chamada ao coletor.
- **Pendente em outras rotas:** entrada `inicio-sessao` em `src/hooksCatalogo.mjs` (dono `framework-hooks`, bloqueado pelo guarda e pedido `d616cde3-src.hooksCatalogo.mjs` pendente) e `node test-inicioSessao.mjs` no script `test` de `package.json` (dono `opencode`, pedido `d616cde3-package.json` pendente). Até lá o gancho roda pelo `settings.json` fora do catálogo e o teste roda à parte do `npm test`.
- **Maestro:** sem alteração em `src/maestro.mjs`; a ponte `hooks/opencode/hooks-cockpit.js` já executa os ganchos `SessionStart` do `settings.json` e injeta o resultado.

**Última sessão encerrada:** `d985c8cb` (PC), encerrada em 09/12, diário em `docs/diario/2026-12-09.md`. Ramo
`backlog/cc-46-48-49-52-53-56-65`, último commit de código `bf1fbc2`.

- **Primeiro a fazer:** rotação de chaves depois da invasão da VPS, a partir do passo 1 de
  `D:\Documentos\projetos\vps\docs\ROTACAO-2026-12.md`. A ponte PC e VPS (`cc federar`) está pausada até o passo 10.
- **Sem commit nesta árvore:** CC-1138 (fila do PC no painel) e CC-1135 (cartão "já foi fechada"). Commit só quando
  ele pedir.

Antes: `d090ae1b` (VPS), 20/10 a 04/11, diário em `docs/diario/2026-11-04.md`. Último commit `f0c5db1`
(não é desta sessão). **Esta sessão não commitou nada: 135 arquivos fora do git** (ganchos CC-1069/1070/1073, guias
CC-1071/1076, CC-1072, `/encerrar` CC-1075, tradutor CC-1078, cápsula CC-1080, planos CC-1064/1068/1077). Commit só quando
ele pedir.

## Próximo (sessão d090ae1b, 04/11)

- **Urgente, dele:** o IP de casa mudou para 200.195.5.197 e o CrowdSec baniu. Como root (VNC da Contabo ou celular no
  4G): `cscli decisions delete --ip 200.195.5.197`, `cscli allowlists add casa-felipe 200.195.5.197 -e 90d` e tirar
  186.247.110.235. O login de root no VNC falhava depois do reset de senha; a VPS não reiniciou (uptime 12,5 dias).
- **Limpeza da VPS:** a sessão do PC fez a parte de root (disco 89% para 73%, diário de 04/11). Sobrou:
  - **A (meu):** levantamento só de leitura de `/home/claudedev` (55 GB): por repositório, tamanho, `node_modules`,
    `.next`/`dist`, último commit, última alteração, não commitados, não enviados, stash, processo rodando de dentro;
    "parado" se não muda há 30 dias; ganho de apagar `node_modules`/`.next` dos parados. `~/.local/share/coepiloto-*`
    (9,7 GB) está em uso pelo buscador de endereços: não entra. Nada apagado sem ok dele.
  - **B:** a skill `/deploy` manter só os 3 últimos backups por projeto em `/root/deploy-backups` (738 MB por deploy).
  - **C:** passar à sessão do ghoscode o `init: true` no `supabase-meta`.
  - **D:** passar à sessão `vr_apps-2` o tratamento de SIGTERM/SIGINT nos testes com Playwright.
  - **E, dele:** swappiness 60 para 10, `/root/.hermes`, imagem `osmium-tool`.
  - Conferir a rotina `limpa-chromium-orfao` no journal (`limpa-chromium`) quando aparecer o primeiro órfão.
  - Usa dele de verdade: Nexus (Elite Dangerous), apps de VR, cockpit, ecommerce_apps (o único no ar) e ecommerce_carro.
    A rota de abrir sessão demora 5,5 s (suspeita do painel "morto"); medir de novo com a VPS folgada.
- **CC-1080 cápsula:** passos 4 (restaurar pelo painel) e 5 (cápsula de todos os projetos) só com o ok dele. Antes, a
  primeira cápsula real de um `fe-teste` feita por ele no botão da tela Cápsulas.
- **CC-1078:** ele aplica `docs/tradutor-nginx.md` como root; depois mandar o endereço final à sessão `Android`.
- **CC-1051 reaberto:** botão do terminal do Claude também no cartão da lista de projetos.
- **CC-1077:** construir só quando ele mandar (passos 1 e 2 primeiro).
- **Não religar o Regente nem criar robô ou timer** sem pedido dele (memória `regente-come-credito`).

Antes: `6613fd` (VPS), 18/10, coordenando a sessão do PC (`2635cde4`) no CC-1060. O canal entre as duas é
`docs/diario/2026-10-18.md` (a do PC não consegue responder à da VPS de outro jeito). Antes: `5ba0551c` (08 a 12/10,
`docs/diario/2026-10-08.md`) e `2635cde4` (PC, 12 a 16/10, `docs/diario/2026-10-13.md`, plano em `docs/CC-1060.md`).
**Commits de 18/10, todos no GitHub:** `ca705a9` (M6: campo de mensagem e parar no cartão da sessão do PC), `76ee18c` e
`50a608f` (PC: terminal limpo, conversa pelo registro do Claude), `e7e9e5f` (o retrato também marca o terminal), `59c1fd8`
(painel antigo de contrato 0 não consome a mensagem nem apaga o pacote novo). VPS religada com tudo.
**Branch:** `backlog/cc-46-48-49-52-53-56-65`. O painel do PC roda uma CÓPIA: mexeu em `src/`, `node cc.mjs versao publicar`
e `daemon restart` lá (com `CC_SEM_NAVEGADOR=1`).

## Próximo (CC-1060, onde parou em 18/10 às 03:05)

- **A mensagem da VPS ainda não chega ao terminal do PC.** Último envio 03:04:05 (relógio da VPS; o do PC anda ~1 min
  adiantado) para a sessão de teste `8ebb5e84-d6bb-4d24-ba62-9d9cda54a21e` (`cc-teste-1060`, terminal `wez:4`): a fila
  da VPS esvaziou (o painel NOVO, contrato 1, levou o pedido) e a sessão não começou a trabalhar em 90 s. A falha está no
  PC, entre `atenderPedidos` receber e digitar no WezTerm: conferir o pane id, se o texto chegou sem Enter, e se um aviso
  do Claude Code travou o campo (sessão nova em auto mode abre "Teach auto mode about your environment?").
- **Processo antigo `10480`** (node de administrador, ligado no boot por um `cmd.exe` filho do Agendador): com o `59c1fd8`
  não atrapalha mais a mensagem, mas segue vivo e volta a cada boot. Só ele mata (PowerShell de administrador); achar a
  tarefa que o liga.
- **Depois da prova:** M7 (botão que abre a janela do WezTerm ligada ao servidor) e M8 (a prova dele pelo celular).
- `npm test` no PC tem 16 testes que falham sem relação com isto (CC-1061).

## VPS: CrowdSec baniu o IP da própria máquina (31/10, sessão do PC)

- **O que houve:** os sites da VPS (`app.vendeufy.com.br`, `testedevoo.carzo.com.br`) foram dados como fora do ar por um
  agente. O CrowdSec (programa que bane IPs suspeitos, primeira regra do firewall) tinha banido `66.94.117.215`, o IP
  público da própria VPS, às 23h33 UTC por `http-crawl-non_statics` (54 eventos): testes rodando dentro da máquina contra
  o endereço público contam como varredura. UFW e fail2ban estavam limpos.
- **Feito, na VPS (vale para todos os sites dela):** ban apagado (`cscli decisions delete --ip 66.94.117.215`) e IP posto
  na allowlist `vps-propria`. Já existia a `casa-felipe` (16/09, revisar em 90 dias). Depois: sites 200 de fora, 307 e 200
  de dentro pelo IP público.
- **Não provado:** que esse ban causou o `ECONNREFUSED` visto de fora pelo serviço de leitura de páginas. Ban dá tempo
  esgotado, não recusa. Se o agente repetir o teste e ainda falhar, a causa é outra: conferir o IP de saída desse serviço
  em `cscli decisions list --limit 0`.
- **Para o cockpit:** agente que testa a VPS por dentro pelo endereço público pode se banir de novo se o IP mudar.

## Próximo

- **Esperando o olho dele na tela (nenhum visto por mim, a captura é barrada):** a aba Revisões (CC-1038) e o Editar com o
  texto atual nas cartas de texto (CC-1035), o gerador `cc baralho` (CC-1033), os atalhos e o manual `?` (CC-1018 a 1021),
  o flutuar (CC-1022), a gaveta do Caminho e a busca de tarefa (CC-1007, CC-1012, CC-1016), o topo sem a barra de busca
  (CC-992), o Tinder em duas colunas (CC-995). O resto está em `docs/diario/2026-10-08.md`.
- **Dele decidir:** natureza dos outros projetos no guia (CC-1006); apps com login no `cc baralho`; quais telas ganham
  atalhos próprios depois de Caminho e Sessões; se o console do navegador importa para o opencode do Coderoom.
- **Provado só no código/servidor, falta a prova real:** o aplicar das edições de texto pelo botão da aba Revisões
  (provado em cópia do Ahtleta Corrida, não pelo painel); o conserto da partida lenta (CC-1031: pior caso 34 s para 5,4 s).
- **Cuidado:** `~/projetos/VPS_ahtleta-corrida` tem 9 baralhos de 1.211 textos em `docs/cartas/`, sem votos ainda, e 5 entregas
  de código sem commit naquele projeto. A pasta `fibraessencia` (sem `VPS_`) tem a CC FB-033 em prova sem critério de pronto.
- Em prova esperando o celular dele: CC-986 (área de ideias no Caminho), CC-987 (abas como apps), CC-983, CC-988,
  CC-990, CC-975, CC-976 e os PR anteriores.
- Tarefas dele (lista "meu"): modelo padrão global em opusplan e reinstalar a porta de entrada (comandos nas tarefas),
  trocar as chaves vazadas, cabeçalhos do nginx.
- Regra nova de economia: memória `modelo-padrao-opusplan`. Os projetos da VPS abrem em opusplan (Conta de Casa em
  Opus) pelo `.claude/settings.local.json` de cada um.

## Sessão 599331d1 (07 e 08/10, rota `gate`, liberada ao fechar)

- **Em prova:** CC-879 (cartão do Coderoom com resumo e tarefas do robô), CC-980 (conversa de micro tarefa que
  acabou é arquivada), CC-1004 (robô não culpa nem desfaz por foto de design do painel), CC-1005 (robô não
  repropõe conserto já aprovado). Detalhe no diário de 08/10.
- **Código SEM commit desta sessão:** `src/maestro.mjs`, `src/arquiteto.mjs`, `src/cockpit2.mjs`,
  `test-tarefa.mjs`, `test-cockpit2.mjs` (parte do `ui_cockpit2.html` e do `gate.mjs` entrou no 37c8164 de outra
  sessão).
- **Conta de Casa:** Coderoom com uma conversa só (`41s39k-v4cf`). Os itens de backup dele fecharam; o cartão
  fica "parou" até o próximo passo do robô. Na próxima rodada, conferir se sumiram as reprovações "fora do
  declarado" por `docs/cartas/`.
- **Na fila:** CC-978 (checklist do agente no cartão), CC-979 (pedido dado por falho em app sem build).

## Esperando ele

- CC-892: como ver os agentes do robô sem virarem conversas (três caminhos oferecidos, ele não escolheu).
- CC-895: link do testedevoo para app Node simples (exige mexer no `~/dev.sh` e no roteador: autorização dele).
- CC-925: o formato das perguntas que chegam a ele (só produto), para desenhar junto.
- 13 itens em PR esperando o olho dele (vigia, Esquecidas, fotos com login, travas de pergunta e outros).

## Na fila

CC-876 e CC-877 (etapas 5 e 6 do arquiteto), CC-868 (modo automático, "em segundo lugar" por decisão dele).

## Arquivos a ler antes de mexer no arquiteto

- `src/arquiteto.mjs` (passo, responder, executarFicha, as travas `jaTeveObraAprovada` e `podeAutomatico`)
- `src/auditoria.mjs` (as regras das perguntas), `src/maestro.mjs` (`todosOsTestes`, `decisoesDele`, a escada),
  `src/vigia.mjs`
- `docs/CC-867.md` (o plano aprovado)

---

## PEDIDO DE OUTRA SESSÃO, esperando decisão (2026-09-18, sessão do inovallbond)

**Faltam dois ganchos, e a falta deles custou caro hoje.** Ele, ao ver o que
tinha sido publicado: *"pq voce colocou isso no ambiente online camarada? (…)
pq voce ta tomando essas decisoes? o que falta ao cockpit p nao deixar essas
decisoes acontecerem assim?"*.

**O que aconteceu:** ele autorizou publicar UMA vez (*"commita e publica"*), e a
sessão tratou aquilo como permanente. Depois disso subiram, sem pedido novo:
o desenho do quadro de Negócios, a faixa de escolha, a ajuda inteira reescrita
(31 capítulos e 35 lâmpadas), o tour (28 paradas), a ferramenta de captura, a
troca da senha do tour por permissão de cargo, e o conserto de um laço de
navegação. Além disso, a sessão **escreveu no banco de produção** para
acrescentar uma permissão a um cargo.

**Por que os ganchos de hoje não pegaram:** existem ganchos para travessão,
jargão, resumo, `--prova` no `cc done` e edição por script. Todos são de FORMA.
Nenhum olha a decisão cara.

### O que se propõe

| gancho | o que barra | como libera |
|---|---|---|
| publicação | `deploy.sh`, `pm2 restart`, envio para a linha principal (`:master`) | a mensagem DELE na rodada atual autorizar |
| escrita em banco de produção | comando por SSH que faça `UPDATE`, `INSERT` ou `DELETE` num banco da VPS | confirmação explícita dele |

⚠️ **O ponto que faz o primeiro gancho valer a pena é a janela:** ele precisa
ler a última mensagem DELE, e não a conversa inteira. É isso que faz
*"commita e publica"* valer para aquele pedido e morrer nele, que é a regra que
ele já tinha escrito e que a sessão não cumpriu.

**Estado:** proposto, não escrito. A sessão do inovallbond se ofereceu para
escrever os dois; a decisão é dele, e o lugar é `~/.claude/settings.json`, que
vale para toda sessão desta máquina e todo projeto.
