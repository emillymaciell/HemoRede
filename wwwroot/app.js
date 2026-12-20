import { caixaMapaAtual, desmontarMapa, mostrarMapa } from './mapa-doacao.js';

const main = document.querySelector('main'),
  aviso = document.querySelector('#aviso');
let eu,
  rede,
  painel,
  pagina,
  id,
  handlers = {},
  busy = false;
const e = (s) =>
  String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
const data = (s) =>
  s
    ? new Date(s).toLocaleString('pt-BR', {
        dateStyle: 'short',
        timeStyle: 'short',
        timeZone: 'America/Bahia',
      })
    : '—';
const dia = (s) => (s ? s.slice(0, 10).split('-').reverse().join('/') : '—');
const local = (horas) => new Date(Date.now() + (horas - 3) * 3600000).toISOString().slice(0, 16);
const utc = (s) => s + ':00-03:00';
const areaHemocentro = () => eu?.papel === 'operador' && coleta();
const rotuloUnidade = (rotulo) => (rotulo ?? '').replace(/\s*·\s*simulação\s*$/iu, '');
const nome = (u) => e(rotuloUnidade(rede.unidades.find((v) => v.id === u)?.nome));
const campo = (label, n, type = 'text', v = '', attr = 'required') =>
  `<label>${label}<input name="${n}" type="${type}" value="${e(v)}" ${attr}></label>`;
const select = (l, n, opts, v) =>
  `<label>${l}<select name="${n}">${opts
    .map((o) => {
      const [k, t] = Array.isArray(o) ? o : [o, o];
      return `<option value="${e(k)}" ${k == v ? 'selected' : ''}>${e(t)}</option>`;
    })
    .join('')}</select></label>`;
const tipo = (v) =>
  select('Tipo sanguíneo', 'tipo', v ? rede.tipos : [['', 'Selecione'], ...rede.tipos], v).replace(
    '<select ',
    '<select required ',
  );
const link = (url, l, c = 'sec') => `<a class="botao ${c}" href="#${url}">${l}</a>`;
const btn = (l, c = '') => `<button class="${c}">${l}</button>`;
const grade = (...cols) => `<div class="grade">${cols.join('')}</div>`;
const box = (l, v, sub = '', c = '') =>
  `<div class="caixa ${c}"><b>${l}</b><strong>${v}</strong><small>${sub}</small></div>`;
const nota = (l, v, c = 'info') => `<div class="caixa ${c}"><b>${l}</b><p>${v}</p></div>`;
const titulo = (t, s = '', k = '') => `<div class="tag">${k}</div><h1>${t}</h1><p>${s}</p>`;
const table = (headers, rows, empty = 'Nenhum registro.') =>
  rows.length
    ? `<table><thead><tr>${headers.map((h) => '<th>' + h + '</th>').join('')}</tr></thead><tbody>${rows.map((r) => '<tr>' + r.map((v, i) => `<td data-label="${e(headers[i])}">${v ?? '—'}</td>`).join('') + '</tr>').join('')}</tbody></table>`
    : `<p>${empty}</p>`;
const form = (key, html, fn) => {
  handlers[key] = fn;
  return `<form data-key="${key}">${html}</form>`;
};
const action = (key, label, fn, c = 'sec') => form(key, btn(label, c), fn);
const acoes = (...itens) => `<div class="acoes">${itens.join('')}</div>`;
function mensagem(s, cls = 'erro') {
  aviso.className = cls;
  aviso.textContent = s;
}
aviso.onclick = () => mensagem('');
async function api(path, body) {
  const r = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
          body: JSON.stringify(body),
        },
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(j.erro || 'Confira os dados e tente novamente.'), { status: r.status });
  return j;
}
async function ir(hash, msg) {
  history.pushState(null, '', '#' + hash);
  await render();
  if (msg) mensagem(msg, 'sucesso');
}
const salvar = async (path, body, voltar, msg = 'Operação registrada.') => {
  await api(path, body);
  await ir(voltar, msg);
};
document.addEventListener('submit', async (ev) => {
  if (!ev.target.hasAttribute('data-key')) return;
  ev.preventDefault();
  if (busy) return;
  const f = ev.target;
  busy = true;
  mensagem('');
  const values = Object.fromEntries(new FormData(f));
  f.querySelectorAll('button').forEach((b) => (b.disabled = true));
  try {
    await handlers[f.dataset.key](values);
  } catch (err) {
    mensagem(err.message);
  } finally {
    busy = false;
    f.querySelectorAll('button').forEach((b) => (b.disabled = false));
  }
});
function cabecalho() {
  const operacao =
    eu?.papel === 'operador' && ['novo', 'acompanhar', 'revisao', 'conferencia', 'remessa'].includes(pagina);
  document.body.classList.toggle('operacao', operacao);
  if (operacao) {
    const area = coleta() ? 'Painel do hemocentro' : 'Unidade solicitante';
    document.querySelector('header').innerHTML =
      `<div class="faixa-operacao"><a href="#painel">HemoRede · ${area}</a><a href="#pedidos">Pedidos</a></div>`;
    return;
  }
  if (pagina === 'inicio') {
    document.querySelector('header').innerHTML =
      '<div class="topo"><a class="marca" href="#"><span class="gota">♦</span> HemoRede</a><div class="linha"><a href="#onde">Onde doar</a><a href="#sobre" id="projeto">Sobre o projeto</a><button id="entrar" class="sec">Entrar</button></div></div>';
    document.querySelector('#entrar').onclick = () => document.querySelector('dialog').showModal();
    document.querySelector('#projeto').onclick = (ev) => {
      ev.preventDefault();
      document.querySelector('#sobre').scrollIntoView();
    };
    return;
  }
  let menus =
    eu?.papel === 'operador'
      ? [
          ['painel', 'Estoque'],
          ['pedidos', areaHemocentro() ? 'Pedidos recebidos' : 'Pedidos'],
          ['doacoes', 'Doações'],
          ['campanhas', 'Convocações'],
        ]
      : eu?.papel === 'doador'
        ? [['perfil', 'Meu perfil']]
        : eu
          ? [['admin', 'Administração']]
          : [
              ['login', 'Entrar'],
              ['cadastro', 'Criar conta'],
            ];
  if (eu?.papel === 'operador' && !rede?.unidades?.find((u) => u.id === eu.unidade)?.coleta)
    menus = menus.slice(0, 2);
  if (eu?.papel !== 'operador') menus.push(['onde', 'Onde doar']);
  document.querySelector('header').innerHTML =
    `<div class="topo"><a href="#" class="marca"><svg width="25" height="34" viewBox="0 0 25 34" aria-hidden="true"><path fill="#ba1020" d="M12 1C10 9 1 15 1 21a11.5 11.5 0 0 0 23 0C24 15 15 8 12 1"/><path d="M6 19q-2 6 4 9" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>HemoRede</a><nav>${menus.map(([k, l]) => `<a class="${pagina === k || (k === 'login' && ['equipe', 'hospital'].includes(pagina)) ? 'atual' : ''}" href="#${k}">${l}</a>`).join('')}</nav>${eu ? action('sair', 'Sair', () => salvar('sair', {}, 'login', '')) : ''}</div>`;
}
async function render() {
  desmontarMapa();
  handlers = {};
  mensagem('');
  window.scrollTo(0, 0);
  try {
    eu = await api('eu').catch((err) => {
      if (err.status !== 401) throw err;
    });
    if (!eu) filtroAtendimentos = { conta: null };
    [pagina, id] = location.hash.slice(1).split('/');
    if (!eu && !['onde', 'cadastro', 'login', 'equipe', 'hospital'].includes(pagina)) pagina = 'inicio';
    if (eu && ['', 'equipe', 'hospital', 'login', 'cadastro'].includes(pagina))
      pagina = { operador: 'painel', doador: 'perfil', admin: 'admin' }[eu.papel];
    rede = eu ? await api('rede') : await api('diretorio');
    if (eu?.papel === 'operador' && pagina === 'novo' && !podeAbrirPedido()) pagina = 'pedidos';
    cabecalho();
    if (eu?.papel === 'operador') painel = await api('painel');
    const pages = {
      acompanhar,
      remessa,
      inicio,
      equipe: entrada,
      hospital: entrada,
      pedidos,
      novo,
      revisao,
      conferencia,
      login: entrada,
      cadastro: entrada,
      onde,
      dashboard,
      painel: dashboard,
      perfil,
      doacoes,
      campanhas,
      admin,
      bolsas,
    };
    if (!Object.hasOwn(pages, pagina)) throw Error('Página indisponível.');
    main.innerHTML = await pages[pagina]();
    if (pagina === 'onde') hidratarMapa();
  } catch (err) {
    main.innerHTML =
      nota('Não foi possível abrir a tela', e(err.message), 'erro') + acoes(link('', 'Voltar'));
  }
}
function pedidos() {
  const hemocentro = areaHemocentro();
  const meus = painel.pedidos.filter((p) => p.destino === eu.unidade);
  const outros = painel.pedidos.filter((p) => p.destino !== eu.unidade && !p.fechado);
  const acoesPedido = (p) => {
    const minhas = p.destino === eu.unidade;
    const podeRevisar = hemocentro && !minhas && !p.fechado && p.saldo;
    const conferir = minhas ? painel.remessas.filter((r) => r.pedido === p.id && r.estado === 'Em trânsito') : [];
    return '<div class="linha">' +
      (podeRevisar ? link('revisao/' + p.id, 'Revisar remanejamento', '') : '') +
      (minhas && !hemocentro ? link('acompanhar/' + p.id, 'Acompanhar pedido', conferir.length ? 'sec' : '') : '') +
      conferir.map((r) => link('conferencia/' + r.id, 'Conferir bolsas', '')).join('') +
      (!p.fechado && minhas ? action('fechar' + p.id, 'Encerrar', () => justificar('pedidos/' + p.id + '/encerrar', 'pedidos'), 'risco') : '') +
      '</div>';
  };
  const lista = (arr) =>
    table(
      ['Pedido', 'Destino', 'Demanda', 'Prazo', 'Estado', 'Ação'],
      arr.map((p) => [
        `<a href="#acompanhar/${p.id}">${e(p.referencia)}</a><small>${e(p.motivo)}</small>`,
        nome(p.destino),
        `<b>${p.quantidade} ${p.tipo}</b><small>${p.recebido} recebidas · ${p.comprometido} comprometidas · ${p.saldo} em aberto</small>`,
        data(p.prazo),
        p.estado,
        acoesPedido(p),
      ]),
    ).replace('<table>', '<table class="tabela-pedidos">');
  return (
    titulo(hemocentro ? 'Pedidos recebidos' : 'Pedidos hospitalares', 'Concentrados de hemácias · Horário de Salvador', e(rotuloUnidade(eu.nome))) +
    acoes(...(podeAbrirPedido() ? [link('novo', 'Abrir pedido', '')] : []), link('painel', 'Ver estoque')) +
    (hemocentro
      ? '<section><h2>Pedidos para avaliar</h2>' + lista(outros) + '</section>' +
        (meus.length ? '<section><h2>Pedidos anteriores da unidade</h2>' + lista(meus) + '</section>' : '')
      : '<section><h2>Meus pedidos</h2>' + lista(meus) + '</section>') +
    (painel.legados.length
      ? '<section><h2>Pedidos locais antigos</h2>' +
        nota('Revisão manual', 'Confira o histórico com a unidade de origem antes de encerrar. O encerramento libera reservas antigas sem creditar o destino.', 'alerta') +
        table(
          ['Pedido', 'Origem registrada', 'Destino', 'Demanda', 'Situação'],
          painel.legados.map((p) => [
            e(p.referencia), nome(p.fornecedor), nome(p.destino), p.quantidade + ' ' + e(p.tipo),
            p.fechado ? 'Encerrado' : p.destino === eu.unidade
              ? action('legado' + p.id, 'Encerrar após revisão', () => justificar('pedidos/' + p.id + '/encerrar', 'pedidos'), 'risco')
              : 'Aguardando revisão do destino',
          ]),
        ) + '</section>'
      : '') +
    '<section><h2>Remessas</h2>' +
    (painel.remessas
      .map((r) => {
        const base = 'remessas/' + r.id + '/',
          origem = r.origem === eu.unidade;
        return `<article class="painel"><h3>${e(r.referencia)} · Remessa #${r.id} · ${r.estado}${r.atraso ? ' · Em atraso' : ''}</h3><p>${nome(r.origem)} → ${nome(r.destino)} · ${r.tipo}</p>
 ${r.estado === 'Reservada' ? nota('Limite de despacho', data(r.limite), 'alerta') : ''}
 ${table(
   ['Bolsa', 'Validade', 'Estado', 'Pendência / resolução'],
   r.itens.map((i) => [
     i.bolsa,
     data(i.validade),
     i.estado,
     e(i.motivo) +
       (i.leitura && i.leitura !== i.bolsa ? '<small>Leitura inicial · ' + e(i.leitura) + '</small>' : '') +
       (i.leituraResolucao ? '<small>Leitura na resolução · ' + e(i.leituraResolucao) + '</small>' : '') +
       (!origem && i.estado === 'Divergência'
         ? acoes(
             ...[true, false].map((v) =>
               action(
                 'resolve' + r.id + i.bolsa + v,
                 v ? 'Conferir etiqueta' : 'Baixar sem crédito',
                 () => resolverDivergencia(r, i, v),
                 v ? '' : 'risco',
               ),
             ),
           )
         : ''),
   ]),
 )}
 ${
   origem && r.estado === 'Reservada'
     ? acoes(
         action(
           'enviar' + r.id,
           'Despachar',
           () => salvar(base + 'despachar', {}, 'pedidos', 'Remessa em trânsito.'),
           '',
         ),
         action('cancel' + r.id, 'Cancelar reserva', () => justificar(base + 'cancelar', 'pedidos'), 'risco'),
       )
     : !origem && r.estado === 'Em trânsito'
       ? link('conferencia/' + r.id, 'Conferir bolsas', '')
       : ''
 }</article>`;
      })
      .join('') || '<p>Nenhuma remessa.</p>') +
    '</section>'
  );
}
function resolverDivergencia(r, item, creditar) {
  main.innerHTML =
    titulo(
      creditar ? 'Conferir etiqueta' : 'Encerrar sem crédito',
      nome(r.destino) + ' · Remessa #' + r.id,
      e(r.referencia) + ' · Resolução de divergência',
    ) +
    grade(
      box('Código esperado', e(item.bolsa), r.tipo + ' · Validade ' + data(item.validade), 'info'),
      box('Pendência', e(item.motivo), item.leitura ? 'Leitura inicial · ' + e(item.leitura) : '', 'alerta'),
    ) +
    '<section>' + form(
      'resolver-divergencia',
      (creditar
        ? '<p>Confira as condições da bolsa antes de registrar o recebimento. Digite o código diretamente da etiqueta física.</p>' +
          campo('Código lido na etiqueta física', 'leitura', 'text', '', 'required maxlength="32" autocomplete="off" spellcheck="false"')
        : '<p>A pendência será encerrada sem adicionar a bolsa ao estoque ou ao total recebido.</p>') +
        grade(campo('Justificativa', 'justificativa', 'text', '', 'required maxlength="240"')) +
        acoes(
          '<button type="button" class="sec" id="voltar-divergencia">Voltar sem resolver</button>',
          btn(creditar ? 'Confirmar crédito' : 'Confirmar baixa sem crédito', creditar ? '' : 'risco'),
        ),
      (v) => salvar('remessas/' + r.id + '/resolver', {
        bolsa: item.bolsa,
        creditar,
        justificativa: v.justificativa,
        ...(creditar ? { leitura: v.leitura } : {}),
      }, 'pedidos', creditar ? 'Bolsa conferida e creditada.' : 'Pendência encerrada sem crédito.'),
    ) + '</section>';
  document.querySelector('#voltar-divergencia').onclick = render;
  window.scrollTo(0, 0);
}
function justificar(path, voltar, extra = {}) {
  const justificativa = prompt('Informe a justificativa da operação');
  if (justificativa !== null) return salvar(path, { ...extra, justificativa }, voltar);
}
function novo() {
  if (!podeAbrirPedido()) return pedidos();
  return (
    titulo(
      'Abrir pedido hospitalar',
      'Informe a quantidade e os prazos do pedido de hemácias.',
      'Unidade solicitante · ' + e(rotuloUnidade(eu.nome)),
    ) +
    form(
      'novo',
      grade(campo('Unidade solicitante', 'destino', 'text', rotuloUnidade(eu.nome), 'disabled'), tipo('A+')) +
        grade(
          campo('Quantidade líquida solicitada', 'quantidade', 'number', 3, 'min="1" required'),
          campo('Receber até', 'prazo', 'datetime-local', local(24)),
        ) +
        grade(campo('Uso previsto até', 'uso', 'datetime-local', local(44))) +
        grade(campo('Motivo', 'motivo')) +
        nota(
          'Após o envio',
          'Simulação acadêmica, sem parceria com a Hemoba ou rota real autorizada. O número do pedido é gerado ao enviar. A fornecedora avalia e aprova a saída, e o hospital só contabiliza as bolsas que conferir. Horários de Salvador.',
        ) +
        acoes(link('pedidos', 'Cancelar'), btn('Enviar pedido')),
      async (v) => {
        const p = await api('pedidos', {
          ...v,
          quantidade: +v.quantidade,
          prazo: utc(v.prazo),
          uso: utc(v.uso),
        });
        await ir('acompanhar/' + p.id, 'Pedido ' + p.referencia + ' aberto.');
      },
    )
  );
}
async function revisao() {
  const p = painel.pedidos.find((x) => x.id == id);
  if (!p) throw Error('Pedido indisponível.');
  if (!areaHemocentro() || p.destino === eu.unidade) return acompanhar();
  const r = await api('pedidos/' + id + '/revisao');
  const fila = r.candidatas
    .filter((b, i) => b.sugerida || i < 4)
    .sort((a, b) => Number(b.sugerida) - Number(a.sugerida));
  const tabela = (arr) =>
    table(
      ['Bolsa', 'Validade', 'Resultado'],
      arr.map((b) => [
        '<b>' + b.id + '</b>',
        data(b.validade),
        `<b class="${b.sugerida ? 'ok' : 'ruim'}">${b.sugerida ? 'Sugerida' : 'Excluída'}${b.sugerida && r.escolhidas[0] !== b.id ? '' : ' · ' + e(b.motivo)}</b>`,
      ]),
    );
  return (
    titulo(
      'Revisar remanejamento',
      `${p.saldo} ${p.saldo === 1 ? 'bolsa' : 'bolsas'} ${p.tipo} · ${e(rotuloUnidade(eu.nome))} → ${nome(p.destino)}`,
      e(p.referencia) + ' · ' + p.estado,
    ) +
    grade(
      box(
        'Saldo da origem após reservar',
        `De ${r.disponivel} para ${r.projetado} bolsas`,
        'Mínimo da origem' + ' · ' + (r.minimo ?? 'sem parâmetro'),
        'info',
      ),
      box(
        'Destino antes da conferência',
        `${r.noDestino} → ${r.noDestino} disponíveis`,
        'Nenhuma bolsa entra no saldo antes da conferência.',
      ),
      box(
        'Prazo de recebimento',
        data(p.prazo),
        'Conferência prevista em ' + data(r.chegada) + '. Uso até ' + data(r.uso),
        'alerta',
      ),
    ) +
    (r.bloqueio ? nota('Sem opção viável', r.bloqueio, 'erro') : '') +
    tabela(fila) +
    (fila.length < r.candidatas.length
      ? '<details><summary>Demais bolsas analisadas</summary>' +
        tabela(r.candidatas.filter((b) => !fila.includes(b))) +
        '</details>'
      : '') +
    nota(
      'A unidade fornecedora decide',
      'A aprovação reserva as bolsas. As condições serão verificadas novamente no despacho.',
    ) +
    acoes(
      link('pedidos', 'Voltar sem aprovar'),
      r.escolhidas.length
        ? action(
            'aprovar',
            'Aprovar e reservar ' +
              r.escolhidas.length +
              (r.escolhidas.length === 1 ? ' bolsa' : ' bolsas'),
            async () => {
              const res = await api('pedidos/' + id + '/reservar', {
                bolsas: r.escolhidas,
              });
              await ir('remessa/' + res.id);
            },
            '',
          )
        : '',
    )
  );
}
function conferencia() {
  const r = painel.remessas.find((x) => x.id == id && x.destino === eu.unidade && x.estado === 'Em trânsito');
  if (!r) throw Error('Remessa indisponível.');
  return (
    titulo(
      'Conferir bolsas no destino',
      r.itens.length + ' bolsas ' + r.tipo + ' despachadas por ' + nome(r.origem),
      e(r.referencia) + ' · Conferência no destino',
    ) +
    form(
      'receber',
      table(
        ['Bolsa prevista', 'Validade', 'Identificador lido', 'Pendência'],
        r.itens.map((i, k) => [
          i.bolsa,
          data(i.validade),
          campo('', 'b' + k, 'text', '', 'placeholder="Ausente" aria-label="Código ' + i.bolsa + '"'),
          campo('', 'm' + k, 'text', '', 'placeholder="Se houver" aria-label="Pendência ' + i.bolsa + '"'),
        ]),
      ) +
        nota(
          'Impacto no saldo do destino',
          'Digite os códigos conferidos. Deixe em branco os ausentes. Somente bolsas identificadas, válidas e sem pendência entram no estoque.',
          'alerta',
        ) +
        acoes(link('pedidos', 'Voltar'), btn('Revisar conferência')),
      (v) => revisarLeitura(r, v),
    )
  );
}
function acompanhar() {
  const p = painel.pedidos.find((x) => x.id == id);
  if (!p) throw Error('Pedido indisponível.');
  const rs = painel.remessas.filter((r) => r.pedido === p.id);
  return (
    titulo(
      'Acompanhar pedido ' + e(p.referencia),
      nome(p.destino) + ' · ' + p.quantidade + ' bolsas ' + p.tipo + ' · Recebimento até ' + data(p.prazo),
      'Área da unidade solicitante',
    ) +
    grade(
      box('Situação do pedido', p.estado, 'Atualizado a cada etapa.', 'info'),
      box(
        'Recebidas',
        p.recebido + ' de ' + p.quantidade + ' bolsas',
        'Créditos confirmados.',
        'sucesso',
      ),
      box(
        'Pendentes',
        p.quantidade - p.recebido + ' bolsas',
        p.comprometido + ' comprometidas · ' + p.saldo + ' livres para reserva.',
        'alerta',
      ),
    ) +
    nota(
      'Última atualização',
      rs.length
        ? 'Remessa #' + rs[0].id + ' · ' + rs[0].estado
        : 'Pedido ' + p.estado.toLowerCase() + '.',
    ) +
    acoes(
      link('pedidos', 'Voltar aos pedidos'),
      ...rs.map((r) => r.destino === eu.unidade && r.estado === 'Em trânsito'
        ? link('conferencia/' + r.id, 'Conferir bolsas', '')
        : link('remessa/' + r.id, 'Ver remessa #' + r.id, '')),
      action('atualizar', 'Atualizar', render),
    )
  );
}
function remessa() {
  const r = painel.remessas.find((x) => x.id == id);
  if (!r) throw Error('Remessa indisponível.');
  const origem = r.origem === eu.unidade;
  const x = ficha(r.tipo),
    credito = r.itens.filter((i) => i.estado === 'Crédito').length;
  const pendentes = r.itens.filter((i) => i.estado === 'Divergência');
  const base = 'remessas/' + r.id + '/';
  const resumoConferencia = r.conferidaEm && !origem;
  const parametros = origem ? JSON.parse(r.parametros) : null;
  const tituloEstado = {
    Reservada: 'Reserva confirmada na origem',
    'Em trânsito': 'Remessa em trânsito',
    Recebida: 'Conferência concluída',
    Divergência: credito ? 'Recebimento parcial confirmado' : 'Conferência com divergência',
  };
  return (
    titulo(
      tituloEstado[r.estado] || r.estado,
      nome(r.origem) + ' → ' + nome(r.destino) + ' · ' + r.tipo,
      e(r.referencia) + ' · Remessa #' + r.id,
    ) +
    grade(
      resumoConferencia
        ? box(
            'Recebidas',
            credito + ' de ' + r.itens.length + ' bolsas',
            r.itens
              .filter((i) => i.estado === 'Crédito')
              .map((i) => i.bolsa)
              .join(', ') || 'Sem crédito.',
            'sucesso',
          )
        : box(
            origem ? 'Origem · Disponível' : 'Destino · Disponível',
            x.disponivel + ' bolsas',
            x.fisico + ' fisicamente na unidade.',
          ),
      resumoConferencia
        ? box(
            'Estoque ' + r.tipo + ' na conferência',
            'De ' + r.antesConferencia + ' para ' + r.depoisConferencia + ' bolsas',
            data(r.conferidaEm) + (r.atraso ? ' · Em atraso' : ''),
            'info',
          )
        : origem && r.estado === 'Reservada' && parametros.NoDestino != null
          ? box('Destino na reserva', parametros.NoDestino + ' bolsas', 'Ainda não houve conferência.')
          : box(
              'Recebidas',
              credito + ' de ' + r.itens.length + ' bolsas',
              'Somente após a conferência.',
              'sucesso',
            ),
      pendentes.length
        ? box('Pendente', pendentes.map((i) => i.bolsa).join(', '), 'Sem crédito até a resolução.', 'alerta')
        : r.estado === 'Reservada'
          ? box('Reserva do pedido', r.itens.length + ' bolsas', 'Nenhuma bolsa foi expedida.', 'info')
          : box('Situação', r.estado, r.atraso ? 'Recebimento em atraso.' : ''),
    ) +
    (pendentes.length
      ? nota(
          'Acompanhamento do pedido',
          e(r.referencia) +
            ' segue com pendência. O destino pode resolver cada divergência na lista de pedidos.',
          'alerta',
        )
      : '') +
    '<details><summary>Ver bolsas da remessa</summary>' +
    table(
      ['Bolsa', 'Validade', 'Estado', 'Observação'],
      r.itens.map((i) => [i.bolsa, data(i.validade), i.estado, e(i.motivo)]),
    ) +
    '</details>' +
    (r.estado === 'Reservada'
      ? nota(
          'Limite de despacho',
          data(r.limite) + ' · A origem precisa confirmar a saída. O destino segue sem crédito.',
        )
      : '') +
    acoes(
      link('pedidos', 'Voltar aos pedidos'),
      link('acompanhar/' + r.pedido, 'Acompanhar ' + e(r.referencia), resumoConferencia ? '' : 'sec'),
      origem && r.estado === 'Reservada'
        ? action(
            'despachar',
            'Registrar despacho',
            () => salvar(base + 'despachar', {}, 'remessa/' + r.id, 'Despacho registrado.'),
            '',
          )
        : !origem && r.estado === 'Em trânsito'
          ? link('conferencia/' + r.id, 'Conferir bolsas', '')
          : '',
    )
  );
}
function revisarLeitura(r, v) {
  const itens = r.itens.map((i, k) => ({
    bolsa: i.bolsa,
    identificador: v['b' + k].trim(),
    pendencia: v['m' + k].trim(),
  }));
  const resultados = itens.map((i, k) =>
    !i.identificador
      ? 'Ausente'
      : i.identificador !== i.bolsa
        ? 'Identificador divergente'
        : i.pendencia
          ? 'Pendência'
          : new Date(r.itens[k].validade) <= new Date(painel.agora)
            ? 'Vencida'
            : 'Conferida',
  );
  const qtd = resultados.filter((x) => x === 'Conferida').length;
  const parcial = qtd < itens.length,
    atual = ficha(r.tipo).disponivel;

  const anterior = document.createElement('div');
  while (main.firstChild) anterior.append(main.firstChild);
  main.innerHTML =
    titulo(
      parcial ? 'Registrar recebimento parcial' : 'Confirmar conferência',
      nome(r.destino) + ' · ' + itens.length + ' bolsas ' + r.tipo,
      e(r.referencia) + ' · Conferência no destino',
    ) +
    table(
      ['Bolsa', 'Conferência', 'Efeito'],
      itens.map((b, k) => [
        b.bolsa,
        `<b class="${resultados[k] === 'Conferida' ? 'ok' : 'pendente'}">${resultados[k]}</b>`,
        resultados[k] === 'Conferida' ? 'Elegível para entrada no estoque' : 'Pendente de resolução',
      ]),
    ) +
    nota(
      'Impacto no saldo do destino',
      'De ' +
        atual +
        ' para ' +
        (atual + qtd) +
        ' bolsas. A validade será verificada novamente na confirmação.',
      parcial ? 'alerta' : 'info',
    ) +
    acoes(
      action('voltar', 'Voltar à conferência', () => main.replaceChildren(...anterior.childNodes)),
      action(
        'confirmar',
        parcial ? 'Confirmar recebimento parcial' : 'Confirmar conferência de ' + qtd + ' bolsas',
        () => salvar('remessas/' + r.id + '/conferir', { itens }, 'remessa/' + r.id, ''),
        '',
      ),
    );
  window.scrollTo(0, 0);
}
function inicio() {
  const doar = link('onde', 'Onde doar em Salvador', '');
  return `<div class="inicio">
 <div class="hero"><div class="limite"><div><div class="tag">Doação de sangue</div><h1>Da doação<br><span>ao hospital</span></h1>
 <p>O HemoRede conecta doadores, hemocentros e hospitais para acompanhar as bolsas de sangue e ajudar as equipes a evitar faltas e desperdício.</p>
 ${doar}<small>Consulte as unidades sem fazer login.</small></div><img src="bolsa.png" alt="Bolsa de hemácias"></div></div>
 <div class="faixa"><div class="limite entre"><b>Primeira doação?</b><a href="https://www.ba.gov.br/hemoba/doacao-de-sangue" rel="noreferrer">Veja como se preparar na Hemoba</a></div></div>
 <div class="limite passos"><h2>Antes de sair para doar</h2><p>Consulte as unidades de coleta em Salvador e escolha a mais conveniente.</p>
 ${grade(
   ...[
     ['Escolha uma unidade', 'Veja quais unidades recebem doações.'],
     ['Confira os horários', 'Consulte os dias e horários de atendimento.'],
     ['Veja como chegar', 'Abra a rota para a unidade escolhida.'],
   ].map(([l, v], i) => `<div><div class="numero">0${i + 1}</div><h3>${l}</h3><p>${v}</p></div>`),
 )}</div>
 <div id="sobre"><div class="limite"><div><div class="tag">Entre hemocentros e hospitais</div><h2>Uma bolsa a tempo de atender um pedido</h2><p>Se uma bolsa estiver perto de vencer, o HemoRede cruza a validade e o estoque com os pedidos hospitalares em aberto.</p><p>A equipe só aprova o remanejamento quando há tempo para receber e usar a bolsa sem deixar a origem abaixo do estoque mínimo.</p></div><img src="unidades.png" alt="Transferência entre unidades"></div></div>
 <div class="limite"><div class="entre caixa"><strong>Quer doar sangue em Salvador?</strong>${doar}</div></div></div>
 <dialog class="modal-acesso" aria-labelledby="titulo-acesso"><h2 id="titulo-acesso">Entrar no HemoRede</h2><p>Escolha a área que deseja acessar.</p>
 <div class="opcoes-acesso"><a href="#login"><strong>Área do doador</strong><small>Convites, histórico e próxima doação</small></a>
 <a href="#equipe"><strong>Painel do hemocentro</strong><small>Estoque, convocações e remanejamentos</small></a>
 <a href="#hospital"><strong>Área do hospital</strong><small>Pedidos e conferência das bolsas recebidas</small></a></div>
 <form method="dialog"><button type="submit" class="sec">Fechar</button></form></dialog>`;
}
document.addEventListener('click', (ev) => {
  if (ev.target.id === 'voltar') ev.target.closest('dialog').close();
});
function entrada() {
  const cadastro = pagina === 'cadastro',
    hospital = pagina === 'hospital',
    equipe = pagina === 'equipe',
    institucional = equipe || hospital;
  const opcoes = [['login', 'Doador'], ['equipe', 'Hemocentro'], ['hospital', 'Hospital']];
  const tit = hospital ? 'Entrar como hospital' : equipe ? 'Entrar como hemocentro' : 'Entrar como doador';
  const resumo = hospital ? 'Abra pedidos, acompanhe o atendimento e confira as bolsas recebidas.' : equipe ? 'Acompanhe o estoque, as convocações e os remanejamentos da sua unidade.' : 'Consulte seu histórico de doações e escolha se quer receber novos convites.';
  const selecao = cadastro ? '' : '<div class="acessos" role="navigation" aria-label="Tipo de acesso">' + opcoes.map(([rota, nome]) => '<a href="#' + rota + '"' + (pagina === rota ? ' aria-current="page"' : '') + '>' + nome + '</a>').join('') + '</div>';
  return `<div class="entrada"><aside><div class="tag">${institucional ? "Acesso institucional" : "Área do doador"}</div><div class="entrada-chamada">${hospital ? "Pedidos da sua unidade" : equipe ? "Estoque da sua unidade" : "Suas doações em um só lugar"}</div>
 <p>${resumo}</p><img src="${institucional ? "unidades.png" : "bolsa.png"}" alt=""></aside>
 <div class="painel"><a href="#${cadastro ? "login" : ""}">Voltar ao ${cadastro ? "login" : "início"}</a>
 ${selecao}
 ${titulo(cadastro ? "Criar conta de doador" : tit, cadastro ? "O cadastro é liberado após a conferência de uma doação anterior." : "Entre com o e-mail e a senha da sua conta.")}
 ${form(
   'acesso',
   (cadastro
     ? '<section><h3>Dados para conferência</h3>' +
       grade(
         campo('Nome completo *', 'nome'),
         campo('CPF *', 'cpf', 'text', '', 'maxlength="14" placeholder="000.000.000-00" required'),
       ) +
       grade(campo('Data de nascimento *', 'nascimento', 'date'), tipo()) +
       '<section>' + select('Sexo *', 'sexo', [['', 'Selecione'], ['F', 'Feminino'], ['M', 'Masculino']], '').replace('<select ', '<select required aria-describedby="ajuda-sexo" ') +
       '<small id="ajuda-sexo">Usado para calcular o intervalo entre doações. A aptidão é confirmada pela equipe na triagem.</small></section>' +
       '</section><section><h3>Acesso à conta</h3></section>'
     : '') +
     grade(
       campo('E-mail *', 'email', 'email', '', 'required autocomplete="username" placeholder="Seu e-mail"'),
       campo(
         'Senha *',
         'senha',
         'password',
         '',
         'required minlength="8" placeholder="Mínimo de 8 caracteres"',
       ),
     ) +
     acoes(btn(cadastro ? 'Conferir e criar conta' : 'Entrar')),
   async (v) => {
     if (cadastro) {
       try {
         await api('cadastro', v);
       } catch (err) {
         if (err.status !== 422) throw err;
         const revisar = await confirmar(
           'Cadastro ainda não confirmado',
           'Confira se os dados coincidem com o registro da doação anterior. Se houver informação ausente ou diferente, procure a unidade onde você doou.',
           'Revisar dados',
           'Consultar onde doar',
         );
         if (!revisar) await ir('onde');
         return;
       }
       if (
         !(await confirmar(
           'Cadastro confirmado',
           'Encontramos uma doação anterior. A unidade confirma a aptidão para doar durante a triagem.',
           'Acessar meu perfil',
           'Voltar ao login',
         ))
       )
         return ir('login');
     }
     await api('login', { email: v.email, senha: v.senha });
     if (hospital && (await api('eu')).papel === 'operador') return ir('pedidos');
     await ir('', cadastro ? 'Cadastro confirmado. A unidade confirma a aptidão na triagem.' : '');
   },
 )}
 ${!cadastro && !equipe ? '<section><a href="#cadastro">Criar conta de doador</a></section>' : ''}</div></div>`;
}
function hidratarMapa() {
  const caixa = document.querySelector('#detalhe .mapa');
  if (!caixa) return;
  const local = caixa.dataset;
  void mostrarMapa(caixa, local, local.chave);
}
async function onde() {
  const cepSalvo = eu?.papel === 'doador' ? (await api('perfil')).cep : '';
  const { locais, chaveMapTiler } = rede.locais ? rede : await api('diretorio');
  const destino = (l) => (l.buscaMapa || l.nome) + ', Salvador, BA';
  const rota = (l) =>
    `<a rel="noreferrer" target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destino(l))}">Abrir no Google Maps</a>`;
  const fonte =
    '<a href="https://www.ba.gov.br/hemoba/onde-doar" rel="noreferrer">Consultar unidades da Hemoba</a>';
  let ordem = locais.slice();
  function detalhe(l) {
    return `<section id="detalhe" tabindex="-1" aria-labelledby="nome-unidade">
      <div class="tag">${e(l.bairro)} · Salvador</div>
      <h2 id="nome-unidade">${e(l.nome)}</h2>
      <p>${e(l.endereco)}</p><p>${e(l.horario)}</p>
      ${l.telefone ? '<p><b>Telefone</b> · ' + e(l.telefone) + '</p>' : ''}
      ${l.observacao ? '<p>' + e(l.observacao) + '</p>' : ''}
      <div class="entre"><h3>Localização da unidade</h3>${rota(l)}</div>
      <div class="mapa" data-nome="${e(l.nome)}" data-lng="${e(l.lng)}" data-lat="${e(l.lat)}" data-chave="${e(chaveMapTiler)}">
        <div class="mapa-canvas" aria-label="Mapa de ${e(l.nome)}" hidden></div>
        <a class="mapa-logo" href="https://www.maptiler.com/" target="_blank" rel="noreferrer" hidden><img src="/vendor/maplibre/maptiler-logo.svg" alt="MapTiler"></a>
        <p class="mapa-status" role="status">Mapa indisponível aqui. Use o link de rota acima.</p>
      </div>
    </section>`;
  }
  function restaurarMapa(caixaExistente) {
    const nova = document.querySelector('#detalhe .mapa');
    if (caixaExistente && nova) {
      for (const [campo, valor] of Object.entries(nova.dataset)) caixaExistente.dataset[campo] = valor;
      nova.replaceWith(caixaExistente);
    }
    hidratarMapa();
  }
  function selecionar(l) {
    const cartao = document.querySelector('#unidade-' + l.id);
    if (!cartao.hasAttribute('aria-current')) {
      const atual = document.querySelector('.diretorio [aria-current]');
      atual.removeAttribute('aria-current');
      atual.querySelector('button').textContent = 'Ver detalhes da unidade';
      cartao.setAttribute('aria-current', 'true');
      cartao.querySelector('button').textContent = 'Unidade selecionada';
      const caixaExistente = caixaMapaAtual();
      document.querySelector('#detalhe').remove();
      cartao.insertAdjacentHTML('afterend', detalhe(l));
      restaurarMapa(caixaExistente);
    }
    const painel = document.querySelector('#detalhe');
    painel.focus({ preventScroll: true });
    painel.scrollIntoView({ block: 'nearest' });
  }
  function lista() {
    if (!ordem.length) return nota('Nenhuma unidade disponível.', 'Consulte o diretório da Hemoba.');
    return ordem.map((l, i) => {
      const selecionada = i === 0;
      const botao = selecionada ? 'Unidade selecionada' : 'Ver detalhes da unidade';
      const fotoPulsa = l.id === 5 && l.nome === 'Pulsa Bahia';
      const foto = fotoPulsa ? 'pulsa-bahia.webp' : l.imagem || 'unidades.png';
      return `<article class="painel" id="unidade-${l.id}" ${selecionada ? 'aria-current="true"' : ''}>
        <img src="/${e(foto)}" alt="${fotoPulsa ? 'Fachada da Pulsa Bahia' : ''}">
        ${foto === 'doacao.webp' ? '<small class="foto-legenda">Imagem ilustrativa</small>' : ''}
        <small>${e(l.bairro)}</small><h3>${e(l.nome)}</h3>
        <div class="movel"><p>${e(l.endereco)}<br>${e(l.horario)}</p>${rota(l)}</div>
        ${action('local' + l.id, botao, () => selecionar(l))}
      </article>${selecionada ? detalhe(l) : ''}`;
    }).join('');
  }
  function ordenar(fn, msg) {
    ordem = locais.slice().sort((a, b) => fn(a) - fn(b));
    const caixaExistente = caixaMapaAtual();
    document.querySelector('#lista').innerHTML = lista();
    restaurarMapa(caixaExistente);
    mensagem(msg, 'info');
  }
  const geo = async () => {
    if (
      !(await confirmar(
        'Encontrar unidades próximas',
        'Seu navegador pedirá acesso à localização apenas para ordenar a lista. A consulta é feita neste aparelho.',
        'Permitir localização',
        'Continuar sem localização',
      ))
    )
      return;
    return navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          ({ coords: c }) => {
            if (pagina === 'onde')
              ordenar(
                (l) => (l.lat - c.latitude) ** 2 + ((l.lng - c.longitude) * 0.974) ** 2,
                'Unidades por proximidade aproximada.',
              );
          },
          () => mensagem('Localização indisponível. Consulte os endereços abaixo.'),
          { timeout: 8000 },
        )
      : mensagem('Localização indisponível.');
  };
  return (
    titulo(
      'Onde doar sangue em Salvador.',
      'Compare as unidades e confirme os horários antes de sair.',
      'Unidades em Salvador',
    ) +
    acoes(
      action('gps', 'Usar minha localização', geo, ''),
      form(
        'cep',
        `<div class="linha filtro-cep">${campo('CEP', 'cep', 'text', cepSalvo, 'placeholder="00000-000" maxlength="9"')} ${btn('Buscar por CEP', 'sec')}</div>`,
        (v) => {
          const cep = v.cep.replace('-', '');
          if (!cep) return ordenar((l) => l.id, 'Todas as unidades.');
          if (!/^4[01][0-9]{6}$/.test(cep)) throw Error('Informe um CEP de Salvador.');
          ordenar((l) => Math.abs(+l.cep - +cep), 'Ordenação aproximada por faixa de CEP. Confira a rota.');
        },
      ),
    ) +
    '<section>' +
    fonte +
    `</section><div id="lista" class="diretorio" style="--total:${locais.length}">` +
    lista() +
    '</div>'
  );
}
function confirmar(titulo, desc, sim, nao = 'Cancelar') {
  const modal = document.createElement('dialog');
  document.body.append(modal);
  modal.innerHTML = `<h2>${e(titulo)}</h2><p>${e(desc)}</p><form method="dialog"><button value="sim">${e(sim)}</button><button class="sec" value="nao">${e(nao)}</button></form>`;
  modal.showModal();
  return new Promise((resolve) =>
    modal.addEventListener(
      'close',
      () => {
        modal.remove();
        resolve(modal.returnValue === 'sim');
      },
      { once: true },
    ),
  );
}
async function registrarDoacao(a) {
  const identificado = a.codigo ? await api('atendimentos/doador?codigo=' + encodeURIComponent(a.codigo)) : null;
  if (
    await confirmar(
      'Confirmar doação',
      'A presença de ' +
        (identificado?.nome ?? "quem compareceu") +
        ' foi registrada. A doação entra no histórico e aguarda liberação para o estoque.',
      'Confirmar doação',
    )
  )
    await salvar(
      'presencas/' + a.id + '/doar',
      {},
      'doacoes',
      'Doação registrada. A bolsa aguarda liberação.',
    );
}
async function alterarResposta(i, opcao) {
  if (
    i.resposta !== estados[0] &&
    !(await confirmar(
      'Alterar resposta',
      'Sua resposta atual é “' + i.resposta + '”. Deseja trocá-la? ',
      opcao,
      'Manter resposta',
    ))
  )
    return;
  await salvar('convites/' + i.id + '/resposta', { opcao }, 'perfil', 'Resposta registrada.');
}

const coleta = () => rede.unidades.some((u) => u.id === eu.unidade && u.coleta);
const podeAbrirPedido = () => eu?.papel === 'operador' && rede.unidades.some((u) => u.id === eu.unidade && u.ativa && u.recebe && !u.coleta);
const ficha = (t) => painel.estoque.find((x) => x.tipo === t);
const tick = (l, n, v = false) =>
  `<label><input type="checkbox" name="${n}" ${v ? 'checked' : ''}>${l}</label>`;
const resumo = (c, l) => c.convites.filter((i) => i.resposta === l).length;
const estados = ['Aguardando resposta', 'Pretendo ir', 'Não posso agora'];
async function dashboard() {
  const hemocentro = areaHemocentro();
  const est = painel.estoque,
    cs = hemocentro ? (await api('campanhas')).filter((c) => c.estado === 'Ativa') : [];
  const baixo = est.filter((x) => x.minimo && x.disponivel < x.minimo);
  const prevent = est.filter((x) => hemocentro && x.limiar && x.disponivel > x.minimo && x.disponivel <= x.limiar);
  const cont = est.filter((x) => x.vencendo || x.vencidas);
  const pendencias = hemocentro
    ? painel.pedidos.filter((p) => !p.fechado && p.saldo && p.destino !== eu.unidade)
    : [];
  const ativa = (t) => cs.some((c) => c.tipo === t);
  const aviso = (x, t, desc, url, l, c) =>
    `<div class="caixa entre ${c}"><div><b>${t} · ${x.tipo}</b><small>${desc}</small></div>${link(url, l)}</div>`;
  return (
    titulo(
      'Estoque de concentrado de hemácias',
      e(rotuloUnidade(eu.nome)) + ' · Atualizado em ' + data(painel.agora),
      hemocentro ? 'Hemocentro / Estoque' : 'Hospital / Estoque',
    ) +
    `<div class="caixa info entre"><div><b>Pedidos hospitalares</b><small>A unidade solicitante pode abrir e acompanhar pedidos de hemocomponentes.</small></div>${link('pedidos', 'Abrir e acompanhar pedidos', '')}</div>
 <section><h2>Pendências da unidade</h2><p>${hemocentro ? 'O sistema identifica riscos no estoque e cruza pedidos abertos com bolsas disponíveis e validades.' : 'Consulte os alertas do estoque deste hospital.'}</p>` +
    pendencias
      .map((p) =>
        aviso(
          p,
          e(p.referencia),
          p.saldo + ' bolsa(s) · ' + nome(p.destino) + ' · ' + data(p.prazo),
          'revisao/' + p.id,
          'Revisar remanejamento',
          'info',
        ),
      )
      .join('') +
    baixo
      .map((x) =>
        aviso(
          x,
          'Estoque abaixo do mínimo',
          x.disponivel + ' disponíveis, mínimo ' + x.minimo,
          coleta() ? 'campanhas/' + x.tipo : 'novo',
          coleta() ? (ativa(x.tipo) ? 'Ver convocação' : 'Revisar convocação') : 'Abrir pedido',
          'erro',
        ),
      )
      .join('') +
    prevent
      .map((x) =>
        aviso(
          x,
          'Convocação preventiva',
          x.disponivel +
            ' disponíveis · Limiar de ' +
            x.limiar +
            ' · Regra ' +
            (x.automatica ? 'ativa' : 'desligada'),
          'campanhas/' + x.tipo,
          'Ver regra preventiva',
          'alerta',
        ),
      )
      .join('') +
    cont
      .map((x) =>
        aviso(
          x,
          'Validade',
          x.vencendo + ' em até ' + x.horas + ' h · ' + x.vencidas + ' vencidas',
          'bolsas/' + x.tipo,
          'Ver fila',
          'alerta',
        ),
      )
      .join('') +
    `</section><div class="metricas">${[
      ['Hemácias disponíveis', est.reduce((s, x) => s + x.disponivel, 0)],
      ['Tipos abaixo do mínimo', baixo.length],
      ['Convocações ativas', cs.length],
      ['Intenções de comparecer', cs.reduce((s, c) => s + resumo(c, estados[1]), 0)],
    ]
      .map(([l, n]) => '<div><small>' + l + '</small><strong>' + n + '</strong></div>')
      .join('')}</div>` +
    est
      .filter((x) => x.media && x.minimo)
      .map((x) =>
        nota(
          'Cobertura estimada · ' + x.tipo + ' · ≈ ' + x.dias.toFixed(1) + ' dias até o mínimo',
          x.consumo +
            ' bolsas usadas em ' +
            x.janela +
            ' dias completos · ' +
            x.media.toFixed(2) +
            ' por dia. Estimativa sem novas entradas e com consumo estável.',
        ),
      )
      .join('') +
    '<section class="painel"><h2>Estoque por tipo sanguíneo</h2><p>A marca vertical representa o mínimo. Abra o tipo para consultar as bolsas, separar para uso ou confirmar o uso.</p>' +
    table(
      ['Tipo', 'Disponível', 'Mínimo', 'Nível', 'Situação', 'Cobertura até o mínimo'],
      est.map((x) => [
        link('bolsas/' + x.tipo, x.tipo),
        x.disponivel,
        x.minimo ?? '—',
        x.minimo
          ? `<div class="barra ${baixo.includes(x) ? 'ruim' : 'ok'}"><i style="width:${Math.min(100, (x.disponivel / x.minimo) * 50)}%"></i></div>`
          : '—',
        x.minimo
          ? baixo.includes(x)
            ? '<b class="ruim">Abaixo do mínimo</b>'
            : '<b class="ok">Adequado</b>'
          : 'Sem parâmetro',
        x.dias == null ? 'Sem dados suficientes' : x.dias.toFixed(1) + ' dias',
      ]),
    ) +
    '<details><summary>Saldos físicos e movimentações</summary>' +
    table(
      ['Tipo', 'Físico', 'Reservado', 'Em trânsito', 'Em divergência'],
      est.map((x) => [x.tipo, x.fisico, x.reservado, x.transito, x.divergencia]),
    ) +
    '</details></section>' +
    (coleta()
      ? '<section class="painel"><h2>Convocações e respostas</h2><p>As intenções são contadas separadamente das presenças e doações.</p>' +
        table(
          ['Tipo', ...estados, 'Presenças', 'Doações'],
          cs.map((c) => [
            c.tipo,
            ...estados.map((l) => resumo(c, l)),
            c.convites.filter((i) => i.presenca).length,
            c.convites.filter((i) => i.doacao).length,
          ]),
          'Nenhuma convocação ativa.',
        ) +
        link('campanhas', 'Ver convocações', '') +
        '</section>'
      : '')
  );
}
function usoInterno(x) {
  const aviso = 'O HemoRede registra o estoque. A equipe avalia a compatibilidade clínica e autoriza a transfusão fora do sistema.';
  const formulario = form(
    'sugerir-uso',
    acoes(campo('Quantidade de bolsas ' + x.tipo, 'quantidade', 'number', 1, 'required min="1" max="' + x.disponivel + '"'), btn('Separar para uso')),
    async (v) => {
      const params = new URLSearchParams({ tipo: x.tipo, quantidade: v.quantidade });
      const r = await api('estoque/sugestao?' + params);
      main.innerHTML =
        titulo('Revisar separação', nome(eu.unidade) + ' · Uso interno de hemácias ' + r.tipo, 'Estoque') +
        grade(
          box('Disponível após separar', r.disponivel + ' → ' + r.projetado, 'O saldo físico permanece igual.', 'info'),
          box('Mínimo da unidade', r.minimo ?? 'Sem parâmetro',
            r.alerta ? 'Saldo projetado abaixo do mínimo. A equipe pode prosseguir.' : '', r.alerta ? 'alerta' : ''),
        ) +
        table(['Bolsa', 'Tipo', 'Validade em Salvador'], r.escolhidas.map((b) => [e(b.id), r.tipo, data(b.validade)])) +
        nota('Confira os identificadores com a equipe', aviso) +
        acoes(
          action('voltar-estoque', 'Voltar sem separar', render),
          action('separar', 'Confirmar separação', () => salvar('estoque/separar', {
            tipo: r.tipo, bolsas: r.escolhidas.map((b) => b.id), projetado: r.projetado, minimo: r.minimo,
          }, 'bolsas/' + r.tipo, 'Separação registrada. Confirme cada uso depois que ocorrer.'), ''),
        );
      window.scrollTo(0, 0);
    },
  );
  return '<section class="painel"><h2>Uso interno · ' + x.tipo + '</h2>' +
    '<p>A sugestão prioriza as bolsas disponíveis deste tipo que vencem primeiro. ' + aviso + '</p>' +
    (x.disponivel ? formulario : '<small>Não há bolsas disponíveis para nova separação.</small>') + '</section>';
}
async function confirmarUso(b) {
  if (await confirmar(
    'Confirmar uso de ' + b.id + '?',
    'A equipe confirma que esta bolsa ' + b.tipo + ' foi usada? O registro dá baixa no estoque físico e mantém o saldo disponível.',
    'Registrar uso',
  )) await salvar('bolsas/' + encodeURIComponent(b.id) + '/usar', {}, 'bolsas/' + b.tipo, 'Uso registrado no histórico da bolsa ' + b.id + '.');
}
const reservaInterna = (b) => b.estado === 'Reservada' && !b.localPedido && b.limiteLocal;
function situacaoBolsa(b) {
  if (reservaInterna(b)) return 'Separada para uso<small>Até ' + data(b.limiteLocal) + '</small>';
  if (b.localPedido && b.estado === 'Reservada') return 'Reserva antiga · revisão manual';
  return b.vencida && b.estado === 'Livre' ? 'Vencida' : b.estado;
}
async function bolsas() {
  const arr = await api('bolsas'),
    x = ficha(id);
  const selecionadas = arr.filter((b) => !id || b.tipo === id);
  return (
    titulo('Histórico e validade das bolsas', e(rotuloUnidade(eu.nome)) + ' · ' + (x?.tipo ?? 'Todos os tipos'), 'Estoque') +
    acoes(link('painel', 'Voltar ao painel'), link('pedidos', areaHemocentro() ? 'Avaliar pedidos' : 'Acompanhar pedidos')) +
    (x
      ? grade(
          box('Físico', x.fisico),
          box('Disponível', x.disponivel, '', 'info'),
          box('Reservado', x.reservado),
        ) + usoInterno(x)
      : '') +
    table(
      ['Bolsa', 'Validade', 'Situação', ...(areaHemocentro() ? ['Remanejamento'] : []), 'Ações'],
      selecionadas.map((b) => [
        b.id + ' · ' + b.tipo,
        data(b.validade),
        situacaoBolsa(b),
        ...(areaHemocentro() ? [e(b.rotas)] : []),
        acoes(
          reservaInterna(b) ? action('uso' + b.id, 'Confirmar uso', () => confirmarUso(b), '') : '',
          action('hist' + b.id, 'Histórico', async () => {
            const hist = await api('bolsas/' + encodeURIComponent(b.id) + '/historico');
            main.innerHTML =
              titulo(
                'Histórico da bolsa ' + b.id,
                'Concentrado de hemácias ' + b.tipo + ' · Validade ' + data(b.validade),
                'Rastreabilidade',
              ) +
              table(
                ['Data', 'Evento', 'Unidade', 'Operador', 'Detalhe'],
                hist.map((i) => [data(i.quando), e(i.acao), nome(i.unidade), i.autor ? '#' + i.autor : '—', e(i.motivo)]),
              ) +
              acoes(action('voltar', 'Voltar às bolsas', render), link('painel', 'Voltar ao painel'));
            window.scrollTo(0, 0);
          }),
          b.estado === 'Livre'
            ? action(
                'desc' + b.id,
                'Descartar',
                () => justificar('bolsas/' + b.id + '/descartar', 'bolsas/' + b.tipo),
                'risco',
              )
            : '',
        ),
      ]),
    )
  );
}
let filtroAtendimentos = { conta: null };
document.addEventListener('change', (ev) => {
  if (!ev.target.matches("form[data-key='filtrar-atendimentos'] select[name='periodo']")) return;
  const datas = ev.target.form.querySelector('.atendimento-datas');
  datas.hidden = datas.disabled = ev.target.value !== 'datas';
});

async function doacoes() {
  if (filtroAtendimentos.conta !== eu.id) filtroAtendimentos = { conta: eu.id };
  const buscar = (f) => {
    const params = new URLSearchParams({ periodo: f.periodo || 'todas', pagina: f.pagina || 1 });
    if (f.codigo) params.set('codigo', f.codigo);
    if (f.periodo === 'datas') {
      params.set('de', f.de);
      params.set('ate', f.ate);
    }
    return api('atendimentos/historico?' + params);
  };
  const atend = await buscar(filtroAtendimentos);
  const bloco = (a) => {
    const d = 'doacoes/' + a.doacao + '/',
      x = ficha(a.tipo);
    return `<section class="painel"><div class="doacao-cabecalho"><h3>${e(a.codigo || "Doador")} · ${a.sexo === "F" || a.sexo === "M" ? a.sexo : "Sexo não informado"}</h3><span class="doacao-tipo" role="group" aria-label="Tipo sanguíneo">${e(a.tipo)}</span></div><p>Presença #${a.id} · ${data(a.quando)} · ${a.convite ? 'Convite #' + a.convite : 'Espontânea'}</p>
 ${a.doacao ? grade(box('Doação #' + a.doacao, a.estado, data(a.doado), a.estado === 'Liberada' ? 'sucesso' : 'alerta'), box('Estoque ' + a.tipo + ' disponível', x.disponivel + ' bolsas', 'Mínimo ' + (x.minimo ?? 'sem parâmetro'), 'info')) : ''}
 ${
   !a.doacao
     ? action('doar' + a.id, 'Registrar doação realizada', () => registrarDoacao(a), '')
     : a.estado === 'Aguardando liberação'
       ? nota(
           'Entrada no estoque',
           'A doação já consta no histórico. Libere a bolsa somente após a aprovação da equipe.',
         ) +
         acoes(
           form(
             'lib' + a.id,
             grade(
               campo('Validade · Salvador', 'validade', 'datetime-local', local(720)),
               btn('Liberar para estoque'),
             ),
             (v) =>
               salvar(
                 d + 'liberar',
                 { validade: utc(v.validade) },
                 'doacoes',
                 'Bolsa liberada para estoque.',
               ),
           ),
           action(
             'des' + a.id,
             'Descartar antes da liberação',
             () => justificar(d + 'descartar', 'doacoes'),
             'risco',
           ),
         )
       : acoes(link('bolsas/' + a.tipo, a.bolsa ? 'Ver bolsa ' + a.bolsa : 'Consultar estoque'))
 }</section>`;
  };
  const atualizar = async (f) => {
    const resultado = await buscar(f);
    filtroAtendimentos = { ...f, conta: eu.id };
    const alvo = document.getElementById('atendimentos-resultados');
    if (alvo) {
      alvo.innerHTML = resultados(resultado);
      alvo.focus({ preventScroll: true });
    }
  };
  const resultados = (r) => {
    const inicio = (r.pagina - 1) * r.tamanho + 1;
    const navegacao = (r.pagina > 1 || r.mais) ? acoes(
      r.pagina > 1 ? action('historico-anterior', 'Página anterior', () => atualizar({ ...filtroAtendimentos, pagina: r.pagina - 1 })) : '',
      r.mais ? action('historico-proximo', 'Próxima página', () => atualizar({ ...filtroAtendimentos, pagina: r.pagina + 1 })) : '',
    ) : '';
    return (r.itens.length
      ? '<p role="status">' + (r.itens.length === 1 ? '1 atendimento nesta página' : 'Atendimentos ' + inicio + ' a ' + (inicio + r.itens.length - 1)) + '</p>' + r.itens.map(bloco).join('')
      : nota('Nenhum atendimento encontrado', 'Tente outro período ou confira o código do doador.')) + navegacao;
  };
  const f = filtroAtendimentos;
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const filtros = form(
    'filtrar-atendimentos',
    '<div class="atendimento-filtros">' +
      select('Período do atendimento', 'periodo', [['todas', 'Todas as datas'], ['hoje', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['datas', 'Escolher datas']], f.periodo || 'todas') +
      campo('Código do doador', 'codigo', 'text', f.codigo, 'placeholder="Ex.: AP4837" autocomplete="off" maxlength="7"') +
      '<fieldset class="atendimento-datas" ' + (f.periodo === 'datas' ? '' : 'hidden disabled') + '>' +
        campo('De', 'de', 'date', f.de, 'required max="' + hoje + '"') +
        campo('Até', 'ate', 'date', f.ate, 'required max="' + hoje + '"') +
      '</fieldset>' + btn('Filtrar histórico', 'sec') +
    '</div>',
    (v) => atualizar({ ...v, codigo: v.codigo.trim().toUpperCase(), pagina: 1 }),
  );
  return (
    titulo('Doações e liberação', e(rotuloUnidade(eu.nome)), 'Atendimento') +
    '<section aria-labelledby="chegada-doador"><h2 id="chegada-doador">Registrar chegada sem convite</h2><p>Localize o cadastro pelo código e confirme a presença antes de registrar a doação.</p>' +
    form(
      'presenca',
      grade(
        campo('Código do doador', 'codigo', 'text', '', 'placeholder="Ex.: AP4837" maxlength="7" autocomplete="off" required'),
        btn('Localizar doador'),
      ),
      async (v) => {
        const codigo = v.codigo.trim().toUpperCase();
        const doador = await api('atendimentos/doador?codigo=' + encodeURIComponent(codigo));
        if (await confirmar('Registrar presença', doador.nome + ' · ' + doador.codigo + '. Confirme que é o cadastro correto.', 'Registrar presença', 'Cancelar')) {
          await api('presencas', { codigo: doador.codigo });
          filtroAtendimentos = { conta: eu.id, periodo: 'todas', codigo: doador.codigo, pagina: 1 };
          await ir('doacoes', 'Presença registrada. Registre a doação somente depois que ela acontecer.');
        }
      },
    ) +
    '</section><section aria-labelledby="historico-atendimentos"><h2 id="historico-atendimentos">Histórico de atendimentos</h2>' +
    '<p>O período usa a data da presença, inclusive quando ainda não há doação registrada.</p>' + filtros +
    '<div id="atendimentos-resultados" tabindex="-1">' + resultados(atend) + '</div></section>'
  );
}
async function campanhas() {
  const todas = await api('campanhas');
  let html = titulo(
    'Convocações e respostas',
    'Os convites aparecem no perfil do doador. A intenção de comparecer não confirma a presença.',
    e(rotuloUnidade(eu.nome)),
  );
  const baixos = painel.estoque.filter(
    (x) =>
      x.minimo > x.disponivel &&
      !todas.some((c) => c.tipo === x.tipo && ['Ativa', 'Rascunho'].includes(c.estado)),
  );
  html += baixos
    .map(
      (x) =>
        `<div class="caixa erro entre"><div><b>Revisar convocação ${x.tipo}</b><small>${x.disponivel} disponíveis · Mínimo ${x.minimo}</small></div>${action('nova' + x.tipo, 'Preparar campanha', () => salvar('campanhas', { tipo: x.tipo }, 'campanhas'))}</div>`,
    )
    .join('');
  for (const x of painel.estoque.filter((x) => x.limiar)) {
    html += `<div class="caixa alerta"><h3>Convocar antes de faltar · ${x.tipo}</h3><p>${x.disponivel} disponíveis · Limiar preventivo ${x.limiar} · Mínimo ${x.minimo}. A rodada usa os filtros da rede e envia os convites automaticamente quando executada.</p>${acoes(
      action('regra' + x.tipo, x.automatica ? 'Desativar regra' : 'Habilitar regra preventiva', () =>
        salvar('preventiva', { tipo: x.tipo, ativa: !x.automatica }, 'campanhas'),
      ),
      x.automatica
        ? action(
            'auto' + x.tipo,
            'Executar regra de convocação',
            () => enviar('preventiva/executar', { tipo: x.tipo }),
            '',
          )
        : '',
    )}</div>`;
  }
  async function enviar(url, body) {
    const res = await api(url, body);
    await ir(
      'campanhas',
      res.enviados.length +
        ' convite(s) criado(s). ' +
        res.recusados.map((x) => (x.codigo ? x.codigo + ' · ' : '') + x.motivo).join(', '),
    );
  }
  for (const c of todas) {
    const base = 'campanhas/' + c.id + '/',
      ativa = c.estado === 'Ativa',
      rasc = c.estado === 'Rascunho';
    const cand = ativa && !c.preventiva ? await api(base + 'candidatos') : [];
    html += `<section class="painel"><h2>Campanha ${c.tipo} · ${c.estado}</h2><p>#${c.id} · ${c.preventiva ? 'Preventiva' : 'Abaixo do mínimo'} · Fim ${data(c.fim)}</p>
 ${acoes(rasc ? action('ativar' + c.id, 'Ativar campanha', () => salvar(base + 'ativar', {}, 'campanhas'), '') : '', ativa ? action('fim' + c.id, 'Encerrar', () => salvar(base + 'encerrar', {}, 'campanhas')) : '', ativa || rasc ? action('canc' + c.id, 'Cancelar campanha', () => justificar(base + 'cancelar', 'campanhas'), 'risco') : '')}
 ${
   ativa && !c.preventiva
     ? '<section><h3>Revisar lista de doadores</h3><p>Selecione manualmente ou marque a lista sugerida por prioridade.</p>' +
       form(
         'env' + c.id,
         table(
           ['Doador', 'Pontos', 'Motivo da ordem'],
           cand.map((x) => [tick(e(x.nome) + ' · ' + e(x.codigo), 'p' + x.id), x.pontos.toFixed(1), e(x.motivo)]),
           'Nenhum doador elegível no momento.',
         ) +
           (cand.length
             ? acoes(
                 '<button class="sec" type="button" data-todos>Marcar lista sugerida</button>',
                 btn('Confirmar e enviar convites'),
               )
             : ''),
         (v) => enviar(base + 'enviar', { pessoas: cand.filter((x) => v['p' + x.id]).map((x) => x.id) }),
       ) +
       '</section>'
     : ''
 }
 <section><h3>Detalhe da campanha</h3><small>${estados.map((l) => l + ' · ' + resumo(c, l)).join(' / ')}</small>
 ${table(
   ['Doador', 'Resposta', 'Visita', 'Ação'],
   c.convites.map((i) => [
     e(i.nome) + (i.codigo ? ' · ' + e(i.codigo) : ''),
     i.resposta,
     i.presenca ? 'Compareceu' : i.ausente ? 'Ausente' : 'Não verificado',
     i.presenca
       ? link('doacoes', i.doacao ? 'Ver doação' : 'Registrar doação')
       : ativa
         ? action('visit' + i.id, 'Marcar comparecimento', () =>
             salvar('presencas', { pessoa: i.pessoa, convite: i.id }, 'campanhas'),
           )
         : c.estado === 'Encerrada' && !i.ausente && i.resposta === estados[1]
           ? action('aus' + i.id, 'Confirmar ausência verificada', () =>
               salvar('convites/' + i.id + '/ausencia', {}, 'campanhas'),
             )
           : '—',
   ]),
 )}</section></section>`;
  }
  return html;
}
document.addEventListener('click', (ev) => {
  if (ev.target.hasAttribute('data-todos'))
    ev.target.form.querySelectorAll('input').forEach((x) => (x.checked = true));
});
async function perfil() {
  const p = await api('perfil'),
    t = p.intervalo;
  const ativas = p.convites.filter((i) => i.estado === 'Ativa' && !i.presenca);
  const opcoes = [
    [0, 'Sem unidade favorita'],
    ...p.unidadesFavoritas.map((u) => [u.id, u.nome]),
  ];
  const nomeUnidade = (nome) => e(rotuloUnidade(nome));
  const conviteSwitch = `<label class="convite-switch"><span>Receber novos convites</span><input type="checkbox" role="switch" name="aceita" aria-describedby="explica-convites" ${p.aceita ? 'checked' : ''}><span class="convite-trilho" aria-hidden="true"></span></label><small id="explica-convites">Pausar não apaga os convites recebidos.</small>`;
  return `<div class="entre saudacao"><div>${titulo('Olá, ' + e(p.nome.split(' ')[0]) + '.', p.codigo ? 'Código do doador · ' + e(p.codigo) : '', 'Meu perfil')}</div><div>Tipo sanguíneo<strong class="ruim">${p.tipo}</strong></div></div>
 <div class="dupla"><div>
 ${
   ativas
     .map(
       (i) =>
         `<div class="caixa ${i.resposta === estados[0] ? 'erro' : 'info'}"><b>${i.resposta}</b><h2>Convite para doar sangue</h2><p>${i.preventiva ? 'Reposição preventiva' : 'Estoque abaixo do mínimo'} · ${nomeUnidade(i.nome)} · ${e(i.horario)}</p><p>Até ${data(i.fim)}. Confira os horários. A equipe confirma a aptidão na triagem.</p>${acoes(
           ...estados
             .slice(1)
             .filter((l) => l !== i.resposta)
             .map((l) => action(l + i.id, l, () => alterarResposta(i, l), l === estados[1] ? '' : 'sec')),
         )}</div>`,
     )
     .join('') ||
   nota('Nenhum convite por enquanto', 'Você pode consultar as unidades de coleta a qualquer momento.')
 }
 <section class="painel ${t.dias == null ? '' : t.dias === 0 ? 'sucesso' : t.dias <= 7 ? 'alerta' : 'bordo'}"><div class="tag">Intervalo entre doações</div><h2>${t.situacao}</h2>
 ${t.dias != null ? '<strong>' + t.dias + ' dias restantes</strong>' : ''}
 <p>Última doação · ${dia(t.ultima)}<br>Data estimada · ${dia(t.estimada)}</p>
 <small>A equipe confirma a aptidão na triagem.</small>
 <details><summary>Ver intervalo de doação</summary><p>${t.limite ? 'Intervalo de ' + (t.limite === 4 ? 2 : 3) + ' meses. O limite de ' + t.limite + ' doações considera os últimos 12 meses, inclusive registros de outras unidades.' : 'Sem dados suficientes para estimar uma data.'}</p></details></section>
 <section><h2>Histórico de doações</h2>${table(
   ['Data', 'Unidade'],
   p.historico.map((d) => [data(d.quando), nomeUnidade(d.nome)]),
 )}</section>
 ${t.dias === 0 ? nota('Unidades sugeridas para doação', p.sugestoes.map((x) => nomeUnidade(x.nome)).join(' · ') || 'Nenhuma unidade em prioridade neste momento') : ''}
 ${acoes(link('onde', 'Ver onde doar'))}
 <details><summary>Histórico de convites</summary>${table(
   ['Unidade', 'Estado', 'Resposta', 'Presença', 'Doação'],
   p.convites.map((i) => [nomeUnidade(i.nome), i.estado, i.resposta, i.presenca ? 'Sim' : '—', i.doacao ? 'Sim' : '—']),
 )}</details></div>
 <aside><div class="caixa"><h3>Preferências</h3>
 ${form('prefs', conviteSwitch + '<section>' + select('Unidade favorita', 'favoritaLocal', opcoes, p.favoritaLocal) + '</section>' + acoes(btn('Salvar preferência')), (v) => salvar('perfil/preferencias', { aceita: !!v.aceita, favoritaLocal: +v.favoritaLocal || null, cep: p.cep ?? null }, 'perfil'))}</div>
 ${box('Doações nos últimos 12 meses', t.contagem + (t.limite ? ' de ' + t.limite : ''), 'Somente doações realizadas.')}</aside></div>`;
}
async function admin() {
  const a = await api('admin');
  const un = rede.unidades.map((u) => [u.id, rotuloUnidade(u.nome)]);
  function editar(path, k, campos, inicial = {}) {
    return form(
      path + k,
      grade(
        ...campos.map(([key, l, kind]) =>
          kind === true
            ? tick(l, key, inicial[key])
            : Array.isArray(kind)
              ? select(l, key, kind, inicial[key])
              : campo(
                  l,
                  key,
                  kind === 'txt' ? 'text' : 'number',
                  path === 'unidades' && key === 'nome' ? rotuloUnidade(inicial[key]) : inicial[key],
                  kind === 'opt' ? '' : 'required',
                ),
        ),
      ) + acoes(btn('Salvar')),
      (v) => {
        const body = Object.fromEntries(
          campos.map(([key, , kind]) => [
            key,
            kind === true
              ? !!v[key]
              : kind === 'txt' || key === 'tipo'
                ? v[key]
                : v[key] === ''
                  ? null
                  : +v[key],
          ]),
        );
        if (path === 'unidades' && body.nome === rotuloUnidade(inicial.nome)) body.nome = inicial.nome;
        if (inicial.id != null) body.id = inicial.id;
        return salvar('admin/' + path, body, 'admin');
      },
    );
  }
  const unidades = [...rede.unidades, { id: 0, nome: '', ativa: true, recebe: true, coleta: false }];
  return (
    titulo(
      'Administração do cenário',
      'Alterar mínimo ou limiar desliga a regra preventiva até nova habilitação pela unidade.',
    ) +
    '<section class="painel"><h2>Parâmetros da rede</h2>' +
    editar(
      'config',
      0,
      [
        ['alerta', 'Validade (horas)'],
        ['reserva', 'Reserva (horas)'],
        ['campanha', 'Campanha (dias)'],
        ['pausa', 'Pausa (dias)'],
        ['janela', 'Cobertura (dias)'],
        ['afinidade', 'Peso local (%)'],
        ['presenca', 'Peso presença (%)'],
        ['tempo', 'Peso intervalo (%)'],
      ],
      a.config,
    ) +
    '</section>' +
    '<section class="painel"><h2>Estoque</h2>' +
    table(
      ['Unidade', 'Tipo', 'Mínimo', 'Limiar'],
      a.parametros.map((x) => [nome(x.unidade), x.tipo, x.minimo, x.limiar]),
    ) +
    editar('parametros', 0, [
      ['unidade', 'Unidade', un],
      ['tipo', 'Tipo', rede.tipos],
      ['minimo', 'Mínimo'],
      ['limiar', 'Limiar opcional', 'opt'],
    ]) +
    '</section>' +
    '<section class="painel"><h2>Rotas em minutos</h2>' +
    table(
      ['Origem', 'Destino', 'Viagem', 'Conferência', 'Margem'],
      a.rotas.map((x) => [nome(x.origem), nome(x.destino), x.viagem, x.conferencia, x.margem]),
    ) +
    editar('rotas', 0, [
      ['origem', 'Origem', un],
      ['destino', 'Destino', un],
      ['viagem', 'Viagem'],
      ['conferencia', 'Conferência'],
      ['margem', 'Margem'],
    ]) +
    '</section>' +
    '<section class="painel"><h2>Unidades e permissões</h2>' +
    unidades
      .map(
        (u) =>
          '<details><summary>' +
          e(rotuloUnidade(u.nome) || 'Criar unidade') +
          '</summary>' +
          editar(
            'unidades',
            u.id,
            [
              ['nome', 'Nome', 'txt'],
              ['horario', 'Horário', 'txt'],
              ['ativa', 'Ativa', true],
              ['coleta', 'Coleta', true],
              ['recebe', 'Recebe', true],
            ],
            u,
          ) +
          '</details>',
      )
      .join('') +
    a.operadores
      .map(
        (o) =>
          '<details><summary>' +
          e(o.email) +
          '</summary>' +
          editar(
            'permissoes',
            o.id,
            [
              ['unidade', 'Unidade', un],
              ['ativa', 'Operador ativo', true],
            ],
            o,
          ) +
          '</details>',
      )
      .join('') +
    '</section>'
  );
}
window.addEventListener('hashchange', render);
render();
