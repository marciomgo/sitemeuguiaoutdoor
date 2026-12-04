// CAPA DE FANTASIA = a BASE do site. A cena (parque REAL; fantasia so dentro do portal de pedra; Mineu e Donzito de frente) fica SEMPRE atras de tudo.
// Na home mostra logo, frase e botoes; ao escolher Mapa ou Como Jogar, a cena escurece e vira fundo, e o menu (abas) aparece por cima.
(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'capa.css'; document.head.appendChild(css);
  var capa = null, emHome = false, rodando = false;
  var palco, frase, botoes, cv, g, L = 0, A = 0, neve = [], antes = 0, parado = false;
  var PORTAL = { x: 0.53, y: 0.40, raio: 0.28 }, cena = { h: 0, w: 0, topo: 0, cx: 0 };
  var PORTAL_EM_PE = { x: 0.53, y: 0.40, raio: 0.28 }, PORTAL_DE_LADO = { x: 0.59, y: 0.38, raio: 0.127 };
  var alvoX = 0, alvoY = 0, px = 0, py = 0;

  function criar() {
    capa = document.createElement('section');
    capa.id = 'capa'; capa.setAttribute('aria-label', 'Multiverso MGO');
    capa.innerHTML =
      '<div class="c-borrado"></div>' +
      '<div class="c-palco"><div class="c-fundo"></div><div class="c-brilho"></div></div>' +
      '<canvas class="c-particulas" aria-hidden="true"></canvas>' +
      '<div class="c-sombra"></div>' +
      '<div class="c-barra"></div>' +
      '<p class="c-frase">Explore missões de aventura nos parques da cidade</p>' +
      '<header class="c-topo"><div class="c-logo" data-ir="inicio"><img class="c-frente" src="logo-multiverso-mgo.png" alt="Multiverso MGO"></div></header>' +
      '<nav class="c-botoes">' +
        '<button type="button" class="c-jogar" data-c="jogar"><b>Teste grátis</b><small>Sem cadastro</small></button>' +
        (document.body.classList.contains('so-gratis') ? '' : '<div class="c-linha"><button type="button" class="c-menor" data-c="conta">Entrar</button></div>') +
      '</nav>' +
      '<div class="c-qr"><img src="qr-jogo.svg" alt="QR Code do Multiverso MGO" width="112" height="112"><p><b>Jogue no celular</b><small>Aponte a câmera para abrir o jogo</small></p></div>';
    document.body.insertBefore(capa, document.body.firstChild);
    frase = capa.querySelector('.c-frase'); botoes = capa.querySelector('.c-botoes'); palco = capa.querySelector('.c-palco'); cv = capa.querySelector('.c-particulas'); g = cv.getContext('2d');
    parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    capa.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-c]'); if (!b) return;
      var oque = b.getAttribute('data-c');
      entrar(oque === 'conta' ? 'vConta' : oque === 'como' ? 'vComo' : 'vMapa');
    });
    // quem ja tem conta aberta ve "Minha conta"
    try { var bc = capa.querySelector('[data-c="conta"]'); if (bc && localStorage.getItem('mgo-conta')) bc.textContent = 'Minha conta'; } catch (e) {}
    // o fundo e a turma acompanham o dedo/mouse em sentidos opostos (sensacao de profundidade)
    capa.addEventListener('pointermove', function (e) { alvoX = e.clientX / L - .5; alvoY = e.clientY / A - .5; });

    enquadrar(); medir();
    for (var i = 0; i < 70; i++) neve.push(floco(false));
    window.addEventListener('resize', function () { enquadrar(); medir(); });
    setTimeout(function () { enquadrar(); medir(); }, 250); setTimeout(function () { enquadrar(); medir(); }, 1200); // reconfere depois que a janela assenta
  }

  var DESCE_FRASE = 62; // celular em pe: so a frase desce (fica por cima da imagem); a imagem NAO muda de lugar
  var fraseCache = 0;
  function alturaFrase(padrao) { var f = capa && capa.querySelector(".c-frase"); if (f && f.offsetHeight > 0) fraseCache = f.offsetHeight; return fraseCache || padrao; }
  var reservaCache = 0;
  function reservaBaixo(padrao) { // altura do bloco de baixo (frase + botao) e da folga; guarda o valor da home para nao mudar quando o bloco some no menu
    var nav = capa && capa.querySelector('.c-botoes');
    if (nav && nav.offsetHeight > 0) { var ab = parseFloat(getComputedStyle(nav).bottom) || 10; reservaCache = nav.offsetHeight + ab + 10; }
    return reservaCache || padrao + 44;
  }
  function segurasDaTela() { // margens seguras do aparelho (entalhe em cima, barra de gestos embaixo)
    var d = document.createElement('div'); d.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)';
    document.body.appendChild(d); var cs = getComputedStyle(d), r = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0]; d.remove(); return r;
  }
  /* enquadra a cena: Mineu e Donzito nunca ficam atras dos botoes */
  function enquadrar() {
    var vw = capa.clientWidth, vh = capa.clientHeight, largo = vw / vh > 0.75, h, w;
    if (largo) { // computador: cabecalho fixo (logo + menu) e a imagem no espaco que sobra, com os pes dos personagens logo acima do botao
      var HDR = 76, util = vh - reservaBaixo(90) - HDR; // reserva = altura real do botao + folga embaixo
      var margemE = Math.min(48, Math.max(24, vw * 0.03)), colunaTexto = Math.min(440, Math.max(260, vw * 0.25)), x0 = colunaTexto + 8, disp = vw - x0 - 16; // a frase fica na coluna da esquerda; a imagem usa o resto
      w = Math.min(vw, Math.max(util / 0.935 * 16 / 9, vw * 0.82)); h = w * 9 / 16; PORTAL = PORTAL_DE_LADO; /* imagem como sempre foi: centralizada e do mesmo tamanho; a frase fica por cima, na lateral esquerda */
      cena.topo = HDR + Math.min(0, util - 0.935 * h); cena.cx = vw / 2;
      capa.classList.toggle('c-lados', w < vw - 2);
      capa.style.setProperty('--hdr', HDR + 'px'); capa.style.setProperty('--textoL', margemE + 'px'); capa.style.setProperty('--textoW', (colunaTexto - margemE) + 'px');
      frase.style.top = '';
    } else { // celular em pe: a pedra envolve a imagem (cabecalho em cima, botao embaixo); a imagem encolhe o que for preciso para Mineu, Donzito e portal aparecerem inteiros
      var seg = segurasDaTela(), logoH = vh <= 700 ? 48 : Math.min(vh * 0.08, 64), abasTopo = 24 + seg[0] + logoH + 6, fh = alturaFrase(64), HDRc = abasTopo + 33 + 8 + fh + 10; // = onde terminam logo + menu + frase (home)
      var utilC = vh - reservaBaixo(100) - seg[1] - HDRc; // reserva = botao "Teste gratis" + frase + folga embaixo
      h = utilC / 0.91; w = h * 0.5647; PORTAL = PORTAL_EM_PE;
      if (w < vw * 0.8) { w = vw * 0.8; h = w / 0.5647; } // celular baixinho: nao deixa a imagem virar um selo
      if (w > vw) { w = vw; h = w / 0.5647; }
      cena.topo = HDRc + Math.min(0, utilC - 0.91 * h);
      capa.classList.toggle('c-lados', w < vw - 2); cena.cx = vw / 2;
      capa.style.setProperty('--hdr', HDRc + 'px'); frase.style.top = (abasTopo + 33 + 8 + DESCE_FRASE) + 'px';
    }
    palco.style.top = cena.topo + 'px'; palco.style.left = largo ? cena.cx + 'px' : ''; botoes.style.left = largo ? cena.cx + 'px' : '';
    cena.h = h; cena.w = w;
    palco.style.height = h + 'px'; palco.style.width = w + 'px';
    capa.classList.toggle('c-largo', largo); document.body.classList.toggle('largo', largo);
  }
  function medir() {
    var d = Math.min(2, window.devicePixelRatio || 1); L = capa.clientWidth; A = capa.clientHeight;
    cv.width = L * d; cv.height = A * d; g.setTransform(d, 0, 0, d, 0, 0);
  }
  /* neve: so DENTRO do portal (fora dele e a realidade) */
  function floco(novo) {
    var raio = cena.w * PORTAL.raio, ang = Math.random() * 6.283, d = Math.sqrt(Math.random()) * raio;
    return { dx: Math.cos(ang) * d, dy: novo ? -Math.abs(Math.sin(ang) * d) : Math.sin(ang) * d, r: .6 + Math.random() * 1.3, vy: 6 + Math.random() * 14, f: Math.random() * 6 };
  }
  function quadro(t) {
    var dt = Math.min(.05, (t - antes) / 1000 || .016); antes = t;
    if (!parado) {
      var sx = alvoX + Math.sin(t / 3800) * .18, sy = alvoY + Math.cos(t / 5200) * .1; // balanco suave mesmo sem toque
      px += (sx - px) * .05; py += (sy - py) * .05;
      capa.style.setProperty('--px', px.toFixed(4)); capa.style.setProperty('--py', py.toFixed(4));
    }
    g.clearRect(0, 0, L, A);
    var cx = (cena.cx || L / 2) + (PORTAL.x - 0.5) * cena.w + px * -14, cy = cena.topo + cena.h * PORTAL.y + py * -10, raio = cena.w * PORTAL.raio;
    g.fillStyle = '#fff';
    neve.forEach(function (n, i) {
      n.dy += n.vy * dt; n.dx += Math.sin(t / 900 + n.f) * 5 * dt;
      var dist = Math.hypot(n.dx, n.dy);
      if (dist > raio && n.dy > 0) { neve[i] = floco(true); return; }
      g.globalAlpha = Math.max(0, .9 - dist / raio * .55); g.beginPath(); g.arc(cx + n.dx, cy + n.dy, n.r, 0, 7); g.fill();
    });
    g.globalAlpha = 1;
    if (!parado) requestAnimationFrame(quadro); else rodando = false;
  }
  function animar() { if (rodando) return; rodando = true; antes = 0; requestAnimationFrame(quadro); }

  /* ---- os dois estados: HOME (cena inteira + botoes) e MENU (cena escura de fundo; abas e telas por cima) ---- */
  function irHome() {
    limparTelas();
    emHome = true; document.body.classList.add('home'); capa.classList.remove('c-fundo');
    Array.prototype.forEach.call(document.querySelectorAll('.aba'), function (a) { a.classList.toggle('on', a.getAttribute('data-ir') === 'inicio'); });
    enquadrar(); medir(); animar();
  }
  function irMenu() {
    emHome = false; document.body.classList.remove('home'); capa.classList.add('c-fundo');
  }
  function entrar(aba) {
    // marca no historico que saimos da home: o "voltar" do navegador traz ela de volta
    try { if (!(history.state && history.state.mgo)) history.pushState({ mgo: 1 }, ''); } catch (e) {}
    irMenu();
    var b = document.querySelector('.aba[data-tela="' + aba + '"]'); if (b) b.click();
    window.dispatchEvent(new Event('resize'));
  }
  function limparTelas() { // fecha folha e janela do menu antes de mostrar a home
    var x = document.querySelector('#folha.on [data-fechar]'); if (x) x.click();
    var fm = document.getElementById('fundo'); if (fm) fm.classList.remove('on');
    var mapa = document.querySelector('.aba[data-tela="vMapa"]'); if (mapa) mapa.click();
  }

  criar();
  // tocar numa aba (Mapa / Como Jogar) estando na home: sai da home (a tela da aba quem abre e o proprio menu)
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('.aba[data-tela]');
    if (!b || !emHome) return;
    try { if (!(history.state && history.state.mgo)) history.pushState({ mgo: 1 }, ''); } catch (e) {}
    irMenu();
  }, true);
  window.addEventListener('popstate', function (e) { if (!(e.state && e.state.mgo)) irHome(); });
  document.addEventListener('click', function (ev) {
    if (!ev.target.closest || !ev.target.closest('[data-ir="inicio"]')) return;
    if (history.state && history.state.mgo) history.back(); else irHome();
  });

  // voltando do login/pagamento (ou ?semcapa) vai direto para o menu; voltando do jogo tambem
  var tipoNav = ''; try { tipoNav = performance.getEntriesByType('navigation')[0].type; } catch (e) {}
  var voltouDeOutraPagina = !!(history.state && history.state.mgo) && tipoNav === 'back_forward'; // ex.: saiu do jogo
  if (voltouDeOutraPagina) { try { history.replaceState(null, ''); } catch (e) {} }
  if (q.has('code') || q.has('compra') || q.has('error') || q.has('semcapa') || ((history.state && history.state.mgo) && !voltouDeOutraPagina)) irMenu();
  else { emHome = true; document.body.classList.add('home'); }
  Array.prototype.forEach.call(document.querySelectorAll('.aba'), function (a) { if (emHome) a.classList.toggle('on', a.getAttribute('data-ir') === 'inicio'); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) irHome(); }); // voltou de outra pagina (ex.: do jogo) pela memoria do navegador: mostra a home
  animar();
})();
