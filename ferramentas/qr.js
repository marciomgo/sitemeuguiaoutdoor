// Gerador de QR Code sem dependencias (modo bytes, correcao M, versoes 1 a 10) + leitor para conferir o que foi gerado.
//   node ferramentas/qr.js gerar  <texto> <saida.svg> [borda=4]
//   node ferramentas/qr.js ler    <arquivo.svg>        (confere o QR e mostra o texto que ele guarda)
'use strict';
var fs = require('fs');

var ECC_POR_BLOCO_M = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
var BLOCOS_M = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];

// ---------- aritmetica de Reed-Solomon (GF 256) ----------
function mul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 255; }
function divisor(grau) {
  var r = []; for (var i = 0; i < grau - 1; i++) r.push(0); r.push(1);
  var raiz = 1;
  for (var k = 0; k < grau; k++) { for (var j = 0; j < r.length; j++) { r[j] = mul(r[j], raiz); if (j + 1 < r.length) r[j] ^= r[j + 1]; } raiz = mul(raiz, 2); }
  return r;
}
function resto(dados, div) {
  var r = div.map(function () { return 0; });
  dados.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= mul(c, f); }); });
  return r;
}

// ---------- estrutura ----------
function tamanho(v) { return v * 4 + 17; }
function modulosDeDados(v) {
  var r = (16 * v + 128) * v + 64;
  if (v >= 2) { var n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
  return r;
}
function posicoesAlinhamento(v) {
  if (v === 1) return [];
  var n = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, r = [6];
  for (var p = tamanho(v) - 7; r.length < n; p -= passo) r.splice(1, 0, p);
  return r;
}
function bit(x, i) { return ((x >>> i) & 1) !== 0; }

function criarMatriz(v) {
  var t = tamanho(v), m = [], f = [];
  for (var y = 0; y < t; y++) { m.push(new Array(t).fill(false)); f.push(new Array(t).fill(false)); }
  function fn(x, y, cor) { m[y][x] = cor; f[y][x] = true; }
  for (var i = 0; i < t; i++) { fn(6, i, i % 2 === 0); fn(i, 6, i % 2 === 0); }
  function localizador(cx, cy) {
    for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var d = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
      if (xx >= 0 && xx < t && yy >= 0 && yy < t) fn(xx, yy, d !== 2 && d !== 4);
    }
  }
  localizador(3, 3); localizador(t - 4, 3); localizador(3, t - 4);
  var al = posicoesAlinhamento(v), n = al.length;
  for (var a = 0; a < n; a++) for (var b = 0; b < n; b++) {
    if ((a === 0 && b === 0) || (a === 0 && b === n - 1) || (a === n - 1 && b === 0)) continue;
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) fn(al[a] + dx, al[b] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  formato(m, f, v, 0, true);
  if (v >= 7) {
    var rem = v; for (var k = 0; k < 12; k++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    var bits = (v << 12) | rem;
    for (var q = 0; q < 18; q++) { var cor = bit(bits, q), aa = t - 11 + (q % 3), bb = Math.floor(q / 3); fn(aa, bb, cor); fn(bb, aa, cor); }
  }
  return { m: m, f: f, t: t };
}
// correcao M tem codigo 0 nos bits de formato
function bitsDeFormato(mascara) {
  var dados = (0 << 3) | mascara, rem = dados;
  for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((dados << 10) | rem) ^ 0x5412;
}
function formato(m, f, v, mascara, marcar) {
  var t = tamanho(v), bits = bitsDeFormato(mascara);
  function fn(x, y, c) { m[y][x] = c; if (marcar) f[y][x] = true; }
  for (var i = 0; i <= 5; i++) fn(8, i, bit(bits, i));
  fn(8, 7, bit(bits, 6)); fn(8, 8, bit(bits, 7)); fn(7, 8, bit(bits, 8));
  for (var j = 9; j < 15; j++) fn(14 - j, 8, bit(bits, j));
  for (var k = 0; k < 8; k++) fn(t - 1 - k, 8, bit(bits, k));
  for (var l = 8; l < 15; l++) fn(8, t - 15 + l, bit(bits, l));
  fn(8, t - 8, true);
}

function condicaoMascara(mk, x, y) {
  switch (mk) {
    case 0: return (x + y) % 2 === 0; case 1: return y % 2 === 0; case 2: return x % 3 === 0; case 3: return (x + y) % 3 === 0;
    case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0; default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
  }
}
function aplicarMascara(m, f, t, mk) { for (var y = 0; y < t; y++) for (var x = 0; x < t; x++) if (!f[y][x] && condicaoMascara(mk, x, y)) m[y][x] = !m[y][x]; }

// regras de penalidade da norma (N1=3, N2=3, N3=40, N4=10)
function penalidade(m, t) {
  var p = 0, y, x;
  function linhas(get) {
    for (var a = 0; a < t; a++) {
      var cor = get(a, 0), corrida = 1;
      for (var b = 1; b < t; b++) { var c = get(a, b); if (c === cor) { corrida++; } else { if (corrida >= 5) p += 3 + (corrida - 5); cor = c; corrida = 1; } }
      if (corrida >= 5) p += 3 + (corrida - 5);
      var padrao = [];
      for (var b2 = 0; b2 < t; b2++) padrao.push(get(a, b2) ? 1 : 0);
      var s = padrao.join('');
      var re1 = /10111010000/g, re2 = /00001011101/g; // 1011101 com 4 claros de um lado
      while (re1.exec(s)) { p += 40; re1.lastIndex -= 10; } while (re2.exec(s)) { p += 40; re2.lastIndex -= 10; }
    }
  }
  linhas(function (a, b) { return m[a][b]; }); linhas(function (a, b) { return m[b][a]; });
  for (y = 0; y < t - 1; y++) for (x = 0; x < t - 1; x++) { var c = m[y][x]; if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) p += 3; }
  var escuros = 0; for (y = 0; y < t; y++) for (x = 0; x < t; x++) if (m[y][x]) escuros++;
  p += Math.floor(Math.abs(escuros * 20 - t * t * 10) / (t * t)) * 10; // cada 5% fora de 50% custa 10
  return p;
}

// ---------- gerar ----------
function gerar(texto) {
  var bytes = Array.prototype.slice.call(Buffer.from(texto, 'utf8')), v, capacidade;
  for (v = 1; v <= 10; v++) {
    var total = Math.floor(modulosDeDados(v) / 8); capacidade = total - ECC_POR_BLOCO_M[v] * BLOCOS_M[v];
    if (4 + 8 + 8 * bytes.length <= capacidade * 8) break;
  }
  if (v > 10) throw new Error('texto grande demais para este gerador');
  var bits = [];
  function empurra(val, n) { for (var i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
  empurra(4, 4); empurra(bytes.length, 8); bytes.forEach(function (b) { empurra(b, 8); });
  for (var z = 0; z < 4 && bits.length < capacidade * 8; z++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  var dados = []; for (var i = 0; i < bits.length; i += 8) { var by = 0; for (var j = 0; j < 8; j++) by = (by << 1) | bits[i + j]; dados.push(by); }
  for (var pad = 0xEC; dados.length < capacidade; pad ^= 0xEC ^ 0x11) dados.push(pad);

  // blocos + correcao + intercalacao
  var nB = BLOCOS_M[v], eccLen = ECC_POR_BLOCO_M[v], bruto = Math.floor(modulosDeDados(v) / 8), curtos = nB - (bruto % nB), lenCurto = Math.floor(bruto / nB), div = divisor(eccLen), blocos = [], k = 0;
  for (var bi = 0; bi < nB; bi++) {
    var dat = dados.slice(k, k + lenCurto - eccLen + (bi < curtos ? 0 : 1)); k += dat.length;
    var ecc = resto(dat, div); if (bi < curtos) dat.push(0); blocos.push(dat.concat(ecc));
  }
  var tudo = [];
  for (var c = 0; c < blocos[0].length; c++) blocos.forEach(function (bl, bj) { if (c !== lenCurto - eccLen || bj >= curtos) tudo.push(bl[c]); });

  var base = criarMatriz(v), t = base.t, idx = 0;
  for (var right = t - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (var vert = 0; vert < t; vert++) for (var jj = 0; jj < 2; jj++) {
      var x = right - jj, sobe = ((right + 1) & 2) === 0, y = sobe ? t - 1 - vert : vert;
      if (!base.f[y][x] && idx < tudo.length * 8) { base.m[y][x] = bit(tudo[idx >>> 3], 7 - (idx & 7)); idx++; }
    }
  }
  var melhor = -1, menor = Infinity, mel = null;
  for (var mk = 0; mk < 8; mk++) {
    var copia = base.m.map(function (l) { return l.slice(); });
    aplicarMascara(copia, base.f, t, mk); formato(copia, base.f, v, mk, false);
    var pen = penalidade(copia, t); if (pen < menor) { menor = pen; melhor = mk; mel = copia; }
  }
  return { versao: v, tamanho: t, mascara: melhor, modulos: mel };
}

// ---------- ler (para conferir) ----------
function ler(modulos) {
  var t = modulos.length, v = (t - 17) / 4;
  var base = criarMatriz(v), f = base.f, m = modulos.map(function (l) { return l.slice(); });
  var lido = 0; for (var i = 0; i <= 5; i++) if (m[i][8]) lido |= 1 << i;
  if (m[7][8]) lido |= 1 << 6; if (m[8][8]) lido |= 1 << 7; if (m[8][7]) lido |= 1 << 8;
  for (var j = 9; j < 15; j++) if (m[8][14 - j]) lido |= 1 << j;
  var mk = -1; for (var c = 0; c < 8; c++) if (bitsDeFormato(c) === lido) mk = c;
  if (mk < 0) throw new Error('bits de formato nao batem com a correcao M (ou estao errados)');
  aplicarMascara(m, f, t, mk);
  var palavras = [], bitsLidos = [];
  for (var right = t - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (var vert = 0; vert < t; vert++) for (var jj = 0; jj < 2; jj++) {
      var x = right - jj, sobe = ((right + 1) & 2) === 0, y = sobe ? t - 1 - vert : vert;
      if (!f[y][x]) bitsLidos.push(m[y][x] ? 1 : 0);
    }
  }
  for (var q = 0; q + 8 <= bitsLidos.length; q += 8) { var b = 0; for (var w = 0; w < 8; w++) b = (b << 1) | bitsLidos[q + w]; palavras.push(b); }
  var nB = BLOCOS_M[v], eccLen = ECC_POR_BLOCO_M[v], bruto = Math.floor(modulosDeDados(v) / 8), curtos = nB - (bruto % nB), lenCurto = Math.floor(bruto / nB), div = divisor(eccLen);
  // desfaz a intercalacao: nos blocos curtos falta um byte na coluna lenCurto-eccLen
  var seq = [];
  for (var cc2 = 0; cc2 <= lenCurto; cc2++) for (var bb = 0; bb < nB; bb++) {
    if (cc2 === lenCurto - eccLen && bb < curtos) continue;
    seq.push([bb, (bb < curtos && cc2 > lenCurto - eccLen) ? cc2 - 1 : cc2]);
  }
  var pb = []; for (var b3 = 0; b3 < nB; b3++) pb.push([]);
  seq.forEach(function (s, i) { pb[s[0]][s[1]] = palavras[i]; });
  var todosDados = [];
  pb.forEach(function (bl, bj) {
    var nd = lenCurto - eccLen + (bj < curtos ? 0 : 1), d = bl.slice(0, nd), e = bl.slice(nd);
    var calc = resto(d, div);
    for (var i2 = 0; i2 < eccLen; i2++) if (calc[i2] !== e[i2]) throw new Error('correcao de erros (Reed-Solomon) nao confere no bloco ' + bj);
    todosDados = todosDados.concat(d);
  });
  var bs = []; todosDados.forEach(function (by) { for (var i3 = 7; i3 >= 0; i3--) bs.push((by >>> i3) & 1); });
  function nbits(a, n) { var r = 0; for (var i4 = 0; i4 < n; i4++) r = (r << 1) | bs[a + i4]; return r; }
  if (nbits(0, 4) !== 4) throw new Error('modo diferente de bytes');
  var n = nbits(4, 8), saida = []; for (var i5 = 0; i5 < n; i5++) saida.push(nbits(12 + i5 * 8, 8));
  return { versao: v, mascara: mk, texto: Buffer.from(saida).toString('utf8') };
}

function paraSvg(modulos, borda) {
  var t = modulos.length, tt = t + borda * 2, d = [];
  for (var y = 0; y < t; y++) { var x = 0; while (x < t) { if (modulos[y][x]) { var ini = x; while (x < t && modulos[y][x]) x++; d.push('M' + (ini + borda) + ' ' + (y + borda) + 'h' + (x - ini) + 'v1h-' + (x - ini) + 'z'); } else x++; } }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + tt + ' ' + tt + '" shape-rendering="crispEdges"><rect width="' + tt + '" height="' + tt + '" fill="#fff"/><path d="' + d.join('') + '" fill="#000"/></svg>\n';
}
function deSvg(arquivo) { // le svgs feitos por outros geradores (tracos horizontais "M x y.5 h n m gap 0 h n")
  var s = fs.readFileSync(arquivo, 'utf8'), vb = s.match(/viewBox="0 0 (\d+) (\d+)"/), tt = Number(vb[1]);
  var d = s.match(/stroke="#000000" d="([^"]+)"/); var mod = [], i;
  var cmds = d[1].match(/[Mmh]\s*[-\d. ]+/g), x = 0, y = 0; var pts = [];
  cmds.forEach(function (c) {
    var op = c[0], nums = c.slice(1).trim().split(/\s+/).map(Number);
    if (op === 'M') { x = nums[0]; y = nums[1]; } else if (op === 'm') { x += nums[0]; y += nums[1]; } else if (op === 'h') { for (var k = 0; k < nums[0]; k++) pts.push([Math.floor(x) + k, Math.floor(y)]); x += nums[0]; }
  });
  var minx = Infinity; pts.forEach(function (p) { if (p[0] < minx) minx = p[0]; });
  var borda = minx, t = tt - borda * 2; for (i = 0; i < t; i++) mod.push(new Array(t).fill(false));
  pts.forEach(function (p) { mod[p[1] - borda][p[0] - borda] = true; });
  return mod;
}

module.exports = { gerar: gerar, ler: ler, paraSvg: paraSvg, deSvg: deSvg };

if (require.main === module) {
  var a = process.argv.slice(2);
  if (a[0] === 'gerar') {
    var r = gerar(a[1]), svg = paraSvg(r.modulos, Number(a[3] || 4)); fs.writeFileSync(a[2], svg);
    var volta = ler(r.modulos);
    console.log('versao', r.versao, 'mascara', r.mascara, '-> conferido ao ler de volta:', volta.texto === a[1] ? 'OK' : 'DIFERENTE (' + volta.texto + ')');
  } else if (a[0] === 'ler') {
    var l = ler(deSvg(a[1])); console.log('versao', l.versao, 'mascara', l.mascara, 'texto:', l.texto);
  } else console.log('uso: node qr.js gerar <texto> <saida.svg> [borda] | node qr.js ler <arquivo.svg>');
}
