/**
 * A caixa de entrega (CC-1152): uma por projeto, e só ele fecha.
 *
 * Roda numa pasta temporária, nunca num projeto de verdade: o módulo escreve
 * `docs/caixa.json` dentro do projeto, e teste que escreve em dado real dele é
 * defeito, mesmo restaurando depois.
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as CX from './src/caixaEntrega.mjs'

const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-'))
let n = 0
const ok = (t) => { n++; console.log(`  ok   ${t}`) }

try {
  /* Projeto sem arquivo nenhum não explode nem devolve nulo. */
  assert.deepEqual(CX.ler(casa), { aberta: null, fechadas: [] })
  assert.equal(CX.resumo(null), 'sem caixa aberta')
  ok('projeto sem caixa lê vazio, sem erro')

  /* Título e prova são obrigatórios: caixa sem prova ele não tem como fechar. */
  assert.equal(CX.abrir(casa, { prova: 'x' }).ok, false)
  assert.match(CX.abrir(casa, { titulo: 'x' }).erro, /prova/)
  ok('recusa caixa sem título e sem prova')

  const a = CX.abrir(casa, { titulo: 'meta viva do dia', prova: 'abrir o app e ver a meta', itens: ['CM-417'] })
  assert.equal(a.ok, true)
  assert.equal(a.caixa.estado, 'montando')
  assert.equal(CX.ler(casa).aberta.titulo, 'meta viva do dia')
  ok('abre a caixa e grava no projeto')

  /* A regra inteira do método: uma caixa aberta por projeto. */
  const dupla = CX.abrir(casa, { titulo: 'outra', prova: 'outra' })
  assert.equal(dupla.ok, false)
  assert.match(dupla.erro, /já existe caixa aberta/)
  ok('recusa a segunda caixa')

  /* Fechar sem ele ter testado é o defeito que o método existe para impedir. */
  const cedo = CX.fechar(casa)
  assert.equal(cedo.ok, false)
  assert.match(cedo.erro, /não foi entregue/)
  ok('não fecha caixa que ele ainda não testou')

  assert.equal(CX.entregar(casa).caixa.estado, 'com-ele')
  assert.equal(CX.entregar(casa).ok, false)
  ok('entrega uma vez só')

  /* Devolvida guarda a frase dele, que vira a primeira linha da próxima volta. */
  const v = CX.devolver(casa, { fala: 'a meta apareceu zerada' })
  assert.equal(v.caixa.estado, 'montando')
  assert.equal(v.caixa.voltas.length, 1)
  assert.equal(v.caixa.voltas[0].fala, 'a meta apareceu zerada')
  assert.equal(v.caixa.entregueEm, null)
  ok('devolver volta a montar e guarda a fala dele')

  CX.entregar(casa)
  const f = CX.fechar(casa, { nota: 'testei na rua' })
  assert.equal(f.ok, true)
  assert.equal(f.caixa.quemViu, 'ele')
  const depois = CX.ler(casa)
  assert.equal(depois.aberta, null)
  assert.equal(depois.fechadas.length, 1)
  assert.equal(depois.fechadas[0].voltas.length, 1, 'a volta fica na história da caixa fechada')
  ok('fecha, esvazia a aberta e guarda na história')

  /* Depois de fechar, abre de novo: é o ciclo. */
  assert.equal(CX.abrir(casa, { titulo: 'segunda', prova: 'ver' }).ok, true)
  assert.equal(CX.ler(casa).fechadas.length, 1)
  ok('abre a próxima sem perder a história')

  /* As horas paradas contam do estado atual, não da abertura. */
  const caixa = { estado: 'com-ele', abertaEm: '2026-12-01T00:00:00.000Z', entregueEm: '2026-12-16T00:00:00.000Z' }
  assert.equal(CX.horasParada(caixa, Date.parse('2026-12-16T05:00:00.000Z')), 5)
  assert.match(CX.resumo(caixa, Date.parse('2026-12-16T05:00:00.000Z')), /com ele há 5h/)
  ok('conta as horas do estado em que a caixa está')

  /* Arquivo corrompido não pode derrubar o painel: lê como vazio. */
  fs.writeFileSync(CX.arquivoCaixa(casa), '{quebrado', 'utf8')
  assert.deepEqual(CX.ler(casa), { aberta: null, fechadas: [] })
  ok('arquivo quebrado lê como vazio em vez de explodir')

  console.log(`\ntest-caixa-entrega: ${n} de ${n}`)
} finally {
  fs.rmSync(casa, { recursive: true, force: true })
}
