// T. rex detalhado, só para medir o peso no celular. Só é baixado quando a pessoa toca no botão.
// Modelo: "T. rex" de Bake3D (https://bake3d.ai), licença CC BY 4.0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ARQUIVO = '../modelos/trex.glb', TAMANHO = 11751476, PARA_A = 9.5, VELOCIDADE = 1.3;

export function criaTrex({ cena, camera, eu, predios, botao, aoMudar }) {
  const obj = new THREE.Group(); obj.visible = false; cena.add(obj);
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.scale.y = 2.2; sombra.position.y = .013; obj.add(sombra);
  const pos = new THREE.Vector2(), frente = new THREE.Vector3(), acoes = {};
  let mixer = null, atual = null, carregando = false;

  function anima(nome) {
    const a = acoes[nome]; if (!a || atual === a) return;
    if (atual) atual.fadeOut(.3);
    a.reset().fadeIn(.3).play(); atual = a;
  }
  const rotulo = (texto, girando) => { botao.textContent = texto; botao.classList.toggle('girando', !!girando); };
  function mostra(sim) {
    obj.visible = sim;
    if (sim) { // chega de longe, na sua frente, fora dos prédios
      camera.getWorldDirection(frente);
      pos.copy(predios.lugarLivre(eu, Math.atan2(frente.z, frente.x), 18, 4));
      obj.position.set(pos.x, 0, pos.y);
      atual = null; mixer.stopAllAction(); anima('Walk');
    }
    rotulo(sim ? '🦖 Tirar' : '🦖 T. rex');
    aoMudar();
  }
  function carrega() {
    carregando = true; rotulo('Baixando…', true);
    new GLTFLoader().load(ARQUIVO, (g) => {
      const corpo = g.scene;
      mixer = new THREE.AnimationMixer(corpo);
      g.animations.forEach((c) => { acoes[c.name] = mixer.clipAction(c); });
      anima('Idle'); mixer.update(.001); corpo.updateMatrixWorld(true);
      const caixa = new THREE.Box3();
      corpo.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; caixa.expandByObject(o, true); } });
      corpo.position.y -= caixa.min.y; // pés no chão
      obj.add(corpo); carregando = false; mostra(true);
    }, (e) => rotulo('Baixando ' + Math.min(99, Math.round(e.loaded / (e.total || TAMANHO) * 100)) + '%', true),
    (e) => { console.error('T. rex não carregou', e); carregando = false; rotulo('🦖 Tentar de novo'); });
  }
  botao.addEventListener('click', () => { if (carregando) return; if (!mixer) carrega(); else mostra(!obj.visible); });

  return {
    anda(dt) {
      if (!obj.visible) return;
      mixer.update(dt);
      const dx = eu.x - pos.x, dz = eu.y - pos.y, d = Math.hypot(dx, dz) || .01;
      if (d > (atual === acoes.Walk ? PARA_A : PARA_A + 2)) { anima('Walk'); predios.anda(pos, dx, dz, VELOCIDADE * dt, 2); } else anima('Idle');
      obj.position.set(pos.x, 0, pos.y);
      obj.rotation.y = Math.atan2(dx, dz);
    }
  };
}
