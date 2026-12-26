// Construções do OpenStreetMap em volta do jogador: paredes invisíveis que escondem o que está atrás.
// Mundo da cena: x = leste, z = sul, em metros a partir da origem. Nos vetores 2D, y é o z da cena.
import * as THREE from 'three';

const SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const RAIO_BUSCA = 110;

export function criaPredios(cena, aoCarregar) {
  const grupo = new THREE.Group(); cena.add(grupo);
  const invisivel = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); // só tapa: não pinta nada
  const tinta = new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
  const risco = new THREE.LineBasicMaterial({ color: 0xbfe0ff });
  let lista = [], centro = null, buscando = false, ultimaBusca = -1e9, visivel = false;

  // ---------- geometria no chão ----------
  function dentroDe(p, x, z) {
    if (!p.fechado || x < p.min[0] || x > p.max[0] || z < p.min[1] || z > p.max[1]) return false;
    let dentro = false;
    for (let i = 0, j = p.pts.length - 1; i < p.pts.length; j = i++) {
      const [xi, zi] = p.pts[i], [xj, zj] = p.pts[j];
      if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) dentro = !dentro;
    }
    return dentro;
  }
  function maisPerto(x, z, [ax, az], [bx, bz]) {
    const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return [ax + dx * k, az + dz * k];
  }
  // o ponto está dentro de alguma construção (ou a menos de "folga" metros de uma parede)?
  function noPredio(x, z, folga = 0) {
    return lista.some((p) => {
      if (p.meu || x < p.min[0] - folga || x > p.max[0] + folga || z < p.min[1] - folga || z > p.max[1] + folga) return false;
      if (dentroDe(p, x, z)) return true;
      return folga > 0 && p.pts.some((a, i) => { if (!i) return false; const [px, pz] = maisPerto(x, z, p.pts[i - 1], a); return Math.hypot(px - x, pz - z) < folga; });
    });
  }
  const lado = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  // tem parede entre o jogador e o lugar (x, z)?
  function tampado(eu, x, z) {
    return lista.some((p) => !p.meu && p.pts.some(([bx, bz], i) => {
      if (!i) return false;
      const [ax, az] = p.pts[i - 1];
      return lado(eu.x, eu.y, x, z, ax, az) * lado(eu.x, eu.y, x, z, bx, bz) < 0 && lado(ax, az, bx, bz, eu.x, eu.y) * lado(ax, az, bx, bz, x, z) < 0;
    }));
  }
  // se caiu dentro de uma construção, empurra para fora pela parede mais próxima
  function paraFora(pos) {
    for (let vez = 0; vez < 4; vez++) {
      const p = lista.find((q) => !q.meu && dentroDe(q, pos.x, pos.y));
      if (!p) return pos;
      let melhor = null, menor = 1e9;
      p.pts.forEach((a, i) => { if (!i) return; const c = maisPerto(pos.x, pos.y, p.pts[i - 1], a), d = Math.hypot(c[0] - pos.x, c[1] - pos.y); if (d < menor) { menor = d; melhor = c; } });
      const k = (menor + 1.8) / (menor || 1);
      pos.set(pos.x + (melhor[0] - pos.x) * k, pos.y + (melhor[1] - pos.y) * k);
    }
    return pos;
  }
  // um lugar à vista, a uns "r" metros, o mais perto possível da direção "ang"
  function lugarLivre(eu, ang, r) {
    for (const escala of [1, .7, .45]) {
      for (const giro of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3, 3.14]) {
        const x = eu.x + Math.cos(ang + giro) * r * escala, z = eu.y + Math.sin(ang + giro) * r * escala;
        if (!noPredio(x, z, 1.2) && !tampado(eu, x, z)) return new THREE.Vector2(x, z);
      }
    }
    return paraFora(new THREE.Vector2(eu.x + Math.cos(ang) * r, eu.y + Math.sin(ang) * r));
  }
  // um passo na direção (dx, dz), contornando as paredes
  const ladoDoDesvio = new WeakMap(); // cada um segue contornando pelo mesmo lado, para não ficar indo e voltando
  function anda(pos, dx, dz, passo) {
    const a = Math.atan2(dz, dx), l = ladoDoDesvio.get(pos) || 1;
    for (const giro of [0, .7 * l, 1.4 * l, 2 * l, -.7 * l, -1.4 * l, -2 * l]) {
      const c = Math.cos(a + giro), s = Math.sin(a + giro);
      if (noPredio(pos.x + c * passo, pos.y + s * passo) || noPredio(pos.x + c * (passo + .5), pos.y + s * (passo + .5))) continue;
      pos.x += c * passo; pos.y += s * passo;
      if (giro) ladoDoDesvio.set(pos, Math.sign(giro));
      return;
    }
  }

  // ---------- busca e montagem ----------
  function monta(elementos, origem) {
    grupo.children.forEach((g) => g.children.forEach((o) => o.geometry.dispose()));
    grupo.clear(); lista = [];
    const m = (q) => [(q.lon - origem.lng) * 111320 * Math.cos(origem.lat * Math.PI / 180), -(q.lat - origem.lat) * 110574];
    elementos.forEach((el) => {
      const t = el.tags || {};
      const altura = parseFloat(t.height) || parseFloat(t['building:levels']) * 3 || 6;
      const contornos = el.type === 'way' ? [el.geometry] : (el.members || []).filter((x) => x.role === 'outer').map((x) => x.geometry);
      contornos.filter((c) => c && c.length > 1).forEach((c) => {
        const pts = c.map(m), pos = [], arestas = [];
        for (let i = 1; i < pts.length; i++) {
          const [ax, az] = pts[i - 1], [bx, bz] = pts[i];
          pos.push(ax, 0, az, bx, 0, bz, bx, altura, bz, ax, 0, az, bx, altura, bz, ax, altura, az);
          arestas.push(ax, altura, az, bx, altura, bz, ax, .02, az, bx, .02, bz, ax, 0, az, ax, altura, az);
        }
        const paredes = new THREE.BufferGeometry(); paredes.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        const linhas = new THREE.BufferGeometry(); linhas.setAttribute('position', new THREE.Float32BufferAttribute(arestas, 3));
        const tapa = new THREE.Mesh(paredes, invisivel); tapa.renderOrder = -10; // desenhada antes de tudo
        const cor = new THREE.Mesh(paredes, tinta), borda = new THREE.LineSegments(linhas, risco);
        cor.visible = borda.visible = visivel;
        const g = new THREE.Group(); g.add(tapa, cor, borda); grupo.add(g);
        const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
        lista.push({ pts, g, meu: false, fechado: pts.length > 3 && Math.hypot(xs[0] - xs.at(-1), zs[0] - zs.at(-1)) < .3, min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] });
      });
    });
  }
  async function pede(lat, lng) {
    const onde = `(around:${RAIO_BUSCA},${lat.toFixed(5)},${lng.toFixed(5)})`;
    const corpo = `[out:json][timeout:15];(way["building"]${onde};relation["building"]${onde};);out geom;`;
    for (const url of SERVIDORES) {
      try {
        const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: corpo }), signal: AbortSignal.timeout(15000) });
        if (r.ok) return (await r.json()).elements;
      } catch (e) { console.warn('mapa de prédios', url, e); }
    }
    return null;
  }

  return {
    noPredio, tampado, paraFora, lugarLivre, anda,
    // chamada a cada quadro: busca de novo se o jogador se afastou; a construção onde ele "está" não tapa nada
    atualiza(eu, origem) {
      lista.forEach((p) => { p.meu = dentroDe(p, eu.x, eu.y); p.g.visible = !p.meu; });
      if (!origem || !origem.lat || buscando || performance.now() - ultimaBusca < 20000) return;
      if (centro && Math.hypot(eu.x - centro.x, eu.y - centro.y) < 50) return;
      buscando = true; ultimaBusca = performance.now();
      const aqui = { x: eu.x, y: eu.y };
      pede(origem.lat - aqui.y / 110574, origem.lng + aqui.x / (111320 * Math.cos(origem.lat * Math.PI / 180))).then((elementos) => {
        buscando = false;
        if (!elementos) return;
        centro = aqui; monta(elementos, origem);
        lista.forEach((p) => { p.meu = dentroDe(p, eu.x, eu.y); });
        aoCarregar();
      });
    },
    mostra(sim) { visivel = sim; grupo.children.forEach((g) => { g.children[1].visible = g.children[2].visible = sim; }); },
    // contornos no mapinha (ctx já está no centro do círculo)
    desenha(ctx, eu, frente, alcance, R) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, 7); ctx.clip();
      ctx.fillStyle = 'rgba(170,190,215,.42)';
      lista.forEach((p) => {
        if (p.max[0] < eu.x - alcance || p.min[0] > eu.x + alcance || p.max[1] < eu.y - alcance || p.min[1] > eu.y + alcance) return;
        ctx.beginPath();
        p.pts.forEach(([x, z], i) => {
          const dx = x - eu.x, dz = z - eu.y, k = Math.hypot(dx, dz) / alcance * R, a = Math.atan2(dz, dx) - frente;
          ctx[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, -Math.cos(a) * k);
        });
        ctx.fill();
      });
      ctx.restore();
    }
  };
}
