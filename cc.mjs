#!/usr/bin/env node
// Agent Cockpit — painel dos agentes do Claude Code.
//
//   node cc.mjs                    tabela no terminal + web, imprime o link
//   node cc.mjs open               garante o painel no ar e abre no navegador
//   node cc.mjs daemon install     roda sozinho no logon + atalho no Desktop
//   node cc.mjs daemon status|restart|uninstall
//   node cc.mjs set '<json>'       agente grava seu meta.json
//   node cc.mjs sessao encerrar [--so-marcar]   marca esta sessão como encerrada e fecha o tmux dela (CC-1075)
//   node cc.mjs capsula fazer|provar|ensaio <pasta ou arquivo> [--saida <pasta>] [--senha-stdin] [--segredo a,b]   cápsula do projeto (CC-1080)
//   node cc.mjs done "tarefa"      fecha um to-do sem reenviar a lista
//   node cc.mjs check              usado pelo hook: avisa to-do aberto na entrega
//   node cc.mjs on|off [--project X]   liga/desliga o reporte
//   node cc.mjs federar                mostra a que cockpit esta máquina reporta
//   node cc.mjs federar ligar --para <url> --token <t> [--nome "MEU PC"]
//   node cc.mjs federar desligar       para de empurrar
//   node cc.mjs hooks                  lista hooks e se estão ligados
//   node cc.mjs hooks on|off <id>      liga/desliga um hook específico
//   node cc.mjs hooks install [--dry-run]  registra os hooks no settings.json
//   node cc.mjs hooks sync [--dry-run]     copia o hook do repo para ~/.claude/hooks
//   node cc.mjs routia install [pasta] cria docs/ROTAS-ATIVAS.md pro Método Routia
//   node cc.mjs routia cobertura       onde o Routia está descoberto nesta máquina
//   node cc.mjs deps [arquivo]     o que quebra se eu mexer aqui
//   node cc.mjs previa <arq.md>    vira HTML no tamanho do telefone dele
//   node cc.mjs bancada [rodar X] as camadas de verificação, uma a uma
//   node cc.mjs json               despeja o estado atual e sai
//
//   flags: --no-web  --web-only  --port <n>

import fs from 'node:fs'
import path from 'node:path'
import { readJobs, summarize, writeMeta, marcarTodo, revisarTodo, metaStatus, currentJobId } from './src/jobs.mjs'
import { startTui } from './src/tui.mjs'
import { startWeb } from './src/web.mjs'
import * as daemon from './src/daemon.mjs'
import * as install from './src/install.mjs'
import { isEnabled, setEnabled, describe, hookEnabled, setHookEnabled } from './src/config.mjs'
import { HOOKS } from './src/hooksCatalogo.mjs'
import { instalarRotas, detectarPastas } from './src/routia.mjs'

const argv = process.argv.slice(2)
// Flag que come o argumento seguinte. Esquecer de registrar aqui faz o VALOR da
// flag virar posicional: `framework autorizar --dir /tmp/x` tratava `/tmp/x`
// como o alvo a autorizar. Achado testando o CLI do framework em 14/08.
const FLAGS_WITH_VALUE = new Set([
  '--port', '--job', '--project', '--dir', '--metodo', '--motivo', '--nome', '--criterio', '--pastas',
  '--prova', '--pronto', '--conferir', '--branch', '--alvo', '--apontou', '--respondeu', '--quem',
  // CC-1085: as viradas da ideia (listas separadas por ';') e a matriz que ele confirma
  '--saiu', '--ficou', '--itens',
  // CC-187: ligar um aparelho novo ao cockpit sem SSH
  '--para', '--token',
  // CC-232: a lista de tarefas dele, pela linha de comando
  '--projeto', '--frente', '--porque', '--sessao', '--painel',
  // CC-280: a zona inteligente. Sem esta linha, `--dia 2026-08-21` faz a data
  // virar o nome da medida, e o comando responde sobre uma medida inexistente
  // sem acusar nada.
  '--desde', '--dia', '--por',
  // CC-238: o test-map
  '--falta',
  // CC-899: o sprint
  '--pasta',
  // CC-933: o registro de auditoria
  '--ultimos',
  // CC-1033: o gerador de baralho; CC-1037: os textos do app
  '--rotas', '--max', '--areas',
  // CC-1076: onde o guia manual grava, sem mexer no INDICE
  '--saida',
  // CC-1080: segredos extras da cápsula (lista separada por vírgula)
  '--segredo',
  // CC-1039: o login do gerador de baralho (a senha e o cookie vêm de variável de ambiente, nunca da linha)
  '--entrar', '--usuario', '--senha-env', '--cookie-env', '--seletor-usuario', '--seletor-senha', '--seletor-enviar',
  '--fonte', // CC-1086: a fonte da pesquisa na entrevista
  '--tipo', '--faz', // CC-1104: o ajudante novo
])

const has = (f) => argv.includes(f)
const val = (f, d = null) => {
  const i = argv.indexOf(f)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d
}
/** Posicionais = tudo que não é flag nem valor de flag. */
const positional = argv.filter((a, i) => {
  if (a.startsWith('--')) return false
  const prev = argv[i - 1]
  return !(prev && FLAGS_WITH_VALUE.has(prev))
})

const [cmd, arg] = positional
const port = Number(val('--port', daemon.DEFAULT_PORT))
const die = (msg) => {
  console.error(msg)
  process.exit(1)
}

/**
 * CC-352, a parte do PC: o instalador PERGUNTA onde ficam os projetos.
 *
 * Pedido dele em 25/08, com todas as letras: *"é importante que o cockpit
 * pergunte onde vai ser a pasta de projetos (…) quando ela instala, e no
 * instalador"*. Até aqui a pasta era só adivinhada pelos diretórios dos jobs, e
 * não havia lugar nenhum onde ele escolhesse.
 *
 * Duas guardas, e as duas vieram de erro conhecido deste projeto:
 *
 * 1. **Só pergunta em terminal de verdade** (`isTTY`). O instalador também roda
 *    de script e da tarefa agendada, e comando que espera resposta ali trava
 *    para sempre sem nada na tela — é o mesmo formato do servidor de background
 *    que ficou 11 horas vivo.
 * 2. **Nunca insiste, e nunca apaga.** Quem já escolheu não é perguntado de
 *    novo; quem não responde fica com a pasta adivinhada, que é o que já
 *    funcionava. Instalador que exige resposta para terminar é instalador que
 *    ele cancela.
 */
async function perguntarPastas() {
  const escolhidas = install.basesEscolhidas()
  if (escolhidas.length) {
    console.log(`\n  pastas de projeto já escolhidas: ${escolhidas.join(', ')}`)
    console.log('  mudar depois: pelo ícone na barra de tarefas, ou `cc pastas`\n')
    return
  }
  const adivinhadas = install.projectsBases()
  const sugestao = adivinhadas[0] || null

  if (!process.stdin.isTTY) {
    console.log('\n  onde ficam os seus projetos: ' + (sugestao ? `adivinhei ${sugestao}` : 'ainda não sei'))
    console.log('  escolher de verdade: pelo ícone na barra de tarefas, ou `cc pastas adicionar "<caminho>"`\n')
    return
  }

  const readline = await import('node:readline/promises')
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  try {
    console.log('\n  Onde ficam os seus projetos?')
    if (sugestao) console.log(`  (deixe em branco para usar ${sugestao}, que foi o que eu adivinhei)`)
    console.log('  Pode responder mais de uma pasta, separadas por ponto e vírgula.')
    const resposta = (await rl.question('  pasta(s): ')).trim()
    if (!resposta) { console.log('  fica a adivinhada. Dá para mudar depois pelo ícone na barra de tarefas.\n'); return }
    for (const p of resposta.split(';').map((s) => s.trim()).filter(Boolean)) {
      const r = install.adicionarBase(p)
      console.log(r.ok ? `  ok: ${p}` : `  não deu: ${r.erro}`)
    }
    console.log('')
  } finally {
    rl.close()
  }
}

switch (cmd) {
  case 'set': {
    if (!isEnabled()) process.exit(0) // desligado: no-op silencioso, de propósito
    const id = val('--job') || currentJobId()
    if (!id) die('sem job: rode dentro de um job do Claude Code ou passe --job <id>')
    if (!arg) die(`uso: node cc.mjs set '{"subject":"...","todos":[{"text":"...","done":false}]}'`)
    let patch
    try {
      patch = JSON.parse(arg)
    } catch (e) {
      die(`JSON inválido: ${e.message}`)
    }
    console.log(JSON.stringify(writeMeta(id, patch), null, 2))
    break
  }

  /**
   * Captura o uso do plano do JSON que o Claude Code manda para o statusLine,
   * e repassa a entrada intacta para o comando de statusline que já existia.
   *
   * É o único lugar de onde o número oficial sai sem chamar API nem tocar em
   * credencial. Falha aberta em tudo: se este comando quebrar, a statusline do
   * Felipe some da tela, o que é pior que não ter o dado no painel.
   */
  case 'statusline': {
    /* 02/10: o corpo mora em src/statusline.mjs, que a própria barra pode chamar direto
       (settings.json) sem carregar este arquivo todo. Aqui fica por compatibilidade. */
    await (await import('./src/statusline.mjs')).rodar(argv)
    break
  }

  // Fechar tarefa sem reenviar a lista: era esse atrito que fazia o agente
  // adiar a marcação, e adiar virou nunca.
  case 'done':
  case 'undone': {
    if (!isEnabled()) process.exit(0)
    const id = val('--job') || currentJobId()
    if (!id) die('sem job: rode dentro de um job do Claude Code ou passe --job <id>')
    if (!arg) die(`uso: node cc.mjs ${cmd} "texto da tarefa"`)
    try {
      // CC-97: `--prova` é o que separa "marquei" de "verifiquei". Opcional no
      // comando, cobrado pelo `pronto-guard` na entrega.
      const r = marcarTodo(id, arg, cmd === 'done', { prova: val('--prova') })
      console.log(`${r.done ? '✓' : '○'} ${r.tarefa}`)
      if (r.prova) console.log(`  prova: ${r.prova}`)
    } catch (e) {
      die(e.message)
    }
    break
  }

  // Chamado pelo hook Stop: avisa se o agente vai encerrar deixando a métrica
  // suja. Nunca falha o processo — hook que quebra vira hook desligado.
  case 'check': {
    const id = val('--job') || currentJobId()
    if (!id || !isEnabled() || !hookEnabled('cc-check')) process.exit(0)
    const job = readJobs().find((j) => j.id === id)
    if (!job || !job.todos.length) process.exit(0)
    const abertos = job.todos.filter((t) => !t.done)
    if (!abertos.length) process.exit(0)
    // O `state` do CLI vira "done" ao fim de CADA turno, então usá-lo aqui
    // faria o hook cobrar a cada resposta, inclusive no meio do trabalho. O
    // gatilho é o que o agente ESCREVEU no próprio status ao dar por encerrado.
    /* Os termos em INGLÊS entraram em 18/08, ao escrever o primeiro teste desta
       trava. O protocolo dá o exemplo em português (`"status":"entregue"`), mas
       agente nenhum é obrigado a copiar o exemplo: eu mesmo reportei
       `"status":"done"` a sessão inteira naquele dia, e a cobrança nunca teria
       disparado. Trava que depende do idioma que o agente escolheu não é trava. */
    if (!/entreg|pronto|conclu|finaliz|\bdone\b|\bdelivered\b|\bfinish|\bcomplet/i.test(metaStatus(id) || '')) process.exit(0)
    console.error(
      `${abertos.length} to-do${abertos.length > 1 ? 's' : ''} em aberto com o trabalho dado por pronto:\n`
      + abertos.map((t) => `  ○ ${t.text}`).join('\n')
      + `\n\nFeche o que terminou com  cc done "texto da tarefa"  — ou explique em blockers`
      + ' o que ficou. Métrica de tempo por tarefa depende disso.',
    )
    process.exit(2)
  }

  /* CC-99: a revisão fica na tarefa, não na conversa.
       cc revisar "tarefa" --apontou "o menu fecha sozinho"
       cc revisar "tarefa" --respondeu "guarda no renderTabs, 4 casos"
     Sem `--quem`, a revisão é dele: é ele quem revisa na prática, e escrever
     "felipe" toda vez seria atrito no celular. */
  case 'revisar': {
    const id = val('--job') || currentJobId()
    if (!id) die('sem job: rode dentro de uma sessão do Claude Code ou passe --job <id>')
    if (!arg) die('uso: node cc.mjs revisar "texto da tarefa" --apontou "..." | --respondeu "..."')
    try {
      const r = revisarTodo(id, arg, {
        apontou: val('--apontou'),
        respondeu: val('--respondeu'),
        quem: val('--quem') || 'felipe',
      })
      console.log(`↺ ${r.tarefa}`)
      for (const rev of r.revisoes) {
        console.log(`  ${rev.quem} apontou: ${rev.apontou}`)
        if (rev.respondeu) console.log(`  respondido: ${rev.respondeu}`)
      }
    } catch (e) { die(e.message) }
    break
  }

  case 'on':
  case 'off': {
    const on = cmd === 'on'
    const project = val('--project')
    setEnabled(on, { project })
    const d = describe()
    console.log(
      project
        ? `reporte ${on ? 'ligado' : 'desligado'} para o projeto ${project}`
        : `reporte ${on ? 'ligado' : 'desligado'} globalmente`,
    )
    if (d.disabledProjects.length) console.log(`projetos desligados: ${d.disabledProjects.join(', ')}`)
    console.log(`config: ${d.file}`)
    break
  }

  /* CC-82: a estante pelo terminal, que é como ela funciona do celular.
     `cc doc add "<titulo>" "<texto>"` cria; sem o texto, lê da entrada padrão,
     que é o que permite `pbpaste | cc doc add "titulo"` e o ditado.
     `cc doc + <id> "<linha>"` acrescenta ao fim — o caso que ele descreveu foi
     "adiciona uma nota lá pra mim", nunca "troca o documento inteiro". */
  /* Uma pasta de trabalho por agente, para dois não escreverem no mesmo arquivo.
     Tudo aqui é DERIVADO do git — não existe registro paralelo de "quem está
     onde", que era a pergunta dele em 16/08. Um JSON com essa informação viraria
     mentira no primeiro `git worktree remove` feito à mão. */
  case 'oficina': {
    const O = await import('./src/oficinas.mjs')
    const raiz = process.cwd()
    const sub = arg || 'list'

    if (sub === 'list' || sub === 'ls') {
      const m = await O.mapa(raiz)
      if (!m.ok) die(m.erro)
      console.log(`principal: ${m.principal}\n`)
      for (const o of m.oficinas) {
        const pend = o.sujos || o.novos ? `${o.sujos}M ${o.novos}?` : 'limpa'
        const dist = o.aFrente == null ? '' : `  ${o.aFrente}↑ ${o.atras}↓`
        console.log(`${o.principal ? '★' : ' '} ${(o.branch || '(sem branch)').padEnd(34)} ${pend.padEnd(9)}${dist}`)
        console.log(`    ${o.pasta}`)
        for (const r of o.rotas) {
          console.log(`    rota \`${r.rota}\` · ${r.quem || 'sem id'}${r.arquivos.length ? ` · 📁 ${r.arquivos.join(' ')}` : ' · sem arquivo declarado'}`)
        }
        if (o.node?.existe) {
          console.log(`    node_modules: ${o.node.atalho ? `atalho → ${o.node.destino}` : `${o.node.pacotes} pacote(s), cópia própria`}`)
        }
      }
      if (m.colisoes.length) {
        console.log('\n⚠️  o mesmo arquivo reivindicado em duas oficinas — vai conflitar no merge:')
        for (const c of m.colisoes) {
          console.log(`   ${c.arquivo}: \`${c.entre[0].rota}\` e \`${c.entre[1].rota}\``)
        }
      }
      break
    }

    if (sub === 'criar' || sub === 'nova') {
      const r = await O.criar(raiz, positional[2], {
        branch: val('--branch'),
        semAtalho: process.argv.includes('--sem-atalho'),
      })
      if (!r.ok) die(r.erro)
      console.log(`oficina criada\n  pasta:  ${r.pasta}\n  branch: ${r.branch}`)
      if (r.node) console.log(`  node:   ${r.node}`)
      console.log('\nAbra o agente lá dentro e marque a rota no quadro daquela pasta,')
      console.log('declarando os arquivos com 📁 — sem isso a rota não protege nada.')
      break
    }

    if (sub === 'fechar' || sub === 'rm') {
      const r = await O.fechar(raiz, positional[2], { forcar: process.argv.includes('--forcar') })
      if (!r.ok) die(r.erro)
      console.log(`oficina fechada: ${r.pasta}\nA branch \`${r.branch}\` continua existindo — falta o merge.`)
      break
    }

    die('uso: node cc.mjs oficina [list|criar <nome>|fechar <nome>]')
    break
  }

  /* Todo item do backlog ganha codigo estavel. Antes disto a tela mostrava a
     POSICAO no arquivo (#07, #12), que muda quando alguem insere um item no
     meio: numero que anda sozinho e pior que nenhum. */
  case 'ticket': {
    const T = await import('./src/tickets.mjs')
    const seco = process.argv.includes('--seco')
    const alvos = val('--dir')
      ? [path.resolve(val('--dir'))]
      : (await import('./src/install.mjs')).findProjects()

    let total = 0
    for (const raiz of alvos) {
      const r = T.aplicar(raiz, { seco })
      if (!r.ok || !r.mudancas.length) continue
      total += r.mudancas.length
      console.log(`${path.basename(raiz)}  (${r.prefixo})  ${r.mudancas.length} item(ns)${seco ? '  [simulacao]' : ''}`)
      for (const m of r.mudancas) console.log(`   ${m.codigo}  ${m.titulo}`)
    }
    console.log(total
      ? `\n${total} item(ns)${seco ? ' ganhariam' : ' ganharam'} codigo. Copia do anterior em ROADMAP.md.bak`
      : 'todo item do backlog ja tem codigo')
    break
  }

  case 'doc': {
    const DOC = await import('./src/documentos.mjs')
    const sub = arg || 'list'

    if (sub === 'list' || sub === 'ls') {
      const lista = DOC.listar()
      if (!lista.length) { console.log('a estante está vazia'); break }
      for (const d of lista) {
        const quando = new Date(d.mexidoEm).toISOString().slice(0, 10)
        console.log(`${d.id.padEnd(34)} ${String(d.palavras).padStart(6)} palavras  ${quando}  ${d.titulo}`)
      }
      break
    }

    if (sub === 'ver' || sub === 'cat') {
      const doc = DOC.ler(positional[2])
      if (!doc) die(`documento não existe: ${positional[2]}`)
      console.log(doc.texto)
      break
    }

    if (sub === 'add' || sub === 'novo') {
      const titulo = positional[2]
      if (!titulo) die('uso: node cc.mjs doc add "<titulo>" ["<texto>"]')
      // sem texto no argumento, lê da entrada padrão: é o que deixa encadear
      // com pipe, e ditar no celular sem escapar aspas de um texto longo
      const texto = positional[3] ?? (process.stdin.isTTY ? '' : fs.readFileSync(0, 'utf8'))
      const r = DOC.gravar({ titulo, texto, fonte: 'terminal' })
      if (!r.ok) die(r.erro)
      console.log(`guardado: ${r.id}`)
      break
    }

    if (sub === '+' || sub === 'append') {
      const id = positional[2]
      const linha = positional[3] ?? (process.stdin.isTTY ? '' : fs.readFileSync(0, 'utf8'))
      if (!id || !String(linha).trim()) die('uso: node cc.mjs doc + <id> "<linha>"')
      const r = DOC.acrescentar(id, linha)
      if (!r.ok) die(r.erro)
      console.log(`acrescentado em ${r.id}`)
      break
    }

    if (sub === 'rm' || sub === 'apagar') {
      const r = DOC.apagar(positional[2])
      if (!r.ok) die(r.erro)
      console.log(`apagado (o arquivo virou .apagado, dá para recuperar)`)
      break
    }

    if (sub === 'publicar') {
      const r = DOC.publicar(positional[2], path.resolve(val('--dir') || process.cwd()))
      if (!r.ok) die(r.erro)
      console.log(`publicado em ${r.arquivo} — agora tem git`)
      break
    }

    die('uso: node cc.mjs doc [list|ver|add|+|rm|publicar]')
    break
  }

  // `cc hooks` lista; `cc hooks on|off <id>` liga/desliga um hook específico —
  // não confundir com `cc on|off`, que é o interruptor geral do reporte.
  case 'hooks': {
    if (arg === 'on' || arg === 'off') {
      const id = positional[2]
      if (!id) die(`uso: node cc.mjs hooks ${arg} <id>`)
      if (!HOOKS.some((h) => h.id === id)) die(`hook desconhecido: ${id}`)
      setHookEnabled(id, arg === 'on')
      console.log(`${id}: ${arg === 'on' ? 'ligado' : 'desligado'}`)
      break
    }
    /* CC-67: o gancho nasce com o projeto. O husky resolveu isto no git há
       anos; aqui doeu em 15/08, com três hooks esperando registro à mão no PC
       enquanto o padrão de resposta valia só na VPS. */
    /* CC-72: o que roda é `~/.claude/hooks`, e o repositório é só cópia. Sem
       isto, mexer no repositório não muda nada e ninguém percebe — o mesmo
       formato das 22 rotinas desatualizadas do CC-42. */
    if (arg === 'sync') {
      const R = await import('./src/hooksRegistro.mjs')
      const simular = has('--dry-run')
      const comp = R.comparar(HOOKS.filter((h) => h.script))
      console.log(`\n  repositório: ${R.pastaHooks()}\n  instalado:   ${R.pastaInstalada()}\n`)
      for (const c of comp) {
        const marca = {
          igual: '·', 'roda do repositório': '✓',
          divergente: '≠', 'só no repositório': '+', 'só instalado': '!',
        }[c.estado] || '?'
        console.log(`  ${marca} ${c.id.padEnd(16)} ${c.estado}`)
      }
      const mexer = comp.filter((c) => c.estado === 'divergente' || c.estado === 'só no repositório')
      if (!mexer.length) { console.log('\n  tudo em dia\n'); break }
      const feitos = R.sincronizar(HOOKS.filter((h) => h.script), { dryRun: simular })
      console.log(simular
        ? `\n  ${feitos.length} seria(m) copiado(s). Sem --dry-run, copio de verdade.\n`
        : `\n  ${feitos.filter((f) => f.acao === 'copiado').length} copiado(s) do repositório para a casa do Claude Code.\n`)
      break
    }

    /* CC-103: o `pre-commit run --all-files` que faltava. O gate só existia no
       gatilho, então saber se uma trava ainda pega o que promete exigia
       provocá-la de propósito, uma por uma. */
    if (arg === 'testar' || arg === 'provar') {
      const P = await import('./src/hooksProva.mjs')
      const pedidos = positional.slice(2)
      if (pedidos.some((id) => !HOOKS.some((h) => h.id === id))) {
        die(`hook desconhecido: ${pedidos.find((id) => !HOOKS.some((h) => h.id === id))}`)
      }
      console.log('')
      const marca = { provado: '✓', falhou: '✗', 'sem prova': '?' }
      const { resumo } = await P.rodar(pedidos.length ? pedidos : null, {
        aoTerminar: (r) => {
          const extra = r.estado === 'provado' ? `${r.casos} caso(s), ${r.ms}ms`
            : r.estado === 'sem prova' ? 'nenhum teste escrito' : ''
          console.log(`  ${marca[r.estado]} ${r.id.padEnd(18)} ${r.estado.padEnd(10)} ${extra}`)
          if (r.detalhe) r.detalhe.split('\n').forEach((l) => console.log(`      ${l.trim()}`))
        },
      })
      console.log(`\n  ${resumo.provado} provada(s), ${resumo.falhou} com defeito, `
        + `${resumo.semProva} sem teste, de ${resumo.total}.`)
      console.log('  "sem teste" não é o mesmo que quebrada: é trava cujo comportamento ninguém mediu.\n')
      process.exit(resumo.falhou ? 1 : 0)
    }

    if (arg === 'install') {
      const R = await import('./src/hooksRegistro.mjs')
      const simular = has('--dry-run')
      const r = R.instalar(HOOKS.filter((h) => h.implementado), { dryRun: simular })
      if (!r.ok) die(`não deu: ${r.erro}`)
      console.log(`\n${R.SETTINGS_FILE}${simular ? '  (simulação, nada gravado)' : ''}\n`)
      for (const f of r.feitos) {
        const marca = { registrado: '+', 'já estava': '·' }[f.acao] || '!'
        console.log(`  ${marca} ${f.id.padEnd(16)} ${f.acao}${f.evento ? `  (${f.evento})` : ''}`)
      }
      const novos = r.feitos.filter((f) => f.acao === 'registrado').length
      console.log(novos
        ? `\n  ${novos} registrado(s). Cópia do anterior em ${r.backup}\n  Abra /hooks no Claude Code, ou reinicie, para valer nesta sessão.\n`
        : '\n  nada a fazer: todos já estavam registrados\n')
      break
    }

    for (const h of HOOKS) {
      // dir nulo de propósito: esta lista é o interruptor GLOBAL, e o cwd de
      // quem digitou o comando não pode colorir a resposta (CC-115)
      const on = hookEnabled(h.id, undefined, null)
      console.log(`${on ? '●' : '○'} ${h.id.padEnd(14)} ${h.evento.padEnd(14)} ${on ? 'ligado' : 'desligado'}${h.implementado ? '' : '  (ainda não implementado)'}`)
    }
    break
  }

  // Instala o quadro do Método Routia num projeto. O hook que bloqueia
  // (rota-guard.mjs) já roda global — isto só cria docs/ROTAS-ATIVAS.md com
  // o escopo de pasta chutado pra estrutura real, sem nunca sobrescrever.
  case 'routia': {
    /* CC-52: quanto o método está descoberto NESTA máquina. Subcomando, e não
       linha no painel, porque a resposta muda de máquina para máquina: na VPS o
       trabalho é interativo, um por vez, e o paralelismo de verdade acontece no
       PC. Um número só na tela esconderia de onde ele veio. */
    if (arg === 'cobertura') {
      const { retrato } = await import('./src/routiaCobertura.mjs')
      const r = retrato()
      if (has('--json')) { console.log(JSON.stringify(r, null, 2)); break }

      const { hostname } = await import('node:os')
      console.log(`\nMétodo Routia em ${hostname()}\n`)
      if (!r.projetos.length) {
        console.log('  nenhuma sessão com trabalho de verdade nesta máquina\n')
        break
      }
      console.log(`  ${'projeto'.padEnd(28)}${'sessões'.padStart(8)}${'simultâneas'.padStart(13)}   quadro`)
      for (const p of r.projetos) {
        const marca = p.temQuadro ? 'sim' : (p.simultaneas > 0 ? 'NÃO ← descoberto' : 'não')
        console.log(`  ${p.nome.padEnd(28)}${String(p.sessoes).padStart(8)}${String(p.simultaneas).padStart(13)}   ${marca}`)
      }
      const { comSessao, comQuadro, comParalelismo, expostos } = r.resumo
      console.log(`\n  ${comSessao} projeto(s) com sessão, ${comQuadro} com quadro, ${comParalelismo} com sessões simultâneas.`)
      console.log(expostos
        ? `  ⚠️  ${expostos} tiveram sessões ao mesmo tempo SEM quadro: ${r.expostos.map((p) => p.nome).join(', ')}\n`
        : '  Nenhum projeto teve sessões simultâneas sem quadro nesta máquina.\n')
      break
    }

    /* CC-49: quem está com rota marcada e já sumiu. Nunca libera sozinho — um
       agente pode passar vinte minutos pensando sem escrever nada, e liberar
       por silêncio é a colisão que o método existe para evitar. */
    if (arg === 'presenca') {
      const { retratoDoQuadro, humanizar, SILENCIO_MS } = await import('./src/presenca.mjs')
      const { readSessoes } = await import('./src/sessoes.mjs')
      const dir = path.resolve(val('--dir') || positional[2] || process.cwd())
      const jobs = readJobs()
      const { PROJETOS_DIR } = await import('./src/sessoes.mjs')
      const r = retratoDoQuadro(dir, {
        jobs,
        sessoes: readSessoes(Date.now(), { ignorar: jobs.map((j) => j.id) }),
        pastaProjetos: PROJETOS_DIR,
      })
      if (!r) die(`sem quadro de rotas em ${dir}/docs/ROTAS-ATIVAS.md`)
      if (has('--json')) { console.log(JSON.stringify(r, null, 2)); break }

      console.log(`\n${r.arquivo}\n`)
      if (!r.ocupadas.length) { console.log('  nenhuma rota ocupada\n'); break }
      for (const o of r.ocupadas) {
        const marca = { ativa: '🟢 ativa', orfa: '⚠️  provavelmente órfã', desconhecida: '？ sem sinal conhecido' }[o.veredito]
        console.log(`  ${String(o.rota).padEnd(20)} ${String(o.id || '—').padEnd(10)} ${marca.padEnd(26)} calado há ${humanizar(o.silencioMs)}`)
      }
      const forasteiras = r.ocupadas.filter((o) => o.veredito === 'desconhecida').length
      if (r.orfas.length) {
        console.log(`\n  ${r.orfas.length} rota(s) sem sinal há mais de ${humanizar(SILENCIO_MS)}.`)
        console.log('  Confirme antes de retomar: silêncio não é liberação.')
      } else {
        console.log('\n  Nenhuma rota com dono sumido nesta máquina.')
      }
      /* "Sem sinal conhecido" NÃO é órfã: é sessão cujo transcrito não existe
         aqui, quase sempre da outra máquina. Dizer "todas têm dono vivo" nesse
         caso seria afirmar o que esta máquina não tem como saber. */
      if (forasteiras) {
        console.log(`  ${forasteiras} rota(s) marcada(s) por sessão de outra máquina: daqui não dá para saber se ainda vive.`)
      }
      console.log('')
      break
    }

    if (arg !== 'install') {
      die('uso: node cc.mjs routia install [pasta]     cria o quadro\n'
        + '     node cc.mjs routia cobertura [--json]  onde o método está descoberto\n'
        + '     node cc.mjs routia presenca [--dir X]  rotas ocupadas por quem sumiu')
    }
    const dir = path.resolve(positional[2] || process.cwd())
    if (!fs.existsSync(dir)) die(`pasta não existe: ${dir}`)
    const pastasArg = val('--pastas')
    const r = instalarRotas(dir, { pastas: pastasArg ? pastasArg.split(',').map((s) => s.trim()).filter(Boolean) : undefined })
    if (r.acao === 'ja-existe') {
      console.log(`já existe: ${r.arquivo}`)
    } else {
      console.log(`criado: ${r.arquivo}`)
      console.log(`pastas-controladas: [${r.pastas.join(', ')}]`)
      console.log(`\nse não bater com a estrutura real, edite o front-matter à mão.`)
    }
    break
  }

  /**
   * O framework de engenharia, pela linha de comando.
   *
   * Existe porque registrar MVP editando `.framework/estado.json` à mão é o que
   * me deixou burlar o próprio gate em 14/08: o arquivo é sempre livre (tem que
   * ser, senão não há como sair da fase), então quem edita à mão passa por
   * cima. Comando não conserta isso sozinho, mas tira o incentivo.
   */
  case 'framework': {
    const F = await import('./src/framework.mjs')
    const D = await import('./src/frameworkDisco.mjs')

    /* CC-70: rodar o gate sem esperar o gatilho.
       `pre-commit run --all-files` existe porque gate que só dispara no gatilho
       não responde "como está o projeto AGORA?". Aqui a falta era a mesma: para
       saber se um projeto passaria, era preciso tentar editar e ser recusado.

       Serve para três coisas: conferir antes de começar, rodar em CI, e dar ao
       painel o estado real em vez do registrado. */
    if (arg === 'check') {
      const alvos = val('--dir')
        ? [path.resolve(val('--dir'))]
        : (await import('./src/install.mjs')).findProjects()

      const linhas = []
      for (const dir of alvos) {
        const sit = D.situacao(dir)
        if (!sit.existe) continue
        const a = F.avaliar(sit.estado.metodo, sit.estado)
        const modo = F.modoDe(sit.estado)
        linhas.push({
          projeto: path.basename(dir),
          ligado: sit.ligado,
          modo: modo.id,
          fase: a.tituloFase,
          passa: sit.ligado === false || a.portaoAberto,
          pendencias: a.pendencias || [],
        })
      }

      if (has('--json')) { console.log(JSON.stringify(linhas, null, 2)); break }
      if (!linhas.length) { console.log('\nnenhum projeto com framework ligado por aqui\n'); break }

      console.log('')
      for (const l of linhas) {
        console.log(`  ${l.passa ? '✓' : '✗'} ${l.projeto.padEnd(22)} ${
          (l.ligado === false ? 'desligado' : `${l.fase} · ${l.modo}`)}`)
        for (const p of l.pendencias) console.log(`      falta: ${p}`)
      }
      const barrados = linhas.filter((l) => !l.passa).length
      console.log(barrados
        ? `\n  ${barrados} projeto(s) não escreveriam código agora.\n`
        : '\n  todos passariam.\n')
      // sai com erro quando algo barra: é o que deixa isto servir em CI
      if (barrados) process.exitCode = 1
      break
    }
    const dir = path.resolve(val('--dir') || process.cwd())
    const raiz = D.acharRaiz(dir)

    const exigeRaiz = () => {
      if (!raiz) die(`este projeto não tem framework ligado\nligue com: node cc.mjs framework iniciar`)
      return raiz
    }
    const mostrar = (r) => {
      const e = D.ler(r)
      console.log(F.resumo(e.metodo, e))
      const a = F.avaliar(e.metodo, e)
      if (a.pendencias?.length) a.pendencias.forEach((p) => console.log(`  falta: ${p}`))
      if ((e.autorizado || []).length) console.log(`  autorizado: ${e.autorizado.join(', ')}`)
    }

    switch (arg) {
      case 'iniciar': {
        if (raiz) die(`já existe framework em ${raiz}`)
        const r = D.iniciar(dir, val('--metodo') || 'mvp-basico')
        if (!r.ok) die(r.erro)
        console.log(`framework ligado em ${dir}`)
        mostrar(dir)
        break
      }
      /* Perfil: a combinação de modos com nome de profissão, pedida por ele em
         17/08 ("seria o profissional que eu contrataria praquela tarefa"). Mora
         no mesmo comando porque, do lado dele, escolher "Designer" e escolher
         "desenho" é a mesma ação. */
      case 'perfil': {
        const r = exigeRaiz()
        const alvo = positional[2]
        const estado = D.ler(r, { sessao: null })
        if (!alvo) {
          const v = F.vigente(estado)
          console.log(`\nagora: ${v.titulo}${v.perfil ? '' : '  (modo, sem perfil)'}`)
          console.log(`  ${v.explica}\n`)
          for (const p of Object.values(F.PERFIS)) {
            const res = F.perfilResolvido(p.id)
            console.log(`  ${p.id.padEnd(13)} ${p.titulo.padEnd(13)} ${p.contrataria}`)
            console.log(`  ${''.padEnd(13)} ${''.padEnd(13)} exige: ${res.exige.join(', ') || 'nada'}`
              + `${res.desliga.length ? ` · desliga: ${res.desliga.join(', ')}` : ''}`
              + `${res.teto != null ? ` · teto de ${res.teto} entrega` : ''}`)
          }
          console.log('')
          break
        }
        if (alvo === 'nenhum' || alvo === 'off') {
          const semPerfil = { ...estado }
          delete semPerfil.perfil
          D.gravar(r, semPerfil)
          console.log(`perfil removido, vale o modo: ${F.modoDe(semPerfil).titulo}`)
          break
        }
        if (!F.PERFIS[alvo]) die(`perfil desconhecido: ${alvo}\ndisponíveis: ${Object.keys(F.PERFIS).join(', ')}`)
        const res = F.perfilResolvido(alvo)
        D.gravar(r, { ...estado, perfil: alvo, modo: res.base.id })
        console.log(`perfil: ${res.titulo} (${res.contrataria})`)
        console.log(`  exige: ${res.exige.join(', ') || 'nada'}`)
        if (res.desliga.length) console.log(`  desliga de propósito: ${res.desliga.join(', ')}`)
        if (res.teto != null) console.log(`  teto: ${res.teto} entrega antes de mostrar`)
        break
      }
      case 'modo': {
        const r = exigeRaiz()
        const alvo0 = positional[2]
        // apelidos: `livre`, `continuativo`, `autonomo`, `debug`, `design`
        const achado = alvo0 ? F.acharModo(alvo0) : null
        const alvo = achado ? achado.id : alvo0
        if (!alvo) {
          const v = F.vigente(D.ler(r))
          console.log(`agora: ${v.titulo}${v.perfil ? ` (perfil, base ${v.modo.id})` : ''}`)
          console.log(`disponíveis: ${Object.values(F.MODOS).map((m) => `${m.id} (${m.titulo})`).join(', ')}`)
          console.log(`perfis prontos: ${Object.keys(F.PERFIS).join(', ')}  →  cc framework perfil <nome>`)
          break
        }
        if (!achado) die(`modo desconhecido: ${alvo0}\ndisponíveis: ${Object.keys(F.MODOS).join(', ')}`)
        /* CC-116: rodando dentro de uma sessão, o padrão é mudar SÓ ela — é o
           que permite frontend no restritivo e backend no sugestivo no mesmo
           projeto. `--projeto` muda para todos, o comportamento antigo. */
        const sessaoAtual = process.env.CLAUDE_CODE_SESSION_ID
        if (sessaoAtual && !has('--projeto')) {
          if (!F.MODOS[alvo]) die(`modo desconhecido: ${alvo}\ndisponíveis: ${Object.keys(F.MODOS).join(', ')}`)
          const g = D.gravarSessao(r, sessaoAtual, { modo: alvo })
          if (!g.ok) die(g.erro)
          const doProjeto = F.modoDe(D.ler(r, { sessao: null })).id
          console.log(`modo desta sessão: ${alvo}`)
          if (doProjeto !== alvo) console.log(`o projeto continua em ${doProjeto} — para mudar todos: --projeto`)
          break
        }
        const t = F.trocarModo(D.ler(r, { sessao: null }), alvo, { quando: new Date().toISOString() })
        if (!t.ok) die(t.erro)
        D.gravar(r, t.estado)
        console.log(`modo: ${alvo}`)
        mostrar(r)
        break
      }
      case 'autorizar': {
        const r = exigeRaiz()
        const a = F.autorizar(D.ler(r), {
          alvo: positional[2] || '**',
          motivo: val('--motivo') || null,
          quando: new Date().toISOString(),
        })
        D.gravar(r, a.estado)
        console.log(`autorizado: ${positional[2] || '**'}`)
        break
      }
      case 'avancar': {
        const r = exigeRaiz()
        const av = F.avancar(D.ler(r).metodo, D.ler(r))
        if (!av.ok) {
          console.log('não dá para avançar ainda:')
          av.pendencias.forEach((p) => console.log(`  ${p}`))
          process.exitCode = 1
          break
        }
        D.gravar(r, av.estado)
        mostrar(r)
        break
      }
      case 'ferramentas': {
        const r = exigeRaiz()
        const e = D.ler(r)
        const lista = positional.slice(2)
        if (!lista.length) {
          console.log((e.ferramentas || []).join(', ') || '(nenhuma escolhida)')
          for (const [f, v] of Object.entries(e.verificacao || {})) {
            console.log(`  ${v.ok ? 'ok  ' : 'FALHOU'} ${f}${v.detalhe ? ` — ${v.detalhe}` : ''}`)
          }
          break
        }
        const x = F.escolherFerramentas(e, lista, { quando: new Date().toISOString() })
        D.gravar(r, x.estado)
        console.log(`ferramentas: ${x.estado.ferramentas.join(', ')}`)
        mostrar(r)
        break
      }
      case 'verificou': {
        const r = exigeRaiz()
        const nome = positional[2]
        if (!nome) die(`uso: node cc.mjs framework verificou <ferramenta> [--falhou] [--detalhe "..."]`)
        const x = F.registrarVerificacao(D.ler(r), nome, {
          ok: !argv.includes('--falhou'),
          detalhe: val('--detalhe'),
          quando: new Date().toISOString(),
        })
        if (!x.ok) die(x.erro)
        D.gravar(r, x.estado)
        mostrar(r)
        break
      }
      case 'anonimizar': {
        const r = exigeRaiz()
        const e = D.ler(r)
        const arg2 = positional[2]
        if (!arg2) {
          console.log(`modo Pierre: ${e.anonimizar ? 'ligado' : 'desligado'}`)
          const { registro } = await import('./src/anonimoDisco.mjs')
          const reg = registro(10)
          if (reg.length) {
            console.log('\núltimos arquivos mascarados:')
            for (const x of reg) console.log(`  ${x.em?.slice(0, 16)} ${x.quantos} valor(es) [${x.tipos.join(', ')}] ${x.origem}`)
          }
          break
        }
        if (!['on', 'off'].includes(arg2)) die('uso: node cc.mjs framework anonimizar [on|off]')
        D.gravar(r, { ...e, anonimizar: arg2 === 'on' })
        console.log(`modo Pierre: ${arg2 === 'on' ? 'ligado' : 'desligado'}`)
        break
      }
      /* F15: achado sobre OUTRO projeto vira ticket NELE, no git dele — não
         precisa de `exigeRaiz()`, o alvo é sempre um projeto diferente do
         atual. `<projeto>` é o nome da pasta entre os que este cockpit
         conhece (varredura de `findProjects`), `<texto>` é o achado. */
      case 'ticket': {
        const [projeto, texto] = [positional[2], positional[3]]
        if (!projeto || !texto) {
          die('uso: node cc.mjs framework ticket <projeto> "<texto do achado>"')
        }
        const Tk = await import('./src/ticket.mjs')
        const res = Tk.registrarTicket(projeto, texto, { origem: path.basename(process.cwd()) })
        if (!res.ok) die(res.erro)
        console.log(`ticket registrado e commitado em ${res.relativo} (${projeto})`)
        break
      }
      case 'bancada': {
        const r = exigeRaiz()
        const B = await import('./src/bancada.mjs')
        const alvo = positional[2]
        /* CC-71: `--so-mudou` roda as camadas de arquivo apenas no diff.
           Sem git, ou fora de repositorio, degrada para varrer TUDO — camada de
           seguranca que se cala por nao saber o que mudou seria pior que
           lentidao. */
        const cfg = { alvo: val('--alvo'), soMudou: process.argv.includes('--so-mudou') }

        if (!alvo) {
          const s = B.situacao(r, cfg)
          for (const c of s.camadas) {
            const marca = c.escolhida ? '*' : ' '
            /* A ordem importa e estava errada: o resultado GUARDADO vencia o
               "não se aplica", e a linha saía "ok · nenhum domínio configurado".
               Resultado antigo é de outra configuração, e mostrá-lo como válido
               é dizer que verificou algo que hoje nem roda. */
            const res = !c.implementada ? 'a fazer'
              : !c.cabe ? 'n/a'
                : c.resultado ? (c.resultado.ok ? 'ok' : 'FALHOU') : '—'
            console.log(`${marca} ${c.id.padEnd(18)} ${res.padEnd(8)} ${c.cabe ? c.explica : c.porQueNao}`)
          }
          console.log('\n* = escolhida na Definição. Rodar: framework bancada <camada|tudo>')
          break
        }

        /* `bancada nivel <x>`: a exigência escolhida por quem alcança o projeto,
           em vez de dezenove caixinhas. Sem argumento, mostra os quatro e diz
           qual está declarado — perguntar "quais níveis existem?" tem que ser
           mais fácil que abrir o código. */
        if (alvo === 'nivel') {
          const C = await import('./src/bancadaCatalogo.mjs')
          const estado = D.ler(r) || {}
          const pedido = positional[3]

          if (!pedido) {
            const atual = estado.nivelBancada || 'rascunho (padrão, não declarado)'
            console.log(`nível deste projeto: ${atual}\n`)
            for (const n of Object.values(C.NIVEIS)) {
              console.log(`${n.id === estado.nivelBancada ? '▸' : ' '} ${n.id.padEnd(9)} ${n.pergunta}`)
              console.log(`    ${n.explica}`)
              console.log(`    camadas: ${C.camadasDoNivel(n.id).join(', ')}\n`)
            }
            console.log('declarar: node cc.mjs framework bancada nivel <nome>')
            console.log('rodar:    node cc.mjs framework bancada nivel <nome> --rodar')
            break
          }

          if (!C.NIVEIS[pedido]) die(`nível desconhecido: ${pedido}. São: ${Object.keys(C.NIVEIS).join(', ')}`)

          if (!process.argv.includes('--rodar')) {
            D.gravar(r, { ...estado, nivelBancada: pedido })
            console.log(`nível declarado: ${pedido}`)
            console.log(`camadas exigidas: ${C.camadasDoNivel(pedido).join(', ')}`)
            console.log('\nrodar agora: node cc.mjs framework bancada nivel ' + pedido + ' --rodar')
            break
          }

          const res = await B.rodarNivel(r, pedido, cfg)
          if (!res.ok) die(res.erro)
          for (const x of res.resultados) {
            const v = x.verificou === false ? 'NÃO VERIFICADO'
              : x.ok && !x.achados?.length ? 'limpo' : `${x.achados?.length || 0} achado(s)`
            console.log(`${x.camada.padEnd(20)} ${v}`)
            if (x.nota) console.log(`  ${x.nota}`)
            for (const a of x.achados || []) console.log(`  [${a.gravidade}] ${a.titulo} — ${a.onde}`)
          }
          const v = res.veredito
          console.log(`\n${pedido}: ${v.aprovado ? 'APROVADO' : 'REPROVADO'}`)
          if (v.falhou.length) console.log(`  achou problema: ${v.falhou.join(', ')}`)
          if (v.faltaRodar.length) console.log(`  não rodou: ${v.faltaRodar.join(', ')}`)
          if (v.naoSeAplica.length) console.log(`  não se aplica aqui: ${v.naoSeAplica.join(', ')}`)
          if (v.semExecucao.length) console.log(`  ainda sem execução (dívida nossa): ${v.semExecucao.join(', ')}`)
          break
        }

        const saida = alvo === 'tudo' ? await B.rodarEscolhidas(r, cfg) : await B.rodar(r, alvo, cfg)
        if (saida.erro) die(saida.erro)
        const lista = saida.resultados || [saida]
        for (const x of lista) {
          /* "não olhei" nunca pode sair impresso como "limpo" — foi o defeito
             pego na camada `pacote-malicioso` em 16/08, com o npm falhando por
             falta de node_modules e a camada respondendo que estava tudo certo. */
          const veredito = x.verificou === false
            ? 'NÃO VERIFICADO'
            : x.ok && !x.achados?.length ? 'limpo' : `${x.achados?.length || 0} achado(s)`
          console.log(`${x.camada}: ${veredito}`)
          if (x.nota) console.log(`  ${x.nota}`)
          for (const a of x.achados || []) console.log(`  [${a.gravidade}] ${a.titulo} — ${a.onde}`)
        }
        mostrar(r)
        break
      }
      case 'metodos': {
        for (const m of Object.values(F.METODOS)) {
          console.log(`${m.id}${' '.repeat(Math.max(1, 18 - m.id.length))}${m.titulo}`)
          console.log(`  fases: ${m.fases.map((f) => f.id).join(' → ')}`)
        }
        break
      }
      case 'mvp': {
        const r = exigeRaiz()
        const e = D.ler(r)
        const nome = val('--nome')
        const criterio = val('--criterio')
        if (!nome && !criterio) {
          console.log(`nome: ${e.mvp?.nome || '(sem nome)'}`)
          for (const c of e.mvp?.criterios || []) console.log(`  [${c.feito ? 'x' : ' '}] ${c.texto}`)
          break
        }
        const mvp = { ...e.mvp }
        if (nome) mvp.nome = nome
        if (criterio) mvp.criterios = [...(mvp.criterios || []), { texto: criterio, feito: false }]
        D.gravar(r, { ...e, mvp })
        /* CC-45: avisa, não recusa. Recusar quebraria o uso legítimo dele
           corrigindo o próprio MVP, e o caminho de recuperação quando a
           entrevista trava. Mas o defeito que originou o ticket foi um agente
           preenchendo os 7 critérios sozinho, então o aviso existe para o
           agente que chegou aqui pelo caminho errado. */
        console.log('\n⚠️  se isto não veio de uma resposta DELE, pare: o MVP não é seu para escrever.')
        console.log('   entreviste com: cc framework entrevista\n')
        mostrar(r)
        break
      }
      /* CC-68: os campos que os métodos `conserto` e `estudo` exigem. Sem
         comando, registrá-los seria editar `.framework/estado.json` à mão — e
         foi exatamente assim que eu burlei o próprio gate em 14/08. */
      case 'reproducao': {
        const r = exigeRaiz()
        const e = D.ler(r)
        const como = val('--como')
        const esperado = val('--esperado')
        if (!como && !esperado) {
          console.log(`como aparece: ${e.reproducao?.como || '(não registrado)'}`)
          console.log(`esperado:     ${e.reproducao?.esperado || '(não registrado)'}`)
          break
        }
        D.gravar(r, { ...e, reproducao: { ...e.reproducao, ...(como && { como }), ...(esperado && { esperado }) } })
        mostrar(r)
        break
      }
      case 'prova': {
        const r = exigeRaiz()
        const e = D.ler(r)
        const como = val('--como')
        if (!como && !has('--guardado')) {
          console.log(`prova:    ${e.prova?.como || '(não registrada)'}`)
          console.log(`guardado: ${e.prova?.guardado ? 'sim' : 'não'}`)
          break
        }
        D.gravar(r, { ...e, prova: { ...e.prova, ...(como && { como }), ...(has('--guardado') && { guardado: true }) } })
        mostrar(r)
        break
      }

      /* CC-133: a entrevista que conduz. Sem subcomando ela MOSTRA a próxima
         pergunta e para: quem responde é ele, e disparar a próxima sozinho
         seria transformar a conversa de volta em formulário. */
      case 'entrevista': {
        const r = exigeRaiz()
        const E = await import('./src/entrevista.mjs')
        const acao = positional[2]
        const e = D.ler(r)

        const mostrarProxima = (estado) => {
          const p = E.proxima(estado)
          if (!p) {
            console.log(`\nentrevista completa: ${E.progresso(estado).total} perguntas`)
            console.log(E.resumo(estado))
            const a = F.avaliar(estado.metodo, estado)
            if (a.pendencias?.length) a.pendencias.forEach((x) => console.log(`  ainda falta: ${x}`))
            else console.log(`  a fase ${a.tituloFase} está com tudo que precisa`)
            console.log('')
            return
          }
          console.log(`\n[${p.feitas + 1} de ${p.total}] ${p.header}`)
          console.log(`  ${p.pergunta}`)
          if (p.ajuda) console.log(`  (${p.ajuda})`)
          for (const o of p.opcoes || []) console.log(`    · ${o.valor.padEnd(11)} ${o.label} — ${o.descricao}`)
          if (p.pesquisavel) console.log(`\n  esta a IA pesquisa: node cc.mjs framework entrevista pesquisa ${p.id} "<o que achou>" --fonte <endereço>`)
          console.log(`\n  responder: node cc.mjs framework entrevista responder "<sua resposta>"\n`)
        }

        if (acao === 'responder') {
          const texto = positional.slice(3).join(' ')
          if (!texto) die('uso: node cc.mjs framework entrevista responder "<sua resposta>"')
          const atual = E.proxima(e)
          if (!atual) { console.log('a entrevista já acabou'); break }
          const res = E.responder(e, atual.id, texto)
          if (!res.ok) die(res.erro)
          D.gravar(r, res.estado)
          console.log(`${atual.header}: ${res.resposta.texto}`)
          if (!E.proxima(res.estado)) {
            const f = D.fecharEntrevista(r, res.estado, E.itensDoBacklog(res.estado))
            if (f.gravou?.ok) console.log(`backlog do projeto: ${f.gravou.novos.length} item(ns) novo(s) em docs/backlog.jsonl`)
          }
          mostrarProxima(res.estado)
          break
        }

        /* CC-1086: a sessão grava o que pesquisou, com fonte. Fica como palpite
           até ele confirmar (responder a mesma pergunta na tela ou aqui). */
        if (acao === 'pesquisa') {
          const id = positional[3]
          const achado = positional.slice(4).join(' ')
          const fontes = argv.flatMap((a, i) => (a === '--fonte' && argv[i + 1] ? [argv[i + 1]] : []))
          if (!id || !achado) die('uso: node cc.mjs framework entrevista pesquisa <id> "<o que achou>" --fonte <endereço> [--fonte <endereço>]')
          const res = E.responder(e, id, achado, { de: 'pesquisa', fontes })
          if (!res.ok) die(res.erro)
          D.gravar(r, res.estado)
          console.log(`${id} (achado da pesquisa, espera ele confirmar): ${res.resposta.texto}\n  fontes: ${res.resposta.fontes.join(', ')}`)
          mostrarProxima(res.estado)
          break
        }

        if (acao === 'desfazer') {
          const id = positional[3]
          if (!id) die('uso: node cc.mjs framework entrevista desfazer <id da pergunta>')
          const res = E.desfazer(e, id)
          if (!res.ok) die(res.erro)
          D.gravar(r, res.estado)
          console.log(`apagada: ${id}`)
          if (res.orfas.length) console.log(`saíram junto, porque só existiam por causa dela: ${res.orfas.join(', ')}`)
          mostrarProxima(res.estado)
          break
        }

        if (acao === 'resumo') {
          console.log('\n' + E.resumo(e) + '\n')
          break
        }

        mostrarProxima(e)
        break
      }

      /* CC-1085: os marcos da ideia viva, pela linha de comando.

         ⚠️ Todos leem com `{ sessao: null }` antes de gravar: escolha DELE não
         pode passar pela camada da sessão, senão `gravar()` restaura o modo e a
         gravação vira no-op calado (CLAUDE.md, "ler() COM sessão faz gravar()
         ignorar o modo"). E recusam em projeto de outro método, dizendo qual é:
         gravar `ideia` num `mvp-basico` criaria um campo que nenhum portão lê. */
      case 'marco':
      case 'virada':
      case 'semente':
      case 'rascunho':
      case 'matriz':
      case 'uso': {
        const r = exigeRaiz()
        const e = D.ler(r, { sessao: null })
        if (e.metodo !== 'ideia-viva') {
          die(`este projeto está no método ${e.metodo}, e "framework ${arg}" é do método ideia-viva\ntroque o método no painel (seletor de método) antes de usar`)
        }
        const agora = new Date().toISOString()
        const lista = (v) => String(v || '').split(';').map((t) => t.trim()).filter(Boolean)
        const gravarIdeia = (ideia) => D.gravar(r, { ...e, ideia: { ...e.ideia, ...ideia } })
        // Quem confirma, toca ou diz que alguém usou é ELE, nunca a sessão: igual ao aviso do `mvp`.
        const avisoDele = () => console.log('\n!! se isto não veio de uma resposta DELE, pare: marco não é seu para fechar.\n')

        if (arg === 'marco') {
          const M = F.METODOS[e.metodo]
          const a = F.avaliar(e.metodo, e)
          console.log(`marco ${a.indice + 1} de ${M.fases.length}: ${a.tituloFase}`)
          console.log(`  ${a.explica}`)
          M.fases.forEach((f, i) => {
            const marca = i < a.indice ? '[x]' : i === a.indice ? '[>]' : '[ ]'
            console.log(`  ${marca} ${i + 1}. ${f.titulo}${i === a.indice ? '   <- você está aqui' : ''}`)
          })
          if (a.pendencias.length) a.pendencias.forEach((p) => console.log(`  falta: ${p}`))
          else console.log(a.ultima ? '  portão aberto: não há marco depois deste' : '  portão aberto: pode avançar (framework avancar)')
          if (a.fase === 'matriz') {
            const palpite = F.palpiteDeMatriz(e)
            console.log(palpite.length
              ? `  palpite de matriz (só palpite, ele confirma): ${palpite.join('; ')}`
              : '  palpite de matriz: nenhum, porque ainda não houve virada')
          }
          const viradas = (e.historico || []).filter((h) => h.tipo === 'virada').length
          if (viradas) console.log(`  viradas registradas: ${viradas}`)
          break
        }

        if (arg === 'virada') {
          const v = F.virar(e, { saiu: lista(val('--saiu')), ficou: lista(val('--ficou')), motivo: val('--motivo'), quando: agora })
          if (!v.ok) die(`${v.erro}\nuso: node cc.mjs framework virada --saiu "a;b" --ficou "c;d" --motivo "..."`)
          D.gravar(r, v.estado)
          console.log(`virada registrada no marco ${v.estado.fase} (a fase não mudou)`)
          console.log(`  saiu: ${lista(val('--saiu')).join('; ') || '(nada)'}`)
          console.log(`  ficou: ${lista(val('--ficou')).join('; ') || '(nada)'}`)
          break
        }

        if (arg === 'semente') {
          const frase = positional.slice(2).join(' ').trim()
          if (!frase) { console.log(`frase: ${e.ideia?.frase || '(não registrada)'}`); break }
          gravarIdeia({ frase })
          console.log(`semente: ${frase}`)
          break
        }

        if (arg === 'rascunho') {
          const sub = positional[2]
          if (sub === 'tocou') {
            if (!e.ideia?.rascunho?.url) die('o rascunho ainda não tem endereço\nregistre com: node cc.mjs framework rascunho --url <endereço>')
            avisoDele()
            gravarIdeia({ rascunho: { ...e.ideia.rascunho, tocou: agora } })
            console.log(`rascunho tocado em ${agora}`)
            break
          }
          const url = val('--url')
          if (!url) {
            const rs = e.ideia?.rascunho
            console.log(`endereço: ${rs?.url || '(não registrado)'}`)
            console.log(`tocou:    ${rs?.tocou || 'não'}`)
            break
          }
          // Endereço novo zera o `tocou`: ele tocou no rascunho antigo, não neste.
          gravarIdeia({ rascunho: { url, tocou: null } })
          console.log(`rascunho: ${url}\n  falta ele tocar e dizer: node cc.mjs framework rascunho tocou`)
          break
        }

        if (arg === 'matriz') {
          if (positional[2] !== 'confirmar') {
            console.log(`matriz: ${(e.ideia?.matriz || []).join('; ') || '(vazia)'}`)
            console.log(`confirmada: ${e.ideia?.matrizConfirmada || 'não'}`)
            const palpite = F.palpiteDeMatriz(e)
            if (palpite.length) console.log(`palpite: ${palpite.join('; ')}`)
            console.log('confirmar: node cc.mjs framework matriz confirmar [--itens "a;b"]')
            break
          }
          const itens = val('--itens') ? lista(val('--itens')) : F.palpiteDeMatriz(e)
          if (!itens.length) die('não há matriz para confirmar: sem viradas não há palpite\ninforme os itens com: --itens "a;b"')
          avisoDele()
          gravarIdeia({ matriz: itens, matrizConfirmada: agora })
          console.log(`matriz confirmada: ${itens.join('; ')}`)
          break
        }

        // arg === 'uso'
        const quem = val('--quem')
        if (!quem) {
          const u = e.ideia?.usoReal
          console.log(u ? `usou: ${u.quem} em ${u.quando}` : 'uso real: não registrado\nregistre com: node cc.mjs framework uso --quem "..."')
          break
        }
        avisoDele()
        gravarIdeia({ usoReal: { quem, quando: agora } })
        console.log(`uso real: ${quem} em ${agora}`)
        break
      }

      case 'status':
      case undefined: {
        if (!raiz) { console.log('este projeto não tem framework ligado'); break }
        mostrar(raiz)
        break
      }
      default:
        die(`uso: node cc.mjs framework [status|iniciar|modo <nome>|entrevista|autorizar [alvo]|mvp|avancar|marco|virada|semente|rascunho|matriz|uso]`)
    }
    break
  }

  /* ===================== CC-187: um aparelho novo entra sozinho =====================
   *
   * Pedido dele: *"qualquer outro local que eu conecte meus agentes"*. Isso só
   * é verdade se ligar uma máquina nova não exigir uma pessoa com SSH: hoje o
   * caminho existe, e foi percorrido à mão, uma vez, por dentro da VPS.
   *
   * Três coisas e nenhuma a mais: como esta máquina se chama, para onde ela
   * empurra, e o token. O comando confirma na hora mandando um pacote de
   * verdade, porque configuração que só se prova amanhã não é configuração,
   * é esperança.
   */
  case 'federar': {
    const { readConfig } = await import('./src/config.mjs')
    const { setMaquina: gravarMaquina, setFederacao: gravarFederacao } = await import('./src/config.mjs')
    const sub = arg

    if (!sub || sub === 'status') {
      const cfg = readConfig()
      const f = cfg.federacao || {}
      console.log(`esta máquina : ${cfg.maquina?.nome || '(sem nome)'}${cfg.maquina?.id ? ` (${cfg.maquina.id})` : ''}`)
      console.log(`empurra para : ${f.enviarPara || '(ninguém)'}`)
      console.log(`token        : ${f.token ? `${f.token.slice(0, 4)}… (${f.token.length} caracteres)` : '(nenhum)'}`)
      if (!f.token || !f.enviarPara) {
        console.log('')
        console.log('para ligar esta máquina ao cockpit:')
        console.log('  cc federar ligar --para https://cockpit.exemplo.com --token <o token> [--nome "MEU PC"]')
        console.log('')
        console.log('o token é o mesmo do cockpit que recebe, na tela Remoto, campo "senha combinada".')
      }
      break
    }

    if (sub === 'desligar') {
      gravarFederacao({ token: '', enviarPara: '' })
      console.log('esta máquina parou de empurrar. O que já chegou lá continua lá.')
      break
    }

    /* CC-340: diferente de `desligar`, não mexe em token nem endereço. É o que
       a bandeja chama, porque ela não tem como pedir o token de volta. */
    if (sub === 'pausar') {
      gravarFederacao({ ativo: false })
      console.log('sincronização pausada. Token e endereço continuam gravados; `cc federar retomar` volta a empurrar.')
      break
    }
    if (sub === 'retomar') {
      const cfg = readConfig()
      if (!cfg.federacao?.token || !cfg.federacao?.enviarPara) {
        die('não há token nem endereço gravados. Use `cc federar ligar --para <url> --token <token>` primeiro.')
      }
      gravarFederacao({ ativo: true })
      console.log(`retomado: empurrando de novo para ${cfg.federacao.enviarPara}.`)
      break
    }

    if (sub !== 'ligar') {
      die('uso: cc federar [status]\n'
        + '     cc federar ligar --para <url> --token <token> [--nome "MEU PC"]\n'
        + '     cc federar pausar\n'
        + '     cc federar retomar\n'
        + '     cc federar desligar')
    }

    const para = val('--para', null)
    const token = val('--token', null)
    const nome = val('--nome', null)

    if (!para || !token) die('faltou --para <url do cockpit> ou --token <token>')
    if (!/^https?:\/\//i.test(para)) die(`--para precisa começar com http:// ou https://, recebi "${para}"`)

    if (nome) gravarMaquina({ nome })
    gravarFederacao({ token, enviarPara: para, ativo: true })

    /* A confirmação é o ponto do comando. Gravar e dizer "pronto" repetiria o
       defeito que este projeto passou o dia inteiro consertando: dizer que
       funcionou sem ter olhado. */
    const cfg = readConfig()
    console.log(`gravado: ${cfg.maquina?.nome || '(sem nome)'} empurra para ${cfg.federacao.enviarPara}`)
    console.log('conferindo com um envio de verdade…')
    const { montarPacote, enviar } = await import('./src/federacao.mjs')
    const { readJobs } = await import('./src/jobs.mjs')
    try {
      /* O pacote de conferência é o mesmo que o painel manda no ciclo normal,
         só que montado aqui: os jobs desta máquina e nada mais. Mandar um
         pacote vazio provaria só que o token passa, não que o dado chega. */
      const meus = readJobs()
      const r = await enviar({
        enviarPara: cfg.federacao.enviarPara,
        token: cfg.federacao.token,
        pacote: montarPacote({ maquina: cfg.maquina, jobs: meus }),
      })
      if (r?.ok) {
        console.log(`✓ chegou. Abra ${cfg.federacao.enviarPara} e esta máquina já aparece na lista.`)
      } else {
        console.log(`✗ não chegou: ${r?.erro || `resposta ${r?.status || 'sem status'}`}`)
        console.log('  o token e o endereço ficaram gravados. Confira o token no cockpit que recebe e rode de novo.')
        process.exitCode = 1
      }
    } catch (e) {
      console.log(`✗ não deu para enviar: ${e.message}`)
      console.log('  o token e o endereço ficaram gravados. Confira se o cockpit está no ar e rode de novo.')
      process.exitCode = 1
    }
    break
  }

  case 'status': {
    const d = describe()
    const s = await daemon.status(process.argv.includes('--port') ? port : daemon.portaDoPainel())
    console.log(`reporte global: ${d.global ? 'ligado' : 'desligado'}`)
    console.log(`projeto atual (${d.project}): ${d.projectEnabled ? 'ligado' : 'desligado'}`)
    if (d.disabledProjects.length) console.log(`desligados: ${d.disabledProjects.join(', ')}`)
    console.log(`autostart: ${s.installed ? s.autostart : 'não instalado'}`)
    /* CC-547: dentro da área isolada, "não respondeu" não quer dizer "caiu". */
    console.log(`painel: ${s.running ? `no ar em http://localhost:${s.port}` : s.isolada ? 'não dá para ver daqui: esta sessão roda numa área isolada da rede, e o painel pode estar no ar (confira em https://cockpit.carzo.com.br)' : 'fora do ar'}`)
    if (s.shortcut) console.log(`atalho: ${s.shortcut}`)
    break
  }

  case 'daemon': {
    switch (arg) {
      case 'install': {
        await perguntarPastas()
        const r = daemon.install({ port })
        const up = await daemon.ensureUp(port)
        console.log(`autostart: ${r.vbs}`)
        console.log(`atalho: ${r.shortcut || 'não criado (Desktop não encontrado)'}`)
        console.log(`painel: ${up.url}`)
        break
      }
      case 'uninstall': {
        await daemon.shutdown(port)
        const r = daemon.uninstall()
        for (const f of r.removed) console.log(`removido: ${f}`)
        if (!r.removed.length) console.log('nada pra remover')
        break
      }
      case 'restart': {
        await daemon.shutdown(port)
        const up = await daemon.ensureUp(port)
        console.log(`painel reiniciado: ${up.url}`)
        break
      }
      /* CC-351: instalar SUPERVISIONADO. O `install` acima continua sendo o
         atalho de logon, que funciona sem administrador e não vigia nada. */
      case 'servico': {
        const P = await import('./src/platform.mjs')
        if (!P.ehWindows) die('por enquanto só no Windows. Na VPS quem supervisiona é o systemd.')
        await perguntarPastas()
        const alvoScript = (await import('node:url')).fileURLToPath(import.meta.url)
        let r = P.instalarServicoWindows({ node: process.execPath, script: alvoScript, porta: port })

        /* CC-447: "Acesso negado" aqui não é erro de uso, é a política desta
           máquina: criar a Tarefa Agendada exige administrador mesmo para uma
           tarefa sem elevação nenhuma. Medido em 26/08.

           Até 30/08 a resposta era mandar ele abrir outro terminal e digitar um
           caminho de 60 caracteres, e ele não fez. O Windows sabe pedir a
           permissão sozinho, e a janela é a mesma que ele conhece. Só depois da
           tentativa normal falhar por permissão, e nunca de surpresa. */
        if (!r.ok && r.precisaAdmin) {
          console.log('\n  esta máquina exige permissão de administrador para criar a tarefa.')
          console.log('  vou pedir agora: uma janela do Windows vai aparecer, e é só confirmar.\n')
          const elev = P.pedirElevacao({ node: process.execPath, script: alvoScript, porta: port })
          if (elev.cancelado) {
            die('  você cancelou a janela de permissão, então nada mudou.\n'
              + '  para tentar de novo: node cc.mjs daemon servico')
          }
          if (!elev.ok) die(`  não consegui pedir a permissão: ${elev.erro}`)
          /* Confere o RESULTADO, e não o "aceitei": a janela pode ter sido
             confirmada e o comando de dentro falhar por outro motivo, e dizer
             "pronto" nesse caso seria a pior resposta possível. */
          const estado = P.estadoServicoWindows?.()
          if (!estado?.existe) die('  a permissão foi dada, mas a tarefa não apareceu. Rode `cc daemon servico` num terminal como administrador.')
          console.log(`\n  tarefa criada com a permissão que você deu (${estado.estado || 'pronta'})`)
          const up2 = await daemon.ensureUp(port)
          console.log(`  painel: ${up2.url}\n`)
          break
        }
        if (!r.ok) die(`não deu: ${r.erro}`)
        const up = await daemon.ensureUp(port)
        console.log(`\n  tarefa criada: ${r.tarefa}`)
        console.log(r.modo === 'boot'
          ? '  sobe com o Windows, antes de você entrar, e volta sozinha se cair.'
          : '  sobe quando você entra no Windows, e volta sozinha se cair.\n'
            + '  (o modo que sobe ANTES do logon precisa de administrador: rode este mesmo\n'
            + '   comando num terminal aberto como administrador para ganhar isso)');
        console.log(`  painel: ${up.url}\n`)
        break
      }
      /* O "reiniciar" da emergência: ele não pode ficar caçando `node.exe` no
         gerenciador de tarefas, que era exatamente a queixa. */
      case 'reiniciar': {
        const P = await import('./src/platform.mjs')
        if (!P.ehWindows) { await daemon.shutdown(port); const up = await daemon.ensureUp(port); console.log(`painel reiniciado: ${up.url}`); break }
        const r = P.reiniciarServicoWindows()
        if (!r.ok) die(`não deu: ${r.erro}`)
        const up = await daemon.ensureUp(port)
        console.log(`painel reiniciado pela tarefa: ${up.url}`)
        break
      }
      case 'status':
      case undefined: {
        const s = await daemon.status(port)
        const P = await import('./src/platform.mjs')
        /* O estado da TAREFA vai junto do estado do processo: sem isso, "o
           painel está no ar" não distingue quem tem supervisão de quem está de
           pé por sorte até a próxima queda. */
        const sup = P.ehWindows ? P.estadoServicoWindows() : null
        console.log(JSON.stringify({ ...s, supervisao: sup?.existe ? sup : 'não instalada (`cc daemon servico`)' }, null, 2))
        break
      }
      default:
        die(`subcomando desconhecido: daemon ${arg}`)
    }
    break
  }

  /**
   * CC-351: por que uma sessão que ele ABRIU não aparece no cockpit.
   *
   * Ele abriu o coepiloto no desktop, ficou trabalhando, e a sessão não apareceu
   * ativa na VPS. O empurrador estava vivo e mandando outras onze, então não é
   * rede nem serviço caído: é captura.
   *
   * Este comando mostra as DUAS fontes lado a lado, que é onde o defeito mora.
   * `todosOsJobs` junta os jobs de background com as sessões interativas, e
   * quando uma sessão tem as duas caras **a de background vence**. Se o job
   * congelou e o transcrito continua vivo, o painel exibe o congelado: a sessão
   * aparece como encerrada horas atrás enquanto ele digita nela.
   *
   * Só leitura. Não escreve nada, não mexe em `~/.claude/jobs`.
   */
  case 'sessoes': {
    const fsx = await import('node:fs')
    const px = await import('node:path')
    const osx = await import('node:os')
    const S = await import('./src/sessoes.mjs')
    const { readJobs } = await import('./src/jobs.mjs')

    const agora = Date.now()
    const min = (t) => Math.round((agora - t) / 60000)
    const horas = Number(positional[1]) || 3

    console.log(`\n  TRANSCRITOS mexidos nas últimas ${horas}h — é o que o painel deveria enxergar\n`)
    const vivos = new Map()
    let n = 0
    try {
      for (const d of fsx.readdirSync(S.PROJETOS_DIR)) {
        const dir = px.join(S.PROJETOS_DIR, d)
        let ehDir = false
        try { ehDir = fsx.statSync(dir).isDirectory() } catch { /* segue */ }
        if (!ehDir) continue
        for (const f of fsx.readdirSync(dir)) {
          if (!f.endsWith('.jsonl')) continue
          const a = px.join(dir, f)
          const st = fsx.statSync(a)
          if (agora - st.mtimeMs > horas * 3600e3) continue
          let cwd = '(sem cwd na cabeça: o painel descarta esta)'
          try {
            for (const l of fsx.readFileSync(a, 'utf8').split('\n').slice(0, 40)) {
              const o = JSON.parse(l)
              if (o.cwd) { cwd = o.cwd; break }
            }
          } catch { /* transcrito ilegível */ }
          const id = f.slice(0, 8)
          vivos.set(id, { min: min(st.mtimeMs), cwd })
          console.log(`  ${id}  mexido há ${String(min(st.mtimeMs)).padStart(4)}min  ${cwd}`)
          n++
        }
      }
    } catch (e) {
      console.log(`  não deu para ler ${S.PROJETOS_DIR}: ${e.message}`)
    }
    console.log(`  ${n} transcrito(s).`)

    console.log('\n  JOBS de background — quando o id bate, ESTE vence e mascara o de cima\n')
    let jobs = []
    try { jobs = readJobs() } catch (e) { console.log(`  não deu para ler: ${e.message}`) }
    let mascarados = 0
    for (const j of jobs) {
      const id = String(j.sessionId || j.id || '').slice(0, 8)
      const t = Number(j.updatedAt) || 0
      const vivo = vivos.get(id)
      /* O caso que interessa: o job diz que acabou e o transcrito diz que está
         sendo escrito agora. Cinco minutos de folga para não acusar diferença
         de relógio. */
      const mascara = vivo && (min(t) - vivo.min) > 5
      if (mascara) mascarados++
      console.log(`  ${id}  job parado há ${String(min(t)).padStart(4)}min  ${j.project || ''}`
        + (mascara ? `   <-- MASCARA uma sessão viva (transcrito de ${vivo.min}min)` : ''))
    }
    console.log(`  ${jobs.length} job(s) de background.`)

    console.log(mascarados
      ? `\n  ${mascarados} sessão(ões) VIVA(S) escondida(s) por job de background congelado.\n`
        + '  É a causa: o painel mostra o estado velho do job em vez do sinal do transcrito.\n'
      : '\n  Nenhuma sessão viva mascarada. Se mesmo assim falta alguma no cockpit,\n'
        + '  compare a lista de cima com o que a tela mostra: o que estiver aqui e não lá\n'
        + '  é problema de envio, não de captura.\n')
    break
  }

  case 'open': {
    const up = await daemon.ensureUp(port)
    daemon.openBrowser(up.url)
    console.log(up.url)
    break
  }

  /**
   * CC-352, a parte do PC: onde ficam os projetos DELE, e são várias pastas.
   *
   * Palavras dele em 25/08: *"é importante que o cockpit pergunte onde vai ser
   * a pasta de projetos (…) e ela pode adicionar múltiplas pastas também, caso
   * ela goste de trabalhar com projetos de música, projetos de outras coisas"*.
   *
   * Até aqui a pasta era só DESCOBERTA pelos diretórios dos jobs, com
   * `CC_PROJECTS_BASE` forçando quando preciso, e não havia lugar nenhum onde
   * ele escolhesse. Este comando é esse lugar no terminal; a bandeja
   * (`src/bandeja.ps1`) chama daqui, e o instalador pergunta na primeira vez.
   */
  case 'pastas': {
    const sub = arg
    // positional[0] é o próprio comando ("pastas"), [1] é o subcomando (`arg`)
    const alvo = positional[2]

    const mostrar = () => {
      const escolhidas = install.basesEscolhidas()
      const valendo = install.projectsBases()
      console.log('')
      if (escolhidas.length) {
        console.log('  as suas pastas de projeto:')
        for (const p of escolhidas) {
          const some = fs.existsSync(p) ? '' : '   (não existe agora — disco desligado?)'
          console.log(`    ${p}${some}`)
        }
      } else {
        console.log('  você ainda não escolheu nenhuma pasta.')
        console.log(`  por enquanto o painel adivinha pelos projetos onde você já rodou agente:`)
        for (const p of valendo) console.log(`    ${p}`)
      }
      if (process.env.CC_PROJECTS_BASE) {
        console.log(`\n  a variável CC_PROJECTS_BASE também está valendo: ${process.env.CC_PROJECTS_BASE}`)
      }
      console.log(`\n  adicionar: node cc.mjs pastas adicionar "D:\\caminho\\da\\pasta"`)
      console.log(`  remover:   node cc.mjs pastas remover "D:\\caminho\\da\\pasta"\n`)
    }

    if (!sub) { mostrar(); break }
    if (sub === 'adicionar') {
      if (!alvo) die('uso: node cc.mjs pastas adicionar "<caminho da pasta>"')
      const r = install.adicionarBase(alvo)
      if (!r.ok) die(r.erro)
      console.log(r.jaTinha ? 'essa pasta já estava na lista' : `pasta adicionada: ${path.resolve(alvo)}`)
      mostrar()
      break
    }
    if (sub === 'remover') {
      if (!alvo) die('uso: node cc.mjs pastas remover "<caminho da pasta>"')
      const r = install.removerBase(alvo)
      if (!r.ok) die(r.erro)
      console.log(`pasta removida: ${path.resolve(alvo)}`)
      if (r.voltouPraAutomatico) console.log('a lista ficou vazia, então o painel volta a adivinhar sozinho')
      mostrar()
      break
    }
    die('uso: node cc.mjs pastas [adicionar|remover] "<caminho>"')
    break
  }

  /**
   * CC-439: a versão que RODA, separada da que se edita.
   *
   * Pedido dele em 30/08: *"quero que isso pare de ser um produto que eu vou
   * criar todo dia (…) ter ele instalado na mesma versão na VPS e no PC"*. A
   * causa não era falta de instalador, era o comando instalado ser um atalho
   * para a pasta de obras: uma linha errada salva às 15h derruba o painel dele
   * às 15h, e não existe versão de ontem para voltar.
   */
  /**
   * CC-441: o cockpit abre como PROGRAMA, não como aba.
   *
   * Ele pediu duas vezes, e cobrou a segunda: *"queria fechar um programa no
   * desktop que funcionasse como um programa"*. Janela própria, sem barra de
   * endereço e sem abas, usando o Edge ou o Chrome que a máquina já tem. Zero
   * download e zero dependência nova, que foi a razão de ele recusar o Electron.
   *
   * Sobe o painel antes se ele estiver fora do ar, então este é o único comando
   * que ele precisa saber para usar o cockpit.
   */
  case 'app': {
    const P = await import('./src/platform.mjs')
    const { readConfig: lerCfg } = await import('./src/config.mjs')

    /* CC-443: o programa abre o cockpit COMPLETO, não o retrato desta máquina.
     *
     * Pergunta dele em 30/08: *"se eu abrir o cockpit por esse programa ele
     * abre o exato mesmo cockpit da vps?"*. Medido na hora: **não**. O painel
     * local mostrava UMA máquina, esta, porque a conexão tem um sentido só (o
     * PC empurra, a VPS junta) e a pasta de pacotes recebidos nem existe aqui.
     *
     * Então o programa passa a abrir o endereço para onde esta máquina reporta,
     * onde o trabalho de todas elas está junto. O painel local continua
     * existindo e vira o plano B: sem internet, ou com a VPS fora do ar, ele
     * abre o daqui e DIZ que abriu o daqui. Sem essa frase, ele olharia uma
     * tela com uma máquina só achando que está vendo tudo, que é pior do que
     * não abrir.
     */
    const forcarLocal = has('--local')
    const alvoRemoto = forcarLocal ? null : (lerCfg().federacao?.enviarPara || null)

    /** No ar é qualquer resposta do servidor, inclusive a que pede senha: `401`
     *  quer dizer que ele está de pé e vai pedir login na janela, que é o certo
     *  para um painel exposto na internet. Só falta de resposta conta como fora. */
    const respondeu = async (url) => {
      try {
        const r = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(6000) })
        return r.status > 0
      } catch { return false }
    }

    let url = null
    let onde = ''
    if (alvoRemoto && await respondeu(alvoRemoto)) {
      url = alvoRemoto
      onde = 'o cockpit inteiro, com todas as máquinas'
    } else {
      const up = await daemon.ensureUp(port)
      url = up.url
      onde = alvoRemoto
        ? 'SÓ ESTA MÁQUINA: o cockpit de fora não respondeu agora'
        : 'só esta máquina (nenhum cockpit de fora configurado)'
    }

    const r = P.abrirComoApp(url)
    if (r.ok) {
      console.log(`\n  cockpit aberto em janela própria`)
      console.log(`  ${onde}`)
      console.log(`  ${url}\n`)
      break
    }
    /* Falha em voz alta, e ainda assim abre: ficar sem o painel porque a janela
       bonita não deu certo seria trocar o que ele precisa pelo enfeite. */
    console.error(`\n  não consegui abrir em janela própria: ${r.erro}`)
    console.error(r.caiuNaAba
      ? `  abri numa aba comum: ${url}\n`
      : `  e nem numa aba. Abra à mão: ${url}\n`)
    break
  }

  /**
   * `cc maquina`: o framework está ativo AQUI?
   *
   * Nasceu da pergunta dele em 11/09 (*"o framework tá funcionando no desktop
   * também?"*), que ninguém conseguia responder sem uma tarde de medição. A
   * resposta honesta era não, e de três jeitos diferentes, nenhum com erro na
   * tela.
   *
   * Sem argumento só OLHA. `ligar` age, e tem ensaio (`--ensaio`) porque mexer
   * no `settings.json` dele sem mostrar antes é o tipo de coisa que ele precisa
   * ver acontecer.
   */
  /**
   * `cc backlog`: o backlog em dado, pelo terminal.
   *
   * Existe porque o backlog virou dado em 11/09 e sem comando ele seria peça
   * inalcançável: dado que só se edita abrindo o `.jsonl` na mão é pior que a
   * prosa que ele substituiu. A pergunta final deste projeto é sempre a mesma,
   * *por onde ele chega nela*, e a resposta é aqui.
   *
   * `fechar` recusa sem `--prova`, e a recusa vem do próprio `backlog.mjs`:
   * é trava, não lembrete.
   */
  /**
   * `cc regras`: o que esta máquina DECLARA para as outras obedecerem.
   *
   * Plano de Unificação, aprovado por ele em 11/09: *"a VPS decide a regra e o
   * PC executa o que ela mandou na última sincronia"*. As cinco ações que já
   * existiam eram EVENTO (acontecem uma vez, quando ele clica); isto é ESTADO
   * (vale sempre, e quem divergir volta na sincronia seguinte).
   *
   * Sem comando, seria peça inalcançável, que é o defeito que este projeto mais
   * repete: declaração que só se escreve editando JSON à mão não vale nada.
   */
  /**
   * `cc sincronia`: o ciclo de 30 segundos está rodando AGORA?
   *
   * Pergunta dele em 11/09, e ela é a pergunta certa: *"eu acredito que esse
   * sistema que verifica a cada 30 segundos exista, mas onde ele tá, como eu
   * garanto que funciona?!"*.
   *
   * Antes disto, a resposta exigia ler código ou confiar em mim. A trava do
   * ciclo é discreta e vale a pena saber: ele SÓ LIGA quando há endereço e
   * senha configurados (`web.mjs`, no fim do `subir()`), e sem isso não existe
   * erro, não existe aviso, e o painel funciona igual.
   *
   * `--esperar` fica olhando até ver o próximo empurrão acontecer, que é a
   * única prova que não depende de acreditar em mim: ele vê o relógio andar.
   */
  case 'sincronia': {
    const alvo = `http://localhost:${port}/api/federacao`
    const esperar = argv.includes('--esperar')
    const buscar = async () => {
      const r = await fetch(alvo)
      if (!r.ok) throw new Error(`o painel respondeu ${r.status}`)
      return r.json()
    }

    let d
    try { d = await buscar() } catch (e) {
      console.log(`\n  não consegui falar com o painel em ${alvo}`)
      console.log(`  ${e.message}\n  O painel está no ar? \`cc\` sobe ele.\n`)
      break
    }

    const f = d.empurrando || {}
    /* `token` só vai para a página do navegador (mesma origem); para o terminal o painel entrega `configurada`.
       Ler `token` aqui dava "NÃO está ligado" com tudo ligado (medido em 22/12). */
    const temConfig = Boolean(d.configurada && d.enviandoPara)
    console.log('')
    if (!temConfig) {
      console.log('  ⛔ o ciclo de 30 segundos NÃO está ligado nesta máquina.')
      console.log(`     endereço: ${d.enviandoPara || 'não configurado'}   senha: ${d.configurada ? 'ok' : 'não configurada'}`)
      console.log('\n  Ele só liga com os dois. Sem isso não há erro nem aviso: o painel funciona igual,')
      console.log('  e nada viaja. Configurar: node cc.mjs federar <endereço> <senha>\n')
      break
    }
    if (d.ativo === false) {
      console.log('  ⏸ a sincronia está PAUSADA por você (a bandeja pausa sem apagar a senha).')
      console.log('     retomar: pelo ícone na bandeja, ou POST /api/federacao/retomar\n')
      break
    }

    const idade = f.em ? Math.round((Date.now() - f.em) / 1000) : null
    console.log(`  ligada, mandando para ${d.enviandoPara}`)
    console.log(`  último envio: ${f.em ? new Date(f.em).toLocaleTimeString('pt-BR') : 'nenhum ainda'}${idade != null ? `, há ${idade}s` : ''}`)
    console.log(`  deu certo: ${f.ok ? 'sim' : 'NÃO'}${f.erro ? `  (${String(f.erro).slice(0, 70)})` : ''}`)
    console.log(`  levou: ${f.jobs ?? '?'} sessões`)
    /* 90 segundos é três ciclos: um atraso pontual não pode virar alarme, e
       três seguidos já não são acaso. */
    if (idade != null && idade > 90) {
      console.log(`\n  ⚠️ passou de três ciclos sem envio. O painel pode ter sido reiniciado, ou a outra ponta está fora.`)
    }
    console.log('')

    if (!esperar) {
      console.log('  para VER acontecer, sem acreditar em mim: node cc.mjs sincronia --esperar\n')
      break
    }

    console.log('  esperando o próximo envio (até 70 segundos)...')
    const antes = f.em
    const ate = Date.now() + 70_000
    while (Date.now() < ate) {
      await new Promise((s) => setTimeout(s, 3000))
      let agora
      try { agora = await buscar() } catch { continue }
      const e = agora.empurrando || {}
      if (e.em && e.em !== antes) {
        console.log(`\n  ✅ empurrou de novo às ${new Date(e.em).toLocaleTimeString('pt-BR')}, ${antes ? `${Math.round((e.em - antes) / 1000)}s depois do anterior` : 'o primeiro desde que o painel subiu'}.`)
        console.log(`     ${e.ok ? 'deu certo' : 'FALHOU: ' + (e.erro || 'sem motivo')}, com ${e.jobs ?? '?'} sessões.\n`)
        break
      }
      process.stdout.write('.')
    }
    if (Date.now() >= ate) console.log('\n\n  ⚠️ 70 segundos e nenhum envio novo. O ciclo devia ser de 30s: algo está errado.\n')
    break
  }

  case 'regras': {
    const R = await import('./src/regras.mjs')
    const sub = arg
    const valorDe = (nome) => {
      const i = argv.indexOf(`--${nome}`)
      return i >= 0 ? argv[i + 1] : null
    }

    if (sub === 'declarar') {
      const maquina = valorDe('maquina')
      const projeto = valorDe('projeto')
      if (!maquina || !projeto) {
        console.log('\n  uso: node cc.mjs regras declarar --maquina <nome> --projeto <nome> [--modo <m>] [--ligado sim|nao]\n')
        break
      }
      const regras = {}
      if (valorDe('modo')) regras.modo = valorDe('modo')
      if (valorDe('ligado')) regras.ligado = valorDe('ligado') === 'sim'
      if (valorDe('metodo')) regras.metodo = valorDe('metodo')
      const { MODOS } = await import('./src/framework.mjs')
      const { MODULOS } = await import('./src/hooksCatalogo.mjs')
      const r = R.declarar({ maquina, projeto, regras }, { modos: Object.keys(MODOS || {}), modulos: Object.keys(MODULOS || {}) })
      console.log('')
      console.log(r.ok
        ? `  declarado para ${maquina} / ${projeto}: ${JSON.stringify(r.regras)}\n  vale na próxima sincronia daquela máquina.\n`
        : `  recusado: ${r.erro}\n`)
      break
    }

    if (sub === 'esquecer') {
      const maquina = valorDe('maquina')
      const projeto = valorDe('projeto')
      if (!maquina || !projeto) { console.log('\n  uso: node cc.mjs regras esquecer --maquina <nome> --projeto <nome>\n'); break }
      R.esquecer({ maquina, projeto })
      console.log(`\n  esqueci a declaração de ${maquina} / ${projeto}. Aquela máquina para de ser corrigida.\n`)
      break
    }

    if (sub === 'aplicadas') {
      const linhas = R.aplicadas({ limite: Number(valorDe('limite')) || 20 })
      console.log('')
      if (!linhas.length) { console.log('  nenhuma regra foi aplicada por declaração ainda.\n'); break }
      for (const l of linhas) {
        const oque = l.campo === 'modulo' ? `módulo ${l.modulo}` : l.campo
        console.log(`  ${String(l.em || '').slice(0, 16).replace('T', ' ')}  ${String(l.projeto).padEnd(18)} ${String(oque).padEnd(10)} ${l.de} → ${l.para}   (de ${l.de_maquina || '?'})`)
      }
      console.log('')
      break
    }

    const tudo = (() => { try { return JSON.parse(fs.readFileSync(R.arquivoDeclaracoes(), 'utf8')) } catch { return {} } })()
    console.log('')
    const maquinas = Object.keys(tudo)
    if (!maquinas.length) {
      console.log('  esta máquina não declara regra nenhuma para as outras.')
      console.log('\n  declarar: node cc.mjs regras declarar --maquina <nome> --projeto <nome> --modo <m>')
      console.log('  o que já foi aplicado por declaração: node cc.mjs regras aplicadas\n')
      break
    }
    for (const m of maquinas) {
      console.log(`  ${m}`)
      for (const [p, d] of Object.entries(tudo[m])) {
        console.log(`    ${p.padEnd(20)} ${JSON.stringify(d.regras)}   declarado em ${String(d.em).slice(0, 16).replace('T', ' ')}`)
      }
      console.log('')
    }
    console.log('  o que já foi aplicado: node cc.mjs regras aplicadas')
    console.log('')
    break
  }

  /**
   * `cc caixa`: a caixa de entrega do projeto onde o comando roda.
   *
   * Pedido dele em 16/12: trabalhar por entrega que ele testa no mesmo dia, em
   * vez de uma lista que só cresce. O desenho está em `docs/produto/CAIXAS.md`.
   *
   * Sem subcomando mostra a caixa, que é o uso de todo dia: a sessão pergunta
   * "o que estou entregando" antes de escolher o que fazer.
   */
  case 'caixa': {
    const CX = await import('./src/caixaEntrega.mjs')
    const sub = arg
    const valorDe = (nome) => {
      const i = argv.indexOf(`--${nome}`)
      return i >= 0 ? argv[i + 1] : null
    }
    const dir = process.cwd()
    const diga = (r) => {
      if (!r.ok) { console.log(`  recusado: ${r.erro}`); process.exitCode = 1; return }
      console.log(`  ${CX.resumo(r.caixa)}`)
    }

    if (sub === 'abrir') {
      diga(CX.abrir(dir, {
        titulo: argv[argv.indexOf('abrir') + 1],
        prova: valorDe('prova'),
        itens: (valorDe('itens') || '').split(',').map((s) => s.trim()).filter(Boolean),
      }))
    } else if (sub === 'entregar') {
      diga(CX.entregar(dir))
    } else if (sub === 'fechar') {
      diga(CX.fechar(dir, { nota: valorDe('nota') || '' }))
    } else if (sub === 'devolver') {
      diga(CX.devolver(dir, { fala: valorDe('fala') || '' }))
    } else if (sub === 'todas') {
      const lista = CX.todas()
      if (!lista.length) console.log('  nenhum projeto tem caixa ainda')
      for (const c of lista) console.log(`  ${c.projeto.padEnd(18)} ${CX.resumo(c.aberta)}`)
    } else {
      const { aberta, fechadas } = CX.ler(dir)
      console.log(`  ${CX.resumo(aberta)}`)
      if (aberta?.itens?.length) console.log(`  itens: ${aberta.itens.join(', ')}`)
      if (aberta?.voltas?.length) console.log(`  voltou ${aberta.voltas.length}x; a última: "${aberta.voltas.at(-1).fala}"`)
      console.log(`  fechadas: ${fechadas.length}`)
      if (!aberta) console.log('\n  abrir: cc caixa abrir "o que muda para ele" --prova "o que ele vê ao testar" --itens CC-1,CC-2')
    }
    break
  }

  case 'backlog': {
    const B = await import('./src/backlog.mjs')
    /* CC-989, relato da sessão do dengonator (DN-61): o aviso de modelo só saía na abertura e na compactação da sessão,
       e chegou com a tarefa já andando e o código mexido. Agora sai na hora em que a tarefa entra em andamento. */
    const avisoDeModelo = async (i) => {
      if (i?.estado !== 'EM') return
      try {
        const MO = await import('./src/modelo.mjs')
        const o = MO.orientar(i, MO.modeloDaSessao({ transcript_path: (await import('./src/custoItem.mjs')).transcritoDe(process.env.CLAUDE_CODE_SESSION_ID) }, process.cwd()))
        if (o && o.acao && o.acao !== 'seguir') console.log(`  MODELO: ${o.texto}\n`)
      } catch { /* aviso nunca impede mover */ }
    }
    const sub = arg
    const valorDe = (nome) => {
      const i = argv.indexOf(`--${nome}`)
      return i >= 0 ? argv[i + 1] : null
    }

    if (sub === 'migrar') {
      const M = await import('./src/migrarBacklog.mjs')
      const ensaio = argv.includes('--ensaio')
      const r = M.migrar(process.cwd(), { ensaio, forcar: argv.includes('--forcar') })
      console.log('')
      if (!r.ok) {
        console.log(`  não migrei: ${r.motivo}`)
        console.log('\n  começar um backlog do zero: node cc.mjs backlog novo "<primeiro item>"\n')
        break
      }
      console.log(`  ${r.total} itens (${r.abertos} abertos, ${r.fechados} fechados)`)
      console.log(ensaio ? '\n  foi ensaio: nada escrito. Valendo, tire o --ensaio.\n' : `\n  gravado em ${r.destino}\n  o ROADMAP.md em prosa continua onde estava.\n`)
      break
    }

    /* CC-916: emenda = ideia nova no meio do projeto. Entra no trecho onde o projeto está
       (ou na --frente dada), como ideia (B0), marcada, com as palavras dele em --citacao. */
    if (sub === 'emenda') {
      const depois = argv.slice(argv.indexOf(sub) + 1)
      const ate = depois.findIndex((a) => a.startsWith('--'))
      const intencao = (ate === -1 ? depois : depois.slice(0, ate)).join(' ')
      if (!intencao) {
        console.log('\n  uso: node cc.mjs backlog emenda "a ideia, em uma frase" --citacao "as palavras dele" \\')
        console.log('         --natureza PED|DEF|DEC|MED|DOC --area dado|tela|agente|maquinas|trava|texto --tamanho P|M|G \\')
        console.log('         --pronto "o que se observa quando estiver feito" --conferir auto:...|olho:...|dele:... [--frente x] [--melhora <ID>] [--lugar agora|dia|sprint|backlog|fora]\n')
        break
      }
      try {
        const E = await import('./src/emenda.mjs')
        const i = E.emendar(process.cwd(), {
          intencao, frente: valorDe('frente') || undefined, natureza: valorDe('natureza') || 'PED', area: valorDe('area'),
          tamanho: valorDe('tamanho') || 'M', pronto: valorDe('pronto'), conferir: valorDe('conferir'), citacao: valorDe('citacao'),
          lugar: valorDe('lugar') || undefined, melhora: valorDe('melhora') || undefined, risco: valorDe('risco') || undefined,
        })
        console.log(`\n  ${i.id}  emenda no trecho "${i.frente}"${valorDe('melhora') ? ` (melhora ${valorDe('melhora')})` : ''}: ${B.comoSeLe(i)}`)
        if (i.lugar) console.log(`  lugar: ${B.rotuloDoLugar(i)}${i.estado === 'B1' ? ', já na fila' : ', guardada fora da fila'}\n`)
        else {
          // CC-958: sem lugar, a ideia fica fora da fila, e a sessão pergunta a ele com a sugestão primeiro
          const s = E.sugerirLugar(i, { itens: B.ler().itens, sprint: B.sprintAtualIds(process.cwd()) })
          const q = E.opcoesDaPergunta(s.onde); const rot = (c) => B.LUGARES.find((l) => l.codigo === c).rotulo
          console.log(`  sem lugar: ficou como ideia, fora da fila.\n  sugestão: ${rot(s.onde)} (${s.porque})`)
          console.log(`  pergunte no AskUserQuestion, nesta ordem: ${q.opcoes.map((c, k) => rot(c) + (k ? '' : ' (Recomendado)')).join(', ')}; e escreva na pergunta: "${rot(q.noTexto)}: responda no campo livre"`)
          console.log(`  depois grave: node cc.mjs backlog lugar ${i.id} <agora|dia|sprint|backlog|fora>\n`)
        }
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`) }
      break
    }

    if (sub === 'novo' || sub === 'abrir') {
      /* O texto solto vira a INTENÇÃO, não mais o título: decisão dele em
         11/09, quando o item deixou de ser prosa. O título continua sendo
         escrito a partir dela, para quem lê o arquivo fora do painel. */
      /* Para na PRIMEIRA opção: `filter` sobre tudo pegava também os valores
         das opções, e a intenção saía com 220 caracteres de `--pronto` e
         `--conferir` colados dentro. */
      const depois = argv.slice(argv.indexOf(sub) + 1)
      const ateAOpcao = depois.findIndex((a) => a.startsWith('--'))
      const intencao = (ateAOpcao === -1 ? depois : depois.slice(0, ateAOpcao)).join(' ')
      if (!intencao) {
        console.log('\n  uso: node cc.mjs backlog novo "o que precisa ser feito" \\')
        console.log('         --natureza DEF|PED|DEC|MED|DOC   o que é')
        console.log('         --area dado|tela|agente|maquinas|trava|texto')
        console.log('         --tamanho P|M|G')
        console.log('         --pronto "o que se observa quando estiver feito"')
        console.log('         --conferir auto:<comando> | olho:<o que olhar> | dele:<o que confirmar>')
        console.log('         --frente <cockpit|coderoom|framework|travas|projetos|fundacao|sincronia|padrao|maquinas>   (catálogo: src/frentes.mjs)\n         [--trava dele|item:CC-nnn|mundo:<o quê>]  [--risco local|compartilhado|cliente]\n')
        break
      }
      try {
        const i = B.acrescentar({
          // CC-956: o código do PRÓPRIO projeto; sem isto caía no padrão "CC" (o do painel) em qualquer projeto
          prefixo: B.prefixoDoProjeto(B.ler().itens, process.cwd()),
          intencao,
          frente: valorDe('frente') || 'sem frente',
          estado: valorDe('estado') || 'B1',
          peso: Number(valorDe('peso')) || null,
          origem: 'felipe',
          natureza: valorDe('natureza'),
          area: valorDe('area'),
          tamanho: valorDe('tamanho'),
          pronto: valorDe('pronto'),
          conferir: valorDe('conferir'),
          trava: valorDe('trava'),
          risco: valorDe('risco'),
          lugar: valorDe('lugar') ? { onde: valorDe('lugar'), em: new Date().toISOString() } : undefined, // CC-958
          // 01/10: `--citacao` era aceito no uso e nunca lido; as palavras dele se perdiam
          citacao: valorDe('citacao'),
          // padrão de projeto (01/10): micro tarefa nasce filha de um item
          pai: valorDe('pai'),
          /* `--antigo` é a única porta para gravar fora do formato, e existe
             para a migração do que já estava em prosa. */
          permitirAntigo: argv.includes('--antigo'),
        })
        console.log(`\n  ${i.id}  ${B.comoSeLe(i)}\n`)
        await avisoDeModelo(i)
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`) }
      break
    }

    /* CC-838 (Nisaba): roda a conferência automática da tarefa (lista fechada)
       e, se passar, fecha com a prova do robô. Reprovou: vai para o diário. */
    if (sub === 'conferir') {
      const id = argv[argv.indexOf(sub) + 1]
      if (!id) { console.log('\n  uso: node cc.mjs backlog conferir <ID>\n'); break }
      const Cf = await import('./src/conferencia.mjs')
      const item = B.ler().itens.find((x) => x.id === id)
      if (!item) { console.log(`\n  não achei ${id}\n`); break }
      const c = Cf.lerConferencia(item.conferir)
      if (!c.conhecido) { console.log(`\n  ${id} não tem conferência que o robô possa rodar: ${c.motivo}\n`); break }
      const r = await Cf.rodarConferencia(process.cwd(), c)
      if (!r.ok) { B.registrar([{ tipo: 'robo', id, ok: false, texto: r.erro }]); console.log(`\n  ${id} reprovado pelo robô:\n  ${r.erro.split('\n').join('\n  ')}\n`); process.exitCode = 1; break }
      try {
        B.mover(id, 'OK', { prova: r.prova }); console.log(`\n  ${id} → fechado (${r.prova})\n`)
        /* CC-1040: o roadmap é GERADO do backlog, e o teste do painel exige que bata. Fechar um item sem regerar deixava o
           roadmap velho, e a conferência SEGUINTE (que roda esse teste) reprovava por isso: conferir vários itens em
           sequência derrubava os outros. */
        try { B.regerarRoadmap(process.cwd()) } catch { /* projeto sem roadmap gerado: nada a regerar */ }
        try { (await import('./src/custoItem.mjs')).marcar(id, 'OK') } catch { /* medir nunca impede fechar */ }
      } catch (e) { console.log(`\n  passou no robô, mas não fechou: ${e.message}\n`) }
      break
    }

    /* CC-836 (Nisaba): o debate mora dentro da tarefa.
         backlog debate CC-x "texto" [--de felipe|agente|robo] [--tipo fala|decisao|nota]
         backlog historia CC-x */
    if (sub === 'debate' || sub === 'historia') {
      const id = argv[argv.indexOf(sub) + 1]
      if (!id) { console.log(`\n  uso: node cc.mjs backlog ${sub} <ID>${sub === 'debate' ? ' "texto" [--de felipe] [--tipo fala|decisao|nota]' : ''}\n`); break }
      try {
        if (sub === 'debate') {
          const depois = argv.slice(argv.indexOf(id) + 1)
          const ate = depois.findIndex((a) => a.startsWith('--'))
          B.debater(id, (ate === -1 ? depois : depois.slice(0, ate)).join(' '), { de: valorDe('de') || 'felipe', tipo: valorDe('tipo') || 'fala' })
          console.log(`\n  registrado no diário de ${id}\n`)
        } else {
          /* 07/10: `historia <ID> --nota "..."` era ignorado calado, e a decisão dele sobre o CC-960 se perdeu assim */
          if (argv.length > argv.indexOf(id) + 1) { console.log(`\n  historia só lê. Para gravar: node cc.mjs backlog debate ${id} "texto" --tipo nota|fala|decisao\n`); process.exitCode = 1; break }
          const h = B.historia(id)
          console.log(`\n  ${id}: ${h.length} evento(s)\n`)
          for (const e of h) {
            const quando = String(e.em).slice(0, 16).replace('T', ' ')
            const o_que = e.tipo === 'estado' ? `${e.de} > ${e.para}${e.porque ? ': ' + e.porque : ''}`
              : e.tipo === 'criada' ? `criada${e.pai ? ' como micro tarefa de ' + e.pai : ''}${e.texto ? ': "' + e.texto + '"' : ''}`
              : e.tipo === 'medida' ? `medida: ${e.estado} ${e.tokens} tokens (sessão ${String(e.sessao).slice(0, 8)})`
              : `${e.de || ''} (${e.tipo}): ${e.texto}`
            console.log(`  ${quando}  ${e.id}  ${o_que}`)
          }
          console.log('')
        }
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`) }
      break
    }

    /* Padrão de projeto (01/10): divide um item em micro tarefas filhas. Recebe
       um JSON (texto ou caminho de arquivo): [{"intencao","pronto","conferir"}].
       É o caminho do maestro e de quem planeja à mão. */
    if (sub === 'dividir') {
      const id = argv[argv.indexOf(sub) + 1]
      const fonte = valorDe('json')
      if (!id || !fonte) { console.log('\n  uso: node cc.mjs backlog dividir CC-nnn --json \'[{"intencao":"...","pronto":"...","conferir":"auto:..."}]\'  (ou caminho de arquivo)\n'); break }
      try {
        const lista = JSON.parse(fs.existsSync(fonte) ? fs.readFileSync(fonte, 'utf8') : fonte)
        for (const t of lista) {
          const f = B.acrescentar({ prefixo: B.prefixoDoProjeto(B.ler().itens, process.cwd()), pai: id, origem: 'agente', estado: 'B1', intencao: t.intencao || t.titulo, pronto: t.pronto, conferir: t.conferir || 'auto:npm test' })
          console.log(`  ${f.id}  ${f.intencao}`)
        }
        const a = B.andamento(B.ler().itens, id)
        console.log(`\n  ${id}: ${a.feitas} de ${a.total} micro tarefas\n`)
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`) }
      break
    }

    /* CC-958: o lugar do item na fila. Sem o lugar, mostra o atual e a sugestão. */
    if (sub === 'lugar') {
      const id = argv[argv.indexOf(sub) + 1]; const onde = argv[argv.indexOf(sub) + 2]
      if (!id || id.startsWith('--')) { console.log('\n  uso: node cc.mjs backlog lugar <ID> [agora|dia|sprint|backlog|fora|nenhum]\n'); break }
      try {
        if (!onde) {
          const E = await import('./src/emenda.mjs'); const itens = B.ler().itens; const i = itens.find((x) => x.id === id)
          if (!i) throw new Error(`não achei ${id}`)
          const s = E.sugerirLugar(i, { itens, sprint: B.sprintAtualIds(process.cwd()) })
          console.log(`\n  ${id}: ${B.rotuloDoLugar(i) || 'sem lugar'}\n  sugestão: ${B.LUGARES.find((l) => l.codigo === s.onde).rotulo} (${s.porque})\n`)
          break
        }
        const i = B.porNoLugar(id, onde)
        console.log(`\n  ${i.id} vai para: ${B.rotuloDoLugar(i) || 'sem lugar, na ordem do Caminho'}${i.estado === 'B1' ? ' (definida, na fila)' : ''}\n`)
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`); process.exitCode = 1 }
      break
    }

    /* CC-557: a fila do agente (especificação primeiro). */
    if (sub === 'fila') {
      const f = B.filaDoAgente(B.ler().itens, { sprint: B.sprintAtualIds(process.cwd()) })
      if (argv.includes('--json')) { console.log(JSON.stringify({ sozinho: f.sozinho.map((x) => x.id), semEspec: f.semEspec.map((x) => x.id), dele: f.dele.map((x) => x.id) })); break }
      const MO = await import('./src/modelo.mjs')
      const pede = (x) => { const m = MO.indicado(x); return m?.modelo ? `  (${MO.rotuloModelo(m.modelo)}, ${MO.rotuloEsforco(m.esforco)})` : '' }
      const linha = (x) => `    ${x.id.padEnd(9)} ${x.titulo.slice(0, 60)}${B.rotuloDoLugar(x) ? `  [${B.rotuloDoLugar(x)}]` : ''}${pede(x)}`
      console.log('\n  ordem do Caminho: andando, agora, fim do dia, sprint atual, fim do sprint, próximos sprints, fim do backlog (fora do MVP não entra)')
      console.log(`\n  faço sozinho (${f.sozinho.length}): pronto escrito e conferência minha, sem trava dele`)
      f.sozinho.slice(0, 15).forEach((x) => console.log(linha(x)))
      console.log(`\n  sem especificação (${f.semEspec.length}): especificar antes de fazer`)
      f.semEspec.slice(0, 15).forEach((x) => console.log(linha(x)))
      console.log(`\n  espera ele (${f.dele.length})`)
      f.dele.slice(0, 15).forEach((x) => console.log(linha(x)))
      console.log('\n  especificar: node cc.mjs backlog especificar <ID> --pronto "o que é pronto" --conferir "auto:como confiro"\n')
      break
    }
    /* CC-973: o modelo e o esforço que a tarefa pede, por critério escrito, e o ajuste dele. */
    if (sub === 'modelo') {
      const MO = await import('./src/modelo.mjs')
      const id = argv[argv.indexOf(sub) + 1]
      if (!id || id.startsWith('--')) {
        console.log('\n  as regras, em ordem (a primeira que casa decide; o ajuste dele na tarefa vence):')
        MO.REGRAS.forEach((r, k) => console.log(`    ${k + 1}. ${r.quando.padEnd(18)} ${r.modelo ? `${MO.rotuloModelo(r.modelo)}, esforço ${typeof r.esforco === 'function' ? 'médio se P, alto se maior' : MO.rotuloEsforco(r.esforco)}` : 'nenhum modelo'}: ${r.porque}`))
        console.log('\n  ver uma tarefa:  node cc.mjs backlog modelo <ID>')
        console.log('  ajustar:         node cc.mjs backlog modelo <ID> sonnet|opusplan|opus|criterio [--esforco low|medium|high|criterio]\n')
        break
      }
      try {
        const escolha = argv[argv.indexOf(sub) + 2]
        const modelo = escolha && !escolha.startsWith('--') ? escolha : null
        const esforco = valorDe('esforco')
        const i = modelo || esforco ? B.ajustarModelo(id, { modelo, esforco }) : B.ler().itens.find((x) => x.id === id)
        if (!i) throw new Error(`não achei ${id}`)
        const m = MO.indicado(i)
        console.log(m.modelo ? `\n  ${i.id}: ${MO.rotuloModelo(m.modelo)}, esforço ${MO.rotuloEsforco(m.esforco)} (${m.porque})` : `\n  ${i.id}: ${m.porque}`)
        // CC-977: o que a tarefa gastou de fato, por modelo, ajudantes incluídos
        const gasto = (await import('./src/custoItem.mjs')).custosPorModeloDoProjeto().get(i.id)
        const fmt = (n) => (n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n))
        console.log(!gasto
          ? '  gastou: ainda sem medida por modelo (só aparece quando a tarefa entra e sai de "andando" numa sessão)\n'
          : Object.keys(gasto).length
            ? `  gastou: ${Object.entries(gasto).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${fmt(v)} tokens`).join(', ')} (saída e escrita de cache)\n`
            : '  gastou: zero entre entrar e sair de "andando" (o trabalho foi feito antes de a tarefa andar)\n')
      } catch (e) { console.log(`\n  não ajustei: ${e.message}\n`); process.exitCode = 1 }
      break
    }
    if (sub === 'especificar') {
      const id = argv[argv.indexOf(sub) + 1]
      if (!id || id.startsWith('--')) { console.log('\n  uso: node cc.mjs backlog especificar <ID> --pronto "o que é pronto" --conferir "auto|olho|dele:como confiro"\n'); break }
      try {
        const i = B.especificar(id, { pronto: valorDe('pronto'), conferir: valorDe('conferir') })
        console.log(`\n  ${i.id} especificado\n    pronto: ${i.pronto}\n    conferir: ${i.conferir}\n`)
      } catch (e) { console.log(`\n  não especifiquei: ${e.message}\n`); process.exitCode = 1 }
      break
    }
    /* CC-1193: troca só a frente de tarefas que já existem (uma ou várias), sem mexer em número, histórico nem estado.
       Antes não havia jeito: tarefa criada sem frente ficava solta no mapa, e o Nisaba barra editar o jsonl à mão.
       Mora aqui e não em src/backlog.mjs porque aquele arquivo está reservado por outra rota. */
    if (sub === 'frente') {
      const ids = []
      for (const a of argv.slice(argv.indexOf(sub) + 1)) { if (a.startsWith('--')) break; ids.push(a) }
      const para = (valorDe('para') || '').trim()
      if (!ids.length || !para) { console.log('\n  uso: node cc.mjs backlog frente <ID> [<ID>...] --para "<frente>"\n'); break }
      try {
        const arq = B.caminhoPadrao()
        const { itens } = B.ler(arq)
        const naoAchei = ids.filter((id) => !itens.some((x) => x.id === id))
        if (naoAchei.length) throw new Error(`não achei ${naoAchei.join(', ')}`)
        // mesma regra do `backlog novo`: com catálogo, a frente tem de estar nele; sem catálogo, qualquer texto vale
        const { catalogoDe, ehFrente, listaDeFrentes } = await import('./src/frentes.mjs')
        const catalogo = catalogoDe(arq)
        if (!ehFrente(para, catalogo)) throw new Error(`frente "${para}" fora do catálogo do projeto: ${listaDeFrentes(catalogo)}`)
        const eventos = []
        for (const id of ids) {
          const k = itens.findIndex((x) => x.id === id)
          const antes = itens[k].frente || '(sem frente)'
          if (itens[k].frente === para) { console.log(`  ${id} já está em "${para}"`); continue }
          itens[k] = { ...itens[k], frente: para, mexido: B.diaLocal() }
          eventos.push({ tipo: 'nota', id, de: 'felipe', texto: `frente: de "${antes}" para "${para}"` })
        }
        if (!eventos.length) { console.log(''); break }
        B.gravar(itens, arq) // regera o ROADMAP como toda gravação
        B.registrar(eventos, arq)
        console.log(`\n  ${eventos.map((e) => e.id).join(', ')} → frente "${para}"\n`)
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`); process.exitCode = 1 }
      break
    }
    /* CC-1122: troca o id de um item (e dos eventos dele) quando PC e VPS escolheram o mesmo número. */
    if (sub === 'renumerar') {
      const [id, novo] = argv.slice(argv.indexOf(sub) + 1)
      if (!id || !novo) { console.log('\n  uso: node cc.mjs backlog renumerar <ID> <NOVO>\n'); break }
      try {
        const r = B.renumerar(id, novo)
        console.log(`\n  ${r.antes} → ${r.id}${r.repetido ? `\n  ${r.antes} aparecia mais de uma vez: troquei a última ocorrência; eventos e referências ficaram em ${r.antes}` : ', com eventos e referências'}`)
        console.log('  regere o roadmap com: node cc.mjs backlog gerar\n')
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`); process.exitCode = 1 }
      break
    }
    if (sub === 'fechar' || sub === 'mover') {
      const id = argv[argv.indexOf(sub) + 1]
      const estado = sub === 'fechar' ? 'OK' : (valorDe('para') || '').toUpperCase()
      if (!id) { console.log(`\n  uso: node cc.mjs backlog ${sub} <ID> ${sub === 'fechar' ? '--prova "como testei"' : '--para <CODIGO>'}\n`); break }
      /* CC-851 (Nisaba), regra 3: tarefa com conferência automática que o robô
         sabe rodar só fecha pelo robô. "Testei" escrito à mão não basta. */
      if (estado === 'OK') {
        const Cf = await import('./src/conferencia.mjs')
        const it = B.ler().itens.find((x) => x.id === id)
        if (it && Cf.lerConferencia(it.conferir).conhecido) {
          console.log(`\n  recusado: ${id} tem conferência automática (${it.conferir}) e só fecha pelo robô:\n  node cc.mjs backlog conferir ${id}\n`)
          process.exitCode = 1
          break
        }
      }
      try {
        const i = B.mover(id, estado, {
          prova: valorDe('prova') || undefined,
          porque: valorDe('porque') || undefined,
          decisao: valorDe('decisao') || undefined,
        })
        console.log(`\n  ${i.id} → ${B.estadoDe(i.estado).rotulo}\n`)
        await avisoDeModelo(i)
        // CC-900: o contador de tokens da sessão, para medir o custo do item
        try { (await import('./src/custoItem.mjs')).marcar(i.id, i.estado) } catch { /* medir nunca impede mover */ }
      } catch (e) { console.log(`\n  recusado: ${e.message}\n`) }
      break
    }

    /* O que os commits já disseram que fechou. Roda git uma vez, sob comando:
       no tique de 2 em 2 segundos custaria 840ms medidos, e no fim de sessão o
       git já está sendo chamado de qualquer jeito. */
    if (sub === 'sincronizar') {
      const { execFileSync } = await import('node:child_process')
      const ensaio = argv.includes('--ensaio')
      const desde = valorDe('desde') || '30 days ago'
      let linhas = []
      try {
        linhas = execFileSync('git', ['log', `--since=${desde}`, '--pretty=%s%n%b'], { cwd: process.cwd(), encoding: 'utf8', timeout: 20000 }).split('\n')
      } catch (e) {
        console.log(`\n  não consegui ler o git: ${e.message.slice(0, 80)}\n`)
        break
      }
      const r = B.sincronizarComCommits(linhas, { ensaio })
      console.log('')
      if (!r.feitos.length) { console.log(`  nenhum commit dos últimos ${desde} diz ter fechado item deste backlog.`); console.log('\n  a forma que conta é explícita: "fecha CC-123" na mensagem do commit.\n'); break }
      for (const f of r.feitos) console.log(`  ${f.acao.padEnd(22)} ${f.id}${f.titulo ? '  ' + f.titulo.slice(0, 52) : ''}`)
      console.log(ensaio ? '\n  foi ensaio: nada mudou.\n' : '\n  regere o roadmap com: node cc.mjs backlog gerar\n')
      break
    }

    if (sub === 'gerar') {
      const fs2 = await import('node:fs')
      const alvo = path.join(process.cwd(), 'docs', 'ROADMAP.md')
      fs2.writeFileSync(alvo, B.comoMarkdown(), 'utf8')
      console.log(`\n  ${alvo} regerado a partir do dado\n`)
      break
    }

    /* CC-873: `backlog contar` mostra quantos itens há em cada estado (sem as micro tarefas). */
    if (sub === 'contar') {
      const { itens } = B.ler()
      console.log('')
      for (const [estado, qtd] of Object.entries(B.contarPorEstado(itens))) console.log(`  ${estado.padEnd(14)} ${qtd}`)
      console.log('')
      break
    }

    /* CC-1124, passos 2 e 3: andando parado há 48 h volta para definida, andando citado em commit vai para prova.
       Roda aqui, ao ler o backlog, e no painel de 10 em 10 minutos. Desliga: Nisaba desligado no projeto (tela
       Projetos), ou "nisabaExpira": false no control-center.json (vale para a máquina inteira).
       Passo 4: a regra dos 30 dias (sprint vai para o fim do backlog, backlog é cancelada) e o cartão semanal;
       desliga com "nisabaTrintaDias": false. */
    const arrumarAqui = async (ensaio) => {
      const C = await import('./src/config.mjs')
      const cfg = C.readConfig()
      if ((cfg.nisabaExpira === false && cfg.nisabaTrintaDias === false) || !C.moduloLigado('nisaba', path.basename(process.cwd()), cfg)) return []
      const dono = B.ehDonoDoBacklog(cfg) // CC-1126: só a dona grava; aqui o mesmo cfg, sem ler duas vezes
      const acoes = await B.arrumarProjeto(process.cwd(), { ensaio, dono, cfg, expira: cfg.nisabaExpira !== false })
      if (!dono && (acoes.length || sub === 'arrumar')) console.log(`  ${B.AVISO_NAO_DONO}`)
      for (const a of acoes) console.log(`  ${a.recusa ? 'não mudei' : ensaio || !dono ? 'mudaria' : 'mudou'}  ${a.id} → ${a.lugar ? 'fim do backlog' : B.estadoDe(a.para).rotulo}: ${a.recusa || a.porque}`)
      return acoes
    }
    if (sub === 'arrumar') {
      console.log('')
      const acoes = await arrumarAqui(argv.includes('--ensaio'))
      console.log(acoes.length ? '' : '  nada a arrumar: nenhuma tarefa andando parada há 48 h, citada em commit, ou parada há 30 dias no sprint ou no fim do backlog.\n')
      break
    }
    if (!sub) { try { await arrumarAqui(false) } catch { /* arrumar nunca impede ler */ } }

    const r = B.retrato()
    console.log('')
    if (!r.existe) {
      console.log('  este projeto ainda não tem backlog em dado.')
      console.log('\n  trazer do ROADMAP.md em prosa: node cc.mjs backlog migrar --ensaio')
      console.log('  começar do zero:                node cc.mjs backlog novo "<primeiro item>"\n')
      break
    }
    console.log(`  ${r.abertos} abertos · ${r.fechados} fechados · ${r.total} no total`)
    if (r.ruins.length) console.log(`  ⚠️  ${r.ruins.length} linha(s) que não valem: ${r.ruins[0].erro}`)
    // CC-1122: o mesmo id duas vezes é colisão entre máquinas que escapou
    const repetidos = B.idsRepetidos(B.ler().itens)
    if (repetidos.length) console.log(`  ⚠️  id repetido no arquivo: ${repetidos.join(', ')}. Troque um: node cc.mjs backlog renumerar <ID> <NOVO>`)
    if (r.parados.length) {
      console.log('')
      console.log(`  ⏳ ${r.parados.length} parado(s) há mais de 30 dias. Ainda valem?`)
      for (const i of r.parados.slice(0, 5)) console.log(`     ${i.id.padEnd(9)} há ${B.diasDesde(i.mexido)} dias   ${String(i.titulo).slice(0, 48)}`)
      if (r.parados.length > 5) console.log(`     e mais ${r.parados.length - 5}`)
      console.log('     fechar em lote é decisão sua: node cc.mjs backlog fechar <ID> --prova "..."')
    }
    console.log('')
    for (const f of r.frentes) {
      console.log(`  ${f.nome}`)
      for (const i of f.itens) {
        const e = B.estadoDe(i.estado)
        /* A idade na própria linha, e não só no alarme de 30 dias: o caso que
           ele levantou (o jogo do inovallbond) tem 25 dias, e um corte fixo o
           esconderia. Dado na mão dele vale mais que alarme que eu calibro. */
        const d = B.diasDesde(i.mexido)
        const idade = d > 60 ? `${Math.round(d / 30)}m` : d > 0 ? `${d}d` : 'hoje'
        console.log(`    ${i.id.padEnd(9)} ${e.rotulo.padEnd(13)} ${idade.padStart(5)}  ${String(i.titulo).slice(0, 56)}`)
      }
      console.log('')
    }
    console.log('  fechar: node cc.mjs backlog fechar <ID> --prova "como testei"')
    console.log('')
    break
  }

  case 'maquina': {
    const I = await import('./src/instalacao.mjs')
    const sub = arg

    if (sub === 'ligar') {
      const ensaio = argv.includes('--ensaio')
      const r = I.ligar({ dryRun: ensaio })
      console.log('')
      if (!r.feitos.length) console.log('  nada a ligar: o que falta não se resolve por aqui.')
      for (const f of r.feitos) console.log(`  ${f.acao.padEnd(14)} ${f.id}`)
      if (r.sobrou.length) {
        console.log('')
        console.log('  fica de fora, porque troca o painel que está no ar e é decisão sua:')
        for (const s of r.sobrou) console.log(`    ${s}   → node cc.mjs versao publicar`)
      }
      console.log(ensaio ? '\n  foi ensaio: nada foi escrito.\n' : '\n  pronto. Confira com: node cc.mjs maquina\n')
      break
    }

    const r = I.conferir()
    console.log('')
    console.log(`  ${r.maquina}: ${r.frase}`)
    console.log('')
    if (!r.faltando.length && !r.naoSei.length) { console.log('  nada a fazer.\n'); break }
    for (const f of r.faltando) {
      console.log(`  ${I.GRAVIDADE[f.gravidade].label.padEnd(10)} ${f.titulo}`)
      console.log(`             ${f.detalhe}`)
      console.log(`             por quê: ${f.porque}`)
    }
    for (const n of r.naoSei) console.log(`  não sei    ${n.titulo}: ${n.detalhe}`)
    console.log('')
    console.log('  ligar o que falta: node cc.mjs maquina ligar   (ensaio: --ensaio)')
    console.log('')
    break
  }

  case 'versao': {
    const P = await import('./src/publicar.mjs')
    const sub = arg

    const mostrar = () => {
      const s = P.situacao()
      console.log('')
      if (!s.publicada) {
        console.log('  ainda não há versão publicada nesta máquina.')
        console.log(`  o que roda hoje é a própria pasta de obras: ${s.obras.dir}`)
        console.log(`\n  publicar a primeira: node cc.mjs versao publicar\n`)
        return
      }
      const q = s.instalada
      console.log(`  a que RODA   : ${q.versao || 'sem número'}  ${q.commit || ''}  (${q.em ? new Date(q.em).toLocaleString('pt-BR') : 'sem data'})`)
      console.log(`                 ${s.destino}`)
      console.log(`  a de OBRAS   : ${s.obras.versao || 'sem número'}  ${s.obras.commit || ''}`)
      console.log(`                 ${s.obras.dir}`)
      console.log(s.iguais
        ? '\n  as duas estão no mesmo ponto.'
        : '\n  ELAS DIVERGEM: o que você está editando ainda não foi publicado.')
      console.log(s.temAnterior
        ? '  dá para voltar para a anterior: node cc.mjs versao voltar\n'
        : '  não há versão anterior guardada ainda.\n')
    }

    if (!sub || sub === 'status') { mostrar(); break }

    if (sub === 'publicar') {
      const comGate = !has('--sem-gate')
      console.log(comGate ? '\n  rodando o gate antes de publicar...' : '\n  ⚠️  publicando SEM o gate, por pedido explícito')
      const r = P.publicar({ gate: comGate })
      if (!r.ok) {
        console.error(`\n  não publiquei: ${r.erro}`)
        if (r.detalhe) console.error(`\n${r.detalhe}`)
        process.exitCode = 1
        break
      }
      console.log(`\n  publicado: ${r.versao || 'sem número'} ${r.commit || ''}`)
      console.log(`  em ${r.destino}`)
      if (r.temAnterior) console.log('  a versão de antes ficou guardada, dá para voltar')
      mostrar()
      break
    }

    if (sub === 'voltar') {
      const r = P.voltar()
      if (!r.ok) die(`  ${r.erro}`)
      console.log(`\n  voltou para ${r.agora?.versao || 'a versão anterior'} ${r.agora?.commit || ''}`)
      console.log('  voltar de novo desfaz isto.')
      mostrar()
      break
    }

    die('uso: node cc.mjs versao [publicar|voltar]')
    break
  }

  case 'install': {
    const dir = arg || process.cwd()
    const r = install.installInto(dir, { create: has('--create') })
    if (r.action === 'missing') die(`${r.file} não existe — use --create pra criar um`)
    console.log(`${r.action}: ${r.file}`)
    break
  }

  case 'sync': {
    const rows = install.syncAll({ dryRun: has('--dry-run'), remove: has('--remove') })
    for (const r of rows) console.log(`${String(r.action).padEnd(18)} ${r.project}`)
    const counts = rows.reduce((a, r) => ({ ...a, [r.action]: (a[r.action] || 0) + 1 }), {})
    console.log(`\n${rows.length} projetos — ` + Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(', '))
    break
  }

  /* O padrão de resposta dele, e quanto eu o sigo. Sem argumento mostra o
     retrato; `cc estilo padrao` imprime o texto e onde ele mora, para editar. */
  /* CC-118: o que ele digitou e a fila descartou. Queixa dele: "as vezes eu
     digito aqui e o texto fica em itálico. daí ao sair da janela e voltar, o
     texto simplesmente some". O texto está no registro, e este comando o
     devolve, sem ninguém precisar escrever script na hora. */
  case 'fila': {
    const F = await import('./src/fila.mjs')
    const M = await import('./src/metaSessao.mjs')
    const sessao = val('--sessao') || M.sessaoAtual()
    if (!sessao) die('não sei de qual sessão: passe --sessao <id>')
    const transcrito = M.transcritoDe(sessao)
    if (!transcrito) die(`não achei o registro da sessão ${sessao}`)

    const lista = F.perdidas(transcrito)
    if (has('--json')) { console.log(JSON.stringify(lista, null, 2)); break }
    if (!lista.length) {
      console.log('\nnenhuma mensagem sua se perdeu nesta sessão.\n')
      break
    }
    const quantas = Number(val('--quantas', has('--tudo') ? lista.length : 5))
    console.log(`\n${lista.length} mensagem(ns) que você escreveu e a fila descartou antes de virar mensagem.`)
    console.log(`Mostrando ${Math.min(quantas, lista.length)}, da mais recente. Todas: --tudo\n`)
    for (const p of lista.slice(0, quantas)) {
      const quando = p.quando ? new Date(p.quando).toLocaleString('pt-BR') : 'sem hora'
      console.log(`── ${quando}  (${p.palavras} palavras)`)
      console.log(p.texto.split('\n').map((l) => `   ${l}`).join('\n'))
      console.log('')
    }
    break
  }
  /* O que ele falou e nunca virou item. Ideia dele em 17/08, ao encerrar o dia:
     "será que eh interessante colocar algo assim no end-session p ele procurar
     ideias não utilizadas e colocar no backlog se já não tiver?".

     Lista candidatas e diz se cada uma parece registrada. NÃO escreve no
     roadmap: quem decide o que vira item é ele, e quem escreve é o agente, com
     as palavras dele. Extrator que escrevesse sozinho encheria o backlog de
     ruído, e backlog com ruído é backlog que ninguém lê. */
  case 'ideias': {
    const I = await import('./src/ideias.mjs')
    const M = await import('./src/metaSessao.mjs')
    const fsx = await import('node:fs')

    const alvo = val('--roadmap') || path.join(process.cwd(), 'docs', 'ROADMAP.md')
    const raizProjeto = path.dirname(path.dirname(alvo))

    /* Ler a fila e resolver item NÃO dependem de sessão: quem retoma amanhã
       está noutra sessão, e exigir o transcrito da que capturou tornaria a fila
       inalcançável justamente para quem ela existe. Medido tentando: o comando
       morria com "não achei o registro da sessão". */

    /* A FILA, correção dele em 17/08: o fim da sessão captura, a próxima
       processa. Registrar item no encerramento adia o término de quem está com
       pressa, e a ideia acabava se perdendo de novo. */
    if (arg === 'pendentes' || arg === 'fila') {
      const fila = I.lerFila(raizProjeto)
      const ps = fila.pendentes || []
      if (has('--json')) { console.log(JSON.stringify(ps, null, 2)); break }
      if (!ps.length) { console.log('\nnenhuma ideia guardada esperando decisão\n'); break }
      console.log(`\n${ps.length} ideia(s) dele esperando virar item (ou serem descartadas).\n`)
      for (const p of ps) {
        const q = p.quando ? new Date(p.quando).toLocaleString('pt-BR') : 'sem hora'
        /* 26/09: ele pode ter aprovado pelo painel; aí a sessão registra sem
           perguntar de novo (passo 2.5 do /start-session). */
        console.log(`── ${p.id}  ${q}${p.aprovada ? '  ✓ APROVADA por ele no painel: registre sem perguntar' : ''}`)
        console.log(p.texto.split('\n').map((l) => `   ${l}`).join('\n').slice(0, 1200))
        console.log('')
      }
      console.log('  Virou item, ou ele descartou?  node cc.mjs ideias resolver <id>\n')
      break
    }
    if (arg === 'resolver') {
      const id = positional[2]
      if (!id) die('uso: node cc.mjs ideias resolver <id>')
      const r = I.resolver(raizProjeto, id)
      if (!r.ok) die(r.erro)
      console.log(`ideia ${id} saiu da fila, restam ${r.restam}`)
      break
    }

    // daqui para baixo é a varredura, e ela precisa do registro da sessão
    const sessao = val('--sessao') || M.sessaoAtual()
    if (!sessao) die('não sei de qual sessão: passe --sessao <id>')
    const transcrito = M.transcritoDe(sessao)
    if (!transcrito) die(`não achei o registro da sessão ${sessao}`)
    let roadmap = ''
    try { roadmap = fsx.readFileSync(alvo, 'utf8') } catch { die(`não achei ${alvo}`) }

    const tudo = I.levantar(transcrito, roadmap)
    const faltando = tudo.filter((x) => !x.registrada)
    if (has('--json')) { console.log(JSON.stringify(faltando, null, 2)); break }

    /* Guardar é o padrão, e não uma opção: se depender de alguém lembrar da
       flag, a ideia se perde exatamente como se perdia antes. `--so-listar`
       existe para quem só quer ver. */
    const guardadas = has('--so-listar')
      ? null
      : I.guardar(raizProjeto, faltando, { sessao: String(sessao).slice(0, 8) })

    console.log(`\n${tudo.length} ideia(s) longa(s) dele nesta sessão, `
      + `${tudo.length - faltando.length} já cobertas pelo backlog.\n`)
    if (!faltando.length) { console.log('  nada a guardar\n'); break }

    for (const x of faltando) {
      const q = x.quando ? new Date(x.quando).toLocaleString('pt-BR') : 'sem hora'
      console.log(`── ${q}  (${x.palavras} palavras, ${Math.round(x.cobertura * 100)}% no backlog)`)
      console.log(x.texto.split('\n').map((l) => `   ${l}`).join('\n').slice(0, 900))
      console.log('')
    }
    if (guardadas) {
      console.log(`  ${guardadas.novos} guardada(s) para a próxima sessão, ${guardadas.total} na fila.`)
      console.log('  Não precisa decidir nada agora: `cc ideias pendentes` retoma com calma.\n')
    } else {
      console.log('  Nada guardado (--so-listar).\n')
    }
    break
  }
  /**
   * CC-232: a lista de tarefas DELE, pela linha de comando.
   *
   * Por que ela precisa existir, medido em 21/08: as quatro pendências humanas
   * do encerramento anterior não estavam na lista dele. Ficaram gravadas como
   * bloqueios da sessão que as criou, e a lista mostrava outras quatro, de uma
   * semana antes. O painel afirmava lista em dia sem estar.
   *
   * A lista e a porta HTTP já existiam (`src/meu.mjs`, `POST /api/meu`). O que
   * não existia era um jeito de escrever nela **sem navegador**, e é isso que
   * o início e o fim de sessão precisam — e o opencode e o agy também, que não
   * passam pelo gancho do Claude Code.
   *
   * Escreve no arquivo local, nunca por rede: o painel lê o mesmo arquivo, e
   * depender do servidor estar de pé faria a tarefa dele se perder justamente
   * quando algo está quebrado.
   */
  /**
   * CC-263: a máquina reporta sem servir tela nenhuma.
   *
   * Pedido dele em 21/08: *"eu quero que o cockpit no Windows seja apenas um
   * sistema, eu continue acessando ele pelo cockpit no link
   * cockpit.carzo.com.br"*.
   *
   * É o coração do serviço do Windows: um processo que acorda, empurra o estado
   * para a VPS e dorme. **Não levanta servidor, não abre porta, não desenha
   * nada.** Rodar o painel inteiro só para empurrar seria abrir uma porta local
   * que ninguém vai visitar.
   *
   * `--uma-vez` faz um envio e sai, que é como um agendador do sistema chama.
   * Sem ela, fica de pé no ritmo do `--cada` (padrão de 30 segundos), que é como
   * um serviço roda.
   */
  /**
   * CC-263: instalar o serviço que reporta, sem precisar do painel aberto.
   *
   * `cc servico instalar` no Windows cria uma tarefa que roda no boot, como
   * SYSTEM, com `CC_HOME` apontando para a pasta dele. No Linux vira um serviço
   * de usuário. Os dois chamam `cc reportar`, que empurra e não abre tela.
   */
  /**
   * CC-269: puxar e enviar sem abrir terminal.
   *
   * `cc sinc` mostra o estado de todos os projetos; `cc sinc puxar <projeto>`,
   * `enviar` e `tudo` executam. Os mesmos verbos que a tela usa, para o comando
   * e o botão nunca discordarem.
   */
  /**
   * CC-280: a zona inteligente pela linha de comando.
   *
   * `coletar` produz e grava, o resto só lê. A separação é de propósito: tudo o
   * que escreve fica atrás de UM verbo, e um comando que só olha nunca muda
   * nada por engano.
   */
  /* CC-544: as pastas de projeto desta máquina viram entradas do registro central.
   *   node cc.mjs registro migrar --ensaio   mostra o que faria, sem gravar
   *   node cc.mjs registro migrar            grava (e diz antes e depois) */
  case 'registro': {
    /* CC-861: no PC, manda as pastas daqui para o registro central da VPS, pela federação
       (o único caminho que a porta de entrada deixa outra máquina usar). */
    if (arg === 'enviar') {
      const W = await import('./src/web.mjs')
      const r = await W.empurrar({ comPastas: true }).catch((e) => ({ ok: false, erro: e.message }))
      if (!r?.ok) die(`não enviei: ${r?.erro || 'resposta ' + (r?.status || 'sem status')}`)
      const p = r.registroPastas
      if (!p) die('a VPS recebeu, mas não respondeu sobre as pastas: ela precisa estar na versão nova do painel')
      if (p.erro) die(`a VPS recusou as pastas: ${p.erro}`)
      console.log(`\n  registro central: ${p.novos} projeto(s) novo(s), ${p.completar} ganharam esta máquina, ${p.iguais} já estavam. Total: ${p.total}\n`)
      break
    }
    if (arg !== 'migrar') { console.log('\n  uso: node cc.mjs registro migrar [--ensaio] | registro enviar\n'); break }
    const { migrar } = await import('./src/migrarRegistro.mjs')
    const { findProjects } = await import('./src/install.mjs')
    const { maquina } = await import('./src/maquina-id.mjs')
    const r = migrar({ pastas: findProjects(), maquina: maquina().nome, ensaio: argv.includes('--ensaio') })
    if (!r.ok) die(r.erro)
    console.log(`\n  ${r.pastasLidas} pasta(s) lida(s) → ${r.entradas} projeto(s) distinto(s)${r.ensaio ? '  (ENSAIO: nada gravado)' : ''}`)
    console.log(`  novos: ${r.plano.novos.length} · máquina a completar: ${r.plano.completar.length} · já iguais: ${r.plano.iguais.length}`)
    console.log(`  registro: ${r.antes} → ${r.depois}${r.ids != null ? ` (${r.ids} ids distintos)` : ''}\n`)
    for (const n of r.plano.novos) console.log(`   + ${n.nome}`)
    break
  }

  /* CC-923 e CC-931: varredura de segurança (ASVS nível 1) dos projetos da VPS, só leitura.
   *   node cc.mjs seguranca varrer [--projeto X]   escreve docs/seguranca/<projeto>.md e o README */
  case 'seguranca': {
    if (arg !== 'varrer' && arg !== 'requisitos') { console.log('\n  uso: node cc.mjs seguranca varrer [--projeto X]\n       node cc.mjs seguranca requisitos [--projeto X] [--sem-varrer]\n'); break }
    const V = await import('./tools/varredura-seguranca/varredura.mjs')
    const raiz = path.dirname((await import('node:url')).fileURLToPath(import.meta.url))
    const base = path.dirname(raiz) // a pasta onde moram os projetos (~/projetos)
    /* CC-922: os requisitos de segurança de cada parte do mapa do produto. Roda a varredura do projeto (só leitura) e
       grava o veredito que o portão do pronto lê; com --sem-varrer só mostra a última. Sem --projeto, a pasta atual. */
    if (arg === 'requisitos') {
      const S = await import('./src/segurancaProduto.mjs')
      const so = val('--projeto')
      let pasta = process.cwd()
      if (so) {
        const nome = V.listarProjetos(base).find((n) => n === so || n === 'VPS_' + so)
        if (!nome) die(`projeto "${so}" não encontrado em ${base}`)
        pasta = path.join(base, nome)
      }
      const nome = path.basename(pasta)
      let lista
      try {
        if (has('--sem-varrer')) lista = S.requisitosDoProduto(pasta)
        else {
          const r = await V.varrerProjeto({ nome, pasta, urls: V.urlsDosProjetos(raiz)[nome] || [] })
          if (r.erro) die(`a varredura de ${nome} falhou: ${r.erro}`)
          lista = S.conferirSeguranca(pasta, r).lista
        }
      } catch (e) { die(e.message) }
      console.log(S.textoDosRequisitos(lista, { projeto: nome, varreu: !has('--sem-varrer') }))
      break
    }
    let rs
    try {
      rs = await V.varrer({ base, raizCockpit: raiz, destino: path.join(raiz, 'docs/seguranca'), so: val('--projeto') })
    } catch (e) { die(e.message) }
    console.log('')
    for (const r of rs) {
      if (r.erro) { console.log(`  ${r.projeto}: ${r.erro}`); continue }
      const c = V.contar(r)
      console.log(`  ${r.projeto}: ${c['não cumpre']} não cumprem, ${c.suspeito} suspeitos, ${c['não medido']} não medidos, ${c.cumpre} cumprem`)
    }
    console.log(`\n  ${rs.length} projeto(s), relatórios em docs/seguranca/\n`)
    break
  }

  /* CC-933: o registro de auditoria (login, revogar, deploy, volta de versão, religar a VPS).
   *   node cc.mjs auditoria [--ultimos N]   as últimas N linhas em português (padrão 30) */
  case 'auditoria': {
    const Au = await import('./tools/auditoria/auditoria.mjs')
    const n = Number(val('--ultimos')) || 30
    const linhas = Au.ler({ ultimos: n })
    console.log(`\n  registro de auditoria: ${Au.caminhoAuditoria()}`)
    if (!linhas.length) { console.log('  nenhuma linha ainda\n'); break }
    console.log(`  as últimas ${linhas.length}, a mais nova embaixo:\n`)
    for (const l of linhas) console.log('  ' + Au.legivel(l))
    console.log()
    break
  }

  case 'armazem': {
    const A = await import('./src/armazem.mjs')
    const C = await import('./src/coletores.mjs')
    const sub = arg || 'estado'

    if (sub === 'coletar') {
      const desde = val('--desde') || null
      const { registros, transcritos } = await C.coletarTranscritos({ desde })
      const { findProjects } = await import('./src/install.mjs')
      const { registros: doGit } = await C.coletarGit(findProjects(), { desde })
      const { eventos } = await import('./src/travas.mjs')
      const { registros: dasTravas } = C.coletarTravas({ eventos: eventos({ limite: 100000, guardarNovos: false }), registros, desde })
      const r = A.gravar([...registros, ...doGit, ...dasTravas])
      console.log(`\n  ${transcritos} conversa(s) lida(s), ${findProjects().length} projeto(s) no git, ${dasTravas.length} ponto(s) de trava`)
      console.log(`  ${r.gravados} medida(s) gravada(s) em ${r.onde || '(nenhum lugar gravável)'}\n`)
      break
    }

    if (sub === 'estado') {
      const ms = A.medidas()
      if (!ms.length) {
        console.log('\n  O armazém está vazio. Rode `cc armazem coletar` para recolher o que já existe no disco.\n')
        break
      }
      const vivas = ms.filter((m) => C.CATALOGO[m.medida])
      const orfas = ms.filter((m) => !C.CATALOGO[m.medida])
      console.log(`\n  ${vivas.length} medida(s) guardada(s):\n`)
      for (const m of vivas) {
        console.log(`  ${C.rotuloDaMedida(m.medida).padEnd(26)} ${String(m.dias).padStart(3)} dia(s), ${String(m.projetos.length).padStart(2)} projeto(s), de ${m.primeiro} a ${m.ultimo}`)
      }
      /* Medida que saiu do catálogo continua no arquivo, e some da tela. Dizer
         aqui evita a conclusão de que o dado se perdeu. */
      if (orfas.length) {
        console.log(`\n  ${orfas.length} medida(s) antiga(s), guardadas mas fora da tela:`)
        for (const m of orfas) console.log(`  ${m.medida.padEnd(26)} ${String(m.dias).padStart(3)} dia(s), até ${m.ultimo}`)
      }
      console.log('')
      break
    }

    if (sub === 'serie') {
      const medida = positional[2]
      if (!medida) die('uso: node cc.mjs armazem serie <medida> [--projeto <nome>]')
      const pontos = A.serie(medida, { projeto: val('--projeto') || null })
      if (has('--json')) { console.log(JSON.stringify(pontos, null, 1)); break }
      if (has('--csv')) { console.log(A.paraCSV(A.ler({ medida }))); break }
      console.log(`\n  ${C.rotuloDaMedida(medida)}:\n`)
      const teto = Math.max(1, ...pontos.map((p) => p.valor))
      for (const p of pontos) {
        const barra = '█'.repeat(Math.max(1, Math.round((p.valor / teto) * 28)))
        console.log(`  ${p.dia}  ${String(p.valor).padStart(6)}  ${barra}`)
      }
      console.log('')
      break
    }

    if (sub === 'faixa') {
      const alvos = positional[2] ? [positional[2]] : A.medidas().map((m) => m.medida)
      console.log('\n  Cada medida de hoje contra a média das 4 semanas anteriores:\n')
      for (const m of alvos) {
        const f = A.faixa(m, { projeto: val('--projeto') || null, dia: val('--dia') || A.hojeISO() })
        const sinal = f.fora ? `FORA DA FAIXA, ${f.direcao}` : f.suficiente ? 'dentro do normal' : `base curta (${f.base} dia(s))`
        console.log(`  ${C.rotuloDaMedida(m).padEnd(26)} hoje ${String(f.valor ?? '-').padStart(6)}   média ${String(f.media ?? '-').padStart(8)}   ${sinal}`)
      }
      console.log('')
      break
    }

    if (sub === 'cruzar') {
      const [a, b] = [positional[2], positional[3]]
      if (!a || !b) die('uso: node cc.mjs armazem cruzar <medidaA> <medidaB> [--por dia]')
      const c = A.cruzar(a, b, { por: val('--por') || 'projeto' })
      if (has('--json')) { console.log(JSON.stringify(c, null, 1)); break }
      console.log(`\n  ${C.rotuloDaMedida(a)} por ${C.rotuloDaMedida(b)}, em ${c.diasComuns} dia(s) que os dois lados enxergam:\n`)
      for (const l of c.linhas) {
        console.log(`  ${String(l.chave).padEnd(26)} ${String(l.a).padStart(7)} / ${String(l.b).padStart(6)} = ${String(l.razao).padStart(8)}`)
      }
      console.log(`\n  típico: ${c.tipico ?? '-'}${c.sozinhos ? `   (${c.sozinhos} registro(s) fora do cruzamento, só um dos lados os vê)` : ''}\n`)
      break
    }

    if (sub === 'csv') { console.log(A.paraCSV()); break }
    if (sub === 'json') { console.log(JSON.stringify(A.ler(), null, 1)); break }
    if (sub === 'compactar') {
      const r = A.compactar()
      console.log(`\n  ${r.antes} linha(s) viraram ${r.depois}. ${r.removidas} superada(s) saíram.\n`)
      break
    }
    die(`não conheço "armazem ${sub}". Use: coletar, estado, serie, faixa, cruzar, csv, json, compactar`)
    break
  }

  case 'sinc': {
    const S = await import('./src/sincronia.mjs')
    const { findProjects } = await import('./src/install.mjs')
    const sub = arg || 'estado'
    const alvo = positional[2]

    const pastas = findProjects().filter(S.ehRepo)
    const acharPasta = (nome) => pastas.find((p) => path.basename(p) === nome)

    if (sub === 'estado') {
      const lista = await S.estadoDeVarios(pastas, { buscar: has('--buscar') })
      if (has('--json')) { console.log(JSON.stringify(lista, null, 1)); break }
      console.log(`\n${lista.length} projeto(s)${has('--buscar') ? ', consultados agora' : ' (use --buscar para perguntar ao servidor)'}:\n`)
      for (const e of lista.sort((a, b) => (b.aEnviar + b.soltos) - (a.aEnviar + a.soltos))) {
        const pend = [
          e.aEnviar ? `${e.aEnviar} para enviar` : '',
          e.aReceber ? `${e.aReceber} para receber` : '',
          e.soltos ? `${e.soltos} sem salvar` : '',
          e.temPar ? '' : 'nunca enviada',
        ].filter(Boolean).join(', ')
        console.log(`  ${e.projeto.padEnd(24)} ${(e.branch || '?').padEnd(32)} ${pend || 'em dia'}`)
      }
      console.log('')
      break
    }
    if (!['puxar', 'enviar', 'tudo'].includes(sub)) die(`não conheço "sinc ${sub}". Use: estado, puxar, enviar, tudo`)
    if (!alvo) die(`uso: node cc.mjs sinc ${sub} <projeto>`)
    const dir = acharPasta(alvo)
    if (!dir) die(`não achei o projeto "${alvo}". Veja os nomes com \`cc sinc estado\``)

    const r = sub === 'puxar' ? await S.puxar(dir)
      : sub === 'enviar' ? await S.enviar(dir, { semGate: has('--sem-gate') })
        : await S.sincronizar(dir, { semGate: has('--sem-gate') })
    console.log(JSON.stringify(r, null, 1))
    process.exit(r.ok ? 0 : 1)
  }
  case 'servico': {
    const P = await import('./src/platform.mjs')
    const sub = arg || 'status'
    const node = process.execPath
    /* O caminho deste próprio arquivo, que é o que o serviço vai chamar.
       `import.meta.url` e não `process.argv[1]`: o segundo vem com o caminho do
       atalho quando o comando é instalado por npm global, e o serviço nasceria
       apontando para um link que pode sumir. */
    const script = (await import('node:url')).fileURLToPath(import.meta.url)

    if (sub === 'instalar') {
      const { readConfig } = await import('./src/config.mjs')
      const { token, enviarPara } = readConfig().federacao || {}
      /* Instalar um serviço que não tem para onde reportar é criar um processo
         que acorda de dois em dois minutos para falhar em silêncio. */
      if (!token || !enviarPara) die('configure a federação antes: `cc federar`, ou a aba remoto do painel')
      const r = P.instalarServico({ node, script, cada: Number(val('--cada', '30')) })
      console.log(r.ok ? `serviço instalado: ${r.alvo}` : `NÃO instalou: ${r.saida || 'sem detalhe'}`)
      if (!r.ok && P.ehWindows) {
        console.log('\nNo Windows isto precisa de um terminal aberto como administrador,')
        console.log('uma vez. Clique com o botão direito no Terminal e escolha')
        console.log('"Executar como administrador", depois rode este mesmo comando.')
      }
      const e = P.estadoServico()
      console.log(`estado: ${e.instalado ? 'instalado' : 'não instalado'}, ${e.rodando === null ? 'sem saber se roda' : e.rodando ? 'rodando' : 'parado'} (${e.detalhe})`)
      process.exit(r.ok ? 0 : 1)
    }
    if (sub === 'remover') {
      const r = P.removerServico()
      console.log(r.ok ? `serviço removido: ${r.saida}` : `não removeu: ${r.saida}`)
      break
    }
    if (sub === 'status') {
      const e = P.estadoServico()
      console.log(`\ninstalado: ${e.instalado ? 'sim' : 'não'}`)
      console.log(`rodando:   ${e.rodando === null ? 'não sei dizer' : e.rodando ? 'sim' : 'não'}`)
      console.log(`detalhe:   ${e.detalhe}`)
      console.log(`onde:      ${P.caminhoServico()}\n`)
      break
    }
    die(`não conheço "servico ${sub}". Use: instalar, remover, status`)
    break
  }
  case 'reportar': {
    const { readConfig } = await import('./src/config.mjs')
    const cfg = readConfig()
    const { token, enviarPara } = cfg.federacao || {}
    if (!token || !enviarPara) {
      die('federação não configurada nesta máquina. Rode `cc federar` primeiro,\n'
        + 'ou preencha o token e o endereço na aba remoto do painel.')
    }

    const W = await import('./src/web.mjs')
    if (typeof W.empurrar !== 'function') die('esta versão não sabe empurrar sozinha')

    const umaVez = has('--uma-vez')
    const cada = Math.max(10, Number(val('--cada', '30'))) * 1000

    const bater = async () => {
      const r = await W.empurrar().catch((e) => ({ ok: false, erro: e.message }))
      const quando = new Date().toISOString().slice(11, 19)
      /* Diz o resultado de CADA batida, e o motivo quando falha. Serviço que
         escreve só "ok" vira serviço que ninguém confere, e falha silenciosa é
         o modo normal de quebrar quando ninguém está olhando a tela. */
      console.log(`${quando}  ${r?.ok ? 'enviado' : `FALHOU: ${r?.erro || 'motivo desconhecido'}`}  ->  ${enviarPara}`)
      return r
    }

    if (umaVez) {
      const r = await bater()
      process.exit(r?.ok ? 0 : 1)
    }
    console.log(`reportando para ${enviarPara} a cada ${cada / 1000}s. Ctrl+C para parar.`)
    await bater()
    setInterval(bater, cada)
    break
  }
  case 'meu': {
    const M = await import('./src/meu.mjs')
    const sub = arg || 'list'

    if (sub === 'add' || sub === 'nova') {
      const texto = positional[2]
      if (!texto) die('uso: node cc.mjs meu add "o que depende dele" [--projeto x] [--frente y] [--porque z]')
      /* 26/09, item 5 da Início: 41 das 72 pendências abertas nasceram SEM
         projeto e caíam num bloco "geral" que não ajuda a triar. O agente
         sempre cria de dentro de um projeto; sem `--projeto`, vale a pasta.
         Só dentro de `projetos/`: fora dali o nome seria "claudedev" ou "tmp". */
      const { projectOf } = await import('./src/jobs.mjs')
      const daPasta = /[\\/]projetos[\\/]/i.test(process.cwd()) ? projectOf(process.cwd()).project : null
      const r = M.acrescentar({
        texto,
        projeto: val('--projeto') || daPasta,
        frente: val('--frente'),
        porque: val('--porque'),
        prova: val('--prova'),
      })
      if (!r.ok) die(r.erro)
      /* `jaExistia` não é erro: o encerramento roda mais de uma vez, e a mesma
         pendência registrada duas vezes seria ruído na tela dele. */
      console.log(r.jaExistia ? 'já estava na lista dele, nada mudou' : 'entrou na lista dele')
      break
    }
    if (sub === 'feito' || sub === 'reabrir') {
      const id = positional[2]
      if (!id) die(`uso: node cc.mjs meu ${sub} <id>`)
      const r = M.marcar(id, sub === 'feito')
      if (!r.ok) die(r.erro)
      console.log(sub === 'feito' ? `tarefa ${id} marcada como feita` : `tarefa ${id} reaberta`)
      break
    }
    if (sub === 'remover') {
      const id = positional[2]
      if (!id) die('uso: node cc.mjs meu remover <id>')
      const r = M.remover(id)
      if (!r.ok) die(r.erro)
      console.log(`tarefa ${id} removida`)
      break
    }
    /**
     * CC-262: revisar a lista dele, dizendo o que já parece resolvido.
     *
     * Ele pediu depois de descobrir que **duas das oito pendências estavam
     * feitas havia dias** e ninguém sabia. Nunca fecha nada: levanta a mão e ele
     * decide, porque só ele fecha tarefa dele.
     */
    if (sub === 'revisar') {
      const P = await import('./src/tarefasProva.mjs')
      const { todosOsJobs } = await import('./src/sessoes.mjs')
      const lista = M.tudo(todosOsJobs()).filter((t) => !t.feito)
      const r = P.revisar(lista, { raiz: process.cwd() })
      if (has('--json')) { console.log(JSON.stringify(r, null, 2)); break }

      const feitas = r.filter((x) => x.resolvida === true)
      const abertas = r.filter((x) => x.resolvida === false)
      const cegas = r.filter((x) => x.resolvida === null)

      if (feitas.length) {
        console.log(`\n${feitas.length} PARECE(M) RESOLVIDA(S), e a prova diz por quê:\n`)
        for (const t of feitas) {
          console.log(`  ${t.id}  ${t.texto}`)
          console.log(`    ${t.comoSoube}`)
          console.log(`    fecha com:  node cc.mjs meu feito ${t.id}\n`)
        }
      }
      if (abertas.length) {
        console.log(`${abertas.length} conferida(s) e ainda de pé:`)
        for (const t of abertas) console.log(`  ${t.texto.slice(0, 60)}  (${t.comoSoube})`)
        console.log('')
      }
      if (cegas.length) {
        console.log(`${cegas.length} sem prova para conferir sozinho:`)
        for (const t of cegas) console.log(`  ${t.texto.slice(0, 60)}${t.comoSoube ? `  (${t.comoSoube})` : ''}`)
        console.log('\n  Dá para ensinar como conferir:  node cc.mjs meu prova <id> "porta:3100"')
        console.log(`  Tipos: ${Object.keys(P.PROVAS).join(', ')}\n`)
      }
      if (!r.length) console.log('\nnada esperando por ele\n')
      break
    }
    if (sub === 'prova') {
      const id = positional[2]
      const texto = positional[3]
      if (!id || !texto) die('uso: node cc.mjs meu prova <id> "porta:3100"')
      const P = await import('./src/tarefasProva.mjs')
      if (!P.lerProva(texto)) die(`não conheço essa prova. Tipos: ${Object.keys(P.PROVAS).join(', ')}`)
      const r = M.definirProva(id, texto)
      if (!r.ok) die(r.erro)
      console.log(`tarefa ${id} agora sabe se conferir: ${texto}`)
      break
    }
    if (sub !== 'list' && sub !== 'lista') die(`não conheço "meu ${sub}". Use: list, add, revisar, prova, feito, reabrir, remover`)

    /* A lista completa junta três fontes: o arquivo dele, o que os agentes
       pediram no `meta.json`, e o backlog parado esperando decisão dele. Só o
       arquivo é editável por aqui; as outras duas se resolvem na origem, e por
       isso a saída diz de onde cada uma veio. */
    /* CC-124 de novo: `readJobs()` sozinho lê só os agentes de background, e
       nesta VPS quase tudo é sessão interativa. `todosOsJobs()` soma as duas. */
    const { todosOsJobs } = await import('./src/sessoes.mjs')
    const tarefas = M.tudo(todosOsJobs())
    const abertas = tarefas.filter((t) => !t.feito)
    if (has('--json')) { console.log(JSON.stringify(has('--todas') ? tarefas : abertas, null, 2)); break }
    if (!abertas.length) { console.log('\nnada esperando por ele\n'); break }

    console.log(`\n${abertas.length} coisa(s) dependem dele:\n`)
    for (const t of abertas) {
      const onde = [t.projeto, t.frente].filter(Boolean).join(' › ')
      const fonte = t.fonte === 'lista' ? '' : `  [${t.fonte}, resolve na origem]`
      console.log(`── ${t.id}${fonte}`)
      console.log(`   ${t.texto}`)
      if (onde) console.log(`   ${onde}`)
      if (t.porque) console.log(`   porque: ${t.porque}`)
      console.log('')
    }
    console.log('  Fechou uma?  node cc.mjs meu feito <id>\n')
    break
  }
  /**
   * CC-238: o mapa do que é testável e verificável no painel.
   *
   * Pedido dele: *"criar um test-map, de tudo que tem que ser testavel e
   * verificavel no site"*, para *"usar como teste em diversas ferramentas"*.
   * Por isso a saída é DADO (`docs/TEST-MAP.json`), com a leitura humana ao
   * lado (`docs/TEST-MAP.md`) gerada do mesmo mapa.
   *
   * `--json` despeja no terminal sem gravar nada, que é como outra ferramenta
   * consome sem precisar do arquivo em disco.
   */
  case 'sprint': {
    /* CC-899: node cc.mjs sprint capacidade [--pasta X] */
    /* CC-927: node cc.mjs sprint artefatos [--projeto X]: o que o sprint atual manda produzir */
    if (arg === 'artefatos') {
      const X = val('--projeto')
      const irmao = (n) => [n, 'VPS_' + n, 'PC_' + n].map((d) => path.join(path.dirname(process.cwd()), d)).find((d) => fs.existsSync(d))
      const raizX = X ? (fs.existsSync(path.resolve(X)) ? path.resolve(X) : irmao(X)) : process.cwd()
      if (!raizX) die(`não achei o projeto "${X}"`)
      const c = (await import('./src/sprint.mjs')).caminhoPorSprint(raizX, Date.now(), { gravar: false })
      if (!c.ok) die(c.erro)
      const t = c.trechos.find((x) => x.sprint.estado === 'atual')
      const lista = t?.artefatos || []
      console.log(`\n  artefatos do ${t?.frente || 'sprint atual'} de ${c.nome}\n`)
      if (!lista.length) console.log('  nenhum: os itens deste sprint não pedem artefato de engenharia.\n')
      for (const a of lista) {
        console.log(`  ${a.existe ? 'feito  ' : 'A FAZER'}  ${a.nome}\n           para que serve: ${a.porque}\n           onde fica: ${a.arquivo}\n           pedido por: ${a.itens.join(', ')}\n`)
      }
      break
    }
    if (arg !== 'capacidade') { console.log('\n  uso: node cc.mjs sprint capacidade [--pasta X] | sprint artefatos [--projeto X]\n'); break }
    const S = await import('./src/sprint.mjs')
    const U = await import('./src/uso.mjs')
    const c = S.capacidade(val('--pasta') || process.cwd())
    const f = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
    console.log(`\n  capacidade de ${c.projeto} (tokens = saída + escrita de cache)\n`)
    console.log('  semana (segunda)  dias ativos  horas de agente  tokens')
    for (const s of c.semanas) console.log(`  ${s.de}        ${String(s.diasAtivos).padStart(5)}  ${f(s.horasAgente).padStart(15)}  ${s.tokens.toLocaleString('pt-BR')}`)
    console.log(`\n  horas de agente por dia ativo: ${f(c.horasPorDiaAtivo)}`)
    console.log(`  tokens por semana (mediana):   ${Math.round(c.tokensPorSemanaMediana).toLocaleString('pt-BR')}`)
    console.log(`  horas dele (atenção):          ${c.horasDele} (sem medida)`)
    const g = U.gastoPorSemana(U.lerHistorico())
    console.log('\n  gasto do plano por semana (maior % lido, histórico no abrigo):')
    console.log(g.length ? g.map((x) => `  até ${new Date(x.resetaEm).toLocaleDateString('sv')}: ${x.pct}%`).join('\n') : '  ainda sem linhas (o histórico começa a ser anotado agora)')
    console.log('')
    break
  }

  /* CC-911 (#cartas): node cc.mjs cartas validar <arquivo> | cartas votos <deck> */
  case 'cartas': {
    const C = await import('./src/cartas.mjs')
    if (arg === 'validar' && positional[2]) {
      let j
      try { j = JSON.parse(fs.readFileSync(positional[2], 'utf8')) } catch (x) { die('arquivo ilegível: ' + x.message) }
      const erros = C.validarDeck(j)
      if (erros.length) { console.log(erros.map((e) => '  ' + e).join('\n')); process.exitCode = 1; break }
      console.log(`deck válido: ${j.cartas.length} cartas`)
    } else if (arg === 'votos' && positional[2]) {
      const v = C.votos(process.cwd(), positional[2])
      console.log(v.length ? v.map((x) => `${x.em}  ${x.carta}  ${x.escolhas.join(' + ')}${x.nota ? '  "' + x.nota + '"' : ''}`).join('\n') : 'sem votos')
    } else console.log('\n  uso: node cc.mjs cartas validar <arquivo> | cartas votos <deck>\n')
    break
  }

  /* CC-1033: cc baralho <endereço> [--pasta <projeto>] [--rotas /a,/b] [--max 20]
     Anda pelas telas do app, fotografa, tira o texto e os erros de console, e escreve os baralhos `telas` e `textos`
     em <projeto>/docs/cartas/. O Tinder do painel mostra, e a skill tinderlike publica a mesma coisa. */
  case 'baralho': {
    const B = await import('./src/baralho.mjs')
    const url = arg
    if (!url) die('uso: cc baralho <endereço do app> [--pasta <projeto>] [--rotas /a,/b] [--max 20]\n  App com login: --entrar <tela de entrar> --usuario <quem> --senha-env <NOME da variável com a senha>\n                 ou --cookie-env <NOME da variável com nome=valor;nome2=valor2>\n  Roda FORA da caixa de proteção (abre um navegador próprio).')
    const projeto = path.resolve(val('--pasta') || process.cwd())
    const rotas = val('--rotas') ? String(val('--rotas')).split(',').map((r) => r.trim()).filter(Boolean) : null
    let login = null
    try { login = B.loginDe({ entrar: val('--entrar'), usuario: val('--usuario'), senhaEnv: val('--senha-env'), cookieEnv: val('--cookie-env'), seletorUsuario: val('--seletor-usuario'), seletorSenha: val('--seletor-senha'), seletorEnviar: val('--seletor-enviar') }) } catch (e) { die(e.message) }
    const nav = await B.navegadorPlaywright({ login, origem: new URL(url).origin }).catch((e) => die(e.message))
    try {
      const r = await B.gerar({ url, projeto, rotas, max: Number(val('--max')) || B.MAX_TELAS, navegador: nav })
      console.log(`\n${r.paginas} tela(s) lida(s), ${r.fotos} foto(s), ${r.comErroDeConsole} com erro no console.`)
      for (const e of r.escritos) console.log(`  ${e.nome}: ${e.cartas} carta(s) em ${path.join(projeto, 'docs', 'cartas', e.nome + '.json')}`)
      console.log('\nO Tinder do painel (Decidir um por um > cartas) mostra o baralho em até 1 minuto. A skill tinderlike publica o mesmo baralho numa página.\n')
    } catch (e) { die(String(e.message || e)) } finally { await nav.fechar().catch(() => {}) }
    break
  }

  /* CC-1081: o roteiro de uso (navegação e usabilidade no estilo da entrevista). Quem opera é ele, qualquer IA
     ou o próprio programa; o comando mora todo em src/roteiroCli.mjs, que lê as próprias flags. */
  case 'roteiro': {
    const R = await import('./src/roteiroCli.mjs')
    process.exitCode = await R.main(argv)
    break
  }

  /* CC-1037: cc textos levantar|aplicar --pasta <projeto> [--areas app,componentes,dados,motor] [--ensaio]
     levantar: acha cada texto do app e escreve os baralhos `textos-<área>` (o Tinder do painel mostra).
     aplicar:  troca no código os textos que ele editou (voto "Editar" com o texto novo na nota). Não faz commit. */
  case 'textos': {
    const X = await import('./src/textosApp.mjs')
    const acao = positional[1]; const projeto = path.resolve(val('--pasta') || process.cwd())
    if (acao === 'levantar') {
      const r = X.levantar(projeto)
      const areas = val('--areas') ? new Set(String(val('--areas')).split(',').map((a) => a.trim())) : null
      const itens = areas ? r.itens.filter((i) => areas.has(X.areaDe(i.arquivo))) : r.itens
      const base = X.enderecoDoProjeto(projeto, { url: val('--url') || null }) // CC-1067: o link de cada carta
      const pacote = X.montarBaralhos(itens, { projeto: path.basename(projeto).replace(/^(VPS|PC)_/, ''), base })
      const escritos = X.gravar(projeto, pacote)
      console.log(`\n${r.itens.length} texto(s) achado(s)${areas ? `, ${itens.length} nas áreas pedidas` : ''}; ${r.dinamicos} montado(s) em tempo de execução ficaram de fora.`)
      for (const e of escritos) console.log(`  ${e.nome}: ${e.cartas} carta(s)`)
      console.log('\nAbra o painel, aba Revisões. Em cada carta: Aprovo, Editar (o campo abre com o texto atual, você ajusta e envia) ou Recuso.')
      console.log(`Quando terminar: cc textos aplicar --pasta ${projeto}\n`)
      /* CC-1066: a trava do print. Não fotografa aqui (o navegador não roda no sandbox): avisa o que falta */
      const C = await import('./src/cartas.mjs')
      const faltam = C.listarDecks(projeto).filter((n) => n.startsWith('textos-')).reduce((t, n) => t + C.semPrint(JSON.parse(fs.readFileSync(path.join(projeto, 'docs', 'cartas', n + '.json'), 'utf8'))).length, 0)
      const temEndereco = Boolean(base)
      if (faltam && temEndereco) console.log(`${faltam} cartas de texto sem print: rode \`cc textos print --pasta ${projeto}\` antes de pedir a revisão\n`)
      else if (!temEndereco) console.log('projeto sem endereço para fotografar: as cartas ficam só com texto, arquivo e linha\n')
    } else if (acao === 'print') {
      /* CC-1066: o print de cada carta de texto (contorno rosa no bloco). Precisa do Chrome: rode fora do sandbox */
      const P = await import('./src/printTextos.mjs')
      const dir = path.join(projeto, 'docs', 'cartas')
      const pedido = val('--baralho') ? String(val('--baralho')).replace(/\.json$/, '') : null
      const nomes = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => /^textos-[a-z0-9-]+\.json$/.test(f)).map((f) => f.slice(0, -5))
        .filter((n) => !pedido || n === pedido || n === 'textos-' + pedido)
      if (!nomes.length) { console.error('nenhum baralho de texto encontrado em ' + dir); process.exit(1) }
      for (const n of nomes) {
        let r
        try { r = await P.imprimir({ baralhoArquivo: path.join(dir, n + '.json'), pasta: projeto, refazer: has('--refazer'), url: val('--url') || null, estados: val('--estados') || null }) }
        catch (e) { console.error(`${n}: ${e.message}`); process.exit(1) }
        console.log(`\n${n}: ${P.relatorio(r)}`)
      }
      console.log('')
    } else if (acao === 'aplicar') {
      const r = X.aplicar(projeto, { ensaio: has('--ensaio') })
      console.log(`\n${has('--ensaio') ? '[ensaio, nada gravado] ' : ''}${r.aplicadas.length} edição(ões) aplicada(s), ${r.puladas.length} pulada(s).`)
      for (const a of r.aplicadas) console.log(`  ${a.arquivo}\n    de:   ${a.de}\n    para: ${a.para}`)
      for (const p of r.puladas) console.log(`  pulada ${p.id}${p.arquivo ? ' (' + p.arquivo + ')' : ''}: ${p.motivo}`)
      console.log(r.aplicadas.length && !has('--ensaio') ? '\nSem commit. Rode os testes do projeto e confira o diff.\n' : '')
    } else die('uso: cc textos levantar|aplicar|print --pasta <projeto> [--areas app,componentes,dados,motor] [--ensaio]')
    break
  }

  case 'testmap': {
    const T = await import('./src/testmap.mjs')
    const raiz = val('--dir') || process.cwd()
    const mapa = T.montarMapa(raiz)

    if (has('--json')) { console.log(JSON.stringify(mapa, null, 1)); break }

    /* `--falta <dimensao>` responde a pergunta que ele fez ao pedir o mapa:
       o que ainda não é verificado. Sem isto, usar o mapa exigiria escrever
       um filtro toda vez. */
    const falta = val('--falta')
    if (falta) {
      if (!T.DIMENSOES[falta]) die(`não conheço a dimensão "${falta}". Use: ${Object.keys(T.DIMENSOES).join(', ')}`)
      const lista = mapa.itens.filter((i) => !i.dimensoes[falta]?.coberto
        && !/não se aplica/.test(i.dimensoes[falta]?.nota || ''))
      if (has('--lista')) { console.log(JSON.stringify(lista, null, 1)); break }
      console.log(`\n${lista.length} item(ns) sem "${falta}" coberto: ${T.DIMENSOES[falta]}\n`)
      for (const i of lista) console.log(`  ${i.tipo.padEnd(13)} ${i.rotulo}  ${i.onde}`)
      console.log('')
      break
    }

    const { json, md } = T.gravar(raiz, mapa)
    console.log(`\ntest-map gerado:\n  ${json}\n  ${md}\n`)
    const dims = Object.keys(T.DIMENSOES)
    console.log(`  ${'tipo'.padEnd(14)}${'itens'.padStart(6)}  ${dims.map((d) => d.padStart(9)).join('')}`)
    for (const [tipo, r] of Object.entries(mapa.resumo)) {
      console.log(`  ${tipo.padEnd(14)}${String(r.total).padStart(6)}  `
        + dims.map((d) => `${r[d]}/${r.total}`.padStart(9)).join(''))
    }
    console.log('\n  Coberto quer dizer CITADO em teste, não testado de ponta a ponta.')
    console.log('  O que falta numa dimensão:  node cc.mjs testmap --falta funciona\n')
    break
  }
  case 'estilo': {
    const E = await import('./src/estilo.mjs')
    if (arg === 'padrao') {
      console.log(`${E.ARQUIVO_PADRAO()}\n`)
      console.log(E.lerPadrao())
      break
    }
    const r = E.retrato()
    if (has('--json')) { console.log(JSON.stringify(r, null, 2)); break }
    if (!r) {
      console.log('\nainda não medi nenhuma resposta. O hook `estilo-fim` precisa estar registrado.\n')
      break
    }
    const seta = r.tendenciaPalavras == null ? '' : r.tendenciaPalavras < 0 ? '↓' : '↑'
    console.log(`\nPadrão de resposta — últimas ${r.janela} de ${r.total}\n`)
    console.log(`  ${String(r.linhas).padStart(4)} linhas por resposta, em média`)
    console.log(`  ${String(r.palavras).padStart(4)} palavras ${
      r.tendenciaPalavras == null ? '(sem passado para comparar ainda)' : `${seta} ${Math.abs(r.tendenciaPalavras)}% contra as ${r.janela} anteriores`}`)
    console.log(`  ${String(r.autodefesa).padStart(4)} com parágrafo de autodefesa`)
    console.log('\n  Tendência, não nota: falso positivo é esperado.\n')
    break
  }

  /* CC-86: "o que quebra se eu mexer aqui?", lido do código de agora.
     Sem argumento, mostra os arquivos mais perigosos de tocar no projeto. */
  case 'deps': {
    const D = await import('./src/dependencias.mjs')
    const raiz = path.resolve(val('--dir') || process.cwd())
    const g = D.mapear(raiz)
    if (has('--json')) { console.log(JSON.stringify({ ...g, usa: undefined, usadoPor: undefined, top: D.maisUsados(g, 20) }, null, 2)); break }

    console.log(`\n${g.arquivos} arquivos · ${g.ligacoes} ligações · lido ${g.kb} KB em ${g.ms}ms\n`)
    if (!arg) {
      console.log('  os mais perigosos de tocar (quantos dependem deles):\n')
      for (const m of D.maisUsados(g, 8)) {
        console.log(`  ${String(m.dependentes).padStart(3)}  ${m.arquivo}`)
      }
      console.log('\n  para um arquivo:  cc deps <caminho>\n')
      break
    }
    const i = D.impactoDe(g, arg)
    if (!i.existe) { console.log(`  ${i.arquivo}: não achei este arquivo no projeto\n`); break }
    console.log(`  ${i.arquivo}\n`)
    console.log(i.diretos.length
      ? `  usam ele diretamente (${i.diretos.length}):\n${i.diretos.map((a) => `    ${a}`).join('\n')}`
      : '  ninguém usa este arquivo')
    const indiretos = i.todos.filter((a) => !i.diretos.includes(a))
    if (indiretos.length) {
      console.log(`\n  e por tabela (${indiretos.length}):\n${indiretos.map((a) => `    ${a}`).join('\n')}`)
    }
    console.log('')
    break
  }

  /* CC-94: a prévia que vai para o telefone dele, padronizada.
     Antes era um script novo em /tmp a cada vez, e todos saíram com fonte de
     tela larga — ele lê andando, e teve que dar zoom em todos. */
  case 'previa': {
    const P = await import('./src/previa.mjs')
    if (!arg) {
      die('uso: node cc.mjs previa <arquivo.md> [--saida x.html] [--layout]\n'
        + '     --layout usa o CSS real do painel, para conferir TELA (não para ler)')
    }
    const origem = path.resolve(arg)
    if (!fs.existsSync(origem)) die(`não achei: ${origem}`)

    const md = fs.readFileSync(origem, 'utf8')
    // o `# título` do arquivo vira o título da página; o nome é o reserva
    const titulo = (md.match(/^#\s+(.+)$/m) || [])[1] || path.basename(origem, path.extname(origem))
    const saida = path.resolve(val('--saida') || path.join(
      process.env.TMPDIR || '/tmp', `${path.basename(origem, path.extname(origem))}.html`))

    P.gravar(saida, {
      titulo,
      subtitulo: `de ${path.relative(process.cwd(), origem)}`,
      corpo: P.deMarkdown(md.replace(/^---[\s\S]*?---\n/, '').replace(/^#\s+.+$/m, '')),
      modo: has('--layout') ? 'layout' : 'leitura',
    })
    console.log(saida)
    break
  }

  /* A Bancada: o catálogo inteiro, e cada camada rodando sozinha.
     Decisão dele em 15/08 — declarar tudo vale por si, porque o catálogo passa
     a ser o mapa do que EXISTE para verificar, não a lista do que eu escrevi. */
  case 'bancada': {
    const B = await import('./src/bancada.mjs')
    const C = await import('./src/bancadaCatalogo.mjs')
    const raiz = path.resolve(val('--dir') || process.cwd())

    if (arg && arg !== 'rodar') die('uso: node cc.mjs bancada [rodar <camada>] [--dir X]')

    /* Os domínios da camada TLS saem do retrato da VPS que já existe — o
       `serverName` do nginx. Ele traz VÁRIOS por linha
       ("ahtleta.com.br www.ahtleta.com.br"), e passar a linha inteira como
       endereço deu dois falsos positivos no primeiro teste. */

    if (arg === 'rodar') {
      const id = positional[2]
      if (!id) die(`uso: node cc.mjs bancada rodar <camada>\ncamadas: ${C.CAMADAS.filter((c) => c.implementada).map((c) => c.id).join(', ')}`)
      const camada = C.camadaDe(id)
      if (!camada) die(`camada desconhecida: ${id}`)
      if (!camada.implementada) {
        die(`"${camada.nome}" está declarada mas ainda não roda.\n  ${camada.explica}\n`
          + `  ferramenta prevista: ${camada.ferramenta || '(própria)'}`)
      }
      console.log(`\n${camada.nome} — ${raiz}\n`)

      /* Os domínios da camada TLS saem do retrato da VPS que já existe. O
         `serverName` do nginx traz VÁRIOS por linha ("a.com.br www.a.com.br"),
         e passar a linha inteira como endereço deu dois falsos positivos no
         primeiro teste — daí o split. */
      const { readConfig } = await import('./src/config.mjs')
      const dominios = [...new Set(
        (readConfig().vpsSnapshot?.nginx || [])
          .flatMap((n) => String(n.serverName || '').split(/\s+/))
          .filter((d) => d.includes('.') && !d.includes('_') && !d.startsWith('*')),
      )]

      const r = await B.rodar(raiz, id, { dominios })
      if (r.erro) die(`  falhou: ${r.erro}`)
      if (!r.achados?.length) { console.log('  nada encontrado\n'); break }
      for (const a of r.achados) {
        console.log(`  [${a.gravidade}] ${a.titulo}`)
        console.log(`     onde: ${a.onde}`)
        if (a.conserto) console.log(`     como consertar: ${a.conserto}`)
      }
      console.log(`\n  ${r.achados.length} achado(s)\n`)
      process.exitCode = 1 // serve em CI: achado é falha
      break
    }

    const porGrupo = new Map()
    for (const c of C.CAMADAS) {
      if (!porGrupo.has(c.grupo)) porGrupo.set(c.grupo, [])
      porGrupo.get(c.grupo).push(c)
    }
    const rodam = C.CAMADAS.filter((c) => c.implementada).length
    console.log(`\n${C.CAMADAS.length} camadas · ${rodam} rodam hoje · ${C.CAMADAS.length - rodam} declaradas\n`)
    for (const [grupo, lista] of porGrupo) {
      console.log(`  ${grupo}`)
      for (const c of lista) {
        console.log(`    ${c.implementada ? '●' : '○'} ${c.id.padEnd(18)} ${c.nome}`)
      }
    }
    console.log('\n  ● roda agora   ○ declarada, ainda não implementada')
    console.log('  rodar uma:  cc bancada rodar <camada>\n')
    break
  }

  case 'json': {
    /* CC-124: achado em 17/08 pela sessão do app_escritorio, e confirmado
       medindo os dois lados no mesmo minuto — este comando respondia
       `{"jobs":[],"summary":{"total":0,...}}` com cinco agentes de verdade
       trabalhando, porque só varria a pasta de jobs de BACKGROUND. Sessão
       interativa (o caso normal na VPS, via Remote Control) grava em
       `control-center-sessoes/`, por outro caminho, que só o painel lia.

       O estrago está no `summary` zerado, não na lista vazia: `total: 0` e
       `projects: []` respondem com ar de autoridade, e quem confere acha que
       o reporte falhou — mesma família do botão que responde "ok" com o
       processo morto atrás. A correção é somar as duas fontes, a mesma conta
       que `/api/jobs` já faz no painel (`ignorar` evita duplicar quando a
       sessão interativa também tem job). */
    const doBackground = readJobs()
    const { readSessoes } = await import('./src/sessoes.mjs')
    const interativas = readSessoes(Date.now(), {
      ignorar: doBackground.flatMap((j) => [j.id, j.sessionId]),
    })
    const jobs = [...doBackground, ...interativas]
    console.log(JSON.stringify({ jobs, summary: summarize(jobs) }, null, 2))
    break
  }

  case undefined: {
    const wantWeb = !has('--no-web')
    const wantTui = !has('--web-only')
    const { url } = wantWeb ? await startWeb({ port }) : { url: null }
    if (wantTui) startTui({ link: url })
    else console.log(`control center: ${url}`)
    break
  }

  /* CC-1068: o modo Regente do arquiteto, pelo terminal e pelo timer (tools/plantao). `passo` roda um passo do arquiteto
     nesta pasta, no mesmo processo de sempre (src/arquiteto.mjs --passo), e só vale com o Regente ligado. */
  case 'regente': {
    const R = await import('./src/regente.mjs')
    const raiz = path.resolve(val('--pasta') || process.cwd())
    if (arg === 'ligar') console.log(JSON.stringify(R.ligar(raiz, { risco: has('--risco') }), null, 1))
    else if (arg === 'desligar') console.log(JSON.stringify(R.desligar(raiz), null, 1))
    else if (arg === 'estado') {
      const ultimas = (f) => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('- ')).slice(-5) } catch { return [] } }
      console.log(JSON.stringify({ ...R.ler(raiz), regras: { projeto: ultimas(R.arquivoRegras(raiz)), geral: ultimas(R.arquivoRegrasGeral()) } }, null, 1))
    } else if (arg === 'regra') {
      const r = R.aprender(raiz, positional[2], { geral: has('--geral') })
      if (!r.ok) die(r.erro)
      console.log(`anotada em ${r.arquivo}: ${r.linha}`)
    } else if (arg === 'passo') {
      if (!R.ler(raiz).ligado) die(`o Regente está desligado em ${raiz}`)
      const { spawn } = await import('node:child_process')
      const filho = spawn(process.execPath, [(await import('node:url')).fileURLToPath(new URL('./src/arquiteto.mjs', import.meta.url)), '--pasta', raiz, '--passo'], { cwd: raiz, stdio: 'inherit' })
      await new Promise((ok) => filho.on('close', (c) => { process.exitCode = c || 0; ok() }))
    } else die('uso: cc regente ligar|desligar|estado|passo [--pasta <projeto>] [--risco]  ou  cc regente regra "<texto>" [--geral]')
    break
  }

  /* CC-1075: `cc sessao encerrar` marca ESTA sessão como encerrada no painel e fecha o tmux dela em 6 s. */
  case 'guia': {
    // CC-1076: o guia de uma frente, escrito pelo Haiku. `cc guia frente <nome> [--ensaio]`
    const nome = positional[2]
    if (arg !== 'frente' || !nome) die('uso: node cc.mjs guia frente <nome da frente> [--ensaio] [--saida <arquivo>]')
    const { acharRaiz } = await import('./src/guias.mjs')
    const { gerar, TETO_TOTAL, arquivoLog } = await import('./src/guiaHaiku.mjs')
    const raizG = acharRaiz(process.cwd())
    if (!raizG) die('sem docs/backlog.jsonl aqui: rode dentro de um projeto')
    const r = gerar({ raiz: raizG, frente: nome, ensaio: has('--ensaio'), saida: val('--saida') })
    if (r.status === 'ensaio') {
      console.log(`ensaio da frente "${nome}": ${r.itens.length} itens (${r.itens.join(', ')}), ${r.bytes} bytes de material (teto ${TETO_TOTAL}), ${r.arquivos.length} arquivos de código`)
      for (const c of r.cortes) console.log(`  cortou: ${c}`)
      console.log('nenhum modelo foi chamado')
    } else if (r.status === 'gravou') console.log(`guia gravado: ${r.arquivo} (modelo ${r.modelo}, citações ${r.citacoes.certas} de ${r.citacoes.total}, estado ${r.estado.certas} de ${r.estado.total})`)
    else die(`guia não gerado: ${r.status}${r.erro ? `: ${r.erro}` : ''} (log: ${arquivoLog()})`)
    break
  }

  /* CC-1080, passo 1: a cápsula de um projeto (backup que volta igual, sem IA).
     fazer <pasta> [--saida <pasta>] [--segredo a,b] [--senha-stdin]   grava a cápsula e a prova numa pasta temporária
     provar <arquivo> [--senha-stdin]                                  restaura numa pasta temporária, compara e grava `provada`
     ensaio <pasta>                                                    só mede tamanho e disco livre, não grava
     A senha dos segredos vem SÓ por stdin (--senha-stdin): nunca por argumento, variável ou arquivo. */
  case 'capsula': {
    const alvo = positional[2]
    if (!['fazer', 'provar', 'ensaio'].includes(arg) || !alvo) die('uso: node cc.mjs capsula fazer|ensaio <pasta do projeto> [--saida <pasta>] [--segredo a,b] [--senha-stdin]\n     node cc.mjs capsula provar <arquivo .capsula.tar.gz> [--senha-stdin]')
    const C = await import('./src/capsula.mjs')
    const senha = has('--senha-stdin') ? fs.readFileSync(0, 'utf8').split('\n')[0].replace(/\r$/, '') : null
    const extras = (val('--segredo') || '').split(',').map((x) => x.trim()).filter(Boolean)
    const saida = val('--saida') ? path.resolve(val('--saida')) : C.pastaCapsulas()
    try {
      if (arg === 'ensaio') {
        const e = C.ensaio(alvo, { saida, extras })
        console.log(`pasta: ${e.raiz}\n${e.entradas} entradas, ${C.formatarBytes(e.bytes)} (pico de gravação estimado ${C.formatarBytes(e.pico)})\ndisco livre em ${saida}: ${C.formatarBytes(e.livre)}; sobraria ${C.formatarBytes(e.sobra)} (mínimo ${C.formatarBytes(C.MIN_SOBRA)})\nsegredos: ${e.segredos.length ? e.segredos.join(', ') : 'nenhum'}\ncabe: ${e.cabe ? 'sim' : 'NÃO'}\n(nada foi gravado)`)
        if (!e.cabe) process.exitCode = 1
      } else if (arg === 'fazer') {
        const r = await C.fazer(alvo, { senha, saida, extras })
        console.log(`cápsula: ${r.arquivo}\ntamanho: ${C.formatarBytes(r.bytes)} (${r.bytes} bytes)\nprova: ${r.prova.ok ? 'OK' : 'FALHOU'}, ${r.prova.motivo}`)
        if (!r.prova.ok) process.exitCode = 1
      } else {
        const r = C.provar(path.resolve(alvo), { senha })
        console.log(`prova: ${r.ok ? 'OK' : r.parcial ? 'PARCIAL' : 'FALHOU'}, ${r.motivo}`)
        if (!r.ok) process.exitCode = r.parcial ? 2 : 1
      }
    } catch (e) { die(`cápsula: ${e.message}`) }
    break
  }

  case 'sessao': {
    if (arg !== 'encerrar') die('uso: cc sessao encerrar [--so-marcar]')
    const { encerrar } = await import('./src/encerrarSessao.mjs')
    const r = await encerrar({ soMarcar: has('--so-marcar') })
    if (!r.ok) die(r.erro)
    console.log(r.texto)
    break
  }

  /* CC-852: a conferência padrão (abre, anda, teste) declarada e validada no AGENTS.md de cada projeto.
     padrao [--projeto <pasta>] [--ensaio]   roda uma candidata por vez (teto 300 s) e só declara a que passa */
  case 'conferencia': {
    if (arg !== 'padrao') die('uso: node cc.mjs conferencia padrao [--projeto <pasta>] [--ensaio]')
    const { declararConferenciaPadrao } = await import('./src/maestro.mjs')
    const ensaio = has('--ensaio')
    const alvo = val('--projeto')
    const linhas = await declararConferenciaPadrao({ projeto: alvo, ensaio, aoLinha: (l) => console.error(`  ${l.projeto}: ${l.resultado}`) })
    const larg = (k) => Math.max(k.length, ...linhas.map((l) => l[k].length))
    const [a, b] = [larg('projeto'), larg('conferencia')]
    const linha = (x, y, z) => `${x.padEnd(a)} | ${y.padEnd(b)} | ${z}`
    console.log(`\n${linha('projeto', 'conferência', 'resultado')}\n${'-'.repeat(a + b + 14)}`)
    for (const l of linhas) console.log(linha(l.projeto, l.conferencia, l.resultado))
    if (ensaio) console.log('\n(ensaio: nada foi rodado nem gravado)')
    console.log()
    break
  }

  /* CC-1103: o tipo de cada caixa do ROADMAP (Decidir, Executar, Conferir) e o modelo que ele pede.
     tipos [arquivo.md] [--json]   sem arquivo, lê docs/ROADMAP.md da pasta atual */
  case 'tipos': {
    const { lerCaixas, contar } = await import('./src/tipoTarefa.mjs')
    const arq = arg || 'docs/ROADMAP.md'
    let md; try { md = fs.readFileSync(arq, 'utf8') } catch (e) { die(`não consegui ler ${arq}: ${e.message}`) }
    const caixas = lerCaixas(md)
    if (has('--json')) { console.log(JSON.stringify({ arquivo: arq, total: caixas.length, porTipo: contar(caixas), caixas }, null, 2)); break }
    console.log(`\n  ${arq}: ${caixas.length} caixa(s)  ${Object.entries(contar(caixas)).map(([k, v]) => `${k} ${v}`).join(' · ')}\n`)
    for (const c of caixas) console.log(`  ${c.feita ? '✓' : ' '} ${c.tipo.padEnd(8)} ${c.modelo}/${c.esforco}  ${c.texto.slice(0, 80)}${c.por === 'padrão' ? '  (verbo desconhecido: padrão)' : ''}`)
    console.log()
    break
  }

  /* CC-1104: os ajudantes de qualquer projeto.  ajudantes [listar] | qual "<tarefa>" | novo <nome> --tipo Executar|Conferir
     [--faz "<domínio>"] [--sobrescrever] | instalar (skills e ajudantes do repositório para ~/.claude; fora da caixa de
     proteção na VPS, direto no PC) */
  case 'ajudantes': {
    const A = await import('./src/ajudantes.mjs')
    const S = await import('./src/skills.mjs')
    const acao = arg || 'listar'
    const alvo = positional[2]
    if (acao === 'listar') {
      for (const a of A.listarAjudantes()) console.log(`  ${a.instalado ? '✓' : ' '} ${a.nome.padEnd(22)} ${a.noRepo ? '' : '(só instalado, fora do repositório)'}${a.noRepo && !a.instalado ? 'falta instalar: cc ajudantes instalar' : ''}`)
    } else if (acao === 'qual') {
      if (!alvo) die('uso: cc ajudantes qual "<texto da tarefa>"')
      const q = A.qual(alvo)
      if (has('--json')) { console.log(JSON.stringify(q, null, 2)); break }
      console.log(`  ${q.tipo} (${q.por === 'verbo' ? `pelo verbo "${q.verbo}"` : q.por}): ${q.modelo}/${q.esforco}, ${q.onde}`)
      console.log(q.ajudante ? `  ajudantes que servem: ${q.servem.map((a) => a.nome + (a.instalado ? '' : ' (não instalado)')).join(', ') || `nenhum ainda (crie: cc ajudantes novo ${q.ajudante} --tipo ${q.tipo})`}` : '  sem ajudante: faça na sessão principal')
    } else if (acao === 'novo') {
      if (!alvo || !val('--tipo')) die('uso: cc ajudantes novo <nome> --tipo Executar|Conferir [--faz "<domínio>"] [--sobrescrever]')
      try { console.log('  escrito: ' + A.criarAjudante({ nome: alvo, tipo: val('--tipo'), faz: val('--faz', ''), sobrescrever: has('--sobrescrever') })) } catch (e) { die('  ' + e.message) }
      const r = S.instalarAgentesDoRepositorio().feitos.find((f) => f.ajudante === alvo)
      console.log(r?.acao === 'falhou' ? `  NÃO instalado (${r.erro}): rode \`cc ajudantes instalar\` fora da caixa de proteção, ou religue o painel` : '  instalado em ~/.claude/agents (vale a partir da próxima sessão)')
    } else if (acao === 'instalar') {
      const sk = S.instalarDoRepositorio().feitos; const ag = S.instalarAgentesDoRepositorio().feitos
      for (const f of sk) console.log(`  skill ${f.skill}/${f.agente}: ${f.acao}${f.erro ? ' (' + f.erro + ')' : ''}`)
      for (const f of ag) console.log(`  ajudante ${f.ajudante}: ${f.acao}${f.erro ? ' (' + f.erro + ')' : ''}`)
      if (!sk.length && !ag.length) console.log('  tudo já instalado, nada mudou')
      if ([...sk, ...ag].some((f) => f.acao === 'falhou')) process.exit(1)
    } else die('uso: cc ajudantes [listar] | qual "<tarefa>" | novo <nome> --tipo X | instalar')
    break
  }

  /* CC-1095: prova automática. O robô fotografa a tela de cada item em prova (conferência olho:) e monta a carta
     no Revisar um por um; o voto dele muda o estado.  automatica [--item <ID>] [--ensaio] */
  case 'prova': {
    if (arg !== 'automatica') die('uso: node cc.mjs prova automatica [--item <ID>] [--ensaio]')
    const { montarDeck, aplicarVotosPendentes } = await import('./src/provaAutomatica.mjs')
    if (!has('--ensaio')) for (const v of await aplicarVotosPendentes(process.cwd())) console.log('  voto aplicado: ' + v)
    const r = await montarDeck(process.cwd(), { item: val('--item'), ensaio: has('--ensaio'), aoLinha: (l) => console.log('  ' + l) })
    console.log(`\n${r.feitas.length} carta(s) pronta(s), ${r.semReceita.length} sem receita, ${r.falhas.length} falha(s)`)
    process.exit(0)
  }

  default:
    die(`comando desconhecido: ${cmd}\nveja os comandos no topo de cc.mjs`)
}
