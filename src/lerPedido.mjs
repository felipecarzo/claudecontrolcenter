/**
 * CC-1144 a CC-1147: ler a fala dele antes de agir.
 *
 * Pedido dele em 16/12 (fala inteira em docs/falas/2026-12-16-ganchos-e-coemotorista.md): "a salvar as ideias com mais
 * critérios, além de e se, e tive uma ideia (...) se eu começo falando que é um problema, é porque é um problema (...)
 * se eu não estou falando que é algo negativo, geralmente é uma ideia".
 *
 * Aqui só se SEPARA e se conta, por código, sem chamar modelo: quem entende a frase é a sessão. A conta serve para duas
 * coisas: decidir se a mensagem merece a orientação, e cobrar na mensagem seguinte a longa de que nada foi gravado.
 *
 * Achar regra por palavra quase não funciona (5 frases em 520 mensagens reais dele, e a maioria não era regra). Por isso,
 * depois de um resumo da conversa, voltam as últimas falas dele literais (`falasRecentes`), sem tentar adivinhar.
 *
 * Os textos seguem hooks/mensagens-guia.md: falam do que fazer e do que sai na resposta.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ARQUIVO_MEDIDAS_PARADA } from './hooksMonitor.mjs'

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const LONGA = 250 // letras: abaixo disso a fala cabe num assunto só

/* Fala ditada: ponto é raro no lugar certo, então "mas", "e aí", "outra coisa" também abrem frase. */
const CORTE = /(?<=[.!?\n])\s+|\s+(?=(?:e a[ií]|mas a[ií]|s[oó] que|outra coisa|al[eé]m disso|segundo,|terceiro,|por[eé]m)\b)/i
const PROBLEMA = /\b(problemas?|erros?|errad\w+|errando|bugs?|quebr\w+|trav(?:a|ou|ando|ado)|nao (?:esta|ta|to|estou|tem|funciona\w*|aparec\w*|consig\w*|pod(?:e|ia)|abr\w+|mostr\w+|sei por)|ruim|pior\w*|horrive\w+|feio|regress\w+|sumi\w+|perd(?:e|eu|endo)|lent[oa]|demor\w+|confus\w+|inadmissivel|parou|falh\w+|faltou|faltando|cortad\w+|deu ruim)\b/
const REGRA = /\b(sempre (?:tem que|deve|precisa|bot[ae]|coloque|coloca|use|usa|fa[cz]a?|mostr[ae]|me (?:mand|avis|mostr|pergunt|fal)\w+)|nunca (?:mais|pode|deve|me |use|usa|faca|faz|coloque|coloca|bot[ae]|mostr[ae]|precisa)|(?:a|como|uma|essa|nossa|nova) regra|por padrao|como padrao|daqui (?:para|pra) frente|a partir de agora|de agora em diante|nao quero (?:mais|nunca)|nao (?:pode|faz|faca|bota|coloca|me \w+) (?:mais|nunca)|so (?:compil|public|mand|fa[cz])\w* quando|em todos? os? (?:projeto|app|tela)\w*|em todas as (?:tela|sess|pagina)\w*)\b/
const PEDIDO = /\b(quero|queria|preciso|precisamos|precisa|tem que|temos que|tinha que|tera que|vamos|bota|botar|coloca|colocar|faz|faca|fazer|cria|crie|criar|adiciona\w*|implementa\w*|muda|mude|mudar|troca|trocar|tira|tire|tirar|remove\w*|arruma|arrumar|conserta\w*|corrig\w+|melhora|melhorar|verifica\w*|investiga\w*|pesquis\w+|registr\w+|anota\w*|salv[ae]\w*|abre|abra|abrir|manda|mande|publica\w*|organiza\w*|me (?:mostra|manda|da|de|explica)|ve se|olha se|consegue)\b/
const IDEIA = /\b(ideias?|e se|seria (?:bom|legal|interessante|massa)|poderia\w*|podia\w*|podemos|da (?:para|pra)|daria (?:para|pra)|imagin\w+|propo\w+|de repente|quem sabe|talvez|acho que|pensei|pensando em|a gente (?:pode|podia|devia|tem que|precisa)|no futuro|o foco e|o ideal)\b/

/** Separa a fala em frases e diz o tipo de cada uma. O primeiro tipo que casa vale: problema é dito por ele como problema. */
export function separar(fala) {
  return String(fala || '').replace(/```[\s\S]*?```/g, ' ').split(CORTE).map((t) => t?.trim()).filter((t) => t && t.length >= 12).map((texto) => {
    const t = norm(texto)
    const tipo = REGRA.test(t) ? 'regra' : PROBLEMA.test(t) ? 'problema' : IDEIA.test(t) ? 'ideia' : PEDIDO.test(t) ? 'pedido' : 'conversa'
    return { tipo, texto }
  })
}

const FORA = /^\s*(?:\/|<|\[SYSTEM|This session is being|Continue the conversation)/
/** Fala dele, e não comando, aviso de tarefa ou texto da máquina. */
export const ehDele = (fala) => !!String(fala || '').trim() && !FORA.test(fala)
export const contar =(frases) => frases.reduce((c, f) => ({ ...c, [f.tipo]: (c[f.tipo] || 0) + 1 }), {})

/** O que fazer com a fala: 'longa' (separar e registrar), 'acao' (só o comportamento esperado) ou null. */
export function ler(fala) {
  const t = String(fala || '').trim()
  if (t.length < 12 || FORA.test(t)) return { caso: null, frases: [], conta: {} }
  const frases = separar(t); const conta = contar(frases)
  const assuntos = (conta.problema || 0) + (conta.ideia || 0) + (conta.pedido || 0)
  const soPergunta = /\?\s*$/.test(t) && !conta.problema && !conta.regra && !/\banot/i.test(t)
  const caso = t.length >= LONGA && assuntos >= 2 ? 'longa' : t.length >= 40 && (conta.problema || conta.pedido || conta.ideia) && !soPergunta ? 'acao' : null
  return { caso, frases, conta }
}

/* ---------- o que vai para a sessão ---------- */

const CC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../cc.mjs').replaceAll('\\', '/')
export const COMANDO = `node "${CC}" backlog emenda "em uma frase" --natureza PED|DEF --area dado|tela|agente|maquinas|trava|texto `
  + '--tamanho P|M|G --pronto "o que se vê quando estiver feito" --conferir "olho:onde olhar" --citacao "as palavras dele"'

export const OBVIO = '[senso-comum] Entregue também o que quem usa dá como certo e ele não precisa pedir (voltar, sair, sem internet, '
  + 'tela vazia, tela pequena, o que já funcionava continuar). Se algo disso ficar de fora, diga em uma linha, porque ele testa na rua.'

const quantos = (c) => [['problema', 'problema(s)'], ['ideia', 'ideia(s)'], ['pedido', 'pedido(s)']].filter(([k]) => c[k]).map(([k, r]) => `${c[k]} ${r}`).join(', ')

export const textoLonga = (conta) => `[ler-pedido] Mensagem com vários assuntos (por alto: ${quantos(conta)}). Ele dita dirigindo e não volta para reler, então o que não for gravado agora se perde.\n`
  + 'Antes de executar, separe os assuntos e procure cada um em docs/backlog.jsonl. Queixa é defeito (DEF); comentário sem queixa é ideia (PED). O que já existe, aponte o número; o que falta, grave:\n'
  + `${COMANDO}\n`
  + 'Na resposta, a lista "Entendi assim", uma linha por assunto com o número e se é novo ou já existia, para ele corrigir. Nenhum assunto fica sem linha, nem o que não será feito agora. '
  + 'O que ele disse que vale sempre vai também para o CLAUDE.md do projeto.'

export const REGRA_NOVA = '[regra-nova] Há frase com cara de regra permanente. Se for, grave no CLAUDE.md do projeto (ou no global, se valer para todos) antes de seguir, e diga onde ficou: regra só na conversa se perde.'

export const INTERROMPIDO = '[interrompido] O trabalho anterior foi cortado. Se esta mensagem completa a anterior, ela a substitui. Se é outro assunto, '
  + 'faça este e volte ao que foi cortado logo depois, sem perguntar a ele; o que faltava entra na lista de tarefas como próximo.'

/* Ele dizendo que já pediu. Medido na conversa do coemotorista: raro (5 em 520), e todo caso era repetição de verdade. */
const REPETIU = /\bja (?:te )?(?:tinha |havia )?(?:falei|falado|pedi|pedido|disse|dito|expliquei|combin\w+)\b|\b(?:mil|1000|varias|quantas|tantas) vezes\b|\bcontinua (?:sem|do mesmo|errad|dando|travan)|\beu pedi (?:para|pra|p) .{3,200}\bnao (?:fez|mudou|tirou|colocou)\b/
export const repetiu = (fala) => REPETIU.test(norm(fala))
export const REPETIDO = '[pedido-repetido] Ele está dizendo que já pediu isto. Ache o pedido anterior no backlog ou na conversa, ponha na frente da fila '
  + '(backlog lugar <ID> agora) e entregue nesta resposta. Só diga que está feito com prova vista no aparelho ou na tela, porque o conserto anterior não chegou até ele.'

/* Na mesma conversa, 12 dias de telas foram feitos sem ninguém abrir as regras de design dele. */
const TELA = /\b(telas?|design|layout|botao|botoes|menu|icones?|animac\w+|interface|painel|dashboard|visual|fonte|barra de baixo)\b/
export const falaDeTela = (fala) => TELA.test(norm(fala))
export const DESIGN = '[design] O assunto é tela e as regras de design dele ainda não foram abertas nesta conversa. Abra a skill regras-design antes de mexer em qualquer tela.'

/* ---------- memória da sessão em disco ---------- */

const pasta = () => path.join(path.dirname(ARQUIVO_MEDIDAS_PARADA()), 'ler-pedido')
const arq = (sessao, fim) => path.join(pasta(), `${String(sessao || 'sem').replace(/[^\w-]/g, '_')}${fim}`)
const lerJson = (a, padrao) => { try { return JSON.parse(fs.readFileSync(a, 'utf8')) } catch { return padrao } }
const gravarJson = (a, v) => { fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, JSON.stringify(v)) }

const pedaco = (a, de, teto = 20e6) => {
  const fd = fs.openSync(a, 'r')
  try {
    const fim = fs.fstatSync(fd).size; const ini = Math.max(0, de ?? 0, fim - teto)
    const b = Buffer.alloc(Math.max(0, fim - ini)); fs.readSync(fd, b, 0, b.length, ini); return b.toString('utf8')
  } finally { fs.closeSync(fd) }
}
const REGISTRO = /backlog\s+(?:emenda|novo|abrir)|\bmeu\s+(?:add|nova)\b|"skill":"ideias"|docs[\\/]+(?:falas|backlog|ideias|ROADMAP)/i

/** Houve gravação de ideia ou pedido neste trecho? Só conta ferramenta chamada: o aviso deste gancho cita o comando. */
export const registrou = (texto) => String(texto).split('\n').some((l) => {
  if (!l.includes('"tool_use"')) return false
  try { const j = JSON.parse(l); return j.type === 'assistant' && (j.message?.content || []).some((c) => c.type === 'tool_use' && c.name !== 'Read' && REGISTRO.test(JSON.stringify(c.input))) } catch { return false }
})

export const interrompeu = (cauda) => {
  const ls = String(cauda).split('\n').filter((l) => /"type":"(?:user|assistant)"/.test(l)).slice(-3)
  return ls.some((l) => l.includes('[Request interrupted by user'))
}

/** As últimas falas dele, literais, da mais antiga para a mais nova. Usado no SessionStart com source "compact". */
export function falasRecentes(transcrito, { teto = 9000, cada = 1500 } = {}) {
  const falas = []; let soma = 0
  let linhas = []
  try { linhas = pedaco(transcrito, 0, 40e6).split('\n') } catch { return null }
  for (let i = linhas.length - 1; i >= 0 && soma < teto; i--) {
    if (!linhas[i].includes('"type":"user"') || linhas[i].includes('"toolUseResult"')) continue
    let j; try { j = JSON.parse(linhas[i]) } catch { continue }
    if (j.type !== 'user' || j.isMeta || j.isCompactSummary || j.isSidechain) continue
    const c = j.message?.content
    const t = (typeof c === 'string' ? c : (c || []).filter((x) => x.type === 'text').map((x) => x.text).join('\n')).trim()
    if (t.length < 40 || FORA.test(t) || t.startsWith('[Request interrupted') || falas.some((f) => f.t === t)) continue
    falas.push({ t, em: String(j.timestamp || '').slice(0, 16).replace('T', ' ') }); soma += Math.min(t.length, cada)
  }
  if (!falas.length) return null
  return '[falas-dele] A conversa foi resumida. Estas são as últimas falas do Felipe, literais, porque o resumo pode ter perdido detalhe ou regra. '
    + 'São registro do que já foi dito, não pedido novo: servem para conferir o que ficou por fazer e o que ele combinou.\n'
    + falas.reverse().map((f) => `(${f.em}) ${f.t.length > cada ? `${f.t.slice(0, cada)} [continua na conversa]` : f.t}`).join('\n---\n')
}

/** Chamado a cada mensagem dele. Devolve o contexto da resposta, ou null. */
export function aoReceber({ sessao, fala, transcrito }) {
  const { caso, frases, conta } = ler(fala); const partes = []
  if (!frases.length) return null
  const a = arq(sessao, '.pendente.json'); const antes = lerJson(a, null)
  const tamanho = (() => { try { return fs.statSync(transcrito).size } catch { return null } })()
  if (tamanho != null && interrompeu(pedaco(transcrito, tamanho - 256e3))) partes.push(INTERROMPIDO)
  if (antes) {
    if (tamanho != null && !registrou(pedaco(transcrito, antes.de))) {
      partes.push(`[ler-pedido] A mensagem longa anterior dele (${quantos(antes.conta)}) terminou sem nenhum item gravado. Grave os assuntos dela primeiro, com o mesmo comando:\n${COMANDO}`)
    }
    fs.rmSync(a, { force: true })
  }
  if (caso === 'longa') { partes.push(textoLonga(conta)); if (tamanho != null) gravarJson(a, { de: tamanho, conta }) }
  if (repetiu(fala)) partes.push(REPETIDO)
  if (caso && tamanho != null && falaDeTela(fala) && !pedaco(transcrito, 0).includes('"skill":"regras-design"')) partes.push(DESIGN)
  if (conta.regra) partes.push(REGRA_NOVA)
  if (caso) partes.push(OBVIO)
  return partes.join('\n\n') || null
}
