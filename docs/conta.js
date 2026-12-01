// CONTA (login e cadastro): telas nossas, quem guarda e confere a senha e o Wix (contas de membro do site).
// Fluxo: token de visitante -> entrar/criar -> (codigo no e-mail, se o Wix pedir) -> um pulo rapido ao Wix e volta -> tokens do membro.
(function () {
  'use strict';
  var CLIENT_ID = 'f15023c9-f756-46a8-b514-d18f1360d7cd'; // identificador publico do app no Wix (nao e segredo)
  var API = 'https://www.wixapis.com';
  var SERVIDOR = 'https://www.meuguiaoutdoor.com.br/_functions/'; // funcoes do site no Wix (pagamento e acesso)
  var CHAVE = 'mgo-conta', CHAVE_PKCE = 'mgo-conta-pkce';
  var caixa = document.getElementById('contaCaixa'), aba = document.querySelector('.aba[data-tela="vConta"]');
  if (!caixa) return;

  var RETORNO = location.origin + location.pathname; // precisa estar liberado no app do Wix
  var pendente = null; // { stateToken, access } enquanto espera o codigo do e-mail

  function esc(s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ler(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function gravar(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function chamar(caminho, corpo, token, metodo) {
    var cab = {};
    if (corpo) cab['Content-Type'] = 'application/json';
    if (token) cab.Authorization = token;
    return fetch(API + caminho, { method: metodo || 'POST', headers: cab, body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
      return r.text().then(function (t) {
        var d = {}; try { d = t ? JSON.parse(t) : {}; } catch (e) {}
        if (!r.ok) { var erro = new Error('http ' + r.status); erro.status = r.status; erro.dados = d; throw erro; }
        return d;
      });
    });
  }
  function visitante() { return chamar('/oauth2/token', { clientId: CLIENT_ID, grantType: 'anonymous' }).then(function (d) { return d.access_token; }); }

  /* ---------- erros em palavras simples (o codigo entre parenteses ajuda a achar o problema) ---------- */
  function explicar(erro, criando) {
    var d = erro && erro.dados || {}, ap = d.details && d.details.applicationError || {};
    var bruto = (ap.code || '') + ' ' + (ap.description || '') + ' ' + (d.message || '');
    var cod = ap.code || (erro && erro.status) || 'rede', msg;
    if (!erro || !erro.status) msg = 'Sem conexão agora. Confira a internet e tente de novo.';
    else if (/captcha/i.test(bruto)) msg = 'O Wix pediu uma verificação anti-robô que esta tela ainda não faz.';
    else if (/already|exists/i.test(bruto)) msg = 'Já existe uma conta com este e-mail. Toque em "Entrar" ou em "Esqueci minha senha".';
    else if (/reset/i.test(bruto)) msg = 'Você precisa criar uma senha nova. Toque em "Esqueci minha senha".';
    else if (erro.status === 429) msg = 'Muitas tentativas. Espere alguns minutos.';
    else if (criando) msg = 'Não consegui criar a conta. Confira o e-mail e use uma senha com pelo menos 8 caracteres.';
    else msg = 'E-mail ou senha incorretos.';
    return msg + ' (código ' + String(cod).slice(0, 40) + ')';
  }

  /* ---------- telas ---------- */
  function campo(id, rotulo, tipo, auto, extra) {
    return '<label class="rotulo" for="' + id + '">' + rotulo + '</label><input class="campo" id="' + id + '" type="' + tipo + '" autocomplete="' + auto + '" ' + (extra || '') + ' required>';
  }
  function avisoCaixa(texto, bom) { var el = document.getElementById('contaMsg'); if (el) { el.textContent = texto || ''; el.className = 'recado' + (texto ? (bom ? ' bom' : ' ruim') : ''); } }
  function ocupado(botao, sim) { if (!botao) return; botao.disabled = !!sim; botao.classList.toggle('girando', !!sim); }

  function telaEntrar(recado, bom) {
    caixa.innerHTML = '<div class="trocas"><button type="button" class="troca on">Entrar</button><button type="button" class="troca" id="irCriar">Criar conta</button></div>' +
      '<form id="fEntrar" novalidate>' + campo('cEmail', 'E-mail', 'email', 'email', 'inputmode="email"') + campo('cSenha', 'Senha', 'password', 'current-password') +
      '<p id="contaMsg" class="recado" role="status"></p><button class="btn verde" type="submit" id="bOk">Entrar</button></form>' +
      '<button type="button" class="elo" id="irSenha">Esqueci minha senha</button>' +
      '<p class="nota">Já tem cadastro no site Meu Guia Outdoor? Use o mesmo e-mail e senha.</p>';
    if (recado) avisoCaixa(recado, bom);
    document.getElementById('irCriar').onclick = function () { telaCriar(); };
    document.getElementById('irSenha').onclick = function () { telaSenha(document.getElementById('cEmail').value); };
    document.getElementById('fEntrar').onsubmit = function (ev) {
      ev.preventDefault();
      var email = document.getElementById('cEmail').value.trim(), senha = document.getElementById('cSenha').value, b = document.getElementById('bOk');
      if (!/^\S+@\S+\.\S+$/.test(email) || !senha) return avisoCaixa('Preencha o e-mail e a senha.');
      ocupado(b, true); avisoCaixa('');
      visitante().then(function (acesso) {
        return chamar('/_api/iam/authentication/v2/login', { loginId: { email: email }, password: senha }, acesso).then(function (r) { return seguir(r, acesso); });
      }).catch(function (e) { ocupado(b, false); avisoCaixa(explicar(e, false)); });
    };
  }

  function telaCriar() {
    caixa.innerHTML = '<div class="trocas"><button type="button" class="troca" id="irEntrar">Entrar</button><button type="button" class="troca on">Criar conta</button></div>' +
      '<form id="fCriar" novalidate>' + campo('cNome', 'Seu nome', 'text', 'name', 'maxlength="60"') + campo('cEmail', 'E-mail', 'email', 'email', 'inputmode="email"') +
      campo('cSenha', 'Crie uma senha (8 ou mais caracteres)', 'password', 'new-password', 'minlength="8"') +
      '<label class="marca"><input type="checkbox" id="cAdulto"> <span>Sou maior de 18 anos e responsável pelas crianças que jogarem comigo.</span></label>' +
      '<p id="contaMsg" class="recado" role="status"></p><button class="btn verde" type="submit" id="bOk">Criar conta</button></form>' +
      '<p class="nota">Guardamos seu nome e e-mail para você acessar as suas missões. Não pedimos dados das crianças.</p>';
    document.getElementById('irEntrar').onclick = function () { telaEntrar(); };
    document.getElementById('fCriar').onsubmit = function (ev) {
      ev.preventDefault();
      var nome = document.getElementById('cNome').value.trim(), email = document.getElementById('cEmail').value.trim(), senha = document.getElementById('cSenha').value, b = document.getElementById('bOk');
      if (!nome) return avisoCaixa('Escreva o seu nome.');
      if (!/^\S+@\S+\.\S+$/.test(email)) return avisoCaixa('Confira o e-mail.');
      if (senha.length < 8) return avisoCaixa('A senha precisa de pelo menos 8 caracteres.');
      if (!document.getElementById('cAdulto').checked) return avisoCaixa('Marque que você é o adulto responsável.');
      ocupado(b, true); avisoCaixa('');
      var primeiro = nome.split(/\s+/)[0];
      visitante().then(function (acesso) {
        return chamar('/_api/iam/authentication/v2/register', { loginId: { email: email }, password: senha, profile: { firstName: primeiro, lastName: nome.slice(primeiro.length).trim(), nickname: primeiro } }, acesso).then(function (r) { return seguir(r, acesso); });
      }).catch(function (e) { ocupado(b, false); avisoCaixa(explicar(e, true)); });
    };
  }

  function telaCodigo() {
    caixa.innerHTML = '<h3>Confirme o seu e-mail</h3><p class="nota">Mandamos um código de 6 números. Veja também a caixa de spam.</p>' +
      '<form id="fCodigo" novalidate>' + campo('cCodigo', 'Código', 'text', 'one-time-code', 'inputmode="numeric" maxlength="6"') +
      '<p id="contaMsg" class="recado" role="status"></p><button class="btn verde" type="submit" id="bOk">Confirmar</button></form>' +
      '<button type="button" class="elo" id="irEntrar">Voltar</button>';
    document.getElementById('irEntrar').onclick = function () { pendente = null; telaEntrar(); };
    document.getElementById('fCodigo').onsubmit = function (ev) {
      ev.preventDefault();
      var codigo = document.getElementById('cCodigo').value.replace(/\D/g, ''), b = document.getElementById('bOk');
      if (codigo.length !== 6 || !pendente) return avisoCaixa('O código tem 6 números.');
      ocupado(b, true); avisoCaixa('');
      var acesso = pendente.access;
      chamar('/_api/iam/verification/v1/auth/verify', { code: codigo, stateToken: pendente.stateToken }, acesso).then(function (r) { return seguir(r, acesso); })
        .catch(function (e) { ocupado(b, false); avisoCaixa('Código não aceito. Confira e tente de novo. (código ' + (e.status || 'rede') + ')'); });
    };
  }

  function telaSenha(email) {
    caixa.innerHTML = '<h3>Esqueci minha senha</h3><p class="nota">Você recebe um e-mail com um link para criar uma senha nova.</p>' +
      '<form id="fSenha" novalidate>' + campo('cEmail', 'E-mail', 'email', 'email', 'inputmode="email" value="' + esc(email) + '"') +
      '<p id="contaMsg" class="recado" role="status"></p><button class="btn verde" type="submit" id="bOk">Enviar o link</button></form>' +
      '<button type="button" class="elo" id="irEntrar">Voltar</button>';
    document.getElementById('irEntrar').onclick = function () { telaEntrar(); };
    document.getElementById('fSenha').onsubmit = function (ev) {
      ev.preventDefault();
      var e1 = document.getElementById('cEmail').value.trim(), b = document.getElementById('bOk');
      if (!/^\S+@\S+\.\S+$/.test(e1)) return avisoCaixa('Confira o e-mail.');
      ocupado(b, true); avisoCaixa('');
      visitante().then(function (acesso) { return chamar('/_api/iam/recovery/v1/send-email', { email: e1, language: 'pt', redirect: { url: RETORNO, clientId: CLIENT_ID } }, acesso); })
        .then(function () { ocupado(b, false); avisoCaixa('Se houver uma conta com esse e-mail, o link chega em instantes.', true); })
        .catch(function (e) { ocupado(b, false); avisoCaixa('Não consegui enviar agora. (código ' + (e.status || 'rede') + ')'); });
    };
  }

  function telaDentro(membro) {
    var nome = membro && (membro.contact && membro.contact.firstName || membro.profile && membro.profile.nickname) || '';
    if (aba) aba.textContent = 'MINHA CONTA';
    caixa.innerHTML = '<h3>Olá' + (nome ? ', ' + esc(nome) : '') + '!</h3><p class="nota">' + esc(membro && membro.loginEmail) + '</p>' +
      '<div class="caixa"><h4>Missão de Natal · Fase 1</h4><p>Grátis. Escolha um parque e jogue.</p><button class="btn verde" type="button" id="bJogar">Jogar a Fase 1</button></div>' +
      '<div class="caixa" id="boxFases"><h4>Próximas fases</h4><p>Conferindo...</p></div>' +
      '<button class="btn linha" type="button" id="bSair">Sair da conta</button>';
    document.getElementById('bJogar').onclick = function () { document.querySelector('.aba[data-tela="vMapa"]').click(); document.getElementById('opGratis').click(); };
    atualizarFases();
    document.getElementById('bSair').onclick = function () { gravar(CHAVE, null); if (aba) aba.textContent = 'ENTRAR'; telaEntrar('Você saiu da conta.', true); };
  }

  /* ---------- proximas fases: quem decide se a conta tem acesso e o servidor ---------- */
  var voltaCompra = new URLSearchParams(location.search).get('compra');
  function noServidor(funcao) {
    return acessoDoMembro().then(function (token) {
      return fetch(SERVIDOR + funcao, { method: 'POST', body: JSON.stringify({ token: token }) }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { if (!r.ok) { var e = new Error(d.erro || ''); e.status = r.status; e.dados = d; throw e; } return d; });
      });
    });
  }
  function boxFases(html) { var b = document.getElementById('boxFases'); if (b) b.innerHTML = '<h4>Próximas fases</h4>' + html; return b; }
  function dataBr(v) { try { return new Date(v).toLocaleDateString('pt-BR'); } catch (e) { return ''; } }
  function teste(d) { return d && d.ambiente === 'sandbox' ? '<p class="recado bom">Pagamento de TESTE: nada é cobrado de verdade.</p>' : ''; }
  function mostrarFases(d, recado) {
    if (d.acesso) { boxFases('<p><b>Liberadas</b> até ' + esc(dataBr(d.ate)) + '. As próximas fases estão sendo preparadas.</p>' + teste(d)); return; }
    boxFases('<p>R$ 9,90 por pessoa, no Pix ou no cartão. 12 meses para completar a missão.</p>' + teste(d) + (recado ? '<p class="recado ruim">' + esc(recado) + '</p>' : '') +
      '<button class="btn natal" type="button" id="bComprar">Comprar as próximas fases</button>');
    document.getElementById('bComprar').onclick = function () {
      var b = this; ocupado(b, true);
      noServidor('comprarFases').then(function (c) {
        if (c.jaTem) return mostrarFases({ acesso: true, ate: c.ate, ambiente: c.ambiente });
        location.assign(c.url);
      }).catch(function (e) {
        ocupado(b, false);
        mostrarFases(d, (e.message || 'Não consegui abrir o pagamento.') + ' (código ' + (e.status || 'rede') + (e.dados && e.dados.detalhe ? ': ' + e.dados.detalhe : '') + ')');
      });
    };
  }
  function atualizarFases(tentativa) {
    noServidor('meuAcesso').then(function (d) {
      if (voltaCompra === 'ok' && !d.acesso && (tentativa || 0) < 8) { boxFases('<p>Conferindo o pagamento...</p>' + teste(d)); setTimeout(function () { atualizarFases((tentativa || 0) + 1); }, 5000); return; }
      var recado = d.acesso ? '' : voltaCompra === 'ok' ? 'O pagamento ainda não foi confirmado. Volte aqui daqui a alguns minutos.' : voltaCompra === 'cancelada' ? 'Pagamento cancelado.' : voltaCompra === 'expirada' ? 'A página de pagamento expirou.' : '';
      voltaCompra = null; mostrarFases(d, recado);
    }).catch(function (e) {
      // funcao ainda nao publicada no Wix (404) ou sem internet
      boxFases('<p>R$ 9,90. ' + (e.status === 404 || !e.status ? 'A compra ainda não está aberta.' : 'Não consegui conferir agora. (código ' + e.status + ')') + '</p>');
    });
  }

  function telaEsperando(texto) { caixa.innerHTML = '<p class="nota esperando">' + esc(texto) + '</p>'; }

  /* ---------- depois de entrar/criar ---------- */
  function seguir(r, acesso) {
    var estado = r && (r.state || r.loginState);
    if (estado === 'SUCCESS') return irAoWix(r.sessionToken || r.data && r.data.sessionToken, acesso);
    if (estado === 'REQUIRE_EMAIL_VERIFICATION' || estado === 'EMAIL_VERIFICATION_REQUIRED') { pendente = { stateToken: r.stateToken, access: acesso }; telaCodigo(); return; }
    if (estado === 'REQUIRE_OWNER_APPROVAL') { telaEntrar('Conta criada. Falta a aprovação do site para liberar o acesso.', true); return; }
    telaEntrar('O Wix pediu um passo que esta tela ainda não faz. (estado ' + String(estado).slice(0, 40) + ')');
  }

  function aleatorio(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function desafio(v) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)).then(function (d) {
      return btoa(String.fromCharCode.apply(null, new Uint8Array(d))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    });
  }
  function irAoWix(sessionToken, acesso) {
    var pkce = { verificador: aleatorio(32), estado: aleatorio(16), retorno: RETORNO };
    gravar(CHAVE_PKCE, pkce);
    telaEsperando('Entrando...');
    return desafio(pkce.verificador).then(function (codeChallenge) {
      return chamar('/_api/redirects-api/v1/redirect-session', { auth: { authRequest: { clientId: CLIENT_ID, codeChallenge: codeChallenge, codeChallengeMethod: 'S256', responseMode: 'query', responseType: 'code', scope: 'offline_access', state: pkce.estado, redirectUri: pkce.retorno, sessionToken: sessionToken } } }, acesso);
    }).then(function (d) { location.assign(d.redirectSession.fullUrl); })
      .catch(function (e) { telaEntrar('Não consegui concluir a entrada. (código ' + (e.status || 'rede') + ')'); });
  }

  function guardarTokens(d) { gravar(CHAVE, { refresh: d.refresh_token, access: d.access_token, ate: Date.now() + (d.expires_in - 120) * 1000 }); return d.access_token; }
  function acessoDoMembro() {
    var s = ler(CHAVE);
    if (!s) return Promise.resolve(null);
    if (s.access && Date.now() < s.ate) return Promise.resolve(s.access);
    return chamar('/oauth2/token', { clientId: CLIENT_ID, grantType: 'refresh_token', refreshToken: s.refresh }).then(guardarTokens);
  }
  function mostrarMembro() {
    return acessoDoMembro().then(function (acesso) {
      if (!acesso) { telaEntrar(); return; }
      return chamar('/members/v1/members/my?fieldsets=FULL', null, acesso, 'GET').then(function (d) { telaDentro(d.member); });
    }).catch(function (e) {
      if (e && (e.status === 400 || e.status === 401 || e.status === 403)) { gravar(CHAVE, null); telaEntrar(); }
      else telaEntrar('Não consegui conferir a sua conta agora. Tente de novo com internet.');
    });
  }

  /* ---------- volta do Wix (?code=...) ---------- */
  var q = new URLSearchParams(location.search), codigo = q.get('code'), voltaErro = q.get('error');
  if (codigo || voltaErro) {
    var pkce = ler(CHAVE_PKCE); gravar(CHAVE_PKCE, null);
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    if (aba) aba.click();
    if (voltaErro || !pkce || q.get('state') !== pkce.estado) telaEntrar('A entrada não foi concluída. Tente de novo.');
    else {
      telaEsperando('Entrando...');
      chamar('/oauth2/token', { clientId: CLIENT_ID, grantType: 'authorization_code', code: codigo, codeVerifier: pkce.verificador, redirectUri: pkce.retorno })
        .then(function (d) { guardarTokens(d); return mostrarMembro(); })
        .catch(function (e) { telaEntrar('A entrada não foi concluída. (código ' + (e.status || 'rede') + ')'); });
    }
  } else if (ler(CHAVE)) {
    if (voltaCompra) { try { history.replaceState(null, '', location.pathname); } catch (e) {} if (aba) aba.click(); }
    telaEsperando('Abrindo sua conta...'); mostrarMembro();
  }
  else telaEntrar();
})();
