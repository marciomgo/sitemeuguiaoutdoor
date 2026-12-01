// BAIXAR O PARQUE a partir da home: usa o MESMO download do jogo (abrindo a pagina do parque fora da tela),
// para o jogo ja encontrar o parque pronto e pedir so o GPS.
(function () {
  'use strict';
  var VALE_DIAS = 30, LIMITE_MS = 4 * 60 * 1000;
  function chave(id) { return 'mgo-offline-parque-combate-' + id; } // a mesma chave que a pagina do jogo grava
  function estado(id) {
    var rg = null; try { rg = JSON.parse(localStorage.getItem(chave(id)) || 'null'); } catch (e) {}
    return { ok: !!rg && !rg.falhou && Date.now() - rg.t < VALE_DIAS * 86400000, registro: rg };
  }
  function iniciar(id, aoAndar) {
    return new Promise(function (resolver) {
      var quadro = document.createElement('iframe'), acabou = false, espera = null, limite = null;
      quadro.setAttribute('aria-hidden', 'true'); quadro.tabIndex = -1;
      quadro.style.cssText = 'position:fixed;left:-10000px;top:0;width:375px;height:667px;border:0;pointer-events:none';
      function fim(ok, motivo) { if (acabou) return; acabou = true; clearInterval(espera); clearTimeout(limite); setTimeout(function () { quadro.remove(); }, 300); resolver({ ok: ok, motivo: motivo }); }
      if (!navigator.onLine) return resolver({ ok: false, motivo: 'sem-internet' });
      limite = setTimeout(function () { fim(false, 'demorou'); }, LIMITE_MS);
      quadro.onload = function () {
        var tentativas = 0;
        clearInterval(espera);
        espera = setInterval(function () {
          var w = quadro.contentWindow;
          if (w && w.MGO_OFFLINE) {
            clearInterval(espera);
            w.document.addEventListener('mgo:offline', function (e) { if (aoAndar) aoAndar(e.detail.pct, e.detail.texto); });
            w.MGO_OFFLINE.baixar().then(function () { fim(estado(id).ok, 'incompleto'); }, function () { fim(false, 'erro'); });
          } else if (++tentativas > 100) { clearInterval(espera); fim(false, 'erro'); }
        }, 200);
      };
      quadro.src = 'jogo-' + id + '.html?preparar=1';
      document.body.appendChild(quadro);
    });
  }
  window.MGO_BAIXAR = { estado: estado, iniciar: iniciar };
})();
