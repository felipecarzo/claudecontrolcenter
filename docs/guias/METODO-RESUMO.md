# Método do resumo

Pedido dele em 21/12/2026, ao ver um resumo de cinco bolhas cheias de nome interno e sem nenhuma linha dizendo o que fazer:
*"precisamos criar o método do resumo melhor"*. E sobre a palavra "fecho": *"ela não entrega o que fechar significa de
fato. Fechar o que? Pode ser uma porta, uma conexão, um programa, um acordo"*.

## Para que serve

O resumo dá contexto. Ele lê só o resumo e entende um pouco de tudo, ou entende um pouco e sobe para ler o resto já
sabendo do que se trata. Em nenhum dos dois casos precisa subir a conversa para descobrir o assunto.

## As quatro partes, nesta ordem

Vão depois da linha `// resumo //`, cada uma com o rótulo exato.

1. **Sobre o quê.** O assunto, em palavras dele, para quem não viu a conversa. Mínimo de 10 palavras.
2. **O que aconteceu.** O que mudou de verdade, com número e escala ("6 de 6 telas", "de 930 para 490 pixels"). Mínimo
   de 10 palavras e pelo menos um número.
3. **Você faz.** O passo concreto dele, ou "nada agora" com o motivo. Mínimo de 4 palavras.
4. **Onde ler.** Qual arquivo ou tela tem o detalhe e o que ele encontra lá. É o único lugar onde nome de arquivo é aceito.

Uma linha em branco entre as partes (sem ela o texto vira um parágrafo só). O resumo é sempre o ÚLTIMO texto da
resposta: se um aviso da conferência exigir correção, ela vai em até 3 linhas ACIMA e o resumo é repetido por inteiro
logo depois. Isso não cria laço, porque na volta extra só a conferência pode barrar, uma vez por resposta.

Limite: 8 linhas. O resto vai para o arquivo que "Onde ler" aponta.

## O que torna a explicação boa (o gancho não mede isso, quem escreve precisa)

- **Escreva para quem chegou agora.** Cada coisa nova recebe, na primeira vez, uma frase dizendo o que ela é.
- **Palavra vazia não entra.** "Feito", "corrigido", "resolvido", "fechado", "pronto" sem dizer qual coisa e o que ela
  passou a fazer. Troque pelo efeito: "o app agora mostra o nome do chat".
- **Diga por que importa**, em uma oração: o que muda para ele se isso estiver certo ou errado.
- **Diga o que não foi conferido.** Parte de "O que aconteceu", com número ("testei 3 de 5 telas").
- **Nada de nome interno** fora de "Onde ler": número de tarefa, porta, comando, nome de função, código entre crases.

## Como é cobrado

`hooks/resumo-guard.mjs` (tarefa CC-1191). Barra uma vez por resposta, a volta seguinte passa. Cobra: as quatro partes,
o mínimo de palavras, número em "O que aconteceu", nome interno fora de "Onde ler" e o limite de 8 linhas.

O que o gancho NÃO consegue medir: se a explicação está boa de verdade. Por isso a lista acima existe, e a avaliação
final é dele.
