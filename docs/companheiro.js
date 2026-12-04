// BLOCO companheiro (parques e treino): o DONZITO ao lado do Mineu e a MAMONA como municao no lugar da pedra.
(function () {
  var rad = Math.PI / 180;
  function recortar(src, cols, k) {
    return new Promise((ok) => {
      const im = new Image(); im.onload = () => {
        try {
          const w = Math.floor(im.naturalWidth / cols), c = document.createElement('canvas'); c.width = w; c.height = im.naturalHeight;
          const g = c.getContext('2d'); g.drawImage(im, k * w, 0, w, im.naturalHeight, 0, 0, w, im.naturalHeight);
          const d = g.getImageData(0, 0, w, im.naturalHeight), p = d.data;
          for (let i = 0; i < p.length; i += 4) { const m = Math.min(p[i], p[i + 1], p[i + 2]); if (m > 238) p[i + 3] = 0; else if (m > 212) p[i + 3] = Math.round(255 * (238 - m) / 26); }
          g.putImageData(d, 0, 0);
          // apara as bordas vazias: o desenho ocupa o espaco todo (fica legivel no sol)
          let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (p[(y * c.width + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          if (x1 > x0 && y1 > y0) { const j = document.createElement('canvas'); j.width = x1 - x0 + 1; j.height = y1 - y0 + 1; j.getContext('2d').drawImage(c, x0, y0, j.width, j.height, 0, 0, j.width, j.height); ok(j.toDataURL('image/png')); } else ok(c.toDataURL('image/png'));
        } catch (e) { ok(src); }
      }; im.onerror = () => ok(''); im.src = src;
    });
  }

  // municao: o desenho da mamona no botao e no tiro
  recortar('natal/mamona.png', 1, 0).then(function (u) {
    if (!u) return;
    var img = '<img src="' + u + '" alt="Mamona" style="width:32px;height:32px;object-fit:contain;vertical-align:middle">';
    try { window.MGO_ICONE_MUNICAO = img; var orig = window.iconeArma; if (orig && !orig._mamona) { var n = function (k) { return k === 'normal' ? img : orig(k); }; n._mamona = true; window.iconeArma = n; } pintaMunicao(); } catch (e) { console.error('[companheiro] mamona', e); }
  });
  // O DONZITO, AMIGO DO MINEU (folha de 4 quadros de costas feita pelo Marcio em outra IA em 30/11; fundo verde recortado; o passo direito e o esquerdo com as pernas de tras espelhadas): anda ao lado dele, a direita. Andando alterna as duas passadas; parado abana o rabo.
  const QUADROS = { parado: 'cao-parado', andar1: 'cao-andar-1', andar2: 'cao-andar-2', rabo: 'cao-rabo', sentaE: 'cao-sentado-esq', sentaM: 'cao-sentado-meio', sentaD: 'cao-sentado-dir' };
  function ligarCachorro() {
    const e = document.createElement('div'); e.className = 'nt-cao'; e.style.zIndex = 99999;
    const imgs = {}; Object.keys(QUADROS).forEach((k) => { const im = document.createElement('img'); im.alt = k.indexOf('senta') === 0 ? '' : 'Donzito'; if (k.indexOf('senta') !== 0) im.className = 'em-pe'; im.src = 'natal/' + QUADROS[k] + '.png'; im.style.display = k === 'parado' ? '' : 'none'; e.appendChild(im); imgs[k] = im; });
    const mk = new maplibregl.Marker({ element: e, anchor: 'bottom', pitchAlignment: 'viewport', rotationAlignment: 'viewport' }).setLngLat([POS.lng, POS.lat]).addTo(mapa);
    const c = window.MGO_CAO = { el: e, mk, imgs, lat: null, lng: null, antes: 0, atual: 'parado', passo: 0, h: 0, quieto: 9 }; // quieto = ha quantos segundos esta parado
    (function quadro(agora) {
      try {
        const liga = typeof jogoIniciado !== 'undefined' && jogoIniciado && !(typeof satelite !== 'undefined' && satelite);
        e.style.visibility = liga ? '' : 'hidden';
        if (liga) {
          const dt = Math.min(0.1, Math.max(0.001, (agora - (c.antes || agora - 16)) / 1000)); c.antes = agora;
          // tamanho e lugar relativos ao Mineu na TELA: assim ele fica sempre do lado, em qualquer zoom ou inclinacao
          /* mede o desenho PARADO do Mineu; andando/atirando ele fica escondido (altura 0): guarda a ultima medida, para o Donzito nao crescer */
          const parada = typeof elMineu !== 'undefined' && elMineu.querySelector('.corpo img'), medida = parada ? parada.getBoundingClientRect().height : 0; if (medida > 20) c.hm = medida;
          const hm = c.hm || 95;
          const h = Math.max(56, Math.min(170, hm * 0.84)); if (Math.abs(h - c.h) > 1) { c.h = h; e.style.height = h + 'px'; e.style.width = (h * 240 / 420) + 'px'; }
          const p = mapa.project([POS.lng, POS.lat]), alvo = mapa.unproject([p.x + hm * 0.55, p.y + hm * 0.07]);
          if (c.lat === null || Math.hypot((alvo.lat - c.lat) * 111320, (alvo.lng - c.lng) * 111320 * Math.cos(POS.lat * rad)) > 12) { c.lat = alvo.lat; c.lng = alvo.lng; }
          const k = 1 - Math.exp(-5.5 * dt), de = (alvo.lng - c.lng) * k * 111320 * Math.cos(POS.lat * rad), dn = (alvo.lat - c.lat) * k * 111320;
          c.lat += dn / 111320; c.lng += de / (111320 * Math.cos(POS.lat * rad)); mk.setLngLat([c.lng, c.lat]);
          const andando = Math.hypot(de, dn) / dt > 0.5;
          c.quieto = andando ? 0 : c.quieto + dt;
          // andando: passadas · parou agora: em pe abanando · parado ha mais de 1,2 s: SENTA e abana o rabo de um lado ao outro
          const novo = andando ? ['andar1', 'parado', 'andar2', 'parado'][Math.floor(agora / 140) % 4] : c.quieto < 1.2 ? (Math.floor(agora / 220) % 2 ? 'rabo' : 'parado') : ['sentaE', 'sentaM', 'sentaD', 'sentaM'][Math.floor(agora / 230) % 4];
          if (novo !== c.atual) { imgs[c.atual].style.display = 'none'; imgs[novo].style.display = ''; c.atual = novo; }
        }
      } catch (err) { if (!window.__caoErro) { window.__caoErro = err; console.error('[companheiro] donzito', err); } }
      requestAnimationFrame(quadro);
    })(performance.now());
  }

  var espera = setInterval(function () {
    try { if (typeof jogoIniciado !== 'undefined' && jogoIniciado && typeof mapa !== 'undefined' && mapa) { clearInterval(espera); ligarCachorro(); } } catch (e) { console.error('[companheiro]', e); }
  }, 300);
})();
