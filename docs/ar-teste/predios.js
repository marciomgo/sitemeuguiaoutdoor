// Construções do OpenStreetMap em volta do jogador: paredes invisíveis que escondem o que está atrás.
// Mundo da cena: x = leste, z = sul, em metros a partir da origem. Nos vetores 2D, y é o z da cena.
import * as THREE from 'three';

const SERVIDORES = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const RAIO_BUSCA = 110;
// meia largura de cada tipo de via onde passa carro (metros)
const VIAS = { motorway: 7, trunk: 7, primary: 6, secondary: 6, tertiary: 5, residential: 4, unclassified: 4, living_street: 3.5, service: 2.5 };

export function criaPredios(cena, aoCarregar) {
  const grupo = new THREE.Group(); cena.add(grupo);
  const invisivel = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }); // só tapa: não pinta nada
  const tinta = new THREE.MeshBasicMaterial({ color: 0x4aa3ff, transparent: true, opacity: .3, depthWrite: false, side: THREE.DoubleSide });
  const risco = new THREE.LineBasicMaterial({ color: 0xbfe0ff });
  let area = null; // num parque mapeado: só se joga dentro da área dele
  let lista = [], vazios = [], ruas = [], patios = [], centro = null, buscando = false, ultimaBusca = -1e9, visivel = false;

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
  const predioEm = (x, z, todos) => vazios.some((v) => dentroDe(v, x, z)) ? undefined : lista.find((p) => (todos || !p.meu) && dentroDe(p, x, z));
  // o ponto está dentro de alguma construção (ou a menos de "folga" metros de uma parede)?
  function noPredio(x, z, folga = 0, todos = false) {
    if (predioEm(x, z, todos)) return true;
    return lista.some((p) => {
      if ((!todos && p.meu) || x < p.min[0] - folga || x > p.max[0] + folga || z < p.min[1] - folga || z > p.max[1] + folga) return false;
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
  function paraFora(pos, margem = 1.8) {
    for (let vez = 0; vez < 4; vez++) {
      const p = predioEm(pos.x, pos.y);
      if (!p) return pos;
      let melhor = null, menor = 1e9;
      p.pts.forEach((a, i) => { if (!i) return; const c = maisPerto(pos.x, pos.y, p.pts[i - 1], a), d = Math.hypot(c[0] - pos.x, c[1] - pos.y); if (d < menor) { menor = d; melhor = c; } });
      const k = (menor + margem) / (menor || 1);
      pos.set(pos.x + (melhor[0] - pos.x) * k, pos.y + (melhor[1] - pos.y) * k);
    }
    return pos;
  }
  // ---------- ruas e estacionamentos ----------
  function naRua(x, z, folga = 0) {
    return ruas.some((v) => v.pts.some((b, i) => { if (!i) return false; const [px, pz] = maisPerto(x, z, v.pts[i - 1], b); return Math.hypot(px - x, pz - z) < v.meia + folga; }))
      || patios.some((p) => dentroDe(p, x, z));
  }
  const cruzam = (eu, x, z, [ax, az], [bx, bz]) => lado(eu.x, eu.y, x, z, ax, az) * lado(eu.x, eu.y, x, z, bx, bz) < 0 && lado(ax, az, bx, bz, eu.x, eu.y) * lado(ax, az, bx, bz, x, z) < 0;
  // para chegar lá precisa atravessar uma rua? (via interna, "service", não conta)
  function atravessaRua(eu, x, z) { return ruas.some((v) => v.publica && v.pts.some((b, i) => i && cruzam(eu, x, z, v.pts[i - 1], b))); }
  // um lugar bom para colocar tenda, mamoneira ou ponto
  const serve = (x, z, folga = 1.2) => (!area || area.naArea(x, z)) && !noPredio(x, z, folga, true) && !naRua(x, z, 1);
  // um lugar à vista, a uns "r" metros, o mais perto possível da direção "ang"
  function lugarLivre(eu, ang, r, folga = 1.2) {
    for (const rigor of [2, 1]) { // primeiro sem atravessar rua; se não der, só fora de rua, prédio e carro
      for (const escala of [1, .7, 1.4, .45, 2]) { // se perto não der, procura mais longe
        for (const giro of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3, 3.14]) {
          const x = eu.x + Math.cos(ang + giro) * r * escala, z = eu.y + Math.sin(ang + giro) * r * escala;
          if (serve(x, z, folga) && !tampado(eu, x, z) && (rigor < 2 || !atravessaRua(eu, x, z))) return new THREE.Vector2(x, z);
        }
      }
    }
    const resto = new THREE.Vector2(eu.x + Math.cos(ang) * r, eu.y + Math.sin(ang) * r);
    return paraFora(area ? resto.set(...area.maisPerto(resto.x, resto.y)) : resto);
  }
  // um lugar fixo que caiu em rua ou estacionamento vai para o canto livre mais próximo
  function tiraDaRua(pos, eu) {
    if (!naRua(pos.x, pos.y, 1)) return pos;
    for (const rigor of [2, 1]) { // de preferência do mesmo lado da rua que o jogador
      for (let r = 2; r <= 20; r += 2) {
        for (let k = 0; k < 16; k++) {
          const x = pos.x + Math.cos(k * Math.PI / 8) * r, z = pos.y + Math.sin(k * Math.PI / 8) * r;
          if (serve(x, z) && (rigor < 2 || !atravessaRua(eu, x, z))) return pos.set(x, z);
        }
      }
    }
    return pos;
  }
  // um passo na direção (dx, dz), contornando as paredes
  const ladoDoDesvio = new WeakMap(); // cada um segue contornando pelo mesmo lado, para não ficar indo e voltando
  function anda(pos, dx, dz, passo, folga = .6) {
    const a = Math.atan2(dz, dx), l = ladoDoDesvio.get(pos) || 1, f = noPredio(pos.x, pos.y, folga) ? 0 : folga; // já encostado: só não pode entrar
    for (const giro of [0, .7 * l, 1.4 * l, 2 * l, -.7 * l, -1.4 * l, -2 * l]) {
      const c = Math.cos(a + giro), s = Math.sin(a + giro);
      if (noPredio(pos.x + c * passo, pos.y + s * passo, f) || noPredio(pos.x + c * (passo + .5), pos.y + s * (passo + .5))) continue;
      if (area && area.naArea(pos.x, pos.y) && !area.naArea(pos.x + c * passo, pos.y + s * passo)) continue; // não sai da área de jogo
      pos.x += c * passo; pos.y += s * passo;
      if (giro) ladoDoDesvio.set(pos, Math.sign(giro));
      return;
    }
  }

  // entrou no contorno: aquele prédio para de tapar; só volta a tapar a 3 m dele, para não ficar piscando
  function marcaMeu(eu) {
    const patio = vazios.some((v) => dentroDe(v, eu.x, eu.y));
    lista.forEach((p) => {
      if (!patio && dentroDe(p, eu.x, eu.y)) p.meu = true;
      else if (p.meu && !p.pts.some((a, i) => { if (!i) return false; const [x, z] = maisPerto(eu.x, eu.y, p.pts[i - 1], a); return Math.hypot(x - eu.x, z - eu.y) < 3; })) p.meu = false;
      p.g.visible = !p.meu;
    });
  }

  // ---------- busca e montagem ----------
  function monta(elementos, origem) {
    grupo.children.forEach((g) => g.children.forEach((o) => o.geometry.dispose()));
    grupo.clear(); lista = []; vazios = []; ruas = []; patios = [];
    const m = (q) => [(q.lon - origem.lng) * 111320 * Math.cos(origem.lat * Math.PI / 180), -(q.lat - origem.lat) * 110574];
    elementos.forEach((el) => {
      const t = el.tags || {};
      if (!t.building) {
        if (!el.geometry || el.geometry.length < 2) return;
        const pts = el.geometry.map(m), meia = VIAS[t.highway];
        if (meia) ruas.push({ pts, meia, publica: t.highway !== 'service' });
        else if (t.amenity === 'parking') { const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]); patios.push({ pts, fechado: true, min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] }); }
        return;
      }
      const altura = parseFloat(t.height) || parseFloat(t['building:levels']) * 3 || 6;
      const contornos = el.type === 'way' ? [{ geometry: el.geometry }] : (el.members || []).filter((x) => x.role === 'outer' || x.role === 'inner');
      contornos.filter(({ geometry: c }) => c && c.length > 1).forEach(({ geometry: c, role }) => {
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
        const fechado = pts.length > 3 && Math.hypot(xs[0] - xs.at(-1), zs[0] - zs.at(-1)) < .3;
        const item = { pts, g, meu: false, fechado: fechado && role !== 'inner', min: [Math.min(...xs), Math.min(...zs)], max: [Math.max(...xs), Math.max(...zs)] };
        lista.push(item);
        if (role === 'inner') vazios.push({ ...item, fechado });
      });
    });
  }
  async function pede(lat, lng) {
    const onde = `(around:${RAIO_BUSCA},${lat.toFixed(5)},${lng.toFixed(5)})`;
    const corpo = `[out:json][timeout:15];(way["building"]${onde};relation["building"]${onde};way["highway"~"^(${Object.keys(VIAS).join('|')})$"]${onde};way["amenity"="parking"]${onde};);out geom;`;
    for (const url of SERVIDORES) {
      try {
        const r = await fetch(url, { method: 'POST', body: new URLSearchParams({ data: corpo }), signal: AbortSignal.timeout(15000) });
        if (r.ok) return (await r.json()).elements;
      } catch (e) { console.warn('mapa de prédios', url, e); }
    }
    return null;
  }

  return {
    noPredio, tampado, paraFora, lugarLivre, anda, naRua, tiraDaRua, serve,
    limita(nova) { area = nova; },
    // chamada a cada quadro: busca de novo se o jogador se afastou
    atualiza(eu, origem) {
      marcaMeu(eu);
      if (!origem || !origem.lat || buscando || performance.now() - ultimaBusca < 20000) return;
      if (centro && Math.hypot(eu.x - centro.x, eu.y - centro.y) < 50) return;
      buscando = true; ultimaBusca = performance.now();
      const aqui = { x: eu.x, y: eu.y };
      pede(origem.lat - aqui.y / 110574, origem.lng + aqui.x / (111320 * Math.cos(origem.lat * Math.PI / 180))).then((elementos) => {
        buscando = false;
        if (!elementos) return;
        centro = aqui; monta(elementos, origem);
        aoCarregar();
      });
    },
    mostra(sim) { visivel = sim; grupo.children.forEach((g) => { g.children[1].visible = g.children[2].visible = sim; }); },
    // contornos no mapinha (ctx já está no centro do círculo)
    desenha(ctx, eu, frente, alcance, R) {
      ctx.save(); ctx.beginPath(); ctx.arc(0, 0, R - 1, 0, 7); ctx.clip();
      const tracado = (pts) => {
        ctx.beginPath();
        pts.forEach(([x, z], i) => {
          const dx = x - eu.x, dz = z - eu.y, k = Math.hypot(dx, dz) / alcance * R, a = Math.atan2(dz, dx) - frente;
          ctx[i ? 'lineTo' : 'moveTo'](Math.sin(a) * k, -Math.cos(a) * k);
        });
      };
      ctx.strokeStyle = 'rgba(255,255,255,.22)';
      ruas.forEach((v) => { ctx.lineWidth = v.meia * 2 / alcance * R; tracado(v.pts); ctx.stroke(); });
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      patios.forEach((p) => { tracado(p.pts); ctx.fill(); });
      ctx.fillStyle = 'rgba(170,190,215,.42)';
      lista.forEach((p) => {
        if (p.max[0] < eu.x - alcance || p.min[0] > eu.x + alcance || p.max[1] < eu.y - alcance || p.min[1] > eu.y + alcance) return;
        tracado(p.pts); ctx.fill();
      });
      ctx.restore();
    }
  };
}
