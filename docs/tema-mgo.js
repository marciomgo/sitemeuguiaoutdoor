// bloco temaMgo (parte JS): mostra o nome do parque escolhido na tela de antes de jogar
(function () {
  'use strict';
  function nomeDoParque() {
    try { if (typeof DADOS !== 'undefined' && DADOS && DADOS.nomeParque) return DADOS.nomeParque; } catch (e) {}
    return '';
  }
  function montar() {
    var ini = document.getElementById('inicio'), nome = nomeDoParque();
    if (!ini || !nome || document.getElementById('nomeParqueIni')) return;
    var p = document.createElement('div');
    p.id = 'nomeParqueIni';
    p.innerHTML = '<small>Seu parque</small><b></b>';
    p.querySelector('b').textContent = nome;
    ini.insertBefore(p, ini.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  setTimeout(montar, 600);
})();
