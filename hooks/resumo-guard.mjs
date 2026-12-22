#!/usr/bin/env node
/**
 * Resposta longa sem o separador não sai.
 *
 * ## Por que este hook existe, e é o pior tipo de motivo
 *
 * Em 16/08 eu implementei o separador que ele pediu, escrevi a regra no arquivo
 * de estilo, e **na resposta seguinte não usei**. Deixei a verificação só
 * MEDINDO — no mesmo dia em que escrevi, com todas as letras, que instrução
 * escrita não me segura e que medir não é segurar.
 *
 * Palavras dele:
 *
 * > "cade o separador de resumo que a gente combinou? eu to ficando maluco
 * > claude, eu te peço uma coisa, voce ignora e depois fala que foi erro humano
 * > pq eu nao pedi o suficiente"
 *
 * ## A regra
 *
 * Passou de três parágrafos, precisa da linha de separação antes do que ele
 * decide ou confere. Ele LÊ o "como cheguei lá" (CC-1023: a palavra antiga era suspeita do aviso "reasoning extraction"); isto não corta nada, só marca onde
 * uma parte acaba e a outra começa.
 *
 * Resposta curta não precisa: separador em cima de duas linhas é ruído.
 *
 * Falha ABERTA, uma volta só.
 */
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

/* CC-167: `import()` no Windows precisa de URL, não de caminho. Com `D:\...`
   ele lança ERR_UNSUPPORTED_ESM_URL_SCHEME, e como quase toda chamada aqui
   está dentro de um `.catch`, o módulo some sem erro visível: foi assim que
   o interruptor de módulos deixou de valer em 31 hooks, sem ninguém notar. */
const urlDeModulo = (...p) => pathToFileURL(resolve(...p)).href

const AQUI = dirname(fileURLToPath(import.meta.url))
const sair = () => process.exit(0)

let dados = null
try { dados = JSON.parse(readFileSync(0, 'utf8')) } catch { sair() }
if (dados?.stop_hook_active) sair()

const cfg = await import(urlDeModulo(AQUI, '../src/config.mjs')).catch(() => null)
if (cfg?.hookEnabled && !cfg.hookEnabled('resumo-guard')) sair()

/* QUALIDADE do fecho (CC-1191, pedido dele em 21/12, vendo um fecho de cinco bolhas
   cheias de "RQ-24", "porta 8790" e "modeloLigar HTTP 200", sem uma linha dizendo o
   que ele fazia: "nao da p entender nada, ta mal escrito e nao me fala o que eu devo
   fazer"). O guarda antigo só cobrava a LINHA do separador; aqui se cobra o que vem
   depois dela. Vale para o bloco depois do separador ou, sem separador, para o último
   bloco de 3 ou mais bolhas com rótulo em negrito (o formato do fecho que ele mostrou). */
{
  const f = dados?.last_assistant_message
  const t = typeof f === 'string' ? f
    : Array.isArray(f?.content) ? f.content.map((b) => b?.text || '').join('\n') : ''
  const SEP = /^-{10,}\s*\/\/ resumo \/\/\s*-{10,}\s*$/m
  let fecho = ''
  const s = t.match(SEP)
  if (s) fecho = t.slice(s.index + s[0].length)
  else {
    const n = t.split('\n').filter((l) => /^\s*[-*•]\s+\*\*[^*]+\*\*/.test(l)).length
    if (n >= 3) fecho = t.slice(t.search(/^\s*[-*•]\s+\*\*/m))
  }
  const linhas = fecho.split('\n').filter((l) => l.trim())
  if (linhas.length >= 2) {
    /* MÉTODO DO RESUMO (CC-1191, 21/12): quatro partes com rótulo, e cada parte explica,
       não só rotula. Ele: o resumo tem de dar contexto para ele "não ler nada e entender um
       pouco" ou "entender um pouco e ler tudo já sabendo do que se trata". */
    const ROTULOS = [
      ['sobre', /sobre\s+o\s+qu[êe]/i, 10],
      ['aconteceu', /o\s+que\s+aconteceu/i, 10],
      ['faz', /(o\s+que\s+)?voc[êe]\s+faz/i, 4],
      ['ler', /onde\s+ler/i, 4],
    ]
    const marca = (re) => new RegExp(`^[\\s>*_•-]*\\**\\s*${re.source}\\s*\\**\\s*:\\**`, 'im')
    const achados = ROTULOS.map(([id, re]) => ({ id, m: fecho.match(marca(re)) }))
    const faltam = achados.filter((a) => !a.m).map((a) => a.id)
    const problemas = []
    const NOMES = { sobre: 'Sobre o quê', aconteceu: 'O que aconteceu', faz: 'Você faz', ler: 'Onde ler' }
    if (faltam.length) {
      problemas.push(`faltam as partes: ${faltam.map((i) => NOMES[i]).join(', ')}. O resumo tem quatro, nesta ordem: Sobre o quê, O que aconteceu, Você faz, Onde ler.`)
    } else {
      const partes = {}
      achados.forEach((a, i) => {
        const ini = a.m.index + a.m[0].length
        const prox = achados.slice(i + 1).map((b) => b.m.index).filter((x) => x > a.m.index)
        partes[a.id] = fecho.slice(ini, prox.length ? Math.min(...prox) : undefined).trim()
      })
      for (const [id, , min] of ROTULOS) {
        const n = (partes[id].match(/\S+/g) || []).length
        if (n < min) problemas.push(`"${NOMES[id]}" tem ${n} palavras e precisa de pelo menos ${min}: explique, não só rotule.`)
      }
      /* Linha em branco entre as partes (pedido dele em 21/12): sem ela o markdown junta tudo num parágrafo só. */
      const colados = achados.slice(1).filter((a) => !/\n[ \t]*\n[\s>*_•-]*$/.test(fecho.slice(0, a.m.index + a.m[0].search(/\S/))))
      if (colados.length) problemas.push('as partes estão coladas. Deixe uma linha em branco entre cada uma: Sobre o quê, O que aconteceu, Você faz, Onde ler.')
      if (!/\d/.test(partes.aconteceu)) problemas.push('"O que aconteceu" não traz número nenhum. Diga quanto, de quantos, ou o que foi medido.')
      const VAZIA = /\b(feito|corrigido|resolvido|fechado|conclu[ií]do|ajustado|pronto|arrumado)\b/gi
      const vazias = (partes.sobre + ' ' + partes.aconteceu).match(VAZIA) || []
      if (vazias.length && !/\d/.test(partes.aconteceu)) problemas.push(`"${vazias[0]}" sozinho não diz o que mudou. Diga qual coisa e o que ela passou a fazer.`)
    }
    /* Nome de arquivo só é aceito em "Onde ler", que existe para apontar para ele. */
    const semOndeLer = fecho.replace(/^.*onde\s+ler\s*\**\s*:.*$/gim, '')
    const jargao = semOndeLer.match(/`[^`]+`|\b[A-Z]{2,}-\d+\b|\b[\w-]+\.(mjs|js|ts|kt|json|md|html|py)\b|\bporta\s+\d{3,5}\b|\bHTTP\s+\d{3}\b|\b[a-z]+[A-Z][A-Za-z]+\b|\bnpm\s+run\b/)
    if (jargao) {
      problemas.push(`o resumo usa nome interno ("${jargao[0].slice(0, 40)}"). Troque pelo que a coisa faz, em português comum. Arquivo só em "Onde ler".`)
    }
    if (linhas.length > 8) {
      problemas.push(`o resumo tem ${linhas.length} linhas, o limite é 8. O detalhe fica no arquivo que "Onde ler" aponta.`)
    }
    if (problemas.length) {
      console.error(
        '[resumo-guard] O resumo não dá contexto:\n- ' + problemas.join('\n- ')
        + '\nReescreva só o resumo, escrevendo para quem não viu a conversa: diga de que assunto se trata, o que mudou de verdade (com número e escala), '
        + 'o passo concreto dele, e onde está o detalhe e o que ele encontra lá. A próxima volta passa.',
      )
      process.exit(2)
    }
  }
}

const E = await import(urlDeModulo(AQUI, '../src/estilo.mjs')).catch(() => null)
if (!E) sair()

const arquivo = dados?.transcript_path || dados?.transcriptPath
if (!arquivo) sair()

/* O turno INTEIRO, não só o último bloco. Uma resposta vira vários pedaços
   quando há ferramenta no meio, e medir um só me barrou duas vezes tendo eu
   usado o separador no pedaço anterior. Falso positivo é o caminho mais curto
   para hook desligado. */
const texto = E.respostaDoTurno(arquivo) || E.ultimaResposta(arquivo)
if (!texto) sair()

/* 01/10, quinto falso positivo: o registro cortado no instante da reclamação
   tinha a resposta inteira, com o separador, mas na hora do gancho o último
   pedaço ainda não estava no disco. O Claude Code entrega a resposta final no
   próprio pedido do gancho (`last_assistant_message`), sem corrida nenhuma:
   se ela já traz o separador, não há o que cobrar. */
const final = dados?.last_assistant_message
const textoFinal = typeof final === 'string' ? final
  : Array.isArray(final?.content) ? final.content.map((b) => b?.text || '').join('\n') : ''
if (textoFinal && !E.medir(textoFinal).semMarcador && /\/\/ resumo \/\//.test(textoFinal)) sair()

/* A mesma medição que a aba de estilo usa: uma conta só, para a tela e o hook
   nunca discordarem sobre a mesma resposta. */
let m = E.medir(texto)

/* ⚠️ Antes de barrar, RELÊ. O transcrito é gravado enquanto o turno termina, e
   o hook chega a ler antes do último pedaço estar no disco: medido em 17/08,
   três falsos positivos seguidos em respostas que TINHAM o separador, e que
   apareciam completas segundos depois.

   Falso positivo é o caminho mais curto para hook desligado, então o custo de
   esperar 400ms só quando eu já ia reclamar é barato demais para discutir. */
if (m.semMarcador) {
  /* Relê ATÉ o texto parar de crescer, não uma vez só.
     A versão de 400ms ainda deu falso positivo em 17/08, numa resposta que
     TINHA o separador: turno longo, com muitas chamadas de ferramenta, grava o
     último pedaço bem depois. Aqui são até 6 voltas de 400ms, e a saída é
     antecipada assim que o marcador aparece ou o tamanho estabiliza, então o
     caso comum continua custando uma volta.

     Duas voltas a mais de espera são baratas; falso positivo é o caminho mais
     curto para trava desligada, e esta já custou três. */
  /* ⚠️ **"Parou de crescer" NÃO quer dizer "acabou".** Medido em 30/08, num
     falso positivo sobre uma resposta que TINHA o separador: o transcrito
     estava com 18 MB, o turno teve dezenas de chamadas de ferramenta, e entre
     duas leituras o arquivo ficou do mesmo tamanho por um instante ANTES do
     último pedaço ser gravado. O guarda desistiu e reclamou de resposta certa.

     A régua nova é o RELÓGIO DO ARQUIVO: enquanto ele foi tocado há pouco, o
     turno ainda está sendo escrito, e tamanho igual entre duas leituras não
     prova nada.

     O teto subiu de 6 para 14 voltas, e ele só é pago quando eu JÁ ia
     reclamar. Falso positivo é o caminho mais curto para trava desligada, e
     esta já custou quatro. */
  const PARADO_MS = 700
  let ultimo = texto.length
  for (let i = 0; i < 14 && m.semMarcador; i += 1) {
    const ate = Date.now() + 400
    while (Date.now() < ate) { /* espera curta, sem depender de timer assíncrono */ }
    const denovo = E.respostaDoTurno(arquivo) || E.ultimaResposta(arquivo)
    if (!denovo) break
    if (denovo.length > ultimo) { m = E.medir(denovo); ultimo = denovo.length; continue }
    /* Tamanho igual: só desiste se o arquivo também parou de ser tocado. */
    let quieto = false
    try { quieto = Date.now() - statSync(arquivo).mtimeMs > PARADO_MS } catch { quieto = true }
    if (quieto) break
  }
}
if (!m.semMarcador) sair()

/* Texto emitido: só formato (CC-1023, regras em hooks/mensagens-guia.md).
   História da regra: pedida em 16/08, implementada e não usada na resposta
   seguinte; a reclamação dele está no cabeçalho deste arquivo. */
console.error(
  `[resumo-guard] Resposta longa (${m.linhasNaTela} linhas na tela, o limite é 12) sem a linha de separação.\n`
  + 'Reenvie com esta linha, sozinha, entre as duas partes:\n'
  + '    ---------------------------------- // resumo // ----------------------------------\n'
  + 'Acima: os fatos e as evidências (o que foi medido e encontrado). Abaixo: o que mudou e o que ele precisa fazer. '
  + 'Cada linha se explica sozinha, número com escala, uma linha por assunto. A próxima volta passa.',
)
process.exit(2)
