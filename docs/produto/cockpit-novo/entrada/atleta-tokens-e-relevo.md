# Briefing: tela de referência do Coé Motorista com a cara do Ahtleta

Leia antes o projeto: `docs/produto/ux/v2/atleta/PROJETO.md`. Este arquivo tem os valores exatos para desenhar.

Você vai entregar **uma página HTML só**, aberta no navegador, largura de celular (390 px), **sem botão
funcionando**. É uma tela de referência de design, não um app. Tudo dentro do próprio arquivo: CSS e SVG inline,
sem buscar nada na internet, sem biblioteca externa. Tem que abrir com clique duplo, offline.

Regras de escrita que valem em tudo que você escrever: **português do Brasil, nunca travessão** (nem `—` nem `–`),
sem exclamação em título ou botão, sem emoji.

---

## 1. O produto, em uma frase

O Coé Motorista é o app dele, que é motorista de Uber e 99 no Rio de Janeiro e programador. O app lê a oferta na
tela da Uber e da 99, calcula quanto sobra de verdade depois do custo do carro, e mostra uma plaquinha colorida por
cima do aplicativo da plataforma, em menos de um segundo, enquanto ele dirige.

## 2. A referência: Ahtleta Running e Ahtleta Climbing

São dois apps dele, de corrida e de escalada. A linguagem visual deles é o que a gente quer aqui. Valores lidos do
código dos dois.

### 2.1 Cores, tema claro e escuro

| token | claro | escuro | uso |
|---|---|---|---|
| `--fundo` | `#F4F6F9` | `#0D1117` | fundo da tela, e também do cartão comum |
| `--superficie` | `#FFFFFF` | `#161B24` | barra de abas, campo, cartão quando há cenário atrás |
| `--superficie-forte` | `#EEF2F8` | `#1E2531` | quadrinho de número, trilha de barra, atalho |
| `--texto` | `#14161A` | `#F4F5F7` | texto principal |
| `--texto-secundario` | `#4B5260` | `#B4BCC8` | legenda, aba inativa |
| `--borda` | `#E1E6EE` | `#262E3B` | linha, contorno |
| `--primaria` | `#1C2D5C` | `#8FA8EC` | botão principal, aba ativa, título de seção |
| `--primaria-clara` | `#E6EAF4` | `#1A2440` | fundo do ícone circular |
| `--sobre-primaria` | `#FFFFFF` | `#0D1117` | texto sobre a cor primária |
| `--destaque` | `#E8622A` | `#F07A45` | laranja: barra de progresso, hoje, barra selecionada |
| `--sucesso` | `#0A7040` | `#4BD897` | feito |
| `--sucesso-fundo` | `#E3F4EA` | `#12301F` | |
| `--atencao` | `#7A4E00` | `#FFC857` | aviso |
| `--atencao-fundo` | `#FFF1CC` | `#3A2C09` | |
| `--risco` | `#A61B12` | `#FF8C82` | erro, perigo |
| `--risco-fundo` | `#FDE5E2` | `#3D1512` | |

Véu sobre foto: `rgba(8,14,30,0.42)` no herói, `rgba(8,14,30,0.30)` nos outros.

### 2.2 Letra

Fonte do sistema, sem fonte baixada. Seis estilos:

| nome | tamanho | entrelinha | peso | uso |
|---|---|---|---|---|
| título | 30 px | 36 px | 700 | título da tela |
| seção | 22 px | 28 px | 700 | título de cartão, valor de quadrinho |
| corpo | 18 px | 26 px | 500 | texto |
| forte | 18 px | 26 px | 700 | rótulo, botão (19 px) |
| legenda | 15 px | 21 px | 500 | texto secundário, na cor `--texto-secundario` |
| número | 44 px | 50 px | 800 | número grande |

Número grande usa `font-variant-numeric: tabular-nums`.

### 2.3 Espaço, raio, tamanho

- Espaços: 8, 16, 24, 32 px. Raio padrão: 16 px; cartão 20 px; quadrinho 12 px; pílula 999 px.
- Altura de botão e de opção: **60 px**. Nada de alvo de toque menor que 48 px.
- Largura máxima do conteúdo: 640 px, centralizado. Padding da tela: 16 px nas laterais, 24 em cima, 32 embaixo.
- Gap entre blocos: 16 px. Gap dentro do cartão: 8 px.

### 2.4 O relevo (é o traço mais reconhecível)

O cartão tem **a mesma cor do fundo** e só é levantado por duas sombras. Nada de cartão branco sobre fundo cinza:

```css
.cartao { border-radius:20px; padding:16px; background:var(--fundo);
  box-shadow: -6px -6px 14px rgba(255,255,255,.95), 6px 6px 16px rgba(27,36,64,.14); }
.escuro .cartao { box-shadow: -5px -5px 12px rgba(255,255,255,.04), 6px 6px 16px rgba(0,0,0,.55); }
.com-cenario .cartao { background:var(--superficie); box-shadow: 0 8px 24px rgba(8,14,30,.22); }
```

### 2.5 A barra de abas

Altura 74 px mais a área segura de baixo. Fundo `--superficie`, borda de cima em `--borda`. Ícone de 28 px e
rótulo de 10 a 13 px, peso 700. Aba ativa em `--primaria`, inativa em `--texto-secundario`.

### 2.6 O cenário de céu que muda com o mundo

No topo de toda tela há um bloco de **420 px** de céu, que rola junto. O título da tela flutua sobre ele em branco
com `text-shadow: 0 0 6px rgba(0,0,0,.35)`, e o primeiro cartão **sobe 44 px por cima** do cenário. No fim, um
gradiente dissolve o cenário na cor de fundo.

Sete cenários, escolhidos por hora, nascer e pôr do sol e código de clima. Paleta de céu (topo para a base) e três
tons de monte:

| cenário | céu | montes |
|---|---|---|
| dia | `#3E86D6` → `#A9D5F7` | `#7FA0C4` `#557BA6` `#36577F` |
| pôr do sol | `#2B3A67` → `#F4A259` | `#7A5A7E` `#523F5E` `#2F2540` |
| nublado | `#6F8097` → `#BCC7D4` | `#8795A8` `#65748A` `#48556A` |
| chuva | `#27313F` → `#56657A` | `#465265` `#343E4E` `#232B37` |
| frio | `#6E9CC6` → `#DDEBF6` | `#B5CADF` `#8FAACA` `#6A89AE` |
| noite | `#070D24` → `#1D2B5C` | `#1D2750` `#141C3C` `#0C1229` |
| noite nublada | `#10151F` → `#3A4456` | `#3A4456` `#2A3240` `#1A202B` |

Sobre o céu: estrelas piscando à noite, nuvens andando devagar (70 a 170 segundos para atravessar), chuva caindo
(gotas de 1,5 por 16 px em `rgba(200,215,235,.55)`, 900 ms), neve.

**No Coé isso vira o carro dele no lugar da montanha.** O carro é um Toyota Etios prata, visto de trás ou de três
quartos, parado na estrada, com o céu atrás. Mesma lógica de sete cenários. Faça o carro em SVG, vetor simples, sem
foto. Se o clima for de chuva, o asfalto reflete e a chuva cai; de noite, a lanterna traseira acesa.

### 2.7 Movimento

- Todo toque: `scale(.97)` com mola.
- Entrada dos blocos em cascata: fade de baixo para cima, 320 ms, com 45 ms de atraso por bloco, no máximo 8.
- Barra de progresso cresce em 700 ms.
- Respeite `prefers-reduced-motion`: sem nuvem, sem chuva, sem estrela piscando.

---

## 3. O que a tela de referência precisa mostrar, nesta ordem

Use estes números, que são de um dia real dele:

- Meta do dia: **R$ 186,67**, quarta-feira.
- Já sobrou hoje: **R$ 29,65**, que é 15% da meta.
- Bruto de hoje: **R$ 70,95** em 3 corridas.
- Turno aberto desde as **15:00**, 1 h 01 rodadas.
- Custo do carro: **R$ 0,83 por km**, sendo R$ 0,66 de combustível medido.
- Clima: 34 graus, sol, chance de chuva à noite.

### Bloco 1: o cenário e a saudação
Céu de 420 px com o Etios, "Olá, Felipe" e "Quarta-feira, 16 de dezembro" em branco por cima.

### Bloco 2: o cartão do turno, subindo 44 px sobre o cenário
Ícone circular de 76 px. Título "Turno aberto desde as 15:00". Abaixo, o número grande: **R$ 29,65**, com o rótulo
"sobrou hoje". Barra de progresso laranja em 15%, e "faltam R$ 156 para a meta de R$ 186,67". Um botão principal
só: "Ver o dia".

### Bloco 3: a Placa da oferta
É a peça mais importante do produto: a plaquinha que aparece **por cima** do aplicativo da Uber e da 99, com a
oferta na tela, e que ele lê de relance dirigindo. Mostre as três versões, uma do lado da outra ou empilhadas:

- **Verde, "BOA":** R$ 32,40 por 9,2 km, sobra R$ 24,77, R$ 2,69 por km, R$ 48 por hora.
- **Amarela, "MÉDIA":** R$ 14,90 por 6,1 km, sobra R$ 9,84, R$ 1,61 por km, R$ 23 por hora.
- **Vermelha, "RUIM":** R$ 9,70 por 8,4 km, sobra R$ 2,73, R$ 0,32 por km, R$ 9 por hora.

Cada uma mostra: o valor grande, a palavra do veredito, as três métricas com rótulo, o bairro de busca e o de
destino. **Cor nunca fala sozinha:** verde, amarelo e vermelho sempre com a palavra e o ícone junto.

### Bloco 4: "A conta por trás"
Um cartão de sanfona, fechado, com o título "Por que esta oferta ficou amarela". Dentro, em lista com ícone:
"R$ 14,90 da plataforma", "menos R$ 5,06 de custo em 6,1 km", "sobra R$ 9,84", "R$ 1,61 por km, abaixo do seu verde
de R$ 1,80". E um selo de confiança, igual ao do Ahtleta, dizendo de onde o número vem: **Medido no seu carro**,
**Conta, não estudo**, **Costume de motorista** ou **Sem dado ainda**.

### Bloco 5: dois quadrinhos de número lado a lado
"R$ 0,83 por km rodado" e "111 km hoje", no estilo quadrinho: valor em 22 px na cor primária, rótulo em legenda
embaixo.

### Bloco 6: a Evolução
Um gráfico de barras dos últimos 7 dias, desenhado à mão em HTML ou SVG, com os valores: 234, 198, 312, 276, 180,
0, 71. Barras em `--primaria`, a de hoje em `--destaque`. Embaixo: "Toque numa barra para ver o dia." Abaixo do
gráfico, uma lista de 3 dias com anatomia fixa: cada linha com a data, o que sobrou e as horas, sempre na mesma
posição.

### Bloco 7: a barra de abas de baixo, com 5 abas
**Hoje** (`today`), **Rodar** (`drive_eta`), **Plano** (`map`), **Evolução** (`bar_chart`), **Carro** (`garage`).
Hoje ativa. Desenhe os ícones em SVG simples, sem fonte de ícone.

### Bloco 8: uma nota no fim
Até 10 linhas, em texto simples, explicando as escolhas que você fez e o que mudou em relação ao Ahtleta por causa
do carro.

---

## 4. O que não pode faltar, e o que não pode aparecer

**Precisa:**
- Letra do corpo nunca abaixo de 16 px, alvo de toque nunca abaixo de 48 px.
- Contraste do texto principal de 7:1, do secundário de 4,5:1.
- Tema escuro junto, num botão no topo da página, porque ele roda de noite.
- Toda informação com folga até a borda, nada colado nem cortado.
- Uma ação principal por bloco, não três botões do mesmo peso.

**Não pode:**
- Travessão em lugar nenhum.
- Cor sozinha dizendo o estado, sem palavra nem ícone.
- Texto corrido com mais de 3 linhas fora de sanfona.
- Botão largo e fino: nada com proporção acima de 6 para 1.
- Área de risco tratada como enfeite. O risco aparece em texto e selo, nunca como decoração do cenário.

---

## 5. Onde salvar

Salve com o seu nome no arquivo, dentro de `docs/produto/ux/v2/atleta/`:

- `proposta-codex.html` e `proposta-codex.md` se você é o Codex.
- `proposta-antigravity.html` e `proposta-antigravity.md` se você é o Antigravity.

Não mexa em nenhum outro arquivo do projeto. Não rode git, não commite, não publique nada.
