// A camada operacional é portada do frontend anterior. A tipagem estrita das novas
// telas e dos serviços permanece ativa; estes modelos são refinados por fluxo.
// @ts-nocheck
import { caixaMapaAtual, desmontarMapa, mostrarMapa } from './mapa-doacao';
import type { Tela } from '../modelos';

interface PortasFluxos {
  main: HTMLDivElement;
  solicitar: (path: string, body?: unknown) => Promise<unknown>;
  navegar: (destino: string, mensagem?: string) => Promise<void>;
  informar: (texto: string, classe?: string) => void;
  exibir: (tela: Tela) => void;
}
export function criarFluxos({ main, solicitar: api, navegar: ir, informar: mensagem, exibir }: PortasFluxos) {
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
const salvar = async (path, body, voltar, msg = 'Operação registrada.') => {
  await api(path, body);
  await ir(voltar, msg);
};
async function enviar(ev: Event) {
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
}
let versaoRender = 0;
async function render(destino = ultimoDestino) {
  const url = typeof destino === 'string' ? destino : ultimoDestino;
  const versao = ++versaoRender;
  ultimoDestino = url;
  desmontarMapa();
  handlers = {};
  mensagem('');
  window.scrollTo(0, 0);
  try {
    const usuario = await api('eu').catch((err) => {
      if (err.status !== 401) throw err;
    });
    const dados = usuario ? await api('rede') : await api('diretorio');
    if (versao !== versaoRender) return;
    eu = usuario;
    if (!eu) filtroAtendimentos = { conta: null };
    [pagina, id] = url.replace(/^\/+/, '').split('?')[0].split('/').map((segmento) => decodeURIComponent(segmento));
    if (!eu && !['onde', 'cadastro', 'login', 'equipe', 'hospital'].includes(pagina)) pagina = 'inicio';
    if (eu && ['', 'equipe', 'hospital', 'login', 'cadastro'].includes(pagina))
      pagina = { operador: 'painel', doador: 'perfil', admin: 'admin' }[eu.papel];
    rede = dados;
    if (eu?.papel === 'operador' && pagina === 'novo' && !podeAbrirPedido()) pagina = 'pedidos';
    document.body.classList.toggle('operacao', eu?.papel === 'operador' && ['novo', 'acompanhar', 'revisao', 'conferencia', 'remessa'].includes(pagina));
    exibir({ pagina, sessao: eu, unidades: rede.unidades ?? [] });

    if (['inicio','login','cadastro','equipe','hospital','perfil','novo'].includes(pagina)) {
      main.replaceChildren();
      return;
    }

    if (eu?.papel === 'operador') painel = await api('painel');
    if (versao !== versaoRender) return;
    const pages = { acompanhar, remessa, pedidos, revisao, conferencia, onde, painel: dashboard, dashboard, doacoes, campanhas, admin, bolsas };
    if (!Object.hasOwn(pages, pagina)) throw Error('Página indisponível.');
    const html = await pages[pagina]();
    if (versao !== versaoRender) return;
    main.innerHTML = html;
    if (pagina === 'onde') hidratarMapa();
  } catch (err) {
    if (versao !== versaoRender) return;
    exibir({ pagina: 'erro', unidades: [] });
    main.innerHTML = nota('Não foi possível abrir a tela', e(err.message), 'erro') + acoes(link('', 'Voltar'));
  }
}
let ultimoDestino = '/';
function pedidos() {
  const hemocentro = areaHemocentro();
  const meus = painel.pedidos.filter((p) => p.destino === eu.unidade);
  const outros = painel.pedidos.filter((p) => p.destino !== eu.unidade && !p.fechado);
  const acoesPedido = (p) => {
    const minhas = p.destino === eu.unidade;
    const podeRevisar = hemocentro && !minhas && !p.fechado && p.saldo;
    const conferir = minhas ? painel.remessas.filter((r) => r.pedido === p.id && r.estado === 'Em trânsito') : [];
    if (!podeRevisar && !minhas) return '<span aria-label="Nenhuma ação disponível">—</span>';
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
  document.querySelector('#voltar-divergencia').onclick = () => render();
  window.scrollTo(0, 0);
}
async function justificar(path, voltar, extra = {}) {
  const modal = document.createElement('dialog');
  modal.className = 'modal-justificativa';
  modal.setAttribute('aria-labelledby', 'titulo-justificativa');
  modal.innerHTML = `<h2 id="titulo-justificativa">Justificativa da operação</h2>
    <p>Informe o motivo para registrar esta operação.</p>
    <form method="dialog">
      <label for="texto-justificativa">Justificativa</label>
      <textarea id="texto-justificativa" name="justificativa" rows="4" required autofocus placeholder="Digite a justificativa"></textarea>
      <div class="acoes-justificativa">
        <button type="button" class="sec">Cancelar</button>
        <button type="submit">Confirmar</button>
      </div>
    </form>`;
  const formulario = modal.querySelector('form');
  const campo = modal.querySelector('textarea');
  formulario.querySelector('button[type="button"]').onclick = () => modal.close('cancelar');
  campo.addEventListener('input', () => campo.setCustomValidity(''));
  formulario.addEventListener('submit', (ev) => {
    ev.preventDefault();
    if (!campo.value.trim()) {
      campo.setCustomValidity('Informe a justificativa.');
      campo.reportValidity();
      return;
    }
    modal.close('confirmar');
  });
  document.body.append(modal);
  const justificativa = await new Promise((resolve) => {
    modal.addEventListener('close', () => {
      const valor = modal.returnValue === 'confirmar' ? campo.value.trim() : null;
      modal.remove();
      resolve(valor);
    }, { once: true });
    modal.showModal();
  });
  if (justificativa !== null) return salvar(path, { ...extra, justificativa }, voltar);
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
    (hemocentro
      ? `<div class="caixa info entre"><div><b>Pedidos recebidos</b><small>Avalie os pedidos encaminhados pelos hospitais e acompanhe as remessas da sua unidade.</small></div>${link('pedidos', 'Ver pedidos recebidos', '')}</div>`
      : podeAbrirPedido()
        ? `<div class="caixa info entre"><div><b>Pedidos hospitalares</b><small>Abra e acompanhe os pedidos de hemocomponentes da sua unidade.</small></div>${link('pedidos', 'Abrir e acompanhar pedidos', '')}</div>`
        : '') +
 `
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
function mudar(ev: Event) {
  if (!ev.target.matches("form[data-key='filtrar-atendimentos'] select[name='periodo']")) return;
  const datas = ev.target.form.querySelector('.atendimento-datas');
  datas.hidden = datas.disabled = ev.target.value !== 'datas';
}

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
function clicar(ev: Event) {
  if (ev.target.hasAttribute('data-todos'))
    ev.target.form.querySelectorAll('input').forEach((x) => (x.checked = true));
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

return { enviar, mudar, clicar, render, encerrar: () => { versaoRender++; desmontarMapa(); } };
}
