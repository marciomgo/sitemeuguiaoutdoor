// CAPA DE FANTASIA: primeira tela do menu. Cena ilustrada (parque REAL; fantasia so dentro do portal de pedra; Mineu e Donzito de frente) + neve e brilho no portal.
// Os botoes so acionam o que o menu ja faz; depois de escolher, a capa sai de cena.
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'capa.css'; document.head.appendChild(css);
  var aberta = null; // a capa que esta na tela

  // logo sem fundo e girando em 3D: camadas empilhadas dao a espessura; a da frente e a nitida
  function camadasLogo() {
    var s = '';
    for (var i = 5; i >= 1; i--) s += '<img class="c-lado" src="logo-multiverso-mgo.png" alt="" aria-hidden="true" style="transform:translateZ(' + (-i * 2.2) + 'px)">';
    return s + '<img class="c-frente" src="logo-multiverso-mgo.png" alt="Multiverso MGO">';
  }

  function criar() {
  if (aberta) return;
  var capa = document.createElement('section');
  capa.id = 'capa'; capa.setAttribute('aria-label', 'Multiverso MGO');
  capa.innerHTML =
    '<div class="c-borrado"></div>' +
    '<div class="c-palco"><div class="c-fundo"></div><div class="c-brilho"></div></div>' +
    '<canvas class="c-particulas" aria-hidden="true"></canvas>' +
    '<div class="c-sombra"></div>' +
    '<header class="c-topo"><div class="c-logo"><div class="c-persp"><div class="c-giro">' + camadasLogo() + '</div></div></div>' +
      '<p class="c-frase">Um portal se abriu no parque</p></header>' +
    '<nav class="c-botoes">' +
      '<button type="button" class="c-jogar" data-c="jogar"><b>Jogar grátis</b><small>Escolha o parque · sem cadastro</small></button>' +
      (document.body.classList.contains('so-gratis') ? '' : '<div class="c-linha"><button type="button" class="c-menor" data-c="conta">Entrar</button></div>') +
      '<button type="button" class="c-elo" data-c="como">Como funciona</button>' +
    '</nav>';
  document.body.appendChild(capa); aberta = capa;
  function aoRedimensionar() { if (vivo) { enquadrar(); medir(); } }

  var fecharTimer = null, vivo = true;
  function sair(depois) {
    if (!vivo) return; vivo = false; aberta = null; window.removeEventListener('resize', aoRedimensionar); capa.classList.add('c-saindo');
    // marca no historico que saimos da capa: o "voltar" do navegador traz ela de volta
    try { if (!(history.state && history.state.mgo)) history.pushState({ mgo: 1 }, ''); } catch (e) {}
    fecharTimer = setTimeout(function () { capa.remove(); if (depois) depois(); window.dispatchEvent(new Event('resize')); }, 420);
  }
  capa.addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-c]'); if (!b) return;
    var oque = b.getAttribute('data-c');
    sair(function () {
      if (oque === 'jogar' || oque === 'mapa') { var m = document.querySelector('.aba[data-tela="vMapa"]'); if (m) m.click(); }
      else if (oque === 'conta') document.querySelector('.aba[data-tela="vConta"]').click();
      else if (oque === 'como') document.querySelector('.aba[data-tela="vComo"]').click();
    });
  });
  // quem ja tem conta aberta ve "Minha conta"
  try { var bc = capa.querySelector('[data-c="conta"]'); if (bc && localStorage.getItem('mgo-conta')) bc.textContent = 'Minha conta'; } catch (e) {}


  /* enquadra a cena: Mineu e Donzito (que vao ate ~91% da altura) nunca ficam atras dos botoes */
  var palco = capa.querySelector('.c-palco'), PORTAL = { x: 0.5, y: 0.40, raio: 0.28 }, cena = { h: 0, w: 0, topo: 0 };
  var PORTAL_EM_PE = { x: 0.5, y: 0.40, raio: 0.28 }, PORTAL_DE_LADO = { x: 0.508, y: 0.37, raio: 0.125 };
  function enquadrar() {
    var vw = capa.clientWidth, vh = capa.clientHeight, largo = vw / vh > 0.75;
    var h, w;
    if (largo) { // computador / celular deitado: imagem horizontal; sobe o suficiente para o botao ficar logo abaixo do Mineu e do Donzito
      h = Math.max(vw * 9 / 16, vh * 0.92); w = h * 16 / 9; PORTAL = PORTAL_DE_LADO;
      cena.topo = Math.min(0, vh - 150 - 0.89 * h);
      palco.style.top = cena.topo + 'px';
    } else { // celular em pe: a imagem sempre cobre a largura toda; se a tela for curta, sobe um pouco (sem esconder o portal sob o logo)
      h = Math.max(vw * 1.7708, Math.min(Math.max(vw * 1.7708, vh), (vh - 168) / 0.91)); w = h * 0.5647; PORTAL = PORTAL_EM_PE;
      cena.topo = Math.min(0, Math.max(vh - 168 - 0.91 * h, -(0.177 * h - 100)));
      palco.style.top = cena.topo + 'px';
    }
    cena.h = h; cena.w = w;
    palco.style.height = h + 'px'; palco.style.width = w + 'px';
    capa.classList.toggle('c-largo', largo);
    capa.classList.remove('c-estreito');
  }
  enquadrar();
  var parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* neve: so DENTRO do portal (fora dele e a realidade) */
  var cv = capa.querySelector('.c-particulas'), g = cv.getContext('2d'), L = 0, A = 0, neve = [];
  function medir() {
    var d = Math.min(2, window.devicePixelRatio || 1); L = capa.clientWidth; A = capa.clientHeight;
    cv.width = L * d; cv.height = A * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  function floco(novo) {
    var raio = cena.w * PORTAL.raio, ang = Math.random() * 6.283, d = Math.sqrt(Math.random()) * raio;
    return { dx: Math.cos(ang) * d, dy: novo ? -Math.abs(Math.sin(ang) * d) : Math.sin(ang) * d, r: .6 + Math.random() * 1.3, vy: 6 + Math.random() * 14, f: Math.random() * 6 };
  }
  medir(); for (var i = 0; i < 70; i++) neve.push(floco(false));
  window.addEventListener('resize', aoRedimensionar);
  setTimeout(aoRedimensionar, 250); setTimeout(aoRedimensionar, 1200); // reconfere o tamanho depois que a janela assenta

  /* o fundo e a turma acompanham o dedo/mouse em sentidos opostos (sensacao de profundidade) */
  var alvoX = 0, alvoY = 0, px = 0, py = 0;
  capa.addEventListener('pointermove', function (e) { alvoX = e.clientX / L - .5; alvoY = e.clientY / A - .5; });

  var antes = 0;
  function quadro(t) {
    if (!vivo) return;
    var dt = Math.min(.05, (t - antes) / 1000 || .016); antes = t;
    if (!parado) {
      var sx = alvoX + Math.sin(t / 3800) * .18, sy = alvoY + Math.cos(t / 5200) * .1; // balanco suave mesmo sem toque
      px += (sx - px) * .05; py += (sy - py) * .05;
      capa.style.setProperty('--px', px.toFixed(4)); capa.style.setProperty('--py', py.toFixed(4));
    }
    g.clearRect(0, 0, L, A);
    var cx = L / 2 + (PORTAL.x - 0.5) * cena.w + px * -14, cy = cena.topo + cena.h * PORTAL.y + py * -10, raio = cena.w * PORTAL.raio;
    g.fillStyle = '#fff';
    neve.forEach(function (n, i) {
      n.dy += n.vy * dt; n.dx += Math.sin(t / 900 + n.f) * 5 * dt;
      var dist = Math.hypot(n.dx, n.dy);
      if (dist > raio && n.dy > 0) { neve[i] = floco(true); return; }
      g.globalAlpha = Math.max(0, .9 - dist / raio * .55); g.beginPath(); g.arc(cx + n.dx, cy + n.dy, n.r, 0, 7); g.fill();
    });
    g.globalAlpha = 1;
    if (!parado) requestAnimationFrame(quadro);
  }
  requestAnimationFrame(quadro);
  }

  function limparTelas() { // fecha folha e janela do menu antes de mostrar a capa
    var x = document.querySelector('#folha.on [data-fechar]'); if (x) x.click();
    var fm = document.getElementById('fundo'); if (fm) fm.classList.remove('on');
    var mapa = document.querySelector('.aba[data-tela="vMapa"]'); if (mapa) mapa.click();
  }
  window.addEventListener('popstate', function (e) { if (!(e.state && e.state.mgo)) { limparTelas(); criar(); } });
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest || !ev.target.closest('[data-ir="inicio"]')) return;
    if (history.state && history.state.mgo) history.back(); else { limparTelas(); criar(); }
  });

  // voltando do login/pagamento (ou ?semcapa) vai direto para o menu
  if (!(q.has('code') || q.has('compra') || q.has('error') || q.has('semcapa'))) {
    if (history.state && history.state.mgo) { /* voltou do jogo para o menu: continua no menu */ } else criar();
  }
})();
