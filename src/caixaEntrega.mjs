/**
 * A caixa de entrega: uma entrega por projeto, que ele testa antes de fechar.
 *
 * Pedido dele em 16/12/2026: *"é por entrega (...) só que é um software que
 * exige testes em tempo real, então eu tenho que fazer e testar. Não adianta
 * fazer um monte de coisa na madrugada inteira e testar no dia seguinte"*.
 *
 * O problema que isso resolve está em `docs/produto/CAIXAS.md`: sem patrocinador
 * e sem gerente de projeto, a lista cresce e nada fecha. O coemotorista chegou a
 * 438 itens com 124 marcados "agora", que é o mesmo que nenhum.
 *
 * Onde o dado mora: `docs/caixa.json` DENTRO de cada projeto, do lado do
 * `backlog.jsonl`, e não no config do painel. O motivo é a sessão daquele
 * projeto precisar ler a própria caixa sem o painel no ar, e o painel ler a de
 * todos varrendo as pastas, que é como ele já lê roadmap e backlog.
 *
 * Três estados, e só três:
 *   montando     a sessão está construindo a entrega
 *   com-ele      está no aparelho dele, esperando o teste na rua
 *   (fechada)    sai de `aberta` e vira linha do histórico
 *
 * Quem fecha é ele, nunca o teste automático: já houve 545 testes verdes com a
 * tela quebrada no navegador.
 */

import fs from 'node:fs'
import path from 'node:path'
import { acharProjeto } from './ticket.mjs'
import { findProjects } from './install.mjs'

export const ESTADOS = ['montando', 'com-ele']

/** O arquivo da caixa dentro do projeto. */
export function arquivoCaixa(dir) {
  return path.join(dir, 'docs', 'caixa.json')
}

/** O que está gravado, já com os campos que faltam. Projeto sem caixa nenhuma
 *  devolve a forma vazia, não `null`: quem lê nunca precisa testar existência. */
export function ler(dir) {
  try {
    const bruto = JSON.parse(fs.readFileSync(arquivoCaixa(dir), 'utf8'))
    return { aberta: bruto.aberta || null, fechadas: Array.isArray(bruto.fechadas) ? bruto.fechadas : [] }
  } catch {
    return { aberta: null, fechadas: [] }
  }
}

/** Escrita atômica: tmp + rename, como o backlog. O arquivo nunca fica pela
 *  metade, nem quando a sessão morre no meio. */
function gravar(dir, dado) {
  const arq = arquivoCaixa(dir)
  fs.mkdirSync(path.dirname(arq), { recursive: true })
  const tmp = `${arq}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(dado, null, 2) + '\n', 'utf8')
  fs.renameSync(tmp, arq)
  return dado
}

const agora = () => new Date().toISOString()

/**
 * Abre a caixa. Recusa a segunda, que é a regra inteira: uma caixa aberta por
 * projeto. Sem isso o método vira outra lista de tarefas.
 *
 * `prova` é o que ele vai ver quando testar. É obrigatório porque caixa sem
 * prova não tem como ele fechar: ele não lê código, ele dirige e olha a tela.
 */
export function abrir(dir, { titulo, prova, itens = [] } = {}) {
  if (!titulo || !String(titulo).trim()) return { ok: false, erro: 'falta o título da entrega' }
  if (!prova || !String(prova).trim()) return { ok: false, erro: 'falta a prova: o que ele vê quando testar' }
  const atual = ler(dir)
  if (atual.aberta) return { ok: false, erro: `já existe caixa aberta: "${atual.aberta.titulo}"`, caixa: atual.aberta }
  const caixa = {
    titulo: String(titulo).trim(),
    prova: String(prova).trim(),
    itens: itens.filter(Boolean),
    estado: 'montando',
    abertaEm: agora(),
    entregueEm: null,
    voltas: [],
  }
  gravar(dir, { ...atual, aberta: caixa })
  return { ok: true, caixa }
}

/** Passa para a mão dele: a entrega está no aparelho, esperando a saída de
 *  carro. É o único estado em que a sessão não deve mexer no mesmo código. */
export function entregar(dir) {
  const atual = ler(dir)
  if (!atual.aberta) return { ok: false, erro: 'não há caixa aberta' }
  if (atual.aberta.estado === 'com-ele') return { ok: false, erro: 'a caixa já está com ele' }
  const caixa = { ...atual.aberta, estado: 'com-ele', entregueEm: agora() }
  gravar(dir, { ...atual, aberta: caixa })
  return { ok: true, caixa }
}

/**
 * Ele testou e aprovou. Só daqui sai caixa fechada, e `quemViu` existe para o
 * fechamento carregar que foi ELE: fechar por conta própria é o defeito que o
 * método existe para impedir.
 */
export function fechar(dir, { quemViu = 'ele', nota = '' } = {}) {
  const atual = ler(dir)
  if (!atual.aberta) return { ok: false, erro: 'não há caixa aberta' }
  if (atual.aberta.estado !== 'com-ele') {
    return { ok: false, erro: 'a caixa não foi entregue ainda: ele precisa ter testado no aparelho' }
  }
  const fechada = { ...atual.aberta, estado: 'fechada', fechadaEm: agora(), quemViu, nota }
  gravar(dir, { aberta: null, fechadas: [...atual.fechadas, fechada] })
  return { ok: true, caixa: fechada }
}

/** Ele testou e não serviu. A frase dele vira a primeira linha da próxima
 *  rodada, por isso fica guardada em vez de só voltar o estado. */
export function devolver(dir, { fala = '' } = {}) {
  const atual = ler(dir)
  if (!atual.aberta) return { ok: false, erro: 'não há caixa aberta' }
  const caixa = {
    ...atual.aberta,
    estado: 'montando',
    entregueEm: null,
    voltas: [...(atual.aberta.voltas || []), { em: agora(), fala: String(fala || '').trim() }],
  }
  gravar(dir, { ...atual, aberta: caixa })
  return { ok: true, caixa }
}

/** A caixa de um projeto pelo nome da pasta, para a tela e para o gancho. */
export function caixaDe(nome, base) {
  const dir = acharProjeto(nome, base)
  if (!dir) return null
  return { projeto: nome, dir, ...ler(dir) }
}

/**
 * Todas as caixas conhecidas, para o painel. Só entra projeto que JÁ TEM o
 * arquivo: varrer 23 pastas e devolver 23 caixas vazias encheria a tela de
 * nada, e o método vale primeiro nos projetos que ele usa de verdade.
 */
export function todas(base) {
  const out = []
  for (const dir of findProjects(base)) {
    if (!fs.existsSync(arquivoCaixa(dir))) continue
    const dado = ler(dir)
    out.push({ projeto: path.basename(dir), dir, ...dado })
  }
  return out
}

/** Há quantas horas a caixa está parada no estado em que está. É o número que
 *  denuncia caixa esquecida na mão dele, que é como o método morre. */
export function horasParada(caixa, hoje = Date.now()) {
  if (!caixa) return null
  const desde = caixa.estado === 'com-ele' ? caixa.entregueEm : caixa.abertaEm
  if (!desde) return null
  return Math.max(0, Math.round((hoje - Date.parse(desde)) / 36e5))
}

/** Uma linha de texto para o gancho e para o terminal. */
export function resumo(caixa, hoje = Date.now()) {
  if (!caixa) return 'sem caixa aberta'
  const h = horasParada(caixa, hoje)
  const onde = caixa.estado === 'com-ele' ? `com ele há ${h}h` : `montando há ${h}h`
  return `"${caixa.titulo}" (${onde}; prova: ${caixa.prova})`
}
