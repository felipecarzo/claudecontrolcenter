<!-- GERADO por src/backlog.mjs a partir de docs/backlog.jsonl.
     NÃO EDITE ESTE ARQUIVO: a fonte é o .jsonl, e o que você escrever aqui
     some na próxima geração. Para mexer: `cc backlog`. -->

# ROADMAP — o que está aberto neste projeto

226 abertos, 911 fechados, 1137 no total. Gerado em 2026-12-16.

## ⚠️ Travados, com a causa medida

- **CC-564** responder pelo painel as perguntas das sessoes do PC: medir se um gancho na pergunta entrega a resposta, sem depender de tela — teste interativo recusado pelo classificador de permissao; precisa ele autorizar a sessao de teste no tmux
- **CC-978** Cartão da conversa do Coderoom mostra o checklist do próprio agente (o agy hoje não grava o texto das tarefas) — 11/10: nao ha onde ler. O agy (Antigravity) nao deixa o checklist dele em arquivo que o painel alcance: ~/.gemini/antigravity/conversations esta vazia, brain/<id>/.system_generated/tasks guarda a SAIDA de comandos (task-N.log), e nao ha task.md nas 537 conversas. O Coderoom so grava a fala dele e a do agente. Para mostrar o checklist seria preciso o agy expor as tarefas por uma ferramenta que o painel injete (como o opencode tem o mcp painel), ou engenharia reversa do formato interno. Decisao dele.

## travas

| id | estado | peso | o que é |
|---|---|---|---|
| CC-294 | definida | 3 | a amostra julgada: 30 devoluções lidas lado a lado |
| CC-917 | prova | - | trava: resposta que deixa ideia longa dele só no texto, sem item no backlog, é barrada uma vez |
| CC-960 | definida · 6 de 7 | - | trocar modelo e esforco sozinho pela complexidade da tarefa, com regras reais em todos os projetos |
| CC-1056 | prova | - | regras de escrita unificadas numa fonte so, com a regra nova defina antes de concluir, e os outros lugares apontando para ela |
| CC-1059 | definida | - | aviso 'projetos sairam do quadro' dispara para pasta renomeada (videolab virou medialab em 08/10) |
| CC-1094 | prova | - | Os ganchos de fim de resposta fazem a sessão repetir a resposta inteira, resumo junto, de 2 a 4 vezes |
| CC-1102 | prova | - | Ajudantes padrão globais com modelo e esforço fixos (Blender, Unity, conferir e atualizar o painel), que devolvem só número e print |
| CC-1112 | definida | - | Chat poluido pelas respostas aos ganchos: medir quais travas de fim de resposta mais devolvem e propor a juncao em um programa so |
| CC-1141 | definida | - | Conferente parado no PC desde 06/12: o claude do terminal perdeu o login e ninguem foi avisado |
| CC-1142 | andando | - | Anotar ideia falha: o comando ensinado no inicio da sessao e recusado por falta de 3 campos, e o gancho de ideias pega 0 de 128 mensagens |
| CC-1143 | definida | - | Inicio de sessao com regra repetida e regra contraditoria: routia-inicio roda duas vezes no PC, e caveman contradiz as regras de escrita |
| CC-1144 | prova | - | Toda mensagem dele com varios pedidos vira lista, e cada pedido vai para o backlog antes de executar |
| CC-1145 | prova | - | Pedido que chega no meio de um trabalho: se for para agora, o que estava em curso volta como o proximo da fila |
| CC-1146 | prova | - | Regra combinada na conversa vai para arquivo na hora e sobrevive ao resumo de conversa longa |
| CC-1147 | prova | - | Senso comum: antes de fazer, dizer o que e obvio no pedido e conferir no fim se o obvio funciona |
| CC-1150 | ideia | - | Rotina que le as notas de atualizacao dos modelos e do Claude Code e diz qual gancho precisa mudar |
| CC-1151 | ideia | - | Base historica de qualidade por modelo: correcoes dele, pedidos repetidos e barradas do conferente por semana e por modelo |

## projetos

| id | estado | peso | o que é |
|---|---|---|---|
| CC-317 | definida | 3 | criar projeto no PC e na VPS pelo mesmo caminho |
| CC-832 | definida | - | Padrão de projeto: micro tarefa como filha do item no backlog, projeto novo nasce no padrão, migrar todos os projetos |
| CC-874 | prova | - | instalar dependencias em ibrics, inovallbond, overwatch e frontend do profinance para a conferencia rodar |
| CC-896 | prova · 0 de 1 | - | zona de caminho do projeto: backlog como trilha animada com o feito, onde estamos e os marcos |
| CC-966 | prova | - | celular sem barra inferior: menu hamburguer no topo com barra lateral (ajustes de letra e tema dentro), topo enxuto como o Coderoom |
| CC-969 | ideia | - | aplicativo de Android do painel: so quando houver algo que o app instalado pelo Chrome nao faca (widget, atalho de voz) |
| CC-984 | prova | - | Medir no Conta de Casa quanto o opencode economizou contra o limite semanal e mensal do Claude, e provar que o app funciona |
| CC-985 | prova | - | Guia de cada projeto: diz se é teste ou não e, nos de teste, o que comparar no fim (tokens gastos, economia contra o Claude) |
| CC-1006 | definida | - | classificar os demais projetos no guia: producao, pessoal ou teste (linha Natureza no AGENTS.md) |
| CC-1014 | prova | - | atalho de teclado que abre um painel flutuante de nova ideia, em qualquer tela, como o da busca, usavel so com teclado |
| CC-1018 | prova | - | atalhos de teclado por pagina, com manual de atalhos de cada pagina (tecla ? abre) |
| CC-1019 | prova | - | atalhos do Caminho: setas andam nos sprints, Espaco abre, Ctrl+Shift+P troca projeto, Ctrl+Shift+Alt+Espaco busca tarefa |
| CC-1020 | prova | - | atalhos de Sessoes: visualizacao, filtros, trocar projeto e abas pelo teclado |
| CC-1022 | prova | - | botao de flutuar qualquer cartao ou caixa de texto, como janela pip, enquanto mexe no resto do painel |

## cockpit

| id | estado | peso | o que é |
|---|---|---|---|
| CC-496 | definida | - | so quero que as informacoes redundantes sumam e as importantes sejam organizadas de forma correta; coisa que eu veja pouco mas bem organizada pode ser util; o problema e coisa pouco util no dia a dia virar ruido no meio do importante cockpit 2 |
| CC-539 | prova | - | framework so reconhece projeto com pasta ja marcada; ideia dele: projeto nasce no framework, pastas no PC/VPS vem depois, sincronizadas |
| CC-557 | prova | - | cockpit novo: uma engenharia tipo SDD que deixa o agente decidir e fazer sozinho o que nao depende de mim |
| CC-558 | definida | - | cockpit novo: uma area de construcao de design para os projetos |
| CC-559 | prova | - | cockpit novo: notas continua importante, mas o app de notas precisa melhorar |
| CC-562 | prova | - | estudar o JEV (modelo barato de decisao sim/nao e nota) para rodar num modelo barato ou no Gemini pelo agy, nao aqui |
| CC-564 | travado | - | responder pelo painel as perguntas das sessoes do PC: medir se um gancho na pergunta entrega a resposta, sem depender de tela |
| CC-581 | definida | - | visao: area onde a IA pede prazo dos projetos, alinha expectativas, debate prazos e gera o foco do dia |
| CC-655 | prova · 1 de 1 | - | design 2/4: telas e prototipos por projeto, com versoes, e ele aprova qual vira codigo |
| CC-656 | prova | - | design 3/4: mural de referencias por projeto (prints, sites de inspiracao, feedback) para mostrar ao agente quero assim |
| CC-657 | prova | - | design 4/4: comparar versoes de uma tela lado a lado (antes e depois, 390 e 1536) e aprovar ou pedir ajuste dali |
| CC-658 | prova · 1 de 1 | - | design 1b: ajustar a identidade pelo painel (cores, fontes, regras), gravando no arquivo de design do projeto |
| CC-659 | definida | - | passada no painel inteiro: extrair os padroes das telas ja refeitas e aplicar ao resto, juntando e apagando telas |
| CC-732 | definida | - | Sessoes do PC ficam presas e nao atualizam no Cockpit da VPS |
| CC-734 | prova | - | Sessoes do PC que nem aparecem no Cockpit da VPS |
| CC-753 | definida | - | Instalavel unico do Cockpit para Windows: executa, vira servico automatico e pega os projetos da maquina, sem repositorio nem programar nela |
| CC-765 | prova | - | Widescreen de Sessoes: paineis como os do Coderoom, reordenaveis, com adicionar e recolocar; talvez duas sessoes lado a lado |
| CC-769 | definida | - | Botao no cartao leva ao desktop do projeto no PC via a controladora; popup em cada desktop volta ao Cockpit, que vira a central |
| CC-795 | prova | - | Coderoom: com o menu de tres pontos aberto, os controles vao para o meio do cabecalho e as fichas (estado, maquina, agentes) somem |
| CC-856 | prova | - | Dez rotas só do painel antigo sem tela no cockpit novo: ligar cada uma ou tirar do servidor |
| CC-865 | prova | - | o painel passa a se chamar Ogumia na tela e no guia, mantendo os nomes internos |
| CC-879 | prova | - | Sessoes: cada conversa do Coderoom vira UM card responsivo com suas tarefas e o resumo do agy, sem agrupar 21 sessoes paradas num card so |
| CC-883 | prova | - | tela própria Tarefas no menu, com pedido, pedidos, tarefas por projeto e gaveta; a aba da Início continua |
| CC-893 | prova | - | card de conversa do Coderoom na tela Sessoes ganha botao arquivar (com desfazer): hoje so tem renomear e abrir sessao |
| CC-895 | definida | - | endereco no testedevoo para app simples de Node (como o Conta de Casa): o dev.sh nao tem esse tipo e o roteador exige o prefixo |
| CC-906 | prova · 1 de 6 | - | Tinder like fixo no cockpit: decidir tudo por cartões, uma mão, sem digitar, em Sessões inteira ou num projeto só |
| CC-936 | definida | - | aba Tarefas mostra o que foi feito, o que está em prova e o que vem, cada item com a explicação na língua dele |
| CC-957 | prova | - | sessao parada ha dias aparece como parou ou espera voce: separar como esquecida (3+ dias) e alertar no sino as que ocupam memoria |
| CC-972 | prova | - | dado principal do painel leva de 2 a 8 s para sair do servidor; medir o que pesa e cortar |
| CC-982 | prova | - | sessao recem aberta tem campo de escrever obrigatorio, com audio e chamar skill; campo com skill e audio vira padrao em todo chat do cockpit |
| CC-983 | prova | - | resumo do agy por nivel: ate a minha ultima pergunta, cada nivel sobe mais uma mensagem minha; mensagens seguidas contam como uma |
| CC-986 | prova | - | area de ideias no Caminho: ditar ou escrever a ideia, a IA quebra em tarefas, pergunta o lugar na fila e grava no backlog |
| CC-987 | prova | - | cada aba do painel (Caminho, Sessoes e as outras) instalavel como app separado no celular |
| CC-988 | prova | - | barra lateral direita (responder sessoes) com largura ajustavel arrastando a borda, igual a esquerda |
| CC-990 | prova | - | o A+ e A- do tamanho da letra nao mudam o texto da barra lateral direita |
| CC-992 | prova | - | busca do topo vira lupa tambem no desktop, igual ao celular |
| CC-993 | prova | - | regra de design: nada fino e comprido na pagina, salvo separador ou banner especifico |
| CC-994 | prova | - | entrada do Decidir um por um deixa de ser faixa larga e fina |
| CC-995 | prova | - | redesenho do cartao do tinderlike (Decidir um por um) |
| CC-996 | prova | - | aprovar telas de design e fotos dos projetos pelo Decidir um por um (tinderlike) |
| CC-997 | prova | - | bloquear selecao de texto no painel, com botao no topo que libera copiar |
| CC-998 | prova | - | filtros do tinder rolam na horizontal com a roda do mouse no PC, com barra visivel |
| CC-999 | prova | - | Tinder nao apaga barras laterais nem o topo; so cobre a area de conteudo |
| CC-1000 | prova | - | letra do cartao do Tinder segue o A+ e A- |
| CC-1001 | prova | - | zoom alto quebra o layout: A+ precisa caber ou travar |
| CC-1002 | prova | - | A- e A+ dentro do Tinder, visiveis no celular |
| CC-1003 | prova | - | triagem das provas acumuladas: importancia real, verificar se ja foi feita, e fluxo no tempo certo |
| CC-1007 | prova | - | codigos de tarefa (CC-985) em destaque no painel do sprint, com busca e ordem por numero |
| CC-1008 | prova | - | responder o chat inteiro pelo painel, como o proprio Claude Code (viabilidade e custo) |
| CC-1009 | prova | - | busca abre com Ctrl+Espaco e ja com o cursor dentro |
| CC-1010 | prova | - | busca de tarefa no sprint com desenho quebrado (microfone por cima, botao cortado) |
| CC-1011 | prova | - | caixa de nova ideia no Caminho vira botao colapsado |
| CC-1012 | prova | - | gaveta de tarefas do Caminho vira painel encaixado: nao cobre a barra da direita, e a estrada se reorganiza com animacao |
| CC-1013 | prova | - | regras de design: barras laterais sao a parte mecanica sempre por cima; painel de detalhe encaixa e reduz a area; ideia/entrada colapsada |
| CC-1015 | prova | - | gaveta do Caminho ocupa a altura toda e os botoes do topo vao para o lado dela, na linha do titulo |
| CC-1016 | prova | - | gaveta do sprint abre duas vezes na animacao |
| CC-1017 | prova | - | nova ideia por atalho abre no projeto do que esta selecionado na tela (sessao, projeto, conversa) |
| CC-1021 | prova | - | digitar com o cursor num campo fora da vista rola a tela ate o campo |
| CC-1023 | prova | - | trocar 'o raciocinio' por 'como cheguei la' no estilo de toda sessao e no gancho do separador (suspeita do aviso reasoning extraction) |
| CC-1031 | definida | - | painel: primeira leitura depois de religar leva 34 a 39 s, e a montagem por tras gasta 1,3 a 2 s em terminais e conversas |
| CC-1032 | definida | - | Skill /framework que escolhe e troca sozinha o modo do framework ideal para a tarefa do momento |
| CC-1033 | prova | - | gerador de cartas de aprovacao a partir do endereco de um app: prints e texto de cada tela viram baralho do Tinder |
| CC-1034 | prova | - | regra de produto: tudo que criamos para os projetos vira ferramenta no painel, nao script solto |
| CC-1035 | prova | - | carta do Tinder com o texto atual preenchido para editar, em vez de escrever o texto novo na nota |
| CC-1037 | prova | - | skill tinderlike em modo textos: levanta os textos do app, revisao no painel e aplica as edicoes no codigo |
| CC-1038 | prova | - | aba Revisoes no painel: revisoes de textos e telas de todos os projetos, com andamento e botao de aplicar edicoes no codigo |
| CC-1039 | prova | - | cc baralho entra em app com login (formulario ou cookie) e fotografa as telas de dentro |
| CC-1041 | prova | - | terminal real do Claude Code numa aba do painel, atras da senha do painel |
| CC-1042 | prova | - | medir se comandos de barra e skills funcionam no claude -p (modo sem tela) do Coderoom |
| CC-1043 | prova | - | Coderoom com o Claude em paridade com o app: ferramentas, plano, comandos, fila, imagens |
| CC-1044 | prova | - | monitor de hooks no painel: disparos, tempo, barradas e o que cada hook devolveu, por projeto |
| CC-1045 | prova | - | hooks de parada fazem ele esperar 6,4 s por resposta (95 cortes do quadro-guard): achar e cortar o que pesa |
| CC-1046 | prova | - | aba Hooks em portugues claro: o que cada hook faz com ele, colunas explicadas, barrada em frase inteira |
| CC-1047 | definida | - | aba Hooks diz o que CADA hook faz, nao so o tipo |
| CC-1048 | prova | - | aba Hooks diz o que CADA hook faz, nao so o tipo |
| CC-1049 | prova | - | aba Hooks mostra quanto token cada hook poe na conversa (por disparo e total) e periodos de 1, 7, 15, 30 e 60 dias |
| CC-1051 | prova | - | botao terminal do Claude no cartao do projeto da aba Projetos, junto do teste de voo |
| CC-1052 | prova | - | painel a conversa das Sessoes vira o Claude Code em app: comandar a sessao com conversa formatada, perguntas em opcoes, barra e modelo |
| CC-1053 | prova | - | no celular a conversa da sessao abre em tela cheia como o app, minimiza para uma pilula fixa no topo, e a tela nao pula mais para o topo |
| CC-1055 | prova | - | resposta de pergunta pelo painel chega na sessao mas o painel diz que a sessao nao confirmou |
| CC-1065 | prova | - | Revisões: Revisar um por um abre nas provas (83 entregas) em vez das cartas de texto do projeto; tela confusa |
| CC-1084 | definida | - | Painel demora uns 27 min para subir: lê inteira a conversa de 191 MB da vr_apps e já caiu por falta de memória |
| CC-1087 | prova | - | Cartão de sessões agrupadas mostra o nome que ele deu a cada sessão |
| CC-1089 | prova | - | Porta de entrada repete uma vez quando a conexão com o painel cai antes de enviar, e a tela para de culpar religamento |
| CC-1090 | prova | - | Sessão fechada no app (/exit, Remote Control 4090) sai do QA, com botão encerrar e aviso de resposta parada |
| CC-1091 | definida | - | abrir o painel pelo endereço antigo #framework dá erro 'Cannot access C2 before initialization' |
| CC-1092 | prova | - | A aba Sessões do projeto não oferece fechar conversa do Coderoom (print dele: sessão de 17 dias só com 'abrir') |
| CC-1097 | definida | - | painel do PC trava 6 a 7 s a cada 30 s por tres varreduras sincronas sem cache util |
| CC-1108 | prova | - | Sessões esquecidas e máquina sem sinal há dias saem da lista e dos contadores do Início, sem apagar nada |
| CC-1135 | definida | - | Cartão de sessão viva diz 'já foi fechada' quando a conversa chega com id curto de 8 letras |
| CC-1136 | ideia | - | Cockpit mostra os subagentes de cada sessão, pendurados na sessão-mãe, com estado, modelo e idade |
| CC-1137 | prova | - | Modo motorista: ele digita ou fala 'modo motorista' e toda resposta da sessão passa a terminar com um resumo curto, sem mensagem embaixo |
| CC-1138 | prova | - | Janela no cockpit com a fila de trabalho pesado do PC e o que cada agente faz, atrás do login |

## framework

| id | estado | peso | o que é |
|---|---|---|---|
| CC-500 | prova | - | URGENTE: transformar o projeto num FRAMEWORK. voltar pra raiz: como funciona a criacao de um projeto, como o framework age no projeto, como o projeto se auto-registra, como o framework identifica esses registros framework |
| CC-501 | definida | - | tarefa nao e linguagem natural: a IA limita a sintese dos raciocinios a termos pre-definidos, mesmo que a lista seja gigante. ex: 'pedido: construcao de sistema - intencao: ~ criar framework pra gerenciar agentes - definicao de pronto: ...'. o ~ marca o que a IA interpreta framework |
| CC-503 | definida | - | projetos ativos e inativos definidos pela intencao do cliente; robos pra vasculhar os sites dos clientes procurando problemas eventuais framework |
| CC-532 | prova | - | regra global: toda mudanca diz onde ficou e para quem vale (CLAUDE.md global, 11/09) |
| CC-533 | definida | - | regra global: trava que me barra nao vira conversa (CLAUDE.md global, 11/09) |
| CC-897 | prova · 3 de 5 | - | sprints no Nisaba: marcos do Caminho viram sprints definidos por código com os critérios do ágil |
| CC-913 | prova | - | o arquiteto traça a rota inteira a partir da definição de produto, não só o próximo passo |
| CC-925 | definida | - | protocolo das perguntas para ele: so pergunta de produto (MVP, PO, backlog); guarda que barra pergunta com foto errada ou repetida |
| CC-926 | prova | - | tudo que esta planejado na sprint (skill de projeto) ja esta aprovado: o agente executa sem perguntar |
| CC-927 | prova | - | sprint deixa explicito os artefatos de engenharia a criar (MER e afins) e isso chega ao agente |
| CC-940 | prova | - | regra geral: projeto inicial nao precisa de login e senha; login so entra quando o projeto ja guarda informacao |
| CC-958 | prova · 5 de 5 | - | fila mista: Caminho como prioridade, e ideia nova entra no lugar escolhido (agora, fim do dia, sprint, backlog, fora do MVP) |
| CC-959 | definida | - | retrospectiva do sprint: tokens gastos contra complexidade resolvida, por frente, para achar desperdicio, desfoco ou demora de revisao |
| CC-1081 | prova | - | programa 'roteiro de uso' no cockpit, estilo entrevista: IA, ele ou outro modelo operam |
| CC-1082 | definida | - | roteiro pergunta demais: só o que só ele sabe, o resto a IA e o programa preenchem |
| CC-1083 | definida | - | roteiro compara o projeto com a prática de mercado da categoria (pesquisa em laço até saturar) |
| CC-1085 | prova | - | Framework: marcos de maturidade da ideia além do MVP, que acompanham a ideia mudando |
| CC-1086 | prova | - | Framework: trocar perguntas genéricas do MVP (ex.: o que a pessoa faz hoje sem isso) por pesquisa feita pela IA |
| CC-1148 | ideia | - | Caixas de ideias e de processos por projeto, sempre revisadas, atualizadas e realocadas |
| CC-1149 | ideia | - | Metodo de trabalho para quem desenvolve dirigindo e testa na rua, com o calculo do tempo dele investido por entrega |
| CC-1152 | ideia | - | Metodo das caixinhas por entrega: cada caixa e uma entrega que ele testa na rua no mesmo dia, nunca uma madrugada inteira sem teste |
| CC-1153 | ideia | - | O painel obriga todo projeto a trabalhar por caixa de entrega: sem isso nao da para garantir a visao de MVP |

## sincronia

| id | estado | peso | o que é |
|---|---|---|---|
| CC-548 | definida | - | o Chrome da VPS nao alcanca porta local: a rota do container ate o host esta fechada e abrir exige regra de firewall com root |
| CC-1058 | definida | - | PC fica sincronizado em tempo real com a VPS por um servico, e avisa com alerta se estiver offline |
| CC-1060 | definida | - | sessao do PC controlada pelo Cockpit igual a da VPS: responder por texto e sincronismo imediato |
| CC-1063 | definida | - | Cockpit no Meta Quest 2: abas como apps soltos no espaco e, depois, sala imersiva em WebXR |
| CC-1064 | definida | - | Sessão só de ideias, sem projeto: chat temporário que pode virar projeto ou não |
| CC-1066 | definida | - | Cartas de texto com print da tela: o levantar de textos fotografa cada texto no lugar onde aparece, como o e-commerce fez à mão |
| CC-1067 | definida | - | Modo plantão: por algumas horas o cockpit toca os projetos sozinho, respondendo perguntas e empurrando sessões paradas, enquanto ele dorme |
| CC-1068 | definida | - | Regente: agente com critério que toca cada projeto até o MVP, decide, conversa no cockpit e aprende com as correções dele |
| CC-1069 | prova | - | Gancho que confere cada ação automática contra o que ele pediu e barra o que ele não pediu |
| CC-1073 | prova | - | Conferir o fazer: a conferência do feito contra o pedido roda também em turno com ação de risco |
| CC-1074 | definida | - | Agrupar projetos em conglomerados no painel, com cada jogo um projeto próprio dentro de uma pasta de coleção |
| CC-1076 | prova | - | Guia de funções escrito pelo Haiku, disparado por código quando uma frente termina, como parte do framework |
| CC-1077 | definida | - | Organizar projetos e subprojetos por pastas no gerenciador: pasta agrupadora que também pode ser projeto |
| CC-1078 | prova | - | Servidor de tradução do app Tradutor na VPS, só texto, com Haiku e teto de gasto |
| CC-1079 | prova | - | Celular com rotação travada não pode parar no aviso de girar: o jogo abre na versão do lado em que a tela está |
| CC-1080 | definida | - | Backup e restauração de projeto num pacote só: baixar, tirar da VPS e voltar igual, sem IA |
| CC-1098 | definida | - | Cockpit da VPS avisa quando o CrowdSec bloqueia o IP do PC e tem botao para desbloquear |
| CC-1107 | prova | - | PC e VPS sempre à mostra um do outro: o resumo leva commit, arquivos soltos e versão do painel, e a tela mostra as diferenças |
| CC-1109 | prova | - | Sessoes mortas e contadores que discordam: a lista de sessoes some com as esquecidas e os numeros batem |
| CC-1110 | prova | - | Aba Maquinas lenta, erro do service worker e 'sem leitura de memoria' nos servicos da VPS |
| CC-1111 | prova | - | Saude da VPS desatualizada (retrato de 20/08) e tempo de trabalho da VPS fora da semana |
| CC-1113 | definida | - | Conferir na tela o que a sessao de 22/11 commitou: linha PC contra VPS, sessoes esquecidas, maquinas sem sinal, travas da VPS |
| CC-1114 | prova | - | Responder pelo cockpit da VPS as sessoes do PC abertas pelo botao do cockpit (caminho B1) |
| CC-1116 | prova | - | Aviso falso '2 paineis enviando ao mesmo tempo' logo depois de religar a VPS: o processo antigo ja morreu e continua contando |
| CC-1117 | prova | - | Tela de Projetos conta como viva sessao esquecida 'espera voce' (vivas por projeto em cockpit2.mjs) |
| CC-1118 | prova | - | npm test verde no Windows: 28 de 121 testes falham (shell como binario falso, EFTYPE, rsync, tar) |
| CC-1119 | prova | - | Laco de religar do painel no Windows desiste para sempre apos 5 quedas rapidas: com disco cheio o painel ficou morto ate religar a mao |
| CC-1120 | prova | - | Programa instalado que liga qualquer sessao ao cockpit: captura o trafego, registra pastas pela bandeja, sincroniza com a VPS |
| CC-1121 | prova | - | Painel do PC fica lento (60 s por resposta) minutos depois de ligar |
| CC-1122 | prova | - | PC e VPS escolhem o mesmo numero de item no backlog: o numero novo passa a considerar o maior que veio da outra maquina |
| CC-1124 | prova | - | Tarefas e atividades do cockpit entram, andam e saem sozinhas, e o cockpit cobra o Felipe so quando precisa, de forma limpa |
| CC-1125 | prova | - | Linha solta de ponta a ponta no meio do cockpit: a alca do painel lateral aparece com o painel fechado |
| CC-1126 | prova | - | Varredura do backlog roda no PC e na VPS ao mesmo tempo e o git bate a cada pull; so uma maquina pode gravar |
| CC-1127 | definida | - | VPS e PC commitam o que a outra maquina deixou sem commit: item criado na VPS fica fora do git e bate a cada pull |
| CC-1128 | prova | - | painel velho falso quando o commit so mudou documentos |
| CC-1129 | prova | - | Comando de encerrar sessao confere o painel do tmux antes de marcar e avisa quando nao alcanca (conserto vindo da VPS) |
| CC-1130 | prova | - | Cockpit avisa quando a memoria disponivel cai abaixo de 4 GB, com quem mais pesa |
| CC-1131 | prova | - | Codex dentro do cockpit: ver as sessoes e responder pelo cockpit |
| CC-1132 | definida | - | Companheiro ativo: Haiku que acompanha projetos e backlog, caca erros, manda agentes atras dos complexos, resume e cobra decisoes |
| CC-1133 | prova | - | Ouvido prende toda chamada claude -p do PC (arquiteto, textos, conferencias): sair sem armar quando o pai e uma chamada nao interativa |

## coderoom

| id | estado | peso | o que é |
|---|---|---|---|
| CC-741 | definida | - | harness de design no Coderoom: regras de design no contexto do agente e conferencia do resultado apos cada resposta |
| CC-761 | definida | - | segunda simulacao no Coderoom: um sistema inspirado no Pierre, seguindo as regras de design, simulando o Felipe construir |
| CC-802 | definida | - | Simulação 3: o Coderoom cria um jogo ponta a ponta e roda no testedevoo; cada demora ou silêncio do modelo vira trava |
| CC-809 | definida | - | Coderoom: pedido de pasta que é a casa inteira (/home/x/*) mostra aviso de risco no cartão e sugere só o ~/dev.sh |
| CC-814 | definida | - | Coderoom: opencode como servidor vivo pela API (sessão também no terminal), permissão e pergunta ao vivo, compactação nativa |
| CC-820 | definida | - | Simulação 5: o Coderoom cria um jogo 3D de aventura do zero, em projeto novo, no testedevoo |
| CC-828 | definida | - | Coderoom: maestro que divide o pedido em micro tarefas, roda uma a uma no opencode e confere com robô, minimizando IA |
| CC-830 | definida | - | Coderoom: continuar no Coderoom uma tarefa que começou no Claude Code (mesma sessão, outro agente) |
| CC-866 | definida · 2 de 5 | - | agente arquiteto com Haiku: cria projetos pelo Coderoom e pelo framework, tem ideias, revisa e melhora o próprio processo em ciclos |
| CC-871 | definida | - | botao de resposta do arquiteto falhou com nao foi na pergunta CN-2 em 02/10 e nao reproduziu; o botao agora mostra o motivo |
| CC-892 | definida | - | ver os agentes do robo sem eles virarem conversas na lista do Coderoom: outro lugar para acompanhar cada agente |
| CC-921 | prova | - | apagar conversa do Coderoom logo depois do turno derrubava o painel inteiro: relogio escrevia em conversa que nao existia |
| CC-928 | prova | - | opencode e agy pelo painel falham onde o CLI e o Antigravity nao falham: achar a causa (inclusive trava via SSH) |
| CC-930 | prova | - | guarda no Coderoom vigiando os agentes de segundo em segundo (pode usar Haiku) |
| CC-938 | prova | - | Conta de Casa construido pelo Agy no lugar do opencode, com a sessao fazendo o papel dele e auditando cada pergunta |
| CC-939 | prova | - | print da revisao tem que passar pelo login: hoje sai sempre a tela de entrada porque o robo so abre o endereco |
| CC-978 | travado | - | Cartão da conversa do Coderoom mostra o checklist do próprio agente (o agy hoje não grava o texto das tarefas) |
| CC-979 | prova | - | Robô dá o pedido por falho quando o projeto não tem etapa de build nem página pronta para foto, com o trabalho feito |
| CC-980 | prova | - | Conversa de micro tarefa reprovada ou cancelada também vai para os arquivados: o projeto fica com uma conversa só, a do robô |
| CC-1024 | prova | - | Medir lado a lado o mesmo pedido pequeno no opencode do terminal e no robo do Coderoom, mesmo modelo: tempo, falhas e resultado |
| CC-1026 | prova | - | Opencode no Coderoom confere o proprio trabalho: liberar print e navegador, mantendo a trava do projeto |
| CC-1027 | definida | - | Modo terminal no Coderoom: pedido inteiro numa sessao so do opencode, robo confere so no fim |
| CC-1028 | prova | - | Robo do Coderoom fotografa app de servidor sem pasta de build: sobe o app e confere a tela, em vez de desistir |

## padrao

| id | estado | peso | o que é |
|---|---|---|---|
| CC-834 | definida · 10 de 11 | - | o fluxo de projeto vira código: cada tarefa é um objeto que guarda o debate dele e anda sozinho, sem IA onde dá |
| CC-848 | definida · 1 de 6 | - | Nisaba no cockpit inteiro: botão no Coderoom, tela do pedido, regras em toda sessão, conferência por projeto |
| CC-853 | prova | - | visualizações do backlog em dado: kanban melhor e roteiro animado com marcos, meio soft-gamified |
| CC-860 | prova | - | skill do Nisaba: a sessão do próprio projeto avalia e instala o sistema nele, aos poucos |
| CC-864 | prova | - | guia completo do Nisaba com analogias, do nascimento de um projeto ao pedido fechado, com um app de finanças pessoais como exemplo |
| CC-1095 | prova | - | Prova automática: o robô tira print das telas dos itens em prova e monta a carta no Revisar um por um para ele aprovar |
| CC-1099 | prova | - | Correção pedida por gancho aparece no chat como resposta a quem ele não vê; simplificar |
| CC-1100 | definida | - | Uma sessão por frente: o cockpit abre a sessão da frente com o briefing, grava o HANDOFF e abre a próxima quando ela fecha |
| CC-1101 | definida | - | Aviso de contexto cheio: passou de 40% da janela, o cockpit avisa que é hora de fechar a frente e abrir a próxima |

## maquinas

| id | estado | peso | o que é |
|---|---|---|---|
| CC-859 | prova | - | Instalar como app no celular a página do Deploy seguro e a do reinício emergencial da VPS, como apps de segurança dele |
| CC-931 | definida | - | segurança: cabeçalhos no nginx do cockpit e dos sites (HSTS, nosniff, frame-ancestors), que hoje não são enviados |
| CC-932 | prova | - | segurança: alerta ativo quando o painel, a porta de entrada ou um site cair, sem depender de ele perceber |
| CC-934 | definida | - | segurança: backup da VPS inteira fora dela e um roteiro de restauração testado de verdade |
| CC-944 | definida | - | leitura segura: Claude consulta o banco do Ahtleta no ar, so leitura e sem dado pessoal, liberado por 24h com o autenticador |

## fundacao

| id | estado | peso | o que é |
|---|---|---|---|
| CC-1057 | prova | - | fila do agente lista prova que espera o olho dele como trabalho que o agente faz sozinho |
| CC-1088 | definida | - | Gravar no backlog regera o ROADMAP gerado: hoje só o comando lugar regera e o teste geral quebra a cada novo/mover |
| CC-1115 | prova | - | npm test vermelho: pytest da conferência não roda no Windows, rota sem chamada no test-cockpit2, teste do Tinder preso a LF |
