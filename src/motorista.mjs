/**
 * CC-1137, modo motorista: ele está dirigindo, e a última coisa na tela é sempre um resumo curto.
 *
 * Pedido dele em 03/12: "todas as minhas mensagens, perguntas e respostas tem que terminar com um resumo, né? E aí não
 * pode ter outra mensagem abaixo".
 *
 * Liga e desliga pela fala dele ("modo motorista", "sair do modo motorista"), e vale só na sessão em que ele falou.
 * `hooks/anonimo-prompt.mjs` lê a fala e lembra a regra a cada mensagem; `hooks/parada.mjs` devolve a resposta sem resumo.
 *
 * O resumo é escrito pela própria sessão. Um Haiku separado só teria o texto depois de a resposta já estar na tela, e o
 * resumo dele viria como outra mensagem embaixo, que é o que ele pediu para não existir.
 */
import fs from 'node:fs'
import path from 'node:path'
import { ARQUIVO_MEDIDAS_PARADA } from './hooksMonitor.mjs'

const TETO = 300
const marca = (sessao) => path.join(path.dirname(ARQUIVO_MEDIDAS_PARADA()), 'motorista', String(sessao || 'sem').replace(/[^\w-]/g, '_'))

/** O que a fala dele pede: 'ligar', 'desligar' ou null. Só o começo da frase conta: citar o modo num texto longo não liga. */
export function pedido(fala) {
  const t = String(fala || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
  const m = /^(.{0,40}?)\bmodo[\s-]+motorista\b(.{0,25})/s.exec(t)
  if (!m) return null
  const [, antes, depois] = m
  if (/\b(sai|sair|saia|desliga\w*|desativa\w*|encerra\w*|tira|tirar|fim|acabou|para|parar)\b/.test(antes)
    || /^\W*(off|sair|desliga\w*|desativa\w*|encerra\w*|fim)\b/.test(depois)) return 'desligar'
  if (/^\W*((ok|oi|camarada|claude|agora|liga|ligar|ligue|ativa|ativar|ative|entra|entrar|entre|bota|coloca|usa|usar|em|no|o|a)\W+)*$/.test(antes)) return 'ligar'
  return null
}

export const ativo = (sessao) => fs.existsSync(marca(sessao))

export function mudar(sessao, acao) {
  const arq = marca(sessao)
  if (acao === 'ligar') { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, new Date().toISOString()) }
  if (acao === 'desligar') fs.rmSync(arq, { force: true })
}

/** O último parágrafo começa com "Resumo:" e cabe numa olhada. */
export function terminaEmResumo(texto) {
  const ultimo = String(texto || '').trim().split(/\n\s*\n/).pop() || ''
  return /^[\W_]*resumo[\W_]*:/i.test(ultimo) && ultimo.length <= TETO && ultimo.split('\n').length <= 3
}

export const REGRA = 'MODO MOTORISTA LIGADO: ele está dirigindo. Toda mensagem sua, inclusive aviso de tarefa que terminou, '
  + 'acaba num parágrafo que começa com "Resumo:", com até 2 frases e 300 letras, sem link, caminho, código, tabela ou lista. '
  + 'Nada vem depois dele. Antes do resumo, no máximo 3 linhas. Se precisar de resposta dele, a última frase é uma pergunta '
  + 'de sim ou não, sem caixa de escolha. Não peça nada que exija mão ou olho na tela: adie e siga com o que dá. '
  + 'Esta regra vence as de formato (linha de separação, caixa de escolha, explicação de comando no texto final).'

export const FALTOU = 'Faltou o resumo no fim. Escreva agora só ele, sem repetir o resto: um parágrafo que começa com "Resumo:", '
  + 'até 2 frases e 300 letras, com o que mudou e a pergunta, se houver.'

/** Chamado a cada mensagem dele: muda o estado se ele pediu, e devolve o contexto da resposta, ou null. */
export function aoReceber(sessao, fala) {
  const p = pedido(fala)
  if (p) mudar(sessao, p)
  if (p === 'desligar') return 'MODO MOTORISTA DESLIGADO por ele: volte ao formato normal e confirme em uma frase.'
  return ativo(sessao) ? REGRA : null
}
