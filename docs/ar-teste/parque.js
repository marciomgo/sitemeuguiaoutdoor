// Parque já mapeado: a área onde se pode jogar, os caminhos e os pontos seguros (os mesmos do jogo).
// Mundo da cena: x = leste, z = sul, em metros a partir da largada do parque.
import * as THREE from 'three';

export async function carregaParque(slug, cena) {
  if (!/^[a-z-]+$/.test(slug)) throw new Error('parque inválido');
  const resposta = await fetch('parques/' + slug + '.json');
  if (!resposta.ok) throw new Error('parque sem arquivo: ' + slug);
  const d = await resposta.json(), origem = d.largada;
  const xz = (lng, lat) => [(lng - origem.lng) * 111320 * Math.cos(origem.lat * Math.PI / 180), -(lat - origem.lat) * 110574];
  const linha = (pts) => pts.map(([lng, lat]) => xz(lng, lat));
  const segura = d.segura.map(linha), perimetro = linha(d.perimetro), caminhos = d.caminhos.map(linha), agua = d.agua.map(linha);
  const pontos = d.pontos.map(([lat, lng]) => xz(lng, lat)), itens = d.itens.map(([lat, lng]) => xz(lng, lat));

  // ímpar/par somando todos os anéis: serve para pedaços separados e para buracos
  const dentro = (aneis, x, z) => aneis.reduce((sim, p) => {
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, zi] = p[i], [xj, zj] = p[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) sim = !sim;
    }
    return sim;
  }, false);
  const ateABorda = (x, z) => perimetro.reduce((menor, [bx, bz], i) => {
    const [ax, az] = perimetro[i ? i - 1 : perimetro.length - 1], dx = bx - ax, dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.min(menor, Math.hypot(ax + dx * k - x, az + dz * k - z));
  }, Infinity);

  // o contorno verde no chão (aparece junto com o botão "Ver paredes")
  const risco = [];
  segura.forEach((p) => p.forEach(([x, z], i) => { const [ax, az] = p[i ? i - 1 : p.length - 1]; risco.push(ax, .05, az, x, .05, z, ax, 1, az, x, 1, z, x, .05, z, x, 1, z); }));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(risco, 3));
  const contorno = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x5ee07a })); contorno.visible = false; contorno.frustumCulled = false; cena.add(contorno);

  const usados = [];
  return {
    nome: d.nome, origem,
    naArea: (x, z) => dentro(segura, x, z),
    // quantos metros faltam para chegar ao parque (0 se já está nele)
    distanciaDeFora(x, z) { if (dentro([perimetro], x, z)) return 0; const m = ateABorda(x, z); return m < 30 ? 0 : m; },
    // o ponto seguro mais perto de um lugar (para quando não acha vaga)
    maisPerto(x, z) { return itens.reduce((a, b) => Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a); },
    // o próximo ponto: um dos pontos seguros do parque, entre 25 e 60 m, sem repetir os últimos
    sorteiaPonto(eu, ang, serve) {
      const lista = pontos.map((p, i) => ({ i, p, d: Math.hypot(p[0] - eu.x, p[1] - eu.y), giro: Math.abs(Math.atan2(Math.sin(Math.atan2(p[1] - eu.y, p[0] - eu.x) - ang), Math.cos(Math.atan2(p[1] - eu.y, p[0] - eu.x) - ang))) }))
        .filter((c) => !usados.includes(c.i) && c.d >= 25 && serve(c.p[0], c.p[1]));
      let bons = lista.filter((c) => c.d <= 60);
      if (!bons.length) bons = lista.sort((a, b) => a.d - b.d).slice(0, 5);
      if (!bons.length) return null;
      bons.sort((a, b) => a.giro - b.giro); // entre os mais na direção pedida
      const c = bons[Math.floor(Math.random() * Math.min(4, bons.length))];
      usados.push(c.i); if (usados.length > 8) usados.shift();
      return new THREE.Vector2(c.p[0], c.p[1]);
    },
    mostra(sim) { contorno.visible = sim; },
    // no mapinha: a área de jogo em verde, a água em azul e os caminhos (ctx já está no centro do círculo)
    desenha(ctx, eu, frente, alcance, R) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, 7); ctx.clip();
      const traca = (pts) => pts.forEach(([x, z], i) => {
        const dx = x - eu.x, dz = z - eu.y, k = Math.hypot(dx, dz) / alcance * R, a = Math.atan2(dz, dx) - frente;
        ctx[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, -Math.cos(a) * k);
      });
      ctx.fillStyle = 'rgba(80,190,100,.4)'; ctx.beginPath(); segura.forEach(traca); ctx.fill('evenodd');
      ctx.fillStyle = 'rgba(80,170,230,.55)'; agua.forEach((p) => { ctx.beginPath(); traca(p); ctx.fill(); });
      ctx.strokeStyle = 'rgba(245,230,190,.75)'; ctx.lineWidth = 2; caminhos.forEach((p) => { ctx.beginPath(); traca(p); ctx.stroke(); });
      ctx.restore();
    }
  };
}
