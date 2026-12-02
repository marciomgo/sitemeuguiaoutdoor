// Contato de suporte mostrado nas paginas de privacidade e termos. Preencha aqui (so o que quiser mostrar); vazio = a linha de contato nao aparece.
window.MGO_CONTATO = { whatsapp: '', email: '' };
(function () {
  var c = window.MGO_CONTATO || {}, el = document.getElementById('contato'); if (!el) return;
  var partes = [];
  if (c.whatsapp) partes.push('WhatsApp: <a href="https://wa.me/' + String(c.whatsapp).replace(/\D/g, '') + '">' + c.whatsapp.replace(/[<>&"]/g, '') + '</a>');
  if (c.email) partes.push('e-mail: <a href="mailto:' + c.email.replace(/[<>&" ]/g, '') + '">' + c.email.replace(/[<>&"]/g, '') + '</a>');
  if (partes.length) { el.innerHTML = '<b>Fale com a gente:</b> ' + partes.join(' · '); el.style.display = 'block'; }
})();
