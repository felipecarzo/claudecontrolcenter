/**
 * Testes da federação. Rodam em qualquer máquina, sem rede e sem job real.
 *
 *   node test-federacao.mjs
 */
import assert from 'node:assert'
import {
  LIMITE_PACOTE, SEM_CONTATO_MS, carimbar, maquinasConhecidas, mesclar,
  mesclarTempo, montarPacote, validarPacote, herdarFalas,
} from './src/federacao.mjs'

let n = 0
const ok = (nome) => { n++; console.log('  ok  ', nome) }

const LOCAL = { id: 'aaa11111', nome: 'VPS' }
const PC = { id: 'bbb22222', nome: 'ALIENWARE-LIPE' }

// ------------------------------------------------------------- validação
assert.equal(validarPacote(null).ok, false)
assert.equal(validarPacote({}).ok, false, 'pacote sem máquina tem que ser recusado')
assert.equal(validarPacote({ maquina: { id: '' } }).ok, false)
ok('pacote sem identidade é recusado')

// id vira nome de arquivo: travessia de caminho não pode passar
const sujo = validarPacote({ maquina: { id: '../../etc/passwd', nome: 'x' } })
assert.equal(sujo.ok, true)
assert.equal(sujo.pacote.maquina.id, 'etcpasswd', 'id tem que ser higienizado')
assert.ok(!sujo.pacote.maquina.id.includes('/'))
assert.ok(!sujo.pacote.maquina.id.includes('.'))
ok('id malicioso é higienizado antes de virar caminho')

const gigante = validarPacote({ maquina: { id: 'x' }, jobs: new Array(5000).fill({ id: 'j' }) })
assert.equal(gigante.pacote.jobs.length, 500, 'lista gigante tem que ser cortada')
assert.deepEqual(validarPacote({ maquina: { id: 'x' }, jobs: 'nao é lista' }).pacote.jobs, [])
ok('lista absurda é cortada e tipo errado vira lista vazia')

const nomeLongo = validarPacote({ maquina: { id: 'x', nome: 'n'.repeat(500) } })
assert.equal(nomeLongo.pacote.maquina.nome.length, 60)
ok('nome longo é truncado')

// ---------------------------------------------------------------- carimbo
const carimbado = carimbar([{ id: 'j1' }, { id: 'j2' }], LOCAL)
assert.equal(carimbado.length, 2)
assert.deepEqual(carimbado[0].origem, LOCAL)
assert.deepEqual(carimbar(null, LOCAL), [], 'nada não pode explodir')
ok('carimbo de origem em lista, inclusive vazia')

// ----------------------------------------------------------------- mescla
const pacoteDoPc = {
  maquina: PC,
  jobs: [{ id: 'j1', subject: 'do PC' }, { id: 'x9', subject: 'outro do PC' }],
  idadeMs: 1000, semContato: false,
}
const juntos = mesclar([{ id: 'j1', subject: 'da VPS' }], [pacoteDoPc], LOCAL)
assert.equal(juntos.length, 3, 'mesmo id em máquinas diferentes são agentes diferentes')
assert.equal(juntos.filter((j) => j.id === 'j1').length, 2)
assert.deepEqual(juntos[0].origem.nome, 'VPS')
assert.equal(juntos.find((j) => j.subject === 'do PC').origem.nome, 'ALIENWARE-LIPE')
ok('mescla não deixa uma máquina sobrescrever job de outra com id igual')

// o mesmo pacote duas vezes não duplica
const duplicado = mesclar([], [pacoteDoPc, pacoteDoPc], LOCAL)
assert.equal(duplicado.length, 2)
ok('pacote repetido não duplica linha')

// campo diferente de jobs
const comServidores = mesclar([{ pid: 1 }], [{ maquina: PC, servidores: [{ pid: 2 }] }], LOCAL, 'servidores')
assert.equal(comServidores.length, 2)
assert.equal(comServidores[1].origem.nome, 'ALIENWARE-LIPE')
ok('mescla serve para servidores, não só para agentes')

// ------------------------------------------------------------- as máquinas
const ms = maquinasConhecidas([{ maquina: PC, idadeMs: SEM_CONTATO_MS + 1, semContato: true }], LOCAL)
assert.equal(ms.length, 2)
assert.equal(ms[0].local, true, 'a máquina local vem primeiro')
assert.equal(ms[0].nome, 'VPS')
assert.equal(ms[1].semContato, true, 'máquina velha continua na lista, marcada')
ok('lista de máquinas para o filtro, com quem está sem contato marcado')

// ------------------------------------------------------------- montar
const pacote = montarPacote({
  maquina: LOCAL,
  jobs: [{
    id: 'j1', subject: 'ok', status: 'working', tokens: 10,
    // campos pesados que NÃO podem ir na rede
    rawState: { enorme: 'x'.repeat(1000) }, intent: 'y'.repeat(1000), explicacoes: { a: 1 },
  }],
})
assert.equal(pacote.jobs.length, 1)
assert.equal(pacote.jobs[0].subject, 'ok')
assert.equal(pacote.jobs[0].rawState, undefined, 'estado cru não vai na rede')
assert.equal(pacote.jobs[0].intent, undefined)
assert.ok(pacote.em > 0)
assert.ok(JSON.stringify(pacote).length < LIMITE_PACOTE)
ok('pacote leva só o que a tela precisa, sem o estado cru')

// --------------------------------------------------------- tempo somado
const tempoVps = { projetos: [
  { projeto: 'inovallbond', ativoMs: 3_600_000, tokens: 100, valor: 500, custoReal: 40, sobra: 460 },
  { projeto: 'proj_carzo', ativoMs: 1_800_000, tokens: 50, valor: 0, custoReal: null, sobra: null },
] }
const tempoPc = { projetos: [
  { projeto: 'inovallbond', ativoMs: 7_200_000, tokens: 900, valor: 9999, custoReal: 111, sobra: 1 },
] }
const somado = mesclarTempo(tempoVps, [{ maquina: PC, tempo: tempoPc, idadeMs: 5 }], LOCAL)

const inovall = somado.projetos.find((p) => p.projeto === 'inovallbond')
assert.equal(inovall.ativoMs, 10_800_000, '1h da VPS + 2h do PC = 3h')
assert.equal(inovall.tokens, 1000)
assert.equal(inovall.porMaquina.length, 2, 'a quebra por máquina é o que o filtro usa')
assert.equal(inovall.porMaquina[0].maquina.nome, 'VPS')
assert.equal(inovall.porMaquina[1].ativoMs, 7_200_000)
ok('horas e tokens somam entre as máquinas, com a quebra por origem')

// dinheiro NÃO soma: taxa e assinatura são de cada config
assert.equal(inovall.valor, 0, 'valor tem que ser recalculado por quem exibe')
assert.equal(inovall.custoReal, null)
assert.equal(inovall.sobra, null)
ok('dinheiro não é somado entre máquinas com tabelas diferentes')

// projeto que só existe numa das máquinas continua inteiro
const carzo = somado.projetos.find((p) => p.projeto === 'proj_carzo')
assert.equal(carzo.ativoMs, 1_800_000)
assert.equal(carzo.porMaquina.length, 1)
// e a ordem é por tempo, o maior primeiro
assert.equal(somado.projetos[0].projeto, 'inovallbond')
assert.equal(somado.federado, true)
ok('projeto de uma máquina só sobrevive, e a ordem é por tempo')

// sem pacote nenhum, o resultado é o local intacto
const sozinho = mesclarTempo(tempoVps, [], LOCAL)
assert.equal(sozinho.projetos.length, 2)
assert.equal(sozinho.federado, false)
assert.equal(mesclarTempo(null, [], LOCAL).projetos.length, 0, 'sem dado nenhum não pode explodir')
ok('sem outra máquina, a aba tempo continua como sempre foi')

// ------------------------------------------------------- ida e volta
const ida = montarPacote({ maquina: PC, jobs: [{ id: 'j9', subject: 'viajou' }] })
const volta = validarPacote(JSON.parse(JSON.stringify(ida)))
assert.equal(volta.ok, true)
assert.equal(volta.pacote.jobs[0].subject, 'viajou')
assert.equal(volta.pacote.maquina.nome, 'ALIENWARE-LIPE')
assert.ok(volta.pacote.recebidoEm > 0)
ok('pacote sobrevive ao ida e volta por JSON')

// ----------------------------- CC-440: o contrato entre quem manda e quem lê
{
  const { CONTRATO } = await import('./src/federacao.mjs')

  const p = montarPacote({ maquina: PC, jobs: [] })
  assert.equal(p.contrato, CONTRATO, 'o pacote declara o formato que fala')
  assert.equal(Object.keys(p)[0], 'contrato', 'primeiro campo: quem depura o JSON cru vê o formato antes do conteúdo')
  assert.equal(validarPacote(p).pacote.contrato, CONTRATO)

  /* A regra que decide se isto serve para alguma coisa: pacote de versão
     ANTERIOR continua sendo aceito. Recusar por causa do número faria a máquina
     sumir do painel sem explicação, e quem olha concluiria que ela está
     desligada. O número serve para AVISAR, nunca para fechar a porta. */
  const velho = { ...p }
  delete velho.contrato
  const v = validarPacote(velho)
  assert.equal(v.ok, true, 'pacote sem o campo continua entrando')
  assert.equal(v.pacote.contrato, 0, '0 quer dizer "não diz", que é toda versão anterior a 30/08')

  // vem da rede, então nada é confiado: texto, negativo e objeto viram 0
  for (const ruim of ['3; DROP TABLE', -5, null, {}, [], NaN, Infinity]) {
    assert.equal(validarPacote({ ...p, contrato: ruim }).pacote.contrato, 0, `contrato ${JSON.stringify(ruim)} tinha que virar 0`)
  }
  assert.equal(validarPacote({ ...p, contrato: 1.9 }).pacote.contrato, 1, 'quebrado trunca, não arredonda para cima')
  ok('CC-440: o pacote diz o formato, aceita quem não diz, e não confia no que vem da rede')
}

// ------------------------------- CC-165: o backlog de cada projeto no pacote
{
  const { resumirBacklogs } = await import('./src/federacao.mjs')

  const mapa = {
    atualizadoEm: 1700000000000,
    grupos: [
      {
        titulo: 'Aberto',
        frentes: [
          { titulo: 'CC-01 fazer a coisa', estado: 'aberto' },
          { titulo: 'CC-02 já foi', estado: 'feito' },
          { titulo: 'CC-03 outra coisa', estado: 'aberto' },
        ],
      },
    ],
  }

  const r = resumirBacklogs([{ projeto: 'meu_projeto', mapa }])
  assert.equal(r.length, 1)
  assert.equal(r[0].projeto, 'meu_projeto')
  assert.equal(r[0].frentes, 3)
  assert.equal(r[0].abertas, 2, 'frente feita não conta como aberta')
  assert.deepEqual(r[0].titulos, ['CC-01 fazer a coisa', 'CC-03 outra coisa'])
  ok('o resumo do backlog conta as frentes e separa o que está aberto')

  // projeto sem roadmap simplesmente não entra: mandar `null` faria a outra
  // ponta mostrar uma linha vazia com o nome do projeto e nada dentro
  assert.equal(resumirBacklogs([{ projeto: 'sem_roadmap', mapa: null }]).length, 0)
  assert.equal(resumirBacklogs([]).length, 0)
  assert.equal(resumirBacklogs([null, undefined]).length, 0)
  ok('projeto sem roadmap fica de fora, e lista suja não explode')

  /* CC-440, 30/08: o campo passa a levar o MAPA, não só a contagem.
   *
   * Condição dele ao aprovar o desenho: *"é importante que as informações que o
   * pc passe pra vps sejam as mais ricas possíveis pra gente ter controle dos
   * projetos, das tarefas, das sprints, roadmaps, enfim, tudo"*. Até aqui
   * viajavam a contagem e SEIS títulos, o que só faz sentido para quem está na
   * mesma máquina e pode abrir o arquivo. Da VPS ele não pode. */
  const rico = resumirBacklogs([{ projeto: 'meu_projeto', mapa }])[0]
  assert.equal(rico.lista.length, 3, 'a lista leva TODAS as frentes, não seis')
  assert.equal(rico.lista[0].grupo, 'Aberto', 'cada frente sabe de que sprint veio')
  assert.equal(rico.lista[1].estado, 'feito', 'o estado viaja, então a VPS separa feito de aberto')
  assert.equal(rico.sprints.length, 1)
  assert.equal(rico.sprints[0].titulo, 'Aberto')
  assert.equal(rico.cortado, false)
  // os campos antigos continuam: campo que some é tela que quebra sem erro
  assert.equal(rico.frentes, 3)
  assert.deepEqual(rico.titulos, ['CC-01 fazer a coisa', 'CC-03 outra coisa'])
  ok('CC-440: o backlog leva frentes, sprints e estado, sem perder os campos antigos')

  /* A citação é o que dá sentido à frente para ele, porque são as palavras
     dele. Vai cortada: uma fala longa vezes 581 frentes seria a maior parte do
     pacote. */
  const comFala = resumirBacklogs([{
    projeto: 'x',
    mapa: { grupos: [{ titulo: 'G', frentes: [{ titulo: 'T', estado: 'aberto', citacao: 'a'.repeat(900) }] }] },
  }])[0]
  assert.equal(comFala.lista[0].citacao.length, 300, 'a fala dele viaja, e cortada')

  /* Cortar em silêncio faria a VPS mostrar 600 de 900 sem ninguém saber, que é
     o mesmo formato de defeito de campo vazio contra campo ausente. */
  const gigante = {
    grupos: [{
      titulo: 'G',
      frentes: Array.from({ length: 700 }, (_, i) => ({ titulo: `F${i}`, estado: 'aberto' })),
    }],
  }
  const noTeto = resumirBacklogs([{ projeto: 'grande', mapa: gigante }])[0]
  assert.equal(noTeto.lista.length, 600, 'o teto protege o pacote')
  assert.equal(noTeto.frentes, 700, 'mas a contagem continua dizendo a verdade')
  assert.equal(noTeto.cortado, true, 'e o corte é declarado, nunca silencioso')
  ok('CC-440: o teto por projeto protege o pacote e avisa quando cortou')

  // o teto de títulos existe porque o pacote inteiro tem limite de 2 MB
  const muitas = {
    grupos: [{ frentes: Array.from({ length: 50 }, (_, i) => ({ titulo: `CC-${i} item`, estado: 'aberto' })) }],
  }
  const cortado = resumirBacklogs([{ projeto: 'grande', mapa: muitas }])[0]
  assert.equal(cortado.abertas, 50, 'a CONTAGEM não pode ser cortada, só a lista')
  assert.equal(cortado.titulos.length, 6)
  ok('a lista de títulos tem teto, e a contagem continua inteira')

  // o pacote carrega e o validador higieniza
  const comBacklog = montarPacote({ maquina: PC, backlogs: r })
  assert.equal(comBacklog.backlogs[0].projeto, 'meu_projeto')
  const validado = validarPacote(JSON.parse(JSON.stringify(comBacklog)))
  assert.equal(validado.ok, true)
  assert.equal(validado.pacote.backlogs[0].abertas, 2)

  /* CC-440: o mapa precisa SOBREVIVER à travessia, e este caso existe porque
     ele não sobreviveu na primeira tentativa. `validarPacote` recorta campo a
     campo de propósito (é rede entrando em disco), então campo que ela não
     conhece some calado: o pacote saía rico daqui e chegava magro do outro
     lado, sem erro em lugar nenhum. */
  const doOutroLado = validado.pacote.backlogs[0]
  assert.equal(doOutroLado.lista.length, 3, 'a lista tem que atravessar a validação')
  assert.equal(doOutroLado.sprints.length, 1, 'e as sprints também')
  assert.equal(doOutroLado.lista[0].grupo, 'Aberto')

  // e, como tudo aqui, sem confiar no remetente
  const sujo = validarPacote({
    maquina: PC,
    backlogs: [{
      projeto: 'x',
      lista: [{ titulo: 'a'.repeat(900), grupo: 1, estado: {}, peso: 'muito', citacao: 'b'.repeat(900) }],
      sprints: [{ titulo: '', frentes: 'dez' }],
      cortado: 'sim',
    }],
  }).pacote.backlogs[0]
  assert.equal(sujo.lista[0].titulo.length, 200, 'título gigante é cortado')
  assert.equal(sujo.lista[0].citacao.length, 300)
  assert.equal(sujo.lista[0].peso, null, 'peso que não é número vira null, nunca NaN')
  assert.equal(sujo.sprints.length, 0, 'sprint sem título não entra')
  assert.equal(sujo.cortado, true, 'o aviso de corte vira booleano de verdade')
  ok('CC-440: o mapa atravessa a validação, e nada do que vem da rede é copiado como veio')
  ok('o backlog sobrevive ao ida e volta por JSON')

  // pacote malformado não pode virar tela travada nem campo estranho
  const sujoB = validarPacote({
    maquina: { id: 'x1', nome: 'X' },
    backlogs: [
      { projeto: 'ok', frentes: 'muitas', abertas: null, titulos: 'nao é lista' },
      { semProjeto: true },
    ],
  })
  assert.equal(sujoB.pacote.backlogs.length, 1, 'item sem projeto é descartado')
  assert.equal(sujoB.pacote.backlogs[0].frentes, 0, 'texto no lugar de número vira zero')
  assert.deepEqual(sujoB.pacote.backlogs[0].titulos, [], 'texto no lugar de lista vira lista vazia')
  ok('backlog malformado é higienizado, campo a campo')
}

// ------------------------------------- CC-166: pedir sessão a outra máquina
//
// Casa isolada: a fila mora em disco, e escrever na pasta de federação DE
// VERDADE do Felipe durante o gate é o defeito que este projeto já cometeu
// uma vez com o bloco de notas dele.
{
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-ped-'))
  const antes = process.env.CC_HOME
  process.env.CC_HOME = casa
  try {
    const F = await import(`./src/federacao.mjs?casa=${encodeURIComponent(casa)}`)

    // o caminho feliz
    assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: 'proj_carzo' }).ok, true)
    assert.equal(F.pedidosPendentes().length, 1)
    ok('pedido para outra máquina entra na fila')

    // o que NÃO pode virar pedido: nada que pareça caminho
    assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: '../../etc/passwd' }).ok, false)
    assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: 'C:/Windows' }).ok, false)
    assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: '' }).ok, false)
    assert.equal(F.pedirSessao({ paraMaquina: '', projeto: 'proj_carzo' }).ok, false)
    assert.equal(F.pedidosPendentes().length, 1, 'nenhum pedido inválido pode ter entrado')
    ok('nome com caminho, vazio, ou sem destino é recusado antes de ser gravado')

    // dedo duplo no botão não abre duas sessões
    assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: 'proj_carzo' }).jaPedido, true)
    assert.equal(F.pedidosPendentes().length, 1)
    ok('mesmo projeto pedido de novo não duplica a fila')

    // a leitura consome, senão a sessão reabriria a cada ciclo de 30s
    F.pedirSessao({ paraMaquina: 'VPS', projeto: 'outro_projeto' })
    const meus = F.pegarPedidos('ALIENWARE-LIPE')
    assert.equal(meus.length, 1)
    assert.equal(meus[0].projeto, 'proj_carzo')
    assert.equal(F.pegarPedidos('ALIENWARE-LIPE').length, 0, 'ler duas vezes traria a mesma sessão de novo')
    ok('pegar consome o pedido, e é de uso único')

    // e não leva o que é de outra máquina junto
    assert.equal(F.pedidosPendentes().length, 1, 'o pedido da outra máquina tinha que continuar lá')
    assert.equal(F.pegarPedidos('VPS')[0].projeto, 'outro_projeto')
    ok('cada máquina só leva o que é dela')

    // pedido velho é pedido que ninguém foi buscar
    F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: 'antigo', now: Date.now() - F.VALIDADE_PEDIDO_MS - 1000 })
    assert.equal(F.pegarPedidos('ALIENWARE-LIPE').length, 0, 'pedido vencido não pode abrir sessão horas depois')
    ok('pedido vencido não é entregue')

    // a fila não pode ser lida como se fosse pacote de máquina
    assert.equal(F.lerPacotes().length, 0, '_pedidos.json não é uma máquina')
    ok('o arquivo da fila não vira máquina fantasma no painel')

    /* 19/08: o pacote seguinte não pode apagar o que o anterior trouxe.
       As horas viajam a cada 15 minutos e o pacote é empurrado a cada 30
       segundos; substituindo o arquivo inteiro, a VPS ficava 14 minutos e
       meio de cada 15 sem saber o tempo do PC. Medido na VPS: `porMaquina`
       da aba de tempo listava só a máquina local. */
    const maquina = { id: 'aa11bb22', nome: 'DESKTOP-TESTE' }
    F.gravarPacote({ maquina, jobs: [], em: Date.now() - 60000, tempo: { corteMin: 15, projetos: [{ projeto: 'proj_x', ativoMs: 3600000, tokens: 500 }] } })
    F.gravarPacote({ maquina, jobs: [], em: Date.now() })
    const guardado = F.lerPacotes().find((p) => p.maquina.id === 'aa11bb22')
    assert.ok(guardado?.tempo, 'o empurrão seguinte apagou as horas que o anterior trouxe')
    assert.equal(guardado.tempo.projetos[0].ativoMs, 3600000)
    ok('pacote sem horas não apaga as horas do anterior')

    // e a idade do campo herdado é a dele, não a do pacote que chegou agora
    assert.ok(guardado.idades?.tempo, 'o campo herdado precisa dizer de quando ele é')
    assert.ok(Date.now() - guardado.idades.tempo >= 59000, 'a idade das horas não pode ser a do pacote novo')
    ok('hora herdada carrega a própria idade, e não se disfarça de recém-chegada')

    // e quando o pacote novo TRAZ o campo, ele vence o guardado
    F.gravarPacote({ maquina, jobs: [], em: Date.now(), tempo: { corteMin: 15, projetos: [{ projeto: 'proj_x', ativoMs: 7200000, tokens: 900 }] } })
    const atualizado = F.lerPacotes().find((p) => p.maquina.id === 'aa11bb22')
    assert.equal(atualizado.tempo.projetos[0].ativoMs, 7200000, 'hora nova tem que vencer a guardada')
    ok('quando as horas novas chegam, elas substituem as antigas')

    /* CC-205: preservar sem prazo cria o defeito irmão. Se a varredura passar
       a falhar do outro lado, a máquina continua empurrando pacotes sem
       `tempo`, o arquivo continua devolvendo o último bom, e a tela mostra
       hora de anteontem com a máquina marcada em verde. Campo ausente a tela
       sabe dizer; campo velho ela não. */
    const velha = { id: 'cc33dd44', nome: 'PAROU-DE-MEDIR' }
    const antes = Date.now() - F.VALIDADE_HERDADO_MS - 60000
    F.gravarPacote({ maquina: velha, jobs: [], em: antes, tempo: { corteMin: 15, projetos: [{ projeto: 'p', ativoMs: 100 }] } })
    F.gravarPacote({ maquina: velha, jobs: [], em: Date.now() })
    const expirado = F.lerPacotes().find((p) => p.maquina.id === 'cc33dd44')
    assert.equal(expirado.tempo, undefined, 'hora vencida não pode continuar sendo servida como se fosse de agora')
    assert.ok(expirado.descartados?.some((d) => d.campo === 'tempo' && d.motivo === 'velho'), 'o descarte precisa ficar registrado, senão some calado')
    ok('dado herdado tem prazo, e vencido some em vez de posar de atual')

    // e dentro do prazo ele continua valendo, senão a correção acima teria
    // desfeito o conserto de 19/08
    const ainda = { id: 'ee55ff66', nome: 'AINDA-VALE' }
    F.gravarPacote({ maquina: ainda, jobs: [], em: Date.now() - 60000, tempo: { corteMin: 15, projetos: [{ projeto: 'p', ativoMs: 100 }] } })
    F.gravarPacote({ maquina: ainda, jobs: [], em: Date.now() })
    assert.ok(F.lerPacotes().find((p) => p.maquina.id === 'ee55ff66')?.tempo, 'hora de um minuto atrás continua valendo')
    ok('e dentro do prazo o herdado continua de pé')

    /* CC-204: o teto do ARQUIVO não é o teto do pacote. O que chega pela rede
       passa por `LIMITE_PACOTE`; o que vai pro disco é isso mais o herdado, e
       é ele que entra no caminho de 2 em 2 segundos. */
    const gorda = { id: 'gg77hh88', nome: 'PACOTE-GORDO' }
    const enche = (n) => ({ corteMin: 15, projetos: [{ projeto: 'x'.repeat(n), ativoMs: 1 }] })
    F.gravarPacote({ maquina: gorda, jobs: [], em: Date.now(), tempo: enche(F.LIMITE_ARQUIVO) })
    F.gravarPacote({ maquina: gorda, jobs: [], em: Date.now(), uso: { cincoHoras: { usado: 1 } } })
    const arquivo = fs.statSync(path.join(F.dirFederacao(), 'gg77hh88.json'))
    assert.ok(arquivo.size <= F.LIMITE_ARQUIVO, `arquivo passou do teto: ${arquivo.size}`)
    const cortado = F.lerPacotes().find((p) => p.maquina.id === 'gg77hh88')
    assert.ok(cortado.uso, 'o que chegou AGORA nunca pode ser a coisa descartada')
    assert.ok(cortado.descartados?.some((d) => d.campo === 'tempo'), 'o corte precisa dizer o que caiu')
    ok('o arquivo tem teto próprio, e o herdado cai antes do que acabou de chegar')

    /* CC-206: as horas somam as duas máquinas, os dias vinham de `Math.max`.
       Com 10 dias no PC e 3 na VPS, as horas das duas caíam dentro dos 10 dias
       do PC, e "por dia" saía inflada. Agora o dado carrega a faixa. */
    const doisAparelhos = F.mesclarTempo(
      { projetos: [{ projeto: 'compartilhado', ativoMs: 36e5 * 20, tokens: 0, custo: 0, custoBrl: 0, taxaHora: 0, diasTrabalhados: 10, dias: [], sessoes: [], uso: [] }] },
      [{ maquina: { id: 'zz99', nome: 'OUTRA' }, em: Date.now(), tempo: { projetos: [{ projeto: 'compartilhado', ativoMs: 36e5 * 6, tokens: 0, diasTrabalhados: 3 }] } }],
      { id: 'local1', nome: 'AQUI' },
    )
    const comp = doisAparelhos.projetos.find((p) => p.projeto === 'compartilhado')
    assert.equal(comp.ativoMs, 36e5 * 26, 'as horas continuam somando as duas máquinas')
    assert.equal(comp.diasTrabalhados, 10, 'o piso é o maior de uma máquina só')
    assert.equal(comp.diasSomados, 13, 'o teto é a soma, quando nenhum dia coincide')
    assert.equal(comp.diasIncerto, true, 'com duas máquinas a contagem de dias precisa se declarar incerta')
    ok('dias de duas máquinas viram faixa, e a média por dia para de inflar')

    // e com uma máquina só nada muda: continua número exato
    const soUm = F.mesclarTempo(
      { projetos: [{ projeto: 'sozinho', ativoMs: 36e5 * 5, tokens: 0, custo: 0, custoBrl: 0, taxaHora: 0, diasTrabalhados: 5, dias: [], sessoes: [], uso: [] }] },
      [],
      { id: 'local1', nome: 'AQUI' },
    )
    assert.equal(soUm.projetos[0].diasIncerto, false, 'uma máquina só não tem incerteza para declarar')
    ok('e com um aparelho só a contagem segue exata')

    /* 19/08: projeto que só existe na OUTRA máquina precisa nascer com os
       campos que a tela formata. O pacote é enxuto (só projeto, horas e
       tokens), e sem isto a aba de tempo morria em
       `Cannot read properties of undefined (reading 'toFixed')` antes de
       escrever qualquer coisa. O sintoma era a tela presa em "lendo os
       transcritos" para sempre, sem nenhuma mensagem de erro. */
    const mesclado = F.mesclarTempo(
      { projetos: [{ projeto: 'daqui', ativoMs: 1000, tokens: 10, custo: 1.5, custoBrl: 8, taxaHora: 100, diasTrabalhados: 2, dias: [], sessoes: [], uso: [] }] },
      F.lerPacotes(),
      { id: 'local1', nome: 'AQUI' },
    )
    const soDeLa = mesclado.projetos.find((p) => p.projeto === 'proj_x')
    assert.ok(soDeLa, 'o projeto que só existe na outra máquina tem que aparecer')
    for (const campo of ['custo', 'taxaHora', 'diasTrabalhados']) {
      assert.notEqual(soDeLa[campo], undefined, `${campo} indefinido quebra a formatação da tela inteira`)
    }
    assert.equal(soDeLa.ativoMs, 7200000)
    assert.equal(soDeLa.porMaquina.length, 1)
    ok('projeto vindo só da outra máquina nasce formatável, sem campo indefinido')

    /* DINHEIRO NÃO PODE DOBRAR. A primeira versão desta garantia pôs os
       campos zerados ANTES do espalhamento do projeto, então o valor voltava
       para dentro e a soma logo abaixo contava duas vezes: todo custo do
       painel saía dobrado, com ou sem federação. O teste anterior não pegou
       porque só conferia que o campo não era indefinido. */
    const daqui = mesclado.projetos.find((p) => p.projeto === 'daqui')
    assert.equal(daqui.custo, 1.5, 'custo dobrou: o campo foi zerado antes do espalhamento')
    assert.equal(daqui.custoBrl, 8, 'custo em reais dobrou pelo mesmo motivo')
    assert.equal(daqui.ativoMs, 1000, 'horas dobraram')
    assert.equal(daqui.tokens, 10, 'tokens dobraram')
    ok('somar não conta o mesmo valor duas vezes')

    // e o projeto que existe nas duas soma as horas e guarda a quebra
    F.gravarPacote({ maquina, jobs: [], em: Date.now(), tempo: { corteMin: 15, projetos: [{ projeto: 'daqui', ativoMs: 500, tokens: 5 }] } })
    const m2 = F.mesclarTempo(
      { projetos: [{ projeto: 'daqui', ativoMs: 1000, tokens: 10, custo: 1.5, custoBrl: 8, taxaHora: 100, diasTrabalhados: 2, dias: [], sessoes: [], uso: [] }] },
      F.lerPacotes(),
      { id: 'local1', nome: 'AQUI' },
    )
    const nos2 = m2.projetos.find((p) => p.projeto === 'daqui')
    assert.equal(nos2.ativoMs, 1500, 'as horas das duas máquinas têm que somar')
    assert.equal(nos2.porMaquina.length, 2, 'e a quebra por aparelho tem que sobreviver à soma')
    ok('projeto tocado nos dois aparelhos soma o total e mantém a quebra')

    /* CC-735: responder daqui a permissão de lá. Lista fechada, id no formato do gancho. */
    const antesPerm = F.pedidosPendentes().length
    assert.equal(F.pedirPermissao({ paraMaquina: 'ALIENWARE-LIPE', idGancho: 'ab12cd34-ef56', decisao: 'sim' }).ok, true)
    assert.equal(F.pedirPermissao({ paraMaquina: 'ALIENWARE-LIPE', idGancho: 'ab12cd34-ef56', decisao: 'sim' }).jaPedido, true, 'dedo duplo não vira duas ordens')
    assert.equal(F.pedirPermissao({ paraMaquina: 'ALIENWARE-LIPE', idGancho: 'x; rm -rf /', decisao: 'sim' }).ok, false, 'id fora do formato do gancho')
    assert.equal(F.pedirPermissao({ paraMaquina: 'ALIENWARE-LIPE', idGancho: 'ab12cd34', decisao: 'rode isto' }).ok, false, 'decisão fora da lista')
    assert.equal(F.pedidosPendentes().length, antesPerm + 1)
    const [ordem] = F.pegarPedidos('ALIENWARE-LIPE').filter((p) => p.acao === 'permissao')
    assert.deepEqual([ordem.idGancho, ordem.decisao], ['ab12cd34-ef56', 'sim'])
    assert.deepEqual(F.recortarPermissoes([{ id: '../x' }, { id: 'ab12cd34', comando: 'ls', sugestoes: [{}] }]).map((p) => [p.id, p.sempre]), [['ab12cd34', true]])
    ok('resposta de permissão para outra máquina: só id do gancho e sim/nao/sempre')
  } finally {
    if (antes === undefined) delete process.env.CC_HOME
    else process.env.CC_HOME = antes
    fs.rmSync(casa, { recursive: true, force: true })
  }
}

/* ------------------------------------------------ CC-434: recado entre máquinas
 *
 * Ele pediu para avisar a sessão do PC e eu respondi que não dava. Ele
 * corrigiu: *"como não?! a gente se comunica via hooks"*. Ele estava certo
 * sobre o mecanismo e eu sobre o alcance: o recado do Routia mora em
 * `docs/.recados.json`, que está no `.gitignore` e nunca sai da máquina.
 *
 * Esta fila é a única tubulação viva entre as pontas. O que se garante aqui:
 * o texto ATRAVESSA inteiro, o que é perigoso não atravessa, e dois recados
 * diferentes não viram um.
 */
{
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-recado-'))
  const antes = process.env.CC_HOME
  process.env.CC_HOME = casa
  try {
    const F = await import(`./src/federacao.mjs?casa=${encodeURIComponent(casa)}`)
    const R = await import('./src/recados.mjs')

    assert.ok(F.ACOES_DE_PEDIDO.includes('recado'), 'sem a ação na lista, pedirSessao recusa tudo')

    // --- o texto atravessa inteiro, e chega com o destinatário certo
    const env = F.pedirSessao({
      paraMaquina: 'ALIENWARE-LIPE',
      projeto: 'cockpit',
      de: '670e1313',
      acao: 'recado',
      para: '2d4e7b74',
      tipo: 'aviso',
      texto: 'Dá git pull: o painel novo virou a raiz.',
    })
    assert.equal(env.ok, true, env.erro)
    const fila = F.pegarPedidos('ALIENWARE-LIPE')
    assert.equal(fila.length, 1)
    assert.equal(fila[0].acao, 'recado')
    assert.equal(fila[0].texto, 'Dá git pull: o painel novo virou a raiz.',
      'o texto tem que chegar inteiro: recado truncado é pior que recado nenhum')
    assert.equal(fila[0].para, '2d4e7b74')
    ok('o recado atravessa a fila com texto e destinatário')

    /* PROVA AO CONTRÁRIO: sem o campo `texto` no pedido gravado, a fila
       repassaria um recado vazio e o outro lado o descartaria em silêncio.
       Foi assim que o `frente` sumiu do cartão por semanas. */
    assert.ok('texto' in fila[0], 'o campo tem que ser GRAVADO, não só aceito')

    // --- o que é perigoso não atravessa
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: 'cockpit', acao: 'recado', texto: '   ',
    }).ok, false, 'recado só com espaço tem que ser recusado')
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: 'cockpit', acao: 'recado', texto: 'oi', para: '../../etc',
    }).ok, false, 'destinatário vira comparação de id, nunca caminho')
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: 'cockpit', acao: 'recado', texto: 'oi', tipo: 'a/b',
    }).ok, false, 'tipo com barra tem que ser recusado')
    const gordo = F.pedirSessao({
      paraMaquina: 'GORDO', projeto: 'cockpit', acao: 'recado', texto: 'x'.repeat(5000),
    })
    assert.equal(gordo.ok, true)
    assert.equal(gordo.texto.length, 600, 'texto sem teto enche a fila e some com os outros pedidos')
    ok('destinatário, tipo e tamanho são cortados antes de entrar na fila')

    // --- dois recados diferentes não viram um
    F.pegarPedidos('DUPLO')
    F.pedirSessao({ paraMaquina: 'DUPLO', projeto: 'cockpit', acao: 'recado', texto: 'primeiro' })
    F.pedirSessao({ paraMaquina: 'DUPLO', projeto: 'cockpit', acao: 'recado', texto: 'segundo' })
    F.pedirSessao({ paraMaquina: 'DUPLO', projeto: 'cockpit', acao: 'recado', texto: 'primeiro' })
    const dois = F.pegarPedidos('DUPLO')
    assert.equal(dois.length, 2,
      'a chave de dedo duplo tem que incluir o texto: sem isso o segundo aviso é engolido calado')
    assert.deepEqual(dois.map((p) => p.texto), ['primeiro', 'segundo'])
    ok('dois recados diferentes não viram um, e o repetido continua sendo dedo duplo')

    /* --- e o lado que EXECUTA grava onde o hook do Routia lê.
       Sem isto o recado chegaria na máquina certa e morreria antes de alguém
       ler, que é a peça construída e inalcançável de novo. */
    const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-proj-'))
    fs.mkdirSync(path.join(proj, 'docs'), { recursive: true })
    R.enviar(proj, {
      de: '670e1313', para: '2d4e7b74', tipo: 'aviso', texto: 'dá git pull', arquivo: null,
    })
    const chegou = R.pendentes(proj, '2d4e7b74')
    assert.equal(chegou.length, 1, 'o recado tem que ficar pendente para a sessão de destino')
    assert.equal(chegou[0].texto, 'dá git pull')
    assert.equal(R.pendentes(proj, '670e1313').length, 0, 'recado meu não volta para mim')
    fs.rmSync(proj, { recursive: true, force: true })
    ok('o recado entregue fica pendente para quem é, e o hook do Routia o encontra')
  } finally {
    if (antes === undefined) delete process.env.CC_HOME
    else process.env.CC_HOME = antes
    fs.rmSync(casa, { recursive: true, force: true })
  }
}

/* ------------------------------- CC-433: o MVP definido de outra máquina
 *
 * Caminho 2 dos três que foram apresentados a ele, e ele escolheu em 30/08
 * ("quero"). Ver o MVP de um projeto do PC pela VPS já funcionava; isto é
 * ESCREVER de lá.
 *
 * ⚠️ **O que este bloco protege é a razão pela qual o caminho 2 era caro.** A
 * lista fechada de ações é o que impede a fila de virar execução remota. O que
 * se garante aqui: o que viaja é DADO e não comando, o pedido vazio não apaga o
 * MVP do outro lado, e `feito` só é verdade quando é booleano de verdade.
 */
{
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-mvp-'))
  const antes = process.env.CC_HOME
  process.env.CC_HOME = casa
  try {
    const F = await import(`./src/federacao.mjs?casa=${encodeURIComponent(casa)}`)
    assert.ok(F.ACOES_DE_PEDIDO.includes('framework-mvp'), 'sem a ação na lista, pedirSessao recusa tudo')

    const pedir = (extra) => F.pedirSessao({ paraMaquina: 'PC', projeto: 'cockpit', acao: 'framework-mvp', ...extra })

    /* Pedido vazio APAGARIA o MVP do projeto do outro lado, e ele não teria como
       saber que apagou. Apagar precisa ser gesto declarado, e este caminho não
       oferece um. */
    assert.equal(pedir({}).ok, false, 'definir o MVP exige mandar o MVP')
    assert.equal(pedir({ mvp: { nome: '   ', criterios: [] } }).ok, false, 'MVP vazio não passa')
    assert.equal(pedir({ mvp: 'texto solto' }).ok, false, 'o que não é objeto não vira MVP')
    assert.equal(pedir({ mvp: ['a'] }).ok, false, 'nem lista')

    const bom = pedir({
      mvp: {
        nome: '  o painel   dos agentes  ',
        criterios: [
          { texto: 'uma linha por agente', feito: true },
          { texto: '   ', feito: true },
          { texto: 'c'.repeat(900), feito: 'sim' },
        ],
      },
    })
    assert.equal(bom.ok, true)
    assert.equal(bom.mvp.nome, 'o painel dos agentes', 'espaço em excesso é normalizado')
    assert.equal(bom.mvp.criterios.length, 2, 'critério sem texto não entra')
    assert.equal(bom.mvp.criterios[1].texto.length, 300)
    /* A string "sim" marcando um critério como pronto seria o pior defeito
       possível aqui: critério pronto por acidente é exatamente o que este
       framework existe para não deixar acontecer. */
    assert.equal(bom.mvp.criterios[1].feito, false, '`feito` só é verdade quando é booleano de verdade')

    const naFila = F.pegarPedidos('PC')
    assert.equal(naFila.length, 1)
    assert.equal(naFila[0].acao, 'framework-mvp')
    assert.ok(naFila[0].mvp?.nome, 'o MVP tem que ATRAVESSAR até quem executa')
    assert.equal(naFila[0].mvp.criterios.length, 2)

    // e o teto vale: 40 critérios, o mesmo do retrato que volta
    const muitos = pedir({ mvp: { nome: 'x', criterios: Array.from({ length: 90 }, (_, i) => ({ texto: `c${i}` })) } })
    assert.equal(muitos.mvp.criterios.length, F.TETO_CRITERIOS)
    ok('CC-433: o MVP viaja como DADO, o vazio não apaga, e `feito` não aceita texto')
  } finally {
    if (antes === undefined) delete process.env.CC_HOME
    else process.env.CC_HOME = antes
    fs.rmSync(casa, { recursive: true, force: true })
  }
}

/* ------------------------------ CC-447: sincronizar a máquina de lá, daqui
 *
 * Pergunta dele em 31/08: *"o pc fez algumas coisas e aqui você fez outras (…)
 * tem ideia melhor?"*. A peça de puxar e enviar já existia desde o CC-269; o
 * que faltava era alcançar a outra ponta.
 *
 * Aqui se garante só a FILA. O que puxar e enviar fazem é do `sincronia.mjs`,
 * que tem teste próprio, e repetir a garantia aqui daria duas verdades sobre a
 * mesma coisa.
 */
{
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-sinc-'))
  const antes = process.env.CC_HOME
  process.env.CC_HOME = casa
  try {
    const F = await import(`./src/federacao.mjs?casa=${encodeURIComponent(casa)}`)

    for (const a of ['sincronia-puxar', 'sincronia-enviar', 'sincronia-ambos']) {
      assert.ok(F.ACOES_DE_PEDIDO.includes(a), `sem ${a} na lista, pedirSessao recusa o clique`)
      assert.equal(F.pedirSessao({ paraMaquina: 'ALIENWARE-LIPE', projeto: 'cockpit', acao: a }).ok,
        true, `${a} tem que ser aceita`)
    }
    const fila = F.pegarPedidos('ALIENWARE-LIPE')
    assert.equal(fila.length, 3, 'as três são pedidos diferentes, não dedo duplo')
    assert.deepEqual(fila.map((p) => p.acao),
      ['sincronia-puxar', 'sincronia-enviar', 'sincronia-ambos'])
    ok('as três ordens de sincronia atravessam a fila')

    /* PROVA AO CONTRÁRIO: nome parecido não pode passar. O ramo que executa
       casa por PREFIXO (`sincronia-`), então uma ação inventada chegaria lá e
       cairia no ramo certo com um verbo que ninguém escreveu — e `sincronizar`
       é a opção mais destrutiva das três, a que ESCREVE na outra máquina. A
       lista fechada é o que impede isso, e ela precisa de teste. */
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: 'cockpit', acao: 'sincronia-apagar',
    }).ok, false, 'ação inventada com o prefixo certo tem que ser recusada na entrada')
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: 'cockpit', acao: 'sincronia-',
    }).ok, false)
    ok('nome inventado com o prefixo certo não entra na fila')

    /* O nome do projeto continua sendo a entrada perigosa, e aqui ele vira
       caminho de repositório do outro lado, onde um comando de git roda. */
    assert.equal(F.pedirSessao({
      paraMaquina: 'X', projeto: '../../etc', acao: 'sincronia-ambos',
    }).ok, false, 'projeto com travessia não pode virar pasta onde o git roda')
    ok('o alvo da sincronia passa pela mesma peneira de nome de projeto')
  } finally {
    if (antes === undefined) delete process.env.CC_HOME
    else process.env.CC_HOME = antes
    fs.rmSync(casa, { recursive: true, force: true })
  }
}

/* ===================================================================
 * CC-449: lista vazia não pode APAGAR o mapa que já tinha chegado.
 *
 * Este bloco existe porque o defeito era invisível dos dois lados. `gravarPacote`
 * preserva o campo que o pacote novo não traz, testando `== null`; `validarPacote`
 * convertia ausente em `[]`; e `[]` não é `null`. Resultado medido em 01/09 no
 * retrato real do PC guardado nesta VPS: `backlogs: 0` e `rotas: 0`, com
 * `idades.backlogs` carimbado como se fosse dado fresco.
 *
 * A rede mede a TRAVESSIA INTEIRA, não a saída da validação: monta, serializa,
 * valida e GRAVA, que é onde a herança acontece. Um teste que parasse antes do
 * disco passaria com o mapa sumindo no passo seguinte.
 * =================================================================== */
{
  const fs = await import('node:fs')
  const os = await import('node:os')
  const path = await import('node:path')
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-herda-'))
  const antes = process.env.CC_HOME
  process.env.CC_HOME = casa
  try {
    const F = await import(`./src/federacao.mjs?casa=${encodeURIComponent(casa)}`)
    const MAQ = { id: 'ccc33333', nome: 'PC-DE-TESTE' }
    const viajar = (campos) => F.validarPacote(JSON.parse(JSON.stringify(F.montarPacote({ maquina: MAQ, ...campos })))).pacote
    const noDisco = () => JSON.parse(fs.readFileSync(path.join(F.dirFederacao(), `${MAQ.id}.json`), 'utf8'))
    const mapa = [{
      projeto: 'cockpit',
      frentes: 2,
      abertas: 1,
      titulos: ['uma frente'],
      lista: [{ titulo: 'uma frente', grupo: 'Aberto' }, { titulo: 'outra', grupo: 'Aberto' }],
      sprints: [{ titulo: 'Aberto', frentes: 2 }],
    }]

    // --- ausente continua ausente depois da validação
    assert.equal(viajar({ backlogs: null }).backlogs, null,
      'varredura que falhou tem que chegar como AUSENTE, não como lista vazia')
    assert.equal(viajar({ rotas: null }).rotas, null, 'mesma regra para as rotas')

    // --- vazio de verdade continua vazio, e isso é diferente de ausente
    assert.deepEqual(viajar({ backlogs: [] }).backlogs, [],
      'máquina sem nenhum projeto com roadmap diz isso, e não vira ausente')
    assert.deepEqual(viajar({ rotas: [] }).rotas, [])
    ok('ausente e vazio deixam de ser a mesma coisa na travessia')

    // --- o mapa chega, e o pacote seguinte sem varredura NÃO o apaga
    F.gravarPacote(viajar({ backlogs: mapa }))
    assert.equal(noDisco().backlogs[0].lista.length, 2, 'o mapa tem que chegar inteiro ao disco')
    F.gravarPacote(viajar({ backlogs: null }))
    assert.equal(noDisco().backlogs?.[0]?.lista.length, 2,
      'pacote sem varredura não pode apagar o mapa que já estava no disco')
    ok('o mapa sobrevive a um pacote em que a varredura falhou na outra ponta')

    /* Prova negativa: com o comportamento ANTIGO (ausente virando `[]`) o mesmo
       caminho apaga. Sem esta metade, o teste acima só sabe dizer "hoje passa" e
       não prova que pegaria a regressão. */
    F.gravarPacote({ ...viajar({ backlogs: mapa }) })
    F.gravarPacote({ ...viajar({ backlogs: mapa }), backlogs: [] })
    assert.deepEqual(noDisco().backlogs, [],
      'do jeito antigo o mapa era apagado: é isto que a guarda evita')
    ok('a prova negativa: lista vazia no lugar de ausente ainda zera o campo')

    /* E o vazio LEGÍTIMO continua chegando ao disco. Herdar também neste caso
       seria trocar um defeito por outro pior: mapa de anteontem posando de
       atual, que é o mesmo motivo de o herdado ter prazo de validade. */
    F.gravarPacote(viajar({ backlogs: mapa }))
    F.gravarPacote(viajar({ backlogs: [] }))
    assert.deepEqual(noDisco().backlogs, [],
      'máquina que passou a não ter roadmap nenhum tem que poder dizer isso')
    ok('vazio declarado pela outra máquina continua valendo, e não é herdado')

    /* O campo das horas é a referência: ele já se comportava assim, e foi
       medindo os dois lado a lado que o defeito apareceu. */
    F.gravarPacote(viajar({ tempo: { total: 42 } }))
    F.gravarPacote(viajar({}))
    assert.equal(noDisco().tempo?.total, 42, 'as horas seguem herdando como antes')
    ok('o conserto não mexeu no campo que já herdava certo')
  } finally {
    if (antes === undefined) delete process.env.CC_HOME
    else process.env.CC_HOME = antes
    fs.rmSync(casa, { recursive: true, force: true })
  }
}

// 26/09: o empurrador velho não manda a fala; ela não pode sumir por isso.
{
  const fala = { tipo: 'pergunta', texto: 'Reinicia agora?' }
  const anterior = { jobs: [{ id: 'j1', updatedAt: 100, ultimaFala: fala }, { id: 'j2', updatedAt: 100, ultimaFala: fala }] }
  const novo = { jobs: [{ id: 'j1', updatedAt: 100 }, { id: 'j2', updatedAt: 200 }, { id: 'j3', updatedAt: 100 }] }
  assert.equal(herdarFalas(novo, anterior), 1)
  assert.deepEqual(novo.jobs[0].ultimaFala, fala, 'job parado herda a fala do envio anterior')
  assert.equal(novo.jobs[1].ultimaFala, undefined, 'job que se mexeu NÃO herda: a fala pode ter mudado')
  assert.equal(novo.jobs[2].ultimaFala, undefined, 'job novo não inventa fala')
  const comFala = { jobs: [{ id: 'j1', updatedAt: 100, ultimaFala: { tipo: 'fala', texto: 'nova' } }] }
  herdarFalas(comFala, anterior)
  assert.equal(comFala.jobs[0].ultimaFala.texto, 'nova', 'fala que chegou vale mais que a herdada')
  assert.equal(herdarFalas({ jobs: [{ id: 'j1' }] }, null), 0, 'sem pacote anterior, nada a herdar')
  ok('pacote sem a fala herda a do anterior só quando o job não se mexeu')
}

/* CC-684: processador, memória e vídeo viajam no pacote, recortados, só número. */
{
  const v = validarPacote({ maquina: { id: 'pc', nome: 'PC' }, hw: { cpu: { uso: 42, nucleos: '16', lixo: 'x' }, ram: { uso: 'abc', usadaGB: 12.5, totalGB: 32 }, gpu: { uso: 7, temp: 51, script: '<b>' } } })
  assert.deepEqual(v.pacote.hw, { cpu: { uso: 42, nucleos: 16 }, ram: { uso: null, usadaGB: 12.5, totalGB: 32 }, gpu: { uso: 7, temp: 51, vramUsadaGB: null, vramTotalGB: null } })
  assert.equal(validarPacote({ maquina: { id: 'pc' } }).pacote.hw, null, 'máquina que não manda fica null, não zero')
  assert.equal(montarPacote({ maquina: { id: 'pc' }, hw: { cpu: { uso: 1 } } }).hw.cpu.uso, 1)
  ok('o hardware da máquina viaja no pacote, recortado campo a campo')
}

/* CC-733: a outra máquina precisa saber que a sessão fechou ou pede permissão. */
{
  const p = montarPacote({ maquina: PC, jobs: [{ id: 'a', aberta: false }, { id: 'b', aberta: true, permissao: true, porPrograma: true }, { id: 'c' }] })
  const v = validarPacote(p).pacote.jobs
  assert.equal(v[0].aberta, false, 'sessão fechada chega fechada')
  assert.equal(v[1].permissao, true, 'parada em pedido de permissão chega parada')
  assert.equal(v[1].porPrograma, true)
  assert.equal(v[2].aberta, undefined, 'sem registro continua "não sei", nunca "fechada"')
  ok('aberta, permissao e porPrograma atravessam de uma máquina para a outra')
}

/* CC-1194: o envio tem limite de tempo próprio. Servidor local que demora 400 ms: com 100 ms de limite estoura,
   com 5 s passa. É o que separa o envio leve (10 s) do envio com a varredura de horas (60 s). */
{
  const http = await import('node:http')
  const { enviar, LIMITE_ENVIO_MS, LIMITE_ENVIO_COM_TEMPO_MS } = await import('./src/federacao.mjs')
  const srv = http.createServer((req, res) => { req.resume(); setTimeout(() => { res.setHeader('content-type', 'application/json'); res.end('{"ok":true}') }, 400) })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const alvo = `http://127.0.0.1:${srv.address().port}`
  const pacote = montarPacote({ maquina: PC, jobs: [] })
  const curto = await enviar({ enviarPara: alvo, token: 'x', pacote, limiteMs: 100 })
  assert.equal(curto.ok, false)
  assert.match(String(curto.erro), /timeout|aborted/i, 'estourar o tempo vira erro com a palavra timeout ou aborted')
  const longo = await enviar({ enviarPara: alvo, token: 'x', pacote, limiteMs: 5_000 })
  assert.equal(longo.ok, true, 'com limite maior o mesmo envio chega')
  assert.equal(LIMITE_ENVIO_MS, 10_000)
  assert.ok(LIMITE_ENVIO_COM_TEMPO_MS > LIMITE_ENVIO_MS, 'o envio com a varredura de horas tem mais tempo que o leve')
  srv.close()
  ok('envio respeita o limite de tempo que recebe, e o com varredura tem mais tempo que o leve')
}

/* CC-1214: o envio vai comprimido e chega inteiro, com acento; sem compressão continua valendo; pacote pequeno que
   abre enorme é recusado; e a resposta só sai comprimida para quem aceita. */
{
  const http = await import('node:http')
  const zlib = await import('node:zlib')
  const { enviar } = await import('./src/federacao.mjs')
  const { corpoDoPedido, enviarJson } = await import('./src/comprimido.mjs')
  let visto = null
  const srv = http.createServer(async (req, res) => {
    let pesou = 0
    req.on('data', (c) => { pesou += c.length })
    try {
      const texto = await corpoDoPedido(req, 2 * 1024 * 1024)
      visto = { pesou, texto, codificacao: req.headers['content-encoding'] }
      await enviarJson(req, res, 200, { ok: true, eco: 'ação' })
    } catch (e) { visto = { erro: e.message }; if (!res.destroyed) { res.writeHead(400); res.end('{}') } }
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const alvo = `http://127.0.0.1:${srv.address().port}`
  const pacote = { maquina: PC, jobs: [], meu: 'sessão de ação '.repeat(90_000) }
  const r = await enviar({ enviarPara: alvo, token: 'x', pacote })
  assert.equal(r.ok, true); assert.equal(r.eco, 'ação')
  assert.equal(visto.codificacao, 'gzip')
  assert.ok(visto.texto.length > 1024 * 1024 && visto.pesou < 1024 * 1024, 'pacote acima de 1 MB viaja abaixo de 1 MB')
  assert.equal(JSON.parse(visto.texto).meu, pacote.meu, 'chega igual, com acento')
  const cru = await fetch(alvo, { method: 'POST', body: '{"a":"ç"}', headers: { 'accept-encoding': 'identity' } })
  assert.equal(cru.headers.get('content-encoding'), null); assert.equal(visto.texto, '{"a":"ç"}')
  await fetch(alvo, { method: 'POST', body: zlib.gzipSync(Buffer.alloc(8 * 1024 * 1024)), headers: { 'content-encoding': 'gzip' } }).catch(() => {})
  assert.equal(visto.erro, 'corpo grande demais', 'o teto vale para o texto aberto')
  await fetch(alvo, { method: 'POST', body: 'isto não é gzip', headers: { 'content-encoding': 'gzip' } })
  assert.ok(visto.erro && visto.erro !== 'corpo grande demais', 'compressão quebrada vira erro, não trava')
  srv.close()
  ok('envio comprimido chega inteiro, o teto vale para o texto aberto, e a resposta respeita quem pede')
}

console.log(`\n${n} grupos de asserção passaram`)
