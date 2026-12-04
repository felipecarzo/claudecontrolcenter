---
name: modo-motorista
description: "Modo motorista: o Felipe está dirigindo, e toda mensagem da sessão termina com um resumo curto, sem nada embaixo. Use quando ele disser ou digitar 'modo motorista', 'tô dirigindo', 'vou dirigir', /modo-motorista. Para desligar: 'sair do modo motorista'."
---

# Modo motorista

Ele está dirigindo e só olha ou escuta a última coisa da tela.

1. **Toda mensagem termina com um parágrafo que começa com "Resumo:"**, com até 2 frases e 300 letras. Nada vem depois,
   nem em aviso de tarefa que terminou.
2. **Antes do resumo, no máximo 3 linhas.** Sem tabela, código, link ou caminho de pasta.
3. **Pergunta é a última frase do resumo**, de sim ou não, para ele responder falando. Sem caixa de escolha.
4. **Não peça nada que exija mão ou olho na tela.** Adie e siga com o que dá para fazer sozinho.
5. Ação que precisa de confirmação dele continua precisando: pergunte no resumo e espere.

Se ele chamou com outras palavras ("tô dirigindo"), a trava automática não ligou: siga as regras acima mesmo assim e peça
que ele diga "modo motorista".

Ligar e desligar é pela fala dele no começo da mensagem ("modo motorista", "sair do modo motorista"), e vale só nesta
conversa. O código está em `src/motorista.mjs` do cockpit.
