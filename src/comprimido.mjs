/**
 * CC-1214 e CC-1192: corpo comprimido, na ida e na volta.
 *
 * O nginx da VPS recusa pedido acima de 1 MB (413), e o pacote do PC passou disso: a VPS ficou 9 h sem notícia
 * dele, sem erro na tela. Na volta, o /api/cockpit2 tem 630 KB e o app do celular o pede a cada 10 s.
 */
import zlib from 'node:zlib'
import { promisify } from 'node:util'

const gzip = promisify(zlib.gzip)

/** Lê o corpo do pedido, comprimido ou não. `max` vale para o texto ABERTO: pacote pequeno que abre enorme é cortado. */
export function corpoDoPedido(req, max) {
  return new Promise((ok, falha) => {
    const comprimido = String(req.headers['content-encoding'] || '').toLowerCase() === 'gzip'
    const fonte = comprimido ? req.pipe(zlib.createGunzip()) : req
    const pedacos = []
    let total = 0
    fonte.on('data', (c) => {
      total += c.length
      if (total > max) { req.destroy(); if (fonte !== req) fonte.destroy(); falha(new Error('corpo grande demais')); return }
      pedacos.push(c)
    })
    fonte.on('end', () => ok(Buffer.concat(pedacos).toString('utf8')))
    fonte.on('error', falha)
    if (fonte !== req) req.on('error', falha)
  })
}

/** Responde JSON, comprimido só para quem disse que aceita. */
export async function enviarJson(req, res, codigo, dado) {
  const texto = Buffer.from(JSON.stringify(dado))
  const cab = { 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'accept-encoding' }
  if (!/\bgzip\b/i.test(String(req.headers['accept-encoding'] || ''))) { res.writeHead(codigo, cab); return res.end(texto) }
  const corpo = await gzip(texto)
  res.writeHead(codigo, { ...cab, 'content-encoding': 'gzip', 'content-length': corpo.length })
  res.end(corpo)
}
