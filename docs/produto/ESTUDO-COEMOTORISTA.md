# Por que a sessão do coemotorista caiu de qualidade

Estudo de 16/12/2026, pedido na fala guardada em `docs/falas/2026-12-16-ganchos-e-coemotorista.md`. Foi lida a conversa
inteira, de 05 a 16/12: 520 mensagens do Felipe, 40 resumos automáticos da conversa, mais de 320 perguntas feitas a ele.

**O que não foi medido:** os projetos de 2 a 3 meses atrás. A comparação com eles é relato dele, sem número.

## As cinco causas, da mais pesada para a menos

O que cada uma mostra é medido. A ordem de peso é julgamento.

1. **Regra só na conversa.** O arquivo de instruções do projeto tem só o bloco do painel, nenhuma regra dele. A conversa
   foi resumida 40 vezes em 12 dias, e cada resumo pode perder detalhe. Sete pedidos ou regras tiveram de ser repetidos,
   todos com resumo no meio.
2. **As regras de design nunca foram abertas.** Zero consulta em 12 dias de telas, e o Ahtleta nunca foi usado como
   referência. A linha "Sem XP, nível ou conquista" do MVP nasceu de uma frase dele em outubro ("o dinheiro já é o maior
   motivador"). Em 13 e 14/12 ele pediu gamificação quatro vezes, e a linha continuou valendo no app principal.
3. **A tecnologia não foi escolhida por ele.** O app abre páginas do servidor dentro de uma janela de navegador (WebView).
   Não há React. Em 02/12 isso foi apresentado sem alternativa nem custo. Em 06/12 ele recebeu opções para uma tela só e
   escolheu a nativa. Em 07/12 a decisão de manter o resto como página foi escrita num documento, e não há registro de
   ela ter sido dita a ele.
4. **Anotar virou substituto de fazer.** De 31 pedidos conferidos, 29 estavam anotados e 4 concluídos. O backlog tem 97
   itens concluídos e 162 definidos esperando.
5. **Pergunta demais.** De 41 perguntas lidas uma a uma, 27 eram óbvias, já respondidas ou de processo; 11 eram decisão
   de verdade.

## O que é página e o que é nativo hoje

| Página dentro do app | Nativo |
|---|---|
| Agora, Lançar, Dia, Planejar, Avançado, missões, painel de dados | tela de corrida, placas, mostrador, Android Auto, relógio |

Comportamento de navegador que existe de fato: cada aba carrega uma página nova, o voltar anda no histórico, a página se
recarrega sozinha e não há transição entre telas. O Ahtleta Corrida e o Ahtleta Escalada são feitos em React Native, que
desenha com as peças do próprio Android.

## Ler as corridas no Android, e o GigU

- O app já lê a oferta da Uber pela acessibilidade do Android. A 99 não entrega o texto, então o app fotografa a tela e
  reconhece as letras.
- A dificuldade está depois da oferta: saber se a corrida foi aceita, concluída e quanto pagou. Em 15/12 havia 18
  marcadas contra 13 reais.
- Caso judicial: a Uber processou a StopClub em julho de 2023. Em abril de 2024 o TJ-SP derrubou a suspensão do app, que
  segue funcionando até o julgamento final
  ([Migalhas](https://www.migalhas.com.br/quentes/404804/tj-sp-valida-stopclub-app-que-calcula-ganhos-em-corridas-da-uber)).
  Em janeiro de 2026 o Cade reabriu o caso contra a Uber
  ([Estado de Minas](https://www.em.com.br/economia/2026/01/7343744-cade-desarquiva-caso-e-retoma-analise-de-processo-contra-uber.html)).
  **Não há vitória definitiva**, e não foi achada decisão que trate de ler a oferta na tela.
- A Google Play proíbe usar a acessibilidade para decidir sozinho no lugar da pessoa, permite automação por regra fixa e
  exige aviso destacado e vídeo
  ([política](https://support.google.com/googleplay/android-developer/answer/10964491)).

## O que mudou na leitura dos modelos

- Opus 5 saiu em 24/07/2026 e Opus 5.5 em 22/09/2026: duas trocas em dois meses.
- O esforço padrão caiu de alto para médio no Opus 5.5
  ([guia oficial](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5)).
- O modelo segue a instrução mais ao pé da letra. Quem quer mais que o pedido precisa dizer.
- Instrução dita na conversa pode se perder no resumo, e quem tem dezenas de ganchos provavelmente está transformando
  preferência em trava ([guia do Claude Code](https://code.claude.com/docs/en/best-practices)).
- Reddit e Hacker News não abriram para leitura direta. Relato específico do Opus 5.5 perdendo regra não foi achado.
- **Frequência sugerida:** novidades do Claude Code toda semana, guia dos modelos uma vez por mês.

## O que cada causa já tem de conserto

| Causa | Feito em 16/12, neste PC | Falta |
|---|---|---|
| regra na conversa | depois de cada resumo, as últimas falas dele voltam literais | arquivo de regras do coemotorista |
| design | falou de tela sem as regras abertas, o gancho manda abrir | decidir de novo a gamificação do app |
| tecnologia | nada | comparação lado a lado para ele escolher |
| anotar sem fazer | "já falei isso" põe o pedido na frente da fila | limite de itens em andamento |
| pergunta demais | o gancho de modelo não pergunta mais | perguntas de publicar e de lugar na fila |
