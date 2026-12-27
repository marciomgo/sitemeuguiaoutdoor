// T. rex detalhado, para testar peso e combate. Só é baixado quando a pessoa toca no botão.
// Modelo: "Tyrannosaurus Rex" de vinish.dev (https://vinish.dev/free-3d-models/), licença CC BY 4.0.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const ARQUIVO = '../modelos/trex-vinish.glb', TAMANHO = 7955500;
const ALTURA = 4.2, PARA_A = 10, VELOCIDADE = 1.7, FORCA = 6; // metros, m/s e quantas mamonas ele aguenta

export function criaTrex({ cena, camera, eu, predios, botao, aoMudar, aviso, susto }) {
  const obj = new THREE.Group(); obj.visible = false; cena.add(obj);
  const sombra = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.scale.y = 2.2; sombra.position.y = .013; obj.add(sombra);
  const pos = new THREE.Vector2(), frente = new THREE.Vector3(), peito = new THREE.Vector3(), acoes = {};
  let mixer = null, atual = null, carregando = false, fase = 'chega', tempo = 0, pausa = 3, vida = FORCA, golpes = 0;

  function anima(nome, umaVez) {
    const a = acoes[nome]; if (!a) return;
    if (atual === a && !umaVez) return;
    if (atual && atual !== a) atual.fadeOut(.25);
    a.reset().setLoop(umaVez ? THREE.LoopOnce : THREE.LoopRepeat, umaVez ? 1 : Infinity).fadeIn(.25).play(); a.clampWhenFinished = true; atual = a;
  }
  function muda(nova, nome, umaVez) { fase = nova; tempo = 0; anima(nome, umaVez); }
  const rotulo = (texto, girando) => { botao.textContent = texto; botao.classList.toggle('girando', !!girando); };
  function mostra(sim) {
    obj.visible = sim;
    if (sim) { // chega de longe, na sua frente, fora dos prédios
      camera.getWorldDirection(frente);
      pos.copy(predios.lugarLivre(eu, Math.atan2(frente.z, frente.x), 20, 4));
      obj.position.set(pos.x, 0, pos.y);
      vida = FORCA; golpes = 0; atual = null; mixer.stopAllAction(); muda('chega', 'Walk');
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
      const k = ALTURA / (caixa.max.y - caixa.min.y || 1);
      corpo.scale.setScalar(k); corpo.position.y = -caixa.min.y * k; // pés no chão
      obj.add(corpo); carregando = false; mostra(true);
    }, (e) => rotulo('Baixando ' + Math.min(99, Math.round(e.loaded / (e.total || TAMANHO) * 100)) + '%', true),
    (e) => { console.error('T. rex não carregou', e); carregando = false; rotulo('🦖 Tentar de novo'); });
  }
  botao.addEventListener('click', () => { if (carregando) return; if (!mixer) carrega(); else mostra(!obj.visible); });

  const vivo = () => obj.visible && fase !== 'morto';
  return {
    // onde a mira gruda: o peito, um pouco à frente do meio do corpo
    alvo() {
      if (!vivo() || predios.tampado(eu, pos.x, pos.y)) return null;
      const dx = eu.x - pos.x, dz = eu.y - pos.y, d = Math.hypot(dx, dz) || 1;
      return peito.set(pos.x + dx / d * 2.4, ALTURA * .6, pos.y + dz / d * 2.4);
    },
    // a mamona bateu nele? (o corpo vai da cauda à cabeça)
    acerta(q) {
      if (!vivo() || q.y > ALTURA || q.y < 0) return false;
      const dx = eu.x - pos.x, dz = eu.y - pos.y, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      const k = Math.max(-1.5, Math.min(3.8, (q.x - pos.x) * ux + (q.z - pos.y) * uz));
      if (Math.hypot(q.x - pos.x - ux * k, q.z - pos.y - uz * k) > 1) return false;
      golpes++; vida--;
      if (vida <= 0) { muda('morto', 'Death', true); aviso('O T. rex caiu!'); }
      else { muda('ferido', 'Hit', true); aviso('Acertou! Faltam ' + vida); }
      return true;
    },
    anda(dt) {
      if (!obj.visible) return;
      mixer.update(dt); tempo += dt;
      const dx = eu.x - pos.x, dz = eu.y - pos.y, d = Math.hypot(dx, dz) || .01, acabou = atual && tempo >= atual.getClip().duration;
      if (fase === 'morto') { if (tempo > 7) mostra(false); return; }
      if (fase === 'chega') {
        predios.anda(pos, dx, dz, VELOCIDADE * dt, 2);
        if (d <= PARA_A) { muda('ataca', 'Roar', true); }
      } else if (fase === 'espera') {
        if (d > PARA_A + 3) muda('chega', 'Walk');
        else if (tempo > pausa) { // alterna mordida, rabada e rugido
          golpes++; const golpe = ['Bite', 'Tail Swing', 'Roar'][golpes % 3];
          muda('ataca', golpe, true); if (golpe !== 'Roar') setTimeout(() => { if (vivo() && fase === 'ataca') susto(); }, 600);
        }
      } else if (acabou) { pausa = 2 + Math.random() * 2; muda('espera', 'Idle'); }
      obj.position.set(pos.x, 0, pos.y);
      obj.rotation.y = Math.atan2(dx, dz);
    }
  };
}
