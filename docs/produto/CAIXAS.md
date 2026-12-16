# Caixa de entrega: como os projetos passam a trabalhar

Desenho, não código. Está escrito para ele ler e corrigir antes de virar tela. Pedido dele em 16/12/2026, na fala
guardada em `docs/falas/2026-12-16-ganchos-e-coemotorista.md`.

## O problema que isso resolve

Palavras dele: *"muitas vezes não dá para ter uma visão de MVP garantida se eu não tenho patrocinador, se eu não tenho
gerente de projeto experiente"*.

Num projeto com dono, alguém decide o que entra no MVP e segura a mão quando o escopo cresce. Aqui não há esse alguém.
O que sobra é uma lista que cresce: o coemotorista chegou a 438 itens, com 188 abertos e 124 deles marcados como
"agora", o que é o mesmo que nenhum.

E a segunda metade, que nenhuma metodologia pronta cobre: *"é um software que exige testes em tempo real, então eu
tenho que fazer e testar. Não adianta fazer um monte de coisa na madrugada inteira e testar no dia seguinte"*. Ele
testa dirigindo. Uma noite inteira de trabalho entregue de uma vez vira um dia inteiro de teste, e se a primeira função
está quebrada, o resto nem foi exercitado.

## O que é uma caixa

**Uma entrega que ele consegue testar numa saída de carro.** Não é tarefa, não é sprint, não é item de backlog.

| | caixa | item de backlog |
|---|---|---|
| o que é | uma entrega testável por ele | uma coisa anotada |
| quantas ao mesmo tempo | uma por projeto | centenas |
| quem fecha | ele, testando | a sessão, dizendo que fez |
| tamanho | cabe num turno dele | qualquer um |

Uma caixa tem: o que muda para quem usa, os itens do backlog que entram nela, o que ele vai ver quando testar, e o
estado (montando, na mão dele, fechada).

## As regras

1. **Uma caixa aberta por projeto.** Abrir a segunda exige fechar ou devolver a primeira.
2. **Só ele fecha.** Teste automático que passa não fecha caixa. Já houve 545 testes verdes com a tela quebrada.
3. **Se não cabe num turno dele, está grande.** Quebra em duas.
4. **O que entra na caixa sai da lista de "agora".** A lista de agora passa a ser a caixa, não 124 itens.
5. **Caixa devolvida diz o que ele viu.** A frase dele vira a primeira linha da próxima.

## Por onde ele chega nisso

Regra do projeto: peça construída e inalcançável é o defeito mais caro daqui. Então:

- **No painel**, cada projeto mostra a caixa aberta, em que pé está e há quanto tempo está na mão dele.
- **No celular**, a caixa na mão dele é a primeira coisa da tela, porque é onde ele está quando testa.
- **Na sessão**, um gancho recusa mexer em código quando o projeto não tem caixa aberta. É o que transforma o método em
  trava, em vez de texto que se esquece.

## O que ainda não está decidido

1. A caixa é um item do backlog com estado próprio, ou uma coisa nova com itens dentro?
2. O gancho recusa de verdade, ou só avisa no começo?
3. Vale para todos os projetos ou só para os que ele usa de verdade (coemotorista, fibraessencia, ibrics)?
4. O que acontece com os 114 itens parados há mais de 30 dias: entram em caixa ou saem da lista?

## Onde está anotado

CC-1148 (as caixas de ideia e de processo), CC-1152 (a caixa por entrega, com teste no mesmo dia) e CC-1153 (o painel
obrigando o método). Nenhum está na fila: esperam ele decidir os quatro pontos acima.
