// CC-1137: o modo motorista liga pela fala, lembra a regra a cada mensagem e devolve resposta sem resumo no fim.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'motorista-'))
process.env.HOME = casa; process.env.USERPROFILE = casa; process.env.CC_HOME = path.join(casa, '.claude')
fs.mkdirSync(process.env.CC_HOME, { recursive: true })
// O conferente chama o modelo de verdade: fica desligado aqui.
fs.writeFileSync(path.join(process.env.CC_HOME, 'control-center.json'), JSON.stringify({ hooks: { conferente: false } }))
const M = await import('./src/motorista.mjs')
let falhas = 0
const ok = (c, m) => { if (!c) { falhas++; console.error('FALHOU:', m) } }

for (const f of ['modo motorista', '/modo-motorista', 'Modo motorista, como está a cópia?', 'Camarada, liga o modo motorista', 'entra em modo motorista']) ok(M.pedido(f) === 'ligar', `liga: ${f}`)
for (const f of ['sair do modo motorista', 'desliga o modo motorista', 'Modo motorista off', '/modo-motorista sair']) ok(M.pedido(f) === 'desligar', `desliga: ${f}`)
for (const f of ['o que faz o modo motorista?', 'Camarada, cria aqui uma skill que obrigue o modo motorista', 'oi', '']) ok(M.pedido(f) === null, `não muda: ${f}`)

ok(M.terminaEmResumo('Feito.\n\n**Resumo:** a cópia terminou. Quer que eu apague?'), 'resumo no fim passa')
ok(!M.terminaEmResumo('Resumo: terminou.\n\nOutra coisa embaixo.'), 'texto depois do resumo não passa')
ok(!M.terminaEmResumo(`Resumo: ${'a'.repeat(400)}`), 'resumo longo não passa')

const gancho = (nome, dados) => spawnSync('node', [path.join('hooks', nome)], { input: JSON.stringify({ session_id: 's1', cwd: casa, ...dados }), env: process.env, encoding: 'utf8' })
const parar = (fala, mais = {}) => gancho('parada.mjs', { last_assistant_message: fala, ...mais })

ok(parar('Sem resumo.').status === 0, 'desligado, resposta sem resumo passa')
ok(gancho('anonimo-prompt.mjs', { prompt: 'modo motorista' }).stdout.includes('MODO MOTORISTA LIGADO'), 'a fala liga e a regra chega')
ok(gancho('anonimo-prompt.mjs', { prompt: 'e agora?' }).stdout.includes('MODO MOTORISTA LIGADO'), 'a regra volta na mensagem seguinte')
const r = parar('Sem resumo.')
ok(r.status === 2 && r.stderr.includes('Faltou o resumo'), `ligado, resposta sem resumo volta (${r.status} ${r.stderr.slice(0, 200)})`)
ok(parar('Sem resumo.', { stop_hook_active: true }).status === 0, 'só volta uma vez')
ok(parar('Feito.\n\nResumo: terminou.').status === 0, 'ligado, resposta com resumo passa')
ok(parar('Sem resumo.', { session_id: 's2' }).status === 0, 'outra sessão não é afetada')
gancho('anonimo-prompt.mjs', { prompt: 'sair do modo motorista' })
ok(parar('Sem resumo.').status === 0, 'desligado de novo, passa')

fs.rmSync(casa, { recursive: true, force: true })
console.log(falhas ? `test-motorista: ${falhas} falha(s)` : 'test-motorista: ok')
process.exit(falhas ? 1 : 0)
