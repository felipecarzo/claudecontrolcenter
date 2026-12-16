// CC-1141, CC-1144 a CC-1147: ler a mensagem inteira, cobrar o que não foi gravado, devolver as falas dele depois do resumo.
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'ler-pedido-'))
process.env.HOME = casa; process.env.USERPROFILE = casa; process.env.CC_HOME = path.join(casa, '.claude')
delete process.env.CLAUDE_CODE_ENTRYPOINT
fs.mkdirSync(process.env.CC_HOME, { recursive: true })
// igual ao PC dele: o confere-pedido está desligado
fs.writeFileSync(path.join(process.env.CC_HOME, 'control-center.json'), JSON.stringify({ hooks: { 'confere-pedido': false } }))
const L = await import('./src/lerPedido.mjs')
const C = await import('./src/conferente.mjs')
let falhas = 0; let n = 0
const ok = (c, m) => { n++; if (!c) { falhas++; console.error('FALHOU:', m) } }

const tipo = (f) => L.separar(f)[0]?.tipo
ok(tipo('O aplicativo está travando no meu computador') === 'problema', 'queixa é problema')
ok(tipo('A gente podia ter uma meta viva do dia, com mínimo e máximo') === 'ideia', 'comentário sem queixa é ideia')
ok(tipo('Coloca o botão de voltar em cima') === 'pedido', 'ordem é pedido')
ok(tipo('A partir de agora a versão sai completa') === 'regra', 'regra dita como regra')

const LONGA = 'Camarada, o aplicativo está travando quando abro o mapa e isso é muito ruim. A gente podia ter uma meta viva do dia, com mínimo, máximo e a média realista. '
  + 'Outra coisa, coloca o aviso dos eventos, tipo a estreia de cinema, porque isso muda o movimento. E aí seria bom um painel com tudo isso junto para eu olhar no fim do turno.'
ok(L.ler(LONGA).caso === 'longa', 'vários assuntos')
ok(L.ler('Coloca o botão de voltar em cima do título da tela').caso === 'acao', 'pedido único')
for (const f of ['ok', 'manda ver', 'commit', '/deploy', '<task-notification>está travando</task-notification>', 'Qual é a velocidade do meu computador agora, camarada?']) ok(L.ler(f).caso === null, `fica calado: ${f}`)

for (const f of ['Eu já tinha pedido, cara', 'eu falei isso umas mil vezes', 'Continua sem a voz.', 'a gente já combinou isso', 'Eu pedi pra tirar a mensagem de voz, e você não fez']) ok(L.repetiu(f), `repetiu: ${f}`)
for (const f of ['Eu pedi uma pizza', 'Já falou com ele?', 'Continua daí, camarada', 'às vezes eu quero ver o mapa']) ok(!L.repetiu(f), `não repetiu: ${f}`)

const conversa = path.join(casa, 'conversa.jsonl')
const linha = (o) => fs.appendFileSync(conversa, `${JSON.stringify(o)}\n`)
const dele = (t, mais = {}) => linha({ type: 'user', timestamp: '2026-12-16T10:00:00Z', message: { content: t }, ...mais })
const usou = (input, name = 'Bash') => linha({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } })
const gancho = (nome, d) => { const r = spawnSync('node', [path.join('hooks', nome)], { input: JSON.stringify({ session_id: 's1', cwd: casa, transcript_path: conversa, ...d }), env: process.env, encoding: 'utf8' }); return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '' }
const falar = (prompt) => gancho('anonimo-prompt.mjs', { prompt })

dele('A versão do relógio só compila quando eu pedir, combinado camarada?'); usou({ command: 'ls' })
let r = falar(LONGA)
ok(r.includes('[ler-pedido]') && r.includes('backlog emenda') && r.includes('Entendi assim'), 'a longa manda separar, gravar e listar')
ok(!r.includes('terminou sem nenhum item'), 'não cobra sem dívida')
dele(LONGA); usou({ command: 'ls' }); linha({ type: 'user', message: { content: 'texto do gancho: node cc.mjs backlog emenda' } })
ok(falar('ok, pode seguir com isso').includes('terminou sem nenhum item'), 'cobra quando nada foi gravado, e o próprio aviso não conta como gravação')
r = falar('ok, pode seguir com isso')
ok(r === '', `cobra uma vez só: ${r.slice(0, 200)}`)
falar(LONGA); usou({ command: 'node cc.mjs backlog emenda "meta viva"' })
ok(!falar('ok, pode seguir com isso').includes('terminou sem nenhum item'), 'gravou, não cobra')
ok(falar('Muda a cor do botão principal da tela do turno').includes('[design]'), 'fala de tela sem as regras abertas')
usou({ skill: 'regras-design' }, 'Skill')
ok(!falar('Muda a cor do botão principal da tela do turno').includes('[design]'), 'regras abertas, fica calado')
ok(falar('<task-notification>a tela do turno está travando</task-notification>') === '', 'aviso de máquina não é fala dele')
dele('[Request interrupted by user]')
ok(falar('Vê para mim o preço da gasolina hoje').includes('[interrompido]'), 'trabalho cortado volta como próximo')

dele('RESUMO GRANDE DA CONVERSA escrito pela máquina, que não pode voltar como fala dele', { isCompactSummary: true })
r = gancho('estilo-inicio.mjs', { source: 'compact' })
ok(r.includes('só compila quando eu pedir') && r.includes('meta viva do dia'), 'depois do resumo as falas voltam literais')
ok(!r.includes('RESUMO GRANDE'), 'o resumo não é fala dele')
ok(!gancho('estilo-inicio.mjs', { source: 'startup' }).includes('[falas-dele]'), 'sessão nova não recebe falas')

const log = (status, em) => C.gravarLog({ chamada: true, status, erro: 'Failed to authenticate: OAuth session expired' }, { home: casa })
log('passou'); log('erro'); log('erro')
ok(C.avisoParado({ home: casa }) === null, 'duas falhas ainda não avisam')
log('erro')
ok(/claude auth login/.test(C.avisoParado({ home: casa }) || ''), 'três falhas avisam com o conserto')
ok(C.avisoParado({ home: casa }) === null, 'um aviso por dia')

/* hooks/mensagens-guia.md: nada que peça ao modelo para narrar o próprio pensamento. */
const textos = [L.textoLonga({ problema: 1 }), L.OBVIO, L.REGRA_NOVA, L.INTERROMPIDO].join(' ')
ok(!/racioc[ií]nio|explique como|justifi|o que voc[eê] pensou|você disse|[—–]/i.test(textos), 'textos no padrão do guia')

fs.rmSync(casa, { recursive: true, force: true })
console.log(falhas ? `${falhas} falha(s) em ${n}` : `test-ler-pedido: ${n} de ${n}`)
process.exit(falhas ? 1 : 0)
