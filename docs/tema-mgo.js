// bloco temaMgo (parte JS): mostra o nome do parque (so o nome, sem caixa) logo acima do botao de ativar o GPS, na tela de antes de jogar
(function () {
  'use strict';
  function nomeDoParque() {
    try { if (typeof DADOS !== 'undefined' && DADOS && DADOS.nomeParque) return DADOS.nomeParque; } catch (e) {}
    return '';
  }
  function montar() {
    var ini = document.querySelector('#inicio .cxIni2'), nome = nomeDoParque();
    if (!ini || !nome || document.getElementById('nomeParqueIni')) return;
    var p = document.createElement('div');
    p.id = 'nomeParqueIni';
    p.textContent = nome;
    ini.insertBefore(p, ini.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar); else montar();
  setTimeout(montar, 600);
})();
