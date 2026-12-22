# Fábrica de Sistemas com IA, comparada com o que o cockpit já faz

Livro de Matheus Battisti (Hora de Codar, 179 páginas, distribuição gratuita, em `Desktop\mods\spider-man`). Lido em 18/12/2026. Não copiei os prompts do livro para cá: o texto é dele, e a regra do cockpit é apontar a página.

**Não li:** o "Pronto para seguir" do capítulo 2 (página impressa 56), a página 179 e possivelmente a 136. O resto foi lido.

## O método dele, em uma linha por etapa

| dia | etapa | o que entrega |
|---|---|---|
| 1 | Escolha o que construir | a nota da ideia: dor frequente x comprador claro / esforço (p24), e cinco nomes de gente para mostrar |
| 2 | Crie a spec | um `spec.md` em seis partes fixas, escrito pela IA depois de entrevistar a pessoa, revisado por outra IA (p40, p52) |
| 3 a 5 | Construa em camadas | Vitrine (telas com dado falso), Cofre (banco e login), Caixa (pagamento), uma por dia, conversa nova a cada camada (p58) |
| 6 | Teste e proteja | roteiro manual, seis caminhos tortos, oito portas de segurança, Lighthouse acima de 90 (p93 a 116) |
| 6 | Coloque no ar | VPS, domínio, HTTPS, backup restaurado de verdade, publicar e voltar com um comando (p117 a 136) |
| 7 | Venda o primeiro | preço pela dor do cliente, oferta de uma página, funil por mensagens enviadas (p137 a 156) |

## Onde o cockpit já faz igual ou melhor

| o livro manda | o cockpit |
|---|---|
| "Outra IA revisa a primeira", porque quem construiu não vê as próprias falhas (p52, p110) | `conferente` compara pedido, feito e fala com um segundo modelo. A diferença: o livro depende de a pessoa lembrar, o gancho dispara sozinho |
| Plano antes do código (p67) | Nisaba (sem tarefa EM não se edita código) e as fases do framework |
| Cada camada termina com algo funcionando que você testa antes de seguir (p58) | a caixa de entrega (CC-1152): só ele fecha, depois de testar no aparelho. É o mesmo princípio, com tranca |
| "Só confie no backup que já restaurou" (p130) | `cc capsula ensaio` e `provar`, mais o ensaio no Docker |
| Nunca corrigir direto no servidor, publicar e voltar por comando (p129) | `deploy-seguro`, com código do autenticador, cópia da versão anterior e volta sozinho se falhar. O livro deixa o agente com SSH e aprovação comando a comando; o nosso desenho é mais restrito |
| Pedir a causa antes da correção (p83) | `medir-guard` |
| Segredo fora do código, nunca na conversa (p81) | `segredo-guard` |
| Oito portas de segurança, "versão de bolso do OWASP" (p100) | `catalogoSeguranca.mjs`, recorte do ASVS por tipo de parte, com checagem automática em `varredura-seguranca`. Mais sistemático que as oito portas |
| Monitoramento que avisa antes do cliente (p131) | `vigia` da porta de entrada, aviso depois de 2 falhas |
| Arquivo de instruções do projeto, curto, que cresce a cada erro repetido (p66) | `CLAUDE.md` por projeto, mais as memórias |
| Abrir conversa nova quando a IA repete erro ou esquece regra (p65) | `guia-contexto` e o resumo ao compactar |

## O que o livro tem e o cockpit não tem (conferido por busca no código)

1. **Pergunta "quem paga e quanto a dor custa" no começo do projeto.** A entrevista do framework tem seis perguntas (o que é, o que já existe, onde o dado mora, como a pessoa entra, forma na tela, o que é pronto) e nenhuma é sobre quem paga ou com que frequência a dor aparece. **Atenção:** em 03/11 ele reclamou do contrário (`src/roteiro.mjs:85`: "tem muita pergunta lero lero, fica me perguntando quem é o comprador alvo"). Não dá para copiar a etapa 1 do livro sem isso: só vale como pergunta curta, com "não sei" aceito, e só para projeto que vai vender.
2. **A spec em seis partes fixas, com critério de pronto de sim ou não e a lista "fora da versão 1".** O framework tem `mvp-definido` e critérios marcados, mas sem formato fixo. Não achei `spec.md` em nenhum projeto de `D:\Documentos\projetos` (busca só por esse nome de arquivo).
3. **Spec reversa**: pedir à IA a spec de um código que já existe, marcando CONFIRMADO ou DEDUZIDO (p54). Não achei equivalente. Serve para os projetos antigos sem planta.
4. **A ordem Vitrine, Cofre, Caixa dentro da construção.** As fases do framework são Definição, Planejamento e Execução. Dentro da Execução não há ordem de camadas.
5. **Teste das duas contas e os seis caminhos tortos** (clique duplo, dois clientes no mesmo horário, horário passado, campo estranho, voltar no navegador, login vencido). O catálogo tem a regra "cada pessoa só vê o que é dela" (V4.2.1), mas sem checagem automática: confere-se olhando.
6. **Lighthouse e meta de velocidade no celular.** Zero ocorrências em `src` e `tools`.
7. **LGPD**: política de privacidade, termos e cláusula do contrato. Só aparece em `src/artefatos.mjs` e num documento de hábitos.
8. **A pasta do método** (servidor.md, skills, checklists que um projeto herda do anterior, p163). Não achei `servidor.md`. A cápsula guarda o projeto, mas não a receita de como o servidor foi montado.
9. **A parte comercial** (preço pela dor, oferta, funil, quatro números mensais). Nada no cockpit. Pode estar fora do escopo dele.

## O que NÃO copiar

- O livro é para quem nunca programou: boa parte é explicação ("Traduzindo..."), que o cockpit não precisa.
- Há links e cupom de parceiros (Hostinger e Appmax, p5). O método vale sem eles; a Appmax exige CNPJ.
- O livro manda ler e aprovar cada comando do agente. Aqui a regra é outra (ganchos decidem), e não faz sentido regredir.
- O texto é dele, com distribuição gratuita e proibição de revenda. Para uso próprio e para guiar o cockpit tudo bem; não colar capítulos em documento que saia daqui.
