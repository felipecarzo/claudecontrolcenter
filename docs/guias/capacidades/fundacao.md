# Guia: fundacao

itens: CC-478, CC-479, CC-493, CC-494, CC-873, CC-945, CC-952, CC-956, CC-1057, CC-1088, CC-1115
codigo: 
atualizado: 2026-12-17
gerado: haiku
origem: 2026-12-17
citacoes: 0 de 0 conferidas
estado: 0 de 0 afirmações conferem
manual:

## 1. Estado e para quem vale

Escrito por código em 2026-12-17 a partir do backlog e do catálogo de ganchos; não vem do modelo.

### Itens da frente "fundacao" (14)

| item | título | estado |
|---|---|---|
| CC-478 | o escritorio e os 12 projetos sem roadmap entram no quadro por comando | fechado |
| CC-479 | a trava contra abrir navegador na cara dele, ligada em todo caminho | fechado |
| CC-481 | os 13 projetos ganharam docs/backlog.jsonl e ninguem commitou ainda | cancelado |
| CC-493 | a frente deduzida dos arquivos mexidos aparece no cartao, marcada como palpite | fechado |
| CC-494 | a mesma sessao aparece duas vezes no painel, com id de job e id de sessao diferentes | fechado |
| CC-873 | juntar o contar do backlog, feito na copia de teste VPS_cockpit-nisaba2, ao projeto principal | fechado |
| CC-945 | pasta de projeto com numero no nome gera sigla com digito e o backlog recusa criar item nela | fechado |
| CC-952 | app Religar VPS com sessao vencida: o login leva ao painel e nao volta para a pagina de religar | fechado |
| CC-953 | app Religar VPS com sessao vencida: o login leva ao painel e nao volta para a pagina de religar | cancelado |
| CC-956 | tarefa criada pelo comando em outro projeto nasce com o codigo do painel (CC-) em vez do codigo do projeto: 99 no Ahtleta Corrida | fechado |
| CC-1057 | fila do agente lista prova que espera o olho dele como trabalho que o agente faz sozinho | fechado |
| CC-1088 | Gravar no backlog regera o ROADMAP gerado: hoje só o comando lugar regera e o teste geral quebra a cada novo/mover | em prova |
| CC-1115 | npm test vermelho: pytest da conferência não roda no Windows, rota sem chamada no test-cockpit2, teste do Tinder preso a LF | em prova |
| CC-1163 | teste de regeneracao | cancelado |

Contagem por estado: fechado 9, cancelado 3, em prova 2.

### Ganchos relacionados (arquivos `hooks/` do cabeçalho `codigo:` que estão no catálogo)

Nenhum.

Ganchos ligados no catálogo agora: 58 de 61.

## 2. O que a ferramenta é, em uma frase, e o que NÃO é

A frente "fundacao" reúne as funções de base do cockpit: o backlog de itens com código por projeto, o comando `cc` que o manipula, o painel de sessões e os ganchos (hooks) de guarda que rodam quando o agente para (`hooks/parada.mjs`, linha não verificada). O ROADMAP não é escrito à mão: é gerado a partir do backlog (intenção de CC-1088, seção 4).

O material não traz uma definição escrita do que a ferramenta não é. O que se pode dizer com base nos itens: não é um projeto que o usuário edita manualmente no ROADMAP, e a sigla de item de cada projeto não é a do painel (ver seção 3).

## 3. Vocabulário

- **Item**: unidade do backlog, com código (ex.: CC-478), título, intenção, critério de conclusão e forma de conferir.
- **Intenção**: o que o item quer resolver.
- **Critério de conclusão**: descrição objetiva de quando o item está feito (campo `pronto` no material).
- **Conferir**: como se prova o item. `auto:` seguido de um comando que roda sozinho (ex.: `auto:npm test`). `olho:` seguido de conferência visual humana (ex.: `olho:tela`, em 390 e 1536 px).
- **Sigla**: código do projeto, gerado a partir do nome da pasta. Só letras, de 2 a 4 (CC-945). Exemplo: `AC-` para o projeto Ahtleta Corrida (CC-956).
- **Código do painel**: `CC-`. Itens criados pelo comando em outro projeto usam o código desse projeto, e o painel continua `CC-` (CC-956).
- **Backlog**: lista de itens do projeto, consultada e alterada pelo comando `cc backlog`.
- **ROADMAP gerado**: arquivo derivado do backlog. Pela intenção de CC-1088, era regerado só pelo comando `lugar`, e a meta é regerar também ao gravar item novo, ao mover item e em ação do painel.
- **Frente**: agrupamento de itens. Exemplo no material: "fundacao".
- **Frente deduzida**: frente inferida dos arquivos mexidos em uma sessão sem frente declarada. Sempre exibida com a marca de palpite (CC-493).
- **Sessão**: execução do agente. Tem id de job e id de sessão, que são diferentes (CC-494).
- **Cartão de sessão**: bloco da sessão na tela Sessões do painel.
- **Micro tarefa**: tarefa menor, criada por comando próprio, que usa o código do projeto (CC-956).
- **Fila do agente**: lista de itens que o agente faz sozinho.
- **Gancho (hook)**: trecho disparado em um evento do agente.
- **Guarda (guard)**: gancho que verifica algo no evento (ex.: `fila-guard`). O sentido exato de cada guarda não está no material.
- **Religar VPS**: aplicativo que pede senha e, após o login, volta à página de religar (CC-952).
- **Trava contra abrir navegador**: proteção que impede abrir navegador na frente do usuário, ligada em todo caminho (CC-479).
- **Estado**: situação de um item ou gancho. Não se descreve aqui; está na parte 1.

## 4. O ciclo completo de ponta a ponta

**Criar e gravar item.**
1. O usuário ou o agente roda `cc backlog novo` (ou faz a ação de gravar no painel).
2. O sistema gera a sigla a partir do nome da pasta. Dígitos são descartados, e a sigla fica só com letras, de 2 a 4 (CC-945). O primeiro item nasce nessa sigla.
3. O item é gravado no backlog.
4. A intenção de CC-1088 é regerar o ROADMAP gerado nesse momento, para que `node test.mjs` não falhe por ROADMAP desatualizado.

**Mover ou criar tarefa.**
1. Ao criar tarefa ou micro tarefa pelo comando, o item usa o código do próprio projeto (ex.: `AC-`), não o do painel (CC-956).

**Conferir.**
1. Cada item declara como se prova: `auto:` (um comando que roda sozinho) ou `olho:` (conferência humana).
2. Item com conferência por olho ou por foto sai da fila do agente e vai para a espera do usuário. Item com conferência automática continua na fila do agente (CC-1057).

**Sessão e painel.**
1. Uma sessão aparece no painel uma vez, com id de job e id de sessão distintos (CC-494).
2. Sessão sem frente declarada mostra a frente deduzida, marcada como palpite (CC-493).

**Parada do agente.**
1. Quando o agente para, `hooks/parada.mjs` roda a lista de guardas (linha não verificada). Os nomes estão no material, mas o que cada uma verifica não está.

**Religar VPS.**
1. Abrir o aplicativo com sessão vencida pede senha. Após o login, volta à página de religar (CC-952).

## 5. Onde cada coisa mora

- **Hooks**: `hooks/parada.mjs` (linha não verificada). Demais guardas: caminho não listado no material.
- **Backlog gravado** e **ROADMAP gerado**: caminho não listado no material.
- **Comando `cc`**: `cc.mjs` (caminho completo não listado no material).
- **Testes**: `test.mjs`, `test-backlog.mjs`, `test-porta-entrada.mjs` e `test-cockpit2` (caminhos completos não listados no material).
- **Configuração de ganchos (catálogo)**: não localizada no material.
- **Logs**: não localizados no material.

## 6. A interface, item por item

- **Tela Sessões, cartão de sessão**: mostra a frente deduzida com marca de palpite quando a sessão não tem frente declarada. Testado em 390 e 1536 px (CC-493). Cada sessão aparece uma vez (CC-494).
- **Aplicativo Religar VPS**: campo de senha quando a sessão está vencida. Após o login, volta à página de religar (CC-952).
- **Comando de entrada no quadro**: coloca o escritório e os projetos sem roadmap no quadro. Nome do comando não verificado (CC-478).
- **`cc backlog contar`**: responde no projeto principal (CC-873).
- **`cc backlog novo`**: cria item. Sintaxe completa não verificada.
- **Comando de criar tarefa e de micro tarefa**: criam item no código do projeto (CC-956).
- **`cc lugar`**: regera o ROADMAP gerado (CC-1088).
- **Ação de gravar no painel**: grava item no backlog (CC-1088).
- **Fila do agente**: lista itens que o agente faz sozinho (CC-1057).
- **`npm test`**: roda a suíte. O pytest da conferência pula com aviso quando não há pytest (CC-1115).
- **`node test-backlog.mjs`, `node test-porta-entrada.mjs`, `node test.mjs`**: testes específicos (seção 11).
- **Ganchos (guardas)**: sem interface própria no material.

## 7. Regras e limites

- **Sigla**: só letras, de 2 a 4. Dígitos no nome da pasta são descartados, não recusam o item (CC-945).
- **Conferência por olho**: item com conferência por olho ou foto sai da fila do agente (CC-1057).
- **Frente deduzida**: sempre marcada como palpite, nunca como frente declarada (CC-493).
- **Código do projeto**: tarefas criadas em outro projeto usam o código dele, nunca `CC-` (CC-956).
- **Trava de navegador**: impede abrir navegador na frente do usuário (CC-479).
- **Teto**: existem guardas com nome de teto (`teto-guard`, `teto-robo`), mas o valor do teto e a regra não estão no material.
- **Estado de ganchos**: ganchos desligados ou aposentados estão na parte 1 e não são ativos.

## 8. O que a combinação de várias funções torna possível

- **Backlog e ROADMAP**: criar ou mover item sem quebrar `node test.mjs`, se a regeração automática estiver implementada (intenção de CC-1088, estado na parte 1).
- **Sigla por pasta e criação de tarefa**: qualquer projeto gera itens com o próprio código, sem misturar com `CC-` do painel (CC-945 e CC-956).
- **Fila do agente e conferência**: o agente não tenta conferir sozinho o que só o olho humano pode provar (CC-1057).
- **Frente deduzida e painel**: uma sessão sem frente declarada ainda aparece organizada, com a marca de palpite (CC-493).
- **Parada e guardas**: cada parada do agente passa pela lista de guardas de `hooks/parada.mjs`. O efeito exato de cada uma não está no material.

## 9. O que ainda não existe

O material não lista o que não existe. Quem for usar este guia pode supor erradamente:

- Que `npm test` cobre tudo. Ele cobre só o que os testes citados verificam.
- Que a frente deduzida é certeza. É palpite, sempre marcado.
- Que conferência por olho é automática. É humana.
- Que toda regeração do ROADMAP acontece a cada gravação. Só se a intenção de CC-1088 estiver implementada (ver parte 1).
- Que existe uma lista de documentos em `docs/`. O material diz que não há plano nessa pasta.

## 10. Receitas curtas

- **Criar item de teste numa cópia**: `node cc.mjs backlog novo` (argumentos não verificados), depois `node test.mjs`.
- **Ver quantos itens há**: `cc backlog contar`.
- **Regerar o ROADMAP**: `cc lugar`.
- **Rodar a prova do backlog**: `node test-backlog.mjs`.
- **Rodar a suíte geral**: `npm test`.
- **Testar o login do Religar VPS**: `node test-porta-entrada.mjs`.
- **Criar tarefa em outro projeto**: usar o comando de criar tarefa (nome não verificado). A tarefa recebe o código desse projeto.

## 11. Como provar que continua funcionando

- `npm test`: prova automática (CC-873, CC-1115).
- `node test-backlog.mjs`: prova de sigla, criação de tarefa e fila do agente (CC-945, CC-956, CC-1057).
- `node test-porta-entrada.mjs`: prova do login do Religar VPS (CC-952).
- `node test.mjs`: prova de ROADMAP desatualizado (CC-1088).
- Criar item de teste numa cópia e rodar `node test.mjs`: deve sair com código 0 (CC-1088).
- Conferência por olho de sessões em 390 e 1536 px: sessão sem frente mostra a frente deduzida com marca de palpite (CC-493).
- Mapa dos outros documentos: não há plano em `docs/`. Demais documentos não verificados.

## Não verificado

- Nenhum arquivo:linha foi verificado: a seção de código do material não coube no teto, e a lista de arquivos está vazia.
- `hooks/parada.mjs`: linha de cada guarda não verificada.
- Descrição de cada gancho do catálogo: não está no material. Nomes e estados estão na parte 1.
- Sentido de `guarda`, `teto-guard`, `teto-robo`, `quadro-guard`, `conferente` e `routia`: não definidos no material.
- Caminho completo de `cc.mjs`, `test.mjs`, `test-backlog.mjs`, `test-porta-entrada.mjs` e `test-cockpit2`.
- Caminho completo de `package.json` e do script `npm test`.
- Sintaxe exata de `cc backlog novo`, `cc backlog contar`, `cc lugar` e dos comandos de tarefa e micro tarefa.
- Nome do comando que coloca o escritório e os projetos sem roadmap no quadro (CC-478).
- Caminho do backlog gravado e do ROADMAP gerado.
- Localização da trava contra abrir navegador (CC-479).
- Localização da dedução da frente (CC-493).
- Localização do aplicativo Religar VPS (CC-952).
- Valor e regra do teto nas guardas de teto.
- Localização de logs e da configuração dos ganchos.
- Números de testes, commits e contagens que aparecem na conversa do material: não são do material e não entraram no guia.
