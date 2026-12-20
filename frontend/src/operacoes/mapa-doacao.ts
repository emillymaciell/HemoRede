// @ts-nocheck
let sessao;
let carregarBiblioteca;
const base = '/vendor/maplibre/';

function biblioteca() {
  if (globalThis.maplibregl) return Promise.resolve(globalThis.maplibregl);
  if (!carregarBiblioteca) {
    const est = document.createElement('link');
    est.rel = 'stylesheet';
    est.href = base + 'maplibre-gl.css';
    document.head.append(est);
    carregarBiblioteca = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = base + 'maplibre-gl.js';
      script.onload = () => globalThis.maplibregl ? resolve(globalThis.maplibregl) : reject();
      script.onerror = reject;
      document.head.append(script);
    });
  }
  return carregarBiblioteca;
}

export function desmontarMapa() {
  const atual = sessao;
  sessao = undefined;
  if (!atual) return;
  clearTimeout(atual.espera);
  atual.map?.remove();
}

export function caixaMapaAtual() {
  return sessao?.caixa;
}

export async function mostrarMapa(caixa, unidade, chave) {
  if (!caixa || !unidade) return;
  const ponto = [Number(unidade.lng), Number(unidade.lat)];
  const canvas = caixa.querySelector('.mapa-canvas');
  const status = caixa.querySelector('.mapa-status');
  const logo = caixa.querySelector('.mapa-logo');
  canvas.setAttribute('aria-label', 'Mapa de ' + unidade.nome);
  if (!chave || !ponto.every(Number.isFinite) || !unidade.lat || !unidade.lng || Math.abs(ponto[0]) > 180 || Math.abs(ponto[1]) > 90) {
    desmontarMapa();
    canvas.hidden = true;
    logo.hidden = true;
    status.hidden = false;
    status.textContent = 'Mapa indisponível aqui. Use o link de rota acima.';
    return;
  }
  if (sessao?.caixa === caixa) {
    sessao.ponto = ponto;
    if (sessao.map) {
      const atual = sessao;
      atual.map.jumpTo({ center: ponto, zoom: 16 });
      atual.marker.setLngLat(ponto);
      requestAnimationFrame(() => { if (sessao === atual) atual.map.resize(); });
    }
    return;
  }
  desmontarMapa();
  const atual = (sessao = { caixa, ponto });
  const semMapa = () => {
    if (sessao !== atual) return;
    desmontarMapa();
    canvas.hidden = true;
    logo.hidden = true;
    status.hidden = false;
    status.textContent = 'Não foi possível carregar o mapa. Use o link de rota acima.';
  };
  atual.espera = setTimeout(semMapa, 12000);
  canvas.hidden = false;
  status.hidden = false;
  status.textContent = 'Carregando o mapa…';
  try {
    const lib = await biblioteca();
    if (sessao !== atual || !caixa.isConnected) return;
    const estilo = new URL('https://api.maptiler.com/maps/streets-v4/style.json');
    estilo.searchParams.set('key', chave);
    const map = atual.map = new lib.Map({
      container: canvas, style: estilo.href, center: atual.ponto, zoom: 16,
      scrollZoom: false, dragRotate: false, attributionControl: false,
      transformRequest(url) {
        const alvo = new URL(url, location.href);
        if (alvo.origin !== estilo.origin || alvo.searchParams.has('key')) return { url };
        alvo.searchParams.set('key', chave);
        return { url: alvo.href };
      },
    });
    atual.marker = new lib.Marker({ color: '#0f4c81' }).setLngLat(atual.ponto).addTo(map);
    map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right');
    map.addControl(new lib.AttributionControl({
      compact: false,
      customAttribution: [
        '<a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">© MapTiler</a>',
        '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>',
      ],
    }), 'bottom-right');
    map.once('load', () => {
      if (sessao !== atual) return;
      clearTimeout(atual.espera);
      status.hidden = true;
      logo.hidden = false;
    });
    map.on('error', () => { if (sessao === atual && !status.hidden) semMapa(); });
  } catch {
    semMapa();
  }
}
