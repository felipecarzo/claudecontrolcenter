# Briefing para o Codex: referências visuais das telas Sessões e Projetos do cockpit novo

Escrito em 19/12/2026 a pedido do Felipe. Você vai **gerar imagens** (com o seu gerador de imagens) de como seriam as telas **Sessões** e **Projetos** do
cockpit, com **exatamente as mesmas funções de hoje**, mas com cara de **aplicativo moderno e interativo**, e não de
painel ou dashboard, partindo da linguagem visual do Ahtleta Running.

**Não escreva HTML, CSS nem código de tela.** O Felipe quer imagem de referência de UX e UI. O resultado é uma imagem
que ele olha no telefone e aprova ou corrige.

Regras de escrita para tudo que você escrever (tela e arquivos): português do Brasil, **nunca travessão** (nem `—` nem
`–`), sem exclamação em título ou botão, sem emoji, sem frase de enfeite no fim de bloco. Um nome por coisa.

## 1. O que é o cockpit

O Agent Cockpit é o painel de uma pessoa só, o Felipe, desenvolvedor solo que opera de 4 a 15 agentes de IA (sessões do
Claude Code) em paralelo, em vários projetos e em duas máquinas (um PC Windows e uma VPS Linux). Ele não escreve o
código: ele decide o que os agentes fazem e desbloqueia os que pararam.

- A dor dele, nas palavras dele: **"não saber o que priorizar agora"**.
- Ele olha por uns 10 minutos por projeto e 67% das vezes seguidas troca de projeto. Não volta para terminar de ler.
- **O aparelho principal é o telefone, 390 px de largura.** Desenhe celular primeiro. O computador (1440 px) é a segunda
  visão, não a principal.
- Ele não lê documento. O que chega a ele é destilado: número, estado, uma frase, um botão.

Termos do produto (use exatamente estes nomes):

| termo | o que é |
|---|---|
| sessão | um agente de IA rodando (ou parado) num projeto. A tela hoje se chama "Agentes", o menu chama "Sessões". Use **Sessões** |
| projeto | uma pasta de código com roadmap, backlog e sessões |
| frente | a seção do ROADMAP.md de um projeto onde um trabalho entra |
| decisão | sessão parada esperando uma resposta dele |
| tarefa dele | pendência que só ele resolve (aparece com o botão feito) |
| framework | modo que se liga num projeto (fase, modo, MVP, entrevista) |
| máquina | PC ou VPS |

## 2. O que você precisa ler antes (tudo nesta pasta ou no repositório)

Este repositório é `D:/Documentos/projetos/cockpit`. Leia, nesta ordem:

1. `docs/produto/cockpit-novo/entrada/atleta-tokens-e-relevo.md`: **a linguagem visual a seguir**, com cores, letra,
   espaço, relevo e movimento do Ahtleta Running, valores exatos. Ignore a parte do carro e do céu (é de outro app) e a
   seção 3 (conteúdo do Coé Motorista).
2. `docs/produto/cockpit-novo/entrada/hoje-sessoes-1536.png` e `hoje-projetos-1536.png`: as duas telas **como são hoje**,
   para você ver as funções. Não copie o desenho, copie as funções.
3. `docs/produto/AGENTES-BLOCOS.md`, `docs/produto/PROJETOS-BLOCOS.md`, `docs/produto/TELAS.md` (seções "O que aparece
   em TODA tela", "Gaveta do agente", "Mapa do projeto" e "2. agentes"): a lista de funções, item por item.
4. `docs/produto/INVENTARIO-TELAS.md`: o que está fora da régua hoje (alvo de toque pequeno, letra miúda).
5. `src/ui_cockpit2.html`: o código das telas de hoje (`c2RenderProjetos`, `c2Linha`, `c2Inspetor` e a função de
   agentes). Confira lá qualquer função que os documentos não descrevam bem.

## 3. O que desenhar: mesmas funções, outro desenho

**Regra principal: nenhuma função some, nenhuma nova é inventada.** Pode mudar de lugar, de forma e de tamanho. Se uma
função não couber na tela, ela fica a um toque (sanfona, folha que sobe de baixo, aba), nunca é cortada. Antes de tirar
qualquer coisa, responda: **que decisão o Felipe deixa de tomar sem isso?**

### 3.1 Funções que existem em toda tela (a moldura)

- Navegação entre as telas do cockpit. Hoje são 16 a 17 telas em 4 grupos (agora, custo, controle, saber): Início,
  Projetos, Sessões, Decisões, Armário, Ideias, Design, Máquinas, Coderoom, Kanban, Análise, Escritório, Números,
  Agenda, Conhecimento, Ajustes. Desenhe a navegação (no celular, barra de abas embaixo no padrão Atleta, com as mais
  usadas e um "Mais" que abre o resto), mostrando onde cada tela mora. Só Sessões e Projetos precisam estar desenhadas
  por dentro.
- Sino com a contagem de quem precisa dele (é a contagem oficial, a única). Cartão "Sistema online" com as máquinas.
- Uso do plano: quatro barras (5h, semana, opus, sonnet), cor por faixa (verde até 60%, amarelo até 85%, vermelho
  acima) e quanto falta para zerar.
- Busca, filtro por projeto, filtro por máquina (só aparece com duas ou mais), tema (claro, escuro e automático, que
  segue o aparelho), notas, janela flutuante.
- Indicadores de cpu, ram e gpu e o player de mídia (volume por aplicativo, anterior, pausa, próximo, mudo).
- Rodapé de uma linha explicando a tela.

### 3.2 Sessões: todas as funções

- Campo "filtrar por projeto, assunto ou frente" e a contagem ("19 de 19 sessões").
- Três jeitos de ver: **cartão, Trello (colunas) e fila**.
- Ordenar por: urgência (padrão), assunto, projeto, tokens, to-dos. Ordenar desliga as faixas.
- Faixas dobráveis por urgência, cada uma com a contagem: **Esperando você, Falharam, Trabalhando, Parados, Sem contato,
  Prontos**. Quem está nas Decisões entra em "Esperando você".
- As consultas do simulador de cripto da pasta pessoal ficam fora da lista, contadas à parte numa linha
  ("+112 consultas na pasta pessoal, fora da lista").
- Cada sessão (cartão ou linha) tem: categoria; selo da máquina e do tipo (terminal ou remoto); botão que copia o comando
  de retomar (`claude --resume`); fixar no topo (estrela cheia ou vazia); copiar o caminho da pasta; assunto; projeto e
  frente (tocar no projeto abre o mapa do projeto); **a última fala do agente** (sem fala, o pedido dele); a nota por
  prioridade (sem sinal há tanto tempo, bloqueio, ferramenta rodando agora, estado escrito pelo agente, "você pediu:");
  as tarefas como bolinhas (cheias as concluídas, passando de dez vira barra); rodapé com modelo, tokens e há quanto
  tempo deu sinal.
- **Gaveta da sessão** (tocar em qualquer sessão, em qualquer tela): status, assunto, projeto e rota, modelo, tokens,
  quando começou, quando deu sinal; aviso de sessão sem sinal e lista de bloqueios; último pedido; to-dos com barra e
  caixinhas que marcam; resultado ou estado; notas livres; links publicados; pedido inicial (com aviso quando é de outra
  conversa); contexto técnico (agente, modelo, id, pasta, ferramenta rodando agora, comando de retomar).
- **Parar a sessão** (só a desta máquina, com confirmação em segundo toque).

### 3.3 Projetos: todas as funções

- Quatro números no topo: **total, em andamento, em espera, parados**.
- Abas de filtro com contagem e a ordem (espera você primeiro, nome, mais recentes).
- Cada projeto: quadrado colorido, nome, onde vive (VPS, PC, os dois ou sem sinal), descrição de uma linha, frente em
  curso, horas de hoje, minigráfico dos últimos 7 dias, etiquetas (o Felipe escreve; "+ etiqueta", Enter; × tira),
  pastilhas ("N decisões" em vermelho, "N tarefas suas", "N vivas", "N no ar", estado do framework ou "sem framework",
  "parece duplicado de X"), e **duas barras de progresso: MVP e Roadmap** (projeto sem uma delas fica sem aquela barra,
  nunca com barra zerada).
- **Painel de detalhe** (no computador, uma coluna à direita; no celular, tela cheia com botão de voltar): cabeçalho,
  as duas barras, três números, e abas. A aba Visão geral tem tudo, na ordem:
  1. Framework: uma linha ("framework: Execução, Continuativo" ou "nunca ligado") com "abrir"; a aba Framework tem fase,
     seletor de modo, MVP, entrevista, botão de ligar e o aviso de "N sem commit, N sem push".
  2. Decisões do projeto (só sessões paradas, repetidas juntas).
  3. Sessões do projeto das últimas 24 horas: tipo, máquina, estado (trabalhando, espera você, entregou), modelo,
     ferramenta em uso, há quanto tempo, tarefas feitas, a última fala do agente, botão abrir e botão parar.
  4. Serviços do projeto: nome, porta, máquina, há quanto tempo, link para abrir, **encerrar** (segundo toque para
     confirmar, volta sozinho em 4 segundos) e **subir** (pelo endereço de teste).
  5. Tarefas dele: tocar mostra por quê, frente, projeto e quando nasceu; o botão feito dá 6 segundos para desfazer.
  6. "Mais": atalhos para kanban e análise já filtrados pelo projeto.
- **Mapa do projeto** (a partir do nome do projeto): o roadmap em três níveis (agora, na fila, prontas), grupos e
  frentes com feitos sobre itens e quantas sessões em cada frente; rotas (verde livre, vermelho ocupada, azul "o dono
  sumiu", a azul não se toca); o que mudou (commits desde a última visita ou dos últimos 7 dias); projeto sem roadmap tem
  o botão "escrever o roadmap".

## 4. A linguagem visual (resumo, os valores exatos estão no arquivo 1)

Filosofia do Ahtleta Running, na ordem de importância:

1. **Catálogo, não livro.** A tela se entende só pelos títulos e números. Nenhum parágrafo de mais de 3 linhas fora de
   sanfona. Número vira quadrinho (valor grande em cima, rótulo pequeno embaixo). Título diz a conclusão
   ("3 sessões esperam você"), não o assunto ("Sessões").
2. **Uma ação principal por tela**, em destaque. Padrão de app conhecido: barra de abas embaixo, folha que sobe de
   baixo, janela de confirmação com os dois botões.
3. **Relevo (neomorfismo) com hierarquia por altura.** Cartão da mesma cor do fundo, levantado por duas sombras (clara
   em cima à esquerda, escura embaixo à direita). Quem decide fica mais alto; controle que se toca é relevo leve; o que
   foi escolhido e o que só mostra resultado é afundado; o que é só texto fica plano. No escuro, grafite e não preto.
4. **Todo clicável é uma peça separada**, com espaço entre as peças. Lista só de leitura continua como linhas num
   cartão.
5. **Cor nunca fala sozinha.** Verde feito, âmbar atenção, vermelho risco ou erro, cinza sem dado, sempre com ícone e
   palavra. Cor da marca (laranja) só em detalhe de movimento, nunca em texto.
6. **A régua mínima:** letra do corpo 18 px (nunca abaixo de 16), legenda 15 (nunca abaixo de 14), alvo de toque 60 px
   (nunca abaixo de 48), contraste de texto 7:1 (secundário nunca abaixo de 4,5:1). O cockpit de hoje falha nisso
   (319 textos abaixo de 12 px na tela Projetos). Aqui, não.
7. **Nada fino e comprido:** botão e cartão com proporção de peça. Nada com mais de 6 por 1 de largura por altura, a
   não ser separador, barra de progresso ou aviso.
8. **A mesma informação no mesmo lugar, em toda largura.** Cada informação do cartão mora numa linha própria, na mesma
   ordem, em todos os cartões, no celular e no computador.
9. **Tudo reage ao toque e mostra de onde o número veio.** Gráfico de barras com barra tocável; número solto leva ao
   lugar onde se abre.
10. **Movimento:** toque com leve encolhida e mola, entrada dos blocos em cascata (320 ms, 45 ms entre blocos), barra de
    progresso crescendo em 700 ms, respeitando redução de movimento.

Tema: claro (fundo cinza azulado, nunca branco puro, senão a sombra clara some) e escuro (grafite). Tokens de cor do
arquivo 1. O céu e o carro **não** entram; o cockpit usa um cabeçalho limpo com o título sobre o fundo.

## 5. O que o usuário dá como certo e ninguém pede (desenhe também)

- **Voltar e sair:** toda tela de detalhe tem botão de voltar visível, no topo, do lado do título (não embaixo).
- **Estado vazio** (sem sessão, sem projeto, filtro sem resultado): diz o que é, por que está vazio e o que fazer.
- **Sem sinal** (máquina offline, servidor do cockpit fora do ar, dado velho): diz o que parou, há quanto tempo, e o
  último dado conhecido continua visível, marcado como antigo.
- **Carregando:** esqueleto no lugar do conteúdo, sem salto de layout quando chega.
- **Erro** de uma ação (parar, encerrar, ligar framework): diz o que houve e o que fazer.
- **Ação destrutiva** (parar sessão, encerrar serviço, apagar etiqueta): confirmação com a consequência escrita e botões
  que repetem a ação.
- **Tela pequena:** funciona em 360 px sem rolagem para o lado. **Tela grande:** 1440 px usa duas colunas (lista e
  detalhe), cada uma rolando sozinha, e a barra lateral recolhe por um botão visível.
- **Teclado:** a tecla `?` abre o manual de atalhos da tela (desenhe a folha de atalhos de Sessões e Projetos).

## 6. O que entregar

Pasta de saída: `docs/produto/cockpit-novo/referencias/`. Você só cria arquivos lá.

**Imagens PNG geradas pelo seu gerador de imagens, uma tela por imagem, na proporção de celular (vertical, 390 por 844
ou parecida).** Nome exato de cada uma:

1. `sessoes-1.png`: Sessões no tema claro, jeito de ver "cartão", com todas as faixas à vista.
2. `sessoes-2-escuro.png`: Sessões no tema escuro, jeito de ver "fila".
3. `sessao-gaveta.png`: a gaveta de uma sessão aberta (folha subindo de baixo).
4. `projetos-1.png`: Projetos no tema claro, com os quatro números, abas de filtro e a lista.
5. `projetos-2-escuro.png`: Projetos no tema escuro.
6. `projeto-detalhe.png`: detalhe de um projeto (cabeçalho, barras de MVP e Roadmap, abas, sessões, serviços, tarefas).
7. `projeto-mapa.png`: o mapa do projeto (roadmap em três níveis, rotas, o que mudou).
8. `estados.png`: numa imagem só, em colunas: vazio, sem sinal, carregando, erro, confirmação de ação destrutiva.
9. `computador-sessoes-projetos.png`: uma imagem horizontal (1440 por 900) mostrando as duas telas no computador, em
   duas colunas (lista e detalhe).

Cada imagem tem que ser **legível de verdade**: texto da tela em português, sem letra inventada ou borrada, números e
nomes coerentes (use projetos como coemotorista, cockpit, ahtleta-corrida, inovallbond, e sessões nos estados esperando,
trabalhando, parada, sem contato). Se o gerador errar o texto de um cartão, gere de novo antes de entregar. **Abra cada
imagem e olhe**: corte, sobreposição, margem até a borda, alvo de toque pequeno, letra pequena. Corrija o que falhar.

E um arquivo curto `CONFERENCIA.md`: uma tabela com **cada função das seções 3.1, 3.2 e 3.3**, e em qual imagem ela
aparece. O que não couber em nenhuma imagem vai numa seção "Faltou", com o motivo. O alvo é zero em "Faltou".

Não gaste trabalho com mais nada: sem HTML, sem script, sem captura de tela.

## 7. Liberdade criativa e como o Felipe vai julgar

**Você tem liberdade para melhorar** as ideias do Ahtleta e do cockpit de hoje. O Ahtleta é o ponto de partida do
jeito (relevo, letra grande, cartão por peça, barra de abas embaixo, respeito pela régua mínima), não uma gaiola. Se
você enxergar um desenho melhor para cumprir a mesma função, use. A única trava: **nenhuma função some**.

O foco é **menos cara de painel e dashboard, mais cara de aplicativo interativo e funcional, feito para usar na rua**,
com uma mão, em poucos segundos, com acesso rápido ao que decide: quem espera ele, o que está parado, o que falta no
projeto. Pense em como um app de entrega, de corrida ou de mensagens organiza isso: uma ação principal por tela,
gestos e folhas que sobem, atalhos na ponta do polegar, nada de grade de números apertados.

Ele olha primeiro as imagens, no telefone. Depois confere se alguma função que ele usa sumiu. Depois, se parece um
aplicativo moderno com a cara do Ahtleta Running. Se tiver dúvida entre duas formas, gere as duas como variante A e B
em arquivos separados (`sessoes-1-B.png`) e diga em uma frase qual recomenda e por quê.
