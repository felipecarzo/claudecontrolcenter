<!-- GERADO por src/backlog.mjs a partir de docs/backlog.jsonl.
     NÃO EDITE ESTE ARQUIVO: a fonte é o .jsonl, e o que você escrever aqui
     some na próxima geração. Para mexer: `cc backlog`. -->

# ROADMAP — o que está aberto neste projeto

203 abertos, 975 fechados, 1178 no total. Gerado em 2026-12-22.

## ⚠️ Travados, com a causa medida

- **CC-564** responder pelo painel as perguntas das sessoes do PC: medir se um gancho na pergunta entrega a resposta, sem depender de tela — teste interativo recusado pelo classificador de permissao; precisa ele autorizar a sessao de teste no tmux
- **CC-978** Cartão da conversa do Coderoom mostra o checklist do próprio agente (o agy hoje não grava o texto das tarefas) — 11/10: nao ha onde ler. O agy (Antigravity) nao deixa o checklist dele em arquivo que o painel alcance: ~/.gemini/antigravity/conversations esta vazia, brain/<id>/.system_generated/tasks guarda a SAIDA de comandos (task-N.log), e nao ha task.md nas 537 conversas. O Coderoom so grava a fala dele e a do agente. Para mostrar o checklist seria preciso o agy expor as tarefas por uma ferramenta que o painel injete (como o opencode tem o mcp painel), ou engenharia reversa do formato interno. Decisao dele.

## travas

| id | estado | peso | o que é |
|---|---|---|---|
| CC-294 | definida | 3 | a amostra julgada: 30 devoluções lidas lado a lado |
| CC-960 | andando · 6 de 7 | - | trocar modelo e esforco sozinho pela complexidade da tarefa, com regras reais em todos os projetos |
| CC-1056 | prova | - | regras de escrita unificadas numa fonte so, com a regra nova defina antes de concluir, e os outros lugares apontando para ela |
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
| CC-1191 | andando | - | Gancho do fecho: o resumo precisa dizer o que o Felipe faz, sem nome interno, em até 5 linhas |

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
| CC-879 | prova | - | Sessoes: cada conversa do Coderoom vira UM card responsivo com suas tarefas e o resumo do agy, sem agrupar 21 sessoes paradas num card so |
| CC-883 | prova | - | tela própria Tarefas no menu, com pedido, pedidos, tarefas por projeto e gaveta; a aba da Início continua |
| CC-893 | prova | - | card de conversa do Coderoom na tela Sessoes ganha botao arquivar (com desfazer): hoje so tem renomear e abrir sessao |
| CC-895 | definida | - | endereco no testedevoo para app simples de Node (como o Conta de Casa): o dev.sh nao tem esse tipo e o roteador exige o prefixo |
| CC-906 | prova · 1 de 6 | - | Tinder like fixo no cockpit: decidir tudo por cartões, uma mão, sem digitar, em Sessões inteira ou num projeto só |
| CC-936 | definida | - | aba Tarefas mostra o que foi feito, o que está em prova e o que vem, cada item com a explicação na língua dele |
| CC-957 | prova | - | sessao parada ha dias aparece como parou ou espera voce: separar como esquecida (3+ dias) e alertar no sino as que ocupam memoria |
| CC-972 | prova | - | dado principal do painel leva de 2 a 8 s para sair do servidor; medir o que pesa e cortar |
| CC-986 | prova | - | area de ideias no Caminho: ditar ou escrever a ideia, a IA quebra em tarefas, pergunta o lugar na fila e grava no backlog |
| CC-987 | prova | - | cada aba do painel (Caminho, Sessoes e as outras) instalavel como app separado no celular |
| CC-994 | prova | - | entrada do Decidir um por um deixa de ser faixa larga e fina |
| CC-995 | prova | - | redesenho do cartao do tinderlike (Decidir um por um) |
| CC-996 | prova | - | aprovar telas de design e fotos dos projetos pelo Decidir um por um (tinderlike) |
| CC-997 | prova | - | bloquear selecao de texto no painel, com botao no topo que libera copiar |
| CC-1000 | prova | - | letra do cartao do Tinder segue o A+ e A- |
| CC-1001 | prova | - | zoom alto quebra o layout: A+ precisa caber ou travar |
| CC-1002 | prova | - | A- e A+ dentro do Tinder, visiveis no celular |
| CC-1003 | prova | - | triagem das provas acumuladas: importancia real, verificar se ja foi feita, e fluxo no tempo certo |
| CC-1008 | prova | - | responder o chat inteiro pelo painel, como o proprio Claude Code (viabilidade e custo) |
| CC-1015 | prova | - | gaveta do Caminho ocupa a altura toda e os botoes do topo vao para o lado dela, na linha do titulo |
| CC-1016 | prova | - | gaveta do sprint abre duas vezes na animacao |
| CC-1017 | prova | - | nova ideia por atalho abre no projeto do que esta selecionado na tela (sessao, projeto, conversa) |
| CC-1021 | prova | - | digitar com o cursor num campo fora da vista rola a tela ate o campo |
| CC-1023 | prova | - | trocar 'o raciocinio' por 'como cheguei la' no estilo de toda sessao e no gancho do separador (suspeita do aviso reasoning extraction) |
| CC-1031 | definida | - | painel: primeira leitura depois de religar leva 34 a 39 s, e a montagem por tras gasta 1,3 a 2 s em terminais e conversas |
| CC-1032 | definida | - | Skill /framework que escolhe e troca sozinha o modo do framework ideal para a tarefa do momento |
| CC-1035 | prova | - | carta do Tinder com o texto atual preenchido para editar, em vez de escrever o texto novo na nota |
| CC-1038 | prova | - | aba Revisoes no painel: revisoes de textos e telas de todos os projetos, com andamento e botao de aplicar edicoes no codigo |
| CC-1041 | prova | - | terminal real do Claude Code numa aba do painel, atras da senha do painel |
| CC-1043 | prova | - | Coderoom com o Claude em paridade com o app: ferramentas, plano, comandos, fila, imagens |
| CC-1045 | prova | - | hooks de parada fazem ele esperar 6,4 s por resposta (95 cortes do quadro-guard): achar e cortar o que pesa |
| CC-1046 | prova | - | aba Hooks em portugues claro: o que cada hook faz com ele, colunas explicadas, barrada em frase inteira |
| CC-1047 | definida | - | aba Hooks diz o que CADA hook faz, nao so o tipo |
| CC-1052 | prova | - | painel a conversa das Sessoes vira o Claude Code em app: comandar a sessao com conversa formatada, perguntas em opcoes, barra e modelo |
| CC-1053 | prova | - | no celular a conversa da sessao abre em tela cheia como o app, minimiza para uma pilula fixa no topo, e a tela nao pula mais para o topo |
| CC-1084 | definida | - | Painel demora uns 27 min para subir: lê inteira a conversa de 191 MB da vr_apps e já caiu por falta de memória |
| CC-1087 | prova | - | Cartão de sessões agrupadas mostra o nome que ele deu a cada sessão |
| CC-1089 | andando | - | Porta de entrada repete uma vez quando a conexão com o painel cai antes de enviar, e a tela para de culpar religamento |
| CC-1090 | prova | - | Sessão fechada no app (/exit, Remote Control 4090) sai do QA, com botão encerrar e aviso de resposta parada |
| CC-1091 | andando | - | abrir o painel pelo endereço antigo #framework dá erro 'Cannot access C2 before initialization' |
| CC-1097 | andando | - | painel do PC trava 6 a 7 s a cada 30 s por tres varreduras sincronas sem cache util |
| CC-1135 | definida | - | Cartão de sessão viva diz 'já foi fechada' quando a conversa chega com id curto de 8 letras |
| CC-1136 | ideia | - | Cockpit mostra os subagentes de cada sessão, pendurados na sessão-mãe, com estado, modelo e idade |
| CC-1138 | prova | - | Janela no cockpit com a fila de trabalho pesado do PC e o que cada agente faz, atrás do login |
| CC-1155 | ideia | - | Responder solicitacao pelo cockpit esta ruim e ele parou de usar |
| CC-1156 | ideia | - | Acompanhar um processo exige perguntar no chat e receber 40 a 50 linhas |
| CC-1157 | ideia | - | Cockpit como central unica dos processos e agentes de todos os projetos |
| CC-1158 | ideia | - | Procurar solucao pronta parecida antes de construir a central |
| CC-1159 | ideia | - | Central instalavel no PC, na VPS e em qualquer notebook dele |
| CC-1160 | ideia | - | A central le toda sessao de agente que entra e sai, diz qual agente fala e o que trafega |
| CC-1161 | ideia | - | Ver imagem, print e contexto da sessao pelo painel, sem abrir o chat |
| CC-1162 | ideia | - | O cockpit esta complexo demais na tela e precisa ficar simples |
| CC-1164 | ideia | - | Onze dos 53 ganchos aparecem no painel como sem descricao no catalogo |
| CC-1165 | ideia | - | A tela de design nunca foi usada: os quatro projetos com arquivo dizem nenhuma tela desenhada |
| CC-1166 | definida | - | Entrevista curta de quem paga e quanto a dor custa, so em projeto que vai vender |
| CC-1167 | definida | - | Spec em seis partes fixas, com criterio de pronto sim ou nao e fora da versao 1 |
| CC-1168 | definida | - | Spec reversa: a spec de um codigo antigo, marcando confirmado e deduzido |
| CC-1169 | definida | - | Ordem de camadas na construcao: telas com dado falso, depois dados e login, depois pagamento |
| CC-1170 | definida | - | Checagem automatica de teste das duas contas e dos seis caminhos tortos |
| CC-1171 | definida | - | Reorganizar como ele gerencia projetos e agentes: muito projeto, muita IA, informacao se perdendo |
| CC-1172 | ideia | - | Familia Maestro: cockpit vira Maestro Cockpit, orquestrador vira Maestro Orquestrador, Routia vira sistema de rotas, Nisaba vira MEAG |
| CC-1173 | ideia | - | Definir de novo o que e o framework, separado da metodologia agil para agentes |
| CC-1174 | ideia | - | Servidor de casa ligado o tempo todo so informa e atualiza arquivos e regras em todas as maquinas conectadas |
| CC-1175 | ideia | - | Versao leve em linha de comando do Maestro para rodar no servidor, no lugar de um programa tipo Claude Code |
| CC-1176 | ideia | - | Quando uma IA pede trabalho a outra, abre um chat de verdade na ferramenta dela, com o contexto do projeto, so no PC |
| CC-1177 | ideia | - | Maestro Cockpit novo do zero como aplicativo instalado no Android, uma parte por vez, rodando junto do antigo com os mesmos dados |
| CC-1178 | ideia | - | Caderno com leitor NFC: anotar a lapis, tirar foto, e um programa le e processa as anotacoes |
| CC-1179 | ideia | - | App de telefone primeiro, com so o que ele usa, lendo a API do cockpit atual, que continua no PC |
| CC-1180 | ideia | - | Design do app novo com a linguagem dos apps Ahtleta Running e Ahtleta Climbing |
| CC-1181 | ideia | - | Ajudante dedicado a criar a linguagem visual do app em niveis atomicos |
| CC-1182 | ideia | - | Rede segura entre as maquinas com chave de administracao, classes e permissoes |
| CC-1183 | ideia | - | Agente isolado: quem invadir o computador nao consegue, pelo agente, mudar projeto, publicar ou fazer commit |
| CC-1184 | ideia | - | Notebook ligado na tomada como VPS provisoria para testes de cliente, isolado, num dominio e num endereco |
| CC-1185 | ideia | - | Separar na VPS o que esta no ar do que e desenvolvimento e cliente, com isolamento de verdade |
| CC-1186 | definida | - | Cockpit novo: imagens de referencia de Sessoes e Projetos, mesmas funcoes, com cara de app para a rua e nao de painel |
| CC-1187 | definida | - | Cockpit do PC manda backlog e ROADMAP de cada projeto ao cockpit da VPS a cada mudanca, sem git (pedido do coemotorista CM-487) |
| CC-1188 | ideia | - | App do telefone: refazer a aba Sessões inteira do cockpit, com as sessões do PC e da VPS juntas, e responder a sessão por ele |
| CC-1189 | ideia | - | Cockpit no navegador parece página carregando, menos ágil que o app nativo (CC-1121 e CC-1031 medem só o servidor) |
| CC-1190 | definida | - | Cockpit entrega o nome do chat de cada sessao (ex.: pc_coemotorista) no /api/cockpit2, para o app do telefone mostrar |
| CC-1192 | definida | - | O app Maestro funcionar sem o cabo, por endereço seguro com login (hoje só alcança o cockpit pelo cabo, 127.0.0.1:8100) |

## framework

| id | estado | peso | o que é |
|---|---|---|---|
| CC-500 | prova | - | URGENTE: transformar o projeto num FRAMEWORK. voltar pra raiz: como funciona a criacao de um projeto, como o framework age no projeto, como o projeto se auto-registra, como o framework identifica esses registros framework |
| CC-501 | definida | - | tarefa nao e linguagem natural: a IA limita a sintese dos raciocinios a termos pre-definidos, mesmo que a lista seja gigante. ex: 'pedido: construcao de sistema - intencao: ~ criar framework pra gerenciar agentes - definicao de pronto: ...'. o ~ marca o que a IA interpreta framework |
| CC-503 | definida | - | projetos ativos e inativos definidos pela intencao do cliente; robos pra vasculhar os sites dos clientes procurando problemas eventuais framework |
| CC-533 | definida | - | regra global: trava que me barra nao vira conversa (CLAUDE.md global, 11/09) |
| CC-897 | prova · 3 de 5 | - | sprints no Nisaba: marcos do Caminho viram sprints definidos por código com os critérios do ágil |
| CC-913 | prova | - | o arquiteto traça a rota inteira a partir da definição de produto, não só o próximo passo |
| CC-925 | definida | - | protocolo das perguntas para ele: so pergunta de produto (MVP, PO, backlog); guarda que barra pergunta com foto errada ou repetida |
| CC-926 | andando | - | tudo que esta planejado na sprint (skill de projeto) ja esta aprovado: o agente executa sem perguntar |
| CC-927 | andando | - | sprint deixa explicito os artefatos de engenharia a criar (MER e afins) e isso chega ao agente |
| CC-940 | andando | - | regra geral: projeto inicial nao precisa de login e senha; login so entra quando o projeto ja guarda informacao |
| CC-958 | prova · 5 de 5 | - | fila mista: Caminho como prioridade, e ideia nova entra no lugar escolhido (agora, fim do dia, sprint, backlog, fora do MVP) |
| CC-959 | definida | - | retrospectiva do sprint: tokens gastos contra complexidade resolvida, por frente, para achar desperdicio, desfoco ou demora de revisao |
| CC-1085 | prova | - | Framework: marcos de maturidade da ideia além do MVP, que acompanham a ideia mudando |
| CC-1086 | prova | - | Framework: trocar perguntas genéricas do MVP (ex.: o que a pessoa faz hoje sem isso) por pesquisa feita pela IA |
| CC-1148 | definida | - | Caixas de ideias e de processos por projeto, sempre revisadas, atualizadas e realocadas |
| CC-1149 | ideia | - | Metodo de trabalho para quem desenvolve dirigindo e testa na rua, com o calculo do tempo dele investido por entrega |
| CC-1152 | prova | - | Metodo das caixinhas por entrega: cada caixa e uma entrega que ele testa na rua no mesmo dia, nunca uma madrugada inteira sem teste |
| CC-1153 | definida | - | O painel obriga todo projeto a trabalhar por caixa de entrega: sem isso nao da para garantir a visao de MVP |
| CC-1154 | ideia | - | Resposta traz coisa que ele nao pediu no caminho |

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
| CC-1074 | definida | - | Agrupar projetos em conglomerados no painel, com cada jogo um projeto próprio dentro de uma pasta de coleção |
| CC-1077 | definida | - | Organizar projetos e subprojetos por pastas no gerenciador: pasta agrupadora que também pode ser projeto |
| CC-1078 | prova | - | Servidor de tradução do app Tradutor na VPS, só texto, com Haiku e teto de gasto |
| CC-1079 | prova | - | Celular com rotação travada não pode parar no aviso de girar: o jogo abre na versão do lado em que a tela está |
| CC-1080 | definida | - | Backup e restauração de projeto num pacote só: baixar, tirar da VPS e voltar igual, sem IA |
| CC-1098 | definida | - | Cockpit da VPS avisa quando o CrowdSec bloqueia o IP do PC e tem botao para desbloquear |
| CC-1111 | prova | - | Saude da VPS desatualizada (retrato de 20/08) e tempo de trabalho da VPS fora da semana |
| CC-1113 | definida | - | Conferir na tela o que a sessao de 22/11 commitou: linha PC contra VPS, sessoes esquecidas, maquinas sem sinal, travas da VPS |
| CC-1118 | prova | - | npm test verde no Windows: 28 de 121 testes falham (shell como binario falso, EFTYPE, rsync, tar) |
| CC-1120 | prova | - | Programa instalado que liga qualquer sessao ao cockpit: captura o trafego, registra pastas pela bandeja, sincroniza com a VPS |
| CC-1121 | prova | - | Painel do PC fica lento (60 s por resposta) minutos depois de ligar |
| CC-1124 | prova | - | Tarefas e atividades do cockpit entram, andam e saem sozinhas, e o cockpit cobra o Felipe so quando precisa, de forma limpa |
| CC-1127 | definida | - | VPS e PC commitam o que a outra maquina deixou sem commit: item criado na VPS fica fora do git e bate a cada pull |
| CC-1131 | prova | - | Codex dentro do cockpit: ver as sessoes e responder pelo cockpit |
| CC-1132 | definida | - | Companheiro ativo: Haiku que acompanha projetos e backlog, caca erros, manda agentes atras dos complexos, resume e cobra decisoes |
| CC-1194 | andando | - | O envio do PC para a VPS estoura 10 s com a varredura de horas, e cc sincronia diz que não está ligado com tudo ligado |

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
| CC-938 | prova | - | Conta de Casa construido pelo Agy no lugar do opencode, com a sessao fazendo o papel dele e auditando cada pergunta |
| CC-939 | prova | - | print da revisao tem que passar pelo login: hoje sai sempre a tela de entrada porque o robo so abre o endereco |
| CC-978 | travado | - | Cartão da conversa do Coderoom mostra o checklist do próprio agente (o agy hoje não grava o texto das tarefas) |
| CC-979 | prova | - | Robô dá o pedido por falho quando o projeto não tem etapa de build nem página pronta para foto, com o trabalho feito |
| CC-1026 | prova | - | Opencode no Coderoom confere o proprio trabalho: liberar print e navegador, mantendo a trava do projeto |
| CC-1027 | definida | - | Modo terminal no Coderoom: pedido inteiro numa sessao so do opencode, robo confere so no fim |
| CC-1028 | prova | - | Robo do Coderoom fotografa app de servidor sem pasta de build: sobe o app e confere a tela, em vez de desistir |

## padrao

| id | estado | peso | o que é |
|---|---|---|---|
| CC-834 | definida · 10 de 11 | - | o fluxo de projeto vira código: cada tarefa é um objeto que guarda o debate dele e anda sozinho, sem IA onde dá |
| CC-848 | andando · 3 de 6 | - | Nisaba no cockpit inteiro: botão no Coderoom, tela do pedido, regras em toda sessão, conferência por projeto |
| CC-853 | prova | - | visualizações do backlog em dado: kanban melhor e roteiro animado com marcos, meio soft-gamified |
| CC-864 | prova | - | guia completo do Nisaba com analogias, do nascimento de um projeto ao pedido fechado, com um app de finanças pessoais como exemplo |
| CC-1095 | andando | - | Prova automática: o robô tira print das telas dos itens em prova e monta a carta no Revisar um por um para ele aprovar |
| CC-1099 | prova | - | Correção pedida por gancho aparece no chat como resposta a quem ele não vê; simplificar |
| CC-1100 | definida | - | Uma sessão por frente: o cockpit abre a sessão da frente com o briefing, grava o HANDOFF e abre a próxima quando ela fecha |
| CC-1101 | definida | - | Aviso de contexto cheio: passou de 40% da janela, o cockpit avisa que é hora de fechar a frente e abrir a próxima |

## maquinas

| id | estado | peso | o que é |
|---|---|---|---|
| CC-859 | prova | - | Instalar como app no celular a página do Deploy seguro e a do reinício emergencial da VPS, como apps de segurança dele |
| CC-931 | definida | - | segurança: cabeçalhos no nginx do cockpit e dos sites (HSTS, nosniff, frame-ancestors), que hoje não são enviados |
| CC-934 | definida | - | segurança: backup da VPS inteira fora dela e um roteiro de restauração testado de verdade |
| CC-944 | definida | - | leitura segura: Claude consulta o banco do Ahtleta no ar, so leitura e sem dado pessoal, liberado por 24h com o autenticador |

## fundacao

| id | estado | peso | o que é |
|---|---|---|---|
| CC-1088 | prova | - | Gravar no backlog regera o ROADMAP gerado: hoje só o comando lugar regera e o teste geral quebra a cada novo/mover |
| CC-1115 | prova | - | npm test vermelho: pytest da conferência não roda no Windows, rota sem chamada no test-cockpit2, teste do Tinder preso a LF |
| CC-1193 | definida | - | Backlog: comando para mudar a frente de uma tarefa que ja existe |
