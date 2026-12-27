// T. rex detalhado: vem sozinho, como os outros monstros. Também serve para medir o peso no celular.
// Modelo: "T. rex" de Bake3D (https://bake3d.ai), licença CC BY 4.0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ARQUIVO = '../modelos/trex.glb', VELOCIDADE = 1.3;

export function criaTrex({ cena, camera, eu, predios, levaDano, aoMudar }) {
  const obj = new THREE.Group(); obj.visible = false; cena.add(obj);
  const tomba = new THREE.Group(); obj.add(tomba); // o corpo dentro daqui cai de lado; a sombra fica no chão
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.scale.y = 2.2; sombra.position.y = .013; obj.add(sombra);
  const pos = new THREE.Vector2(), frente = new THREE.Vector3(), peito = new THREE.Vector3(), acoes = {};
  let mixer = null, atual = null, vivo = false, caindo = false, tempo = 0, espera = 6, estreou = false;
  let nariz = 5, rabo = -5, altura = 4; // medidas do modelo, conferidas quando ele carrega

  function anima(nome) {
    const a = acoes[nome]; if (!a || atual === a) return;
    if (atual) atual.fadeOut(.3);
    a.reset().fadeIn(.3).play(); atual = a;
  }
  function recolhe(segundos) { vivo = false; obj.visible = false; espera = segundos; }
  function nasce() { // chega de longe, na sua frente, fora dos prédios
    camera.getWorldDirection(frente);
    pos.copy(predios.lugarLivre(eu, Math.atan2(frente.z, frente.x) + (Math.random() - .5) * (estreou ? 2.4 : .6), nariz + 16, 4));
    vivo = obj.visible = true; caindo = false; tomba.rotation.z = 0; tomba.position.y = 0;
    obj.position.set(pos.x, 0, pos.y);
    atual = null; mixer.stopAllAction(); anima('Walk');
    if (!estreou) { estreou = true; aoMudar(); }
  }

  new GLTFLoader().load(ARQUIVO, (g) => {
    const corpo = g.scene;
    mixer = new THREE.AnimationMixer(corpo);
    g.animations.forEach((c) => { acoes[c.name] = mixer.clipAction(c); });
    anima('Idle'); mixer.update(.001); corpo.updateMatrixWorld(true);
    const caixa = new THREE.Box3();
    corpo.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; caixa.expandByObject(o, true); } });
    corpo.position.y -= caixa.min.y; // pés no chão
    nariz = caixa.max.z; rabo = caixa.min.z; altura = caixa.max.y - caixa.min.y;
    tomba.add(corpo);
  }, undefined, (e) => console.error('T. rex não carregou', e));

  // a direção do bicho até você e o quanto um ponto está ao longo do corpo dele
  const rumo = () => { const dx = eu.x - pos.x, dz = eu.y - pos.y, d = Math.hypot(dx, dz) || .01; return { dx, dz, d, ux: dx / d, uz: dz / d }; };

  return {
    recolhe,
    posicao: () => vivo ? pos : null,
    // onde a mira gruda: o peito, um pouco à frente do meio do corpo
    alvo() {
      if (!vivo || caindo || predios.tampado(eu, pos.x, pos.y)) return null;
      const { ux, uz } = rumo();
      return peito.set(pos.x + ux * nariz * .5, altura * .55, pos.y + uz * nariz * .5);
    },
    // a mamona bateu nele? (o corpo vai do rabo ao focinho) Se bateu, ele cai.
    acerta(q) {
      if (!vivo || caindo || q.y < 0 || q.y > altura) return false;
      const { ux, uz } = rumo();
      const k = Math.max(rabo * .6, Math.min(nariz, (q.x - pos.x) * ux + (q.z - pos.y) * uz));
      if (Math.hypot(q.x - pos.x - ux * k, q.z - pos.y - uz * k) > 1) return false;
      caindo = true; tempo = 0;
      return true;
    },
    anda(dt, pausado) {
      if (!mixer || !tomba.children.length || pausado) return;
      if (!vivo) { if ((espera -= dt) <= 0) nasce(); return; }
      if (caindo) { // o modelo não tem animação de queda: tomba de lado e afunda
        tempo += dt;
        const k = Math.min(1, tempo / .9);
        tomba.rotation.z = k * k * Math.PI / 2;
        tomba.position.y = k * k * .9 - Math.max(0, tempo - 2) * 1.6;
        if (tempo > 3.2) recolhe(12);
        return;
      }
      mixer.update(dt);
      const { dx, dz, d } = rumo();
      if (d > 45) return nasce(); // ficou muito para trás: volta mais perto
      anima('Walk'); predios.anda(pos, dx, dz, VELOCIDADE * dt, 2);
      obj.position.set(pos.x, 0, pos.y);
      obj.rotation.y = Math.atan2(dx, dz);
      if (d < nariz + .8) { recolhe(14); levaDano(); } // encostou o focinho em você
    }
  };
}
