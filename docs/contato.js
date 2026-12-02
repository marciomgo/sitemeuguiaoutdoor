// Contato de suporte mostrado nas paginas de privacidade e termos. Preencha aqui (so o que quiser mostrar); vazio = a linha de contato nao aparece.
window.MGO_CONTATO = { whatsapp: '(51) 99999-3012', email: 'marcio@meuguiaoutdoor.com.br' };
(function () {
  var c = window.MGO_CONTATO || {}, el = document.getElementById('contato'); if (!el) return;
  var partes = [];
  var zap = String(c.whatsapp || '').replace(/\D/g, ''); if (zap.length <= 11) zap = '55' + zap; // wa.me precisa do codigo do pais (Brasil = 55)
  if (c.whatsapp) partes.push('WhatsApp: <a href="https://wa.me/' + zap + '">' + c.whatsapp.replace(/[<>&"]/g, '') + '</a>');
  if (c.email) partes.push('e-mail: <a href="mailto:' + c.email.replace(/[<>&" ]/g, '') + '">' + c.email.replace(/[<>&"]/g, '') + '</a>');
  if (partes.length) { el.innerHTML = '<b>Fale com a gente:</b> ' + partes.join(' · '); el.style.display = 'block'; }
})();
