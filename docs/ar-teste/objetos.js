// Reconhece carros, pessoas etc. na imagem da câmera, no próprio celular (MediaPipe), e marca onde estão no chão.
// Mundo da cena: x = leste, z = sul. Nos vetores 2D, y é o z da cena.
import * as THREE from 'three';

const BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELO = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite';
// nome na tela, altura real, raio que ocupa no chão, quanto tempo lembra (s); só veículo tira a tenda do lugar
const TIPOS = {
  car: { nome: 'carro', alto: 1.5, raio: 2.6, dura: 180, veiculo: true },
  truck: { nome: 'caminhão', alto: 2.8, raio: 3.5, dura: 180, veiculo: true },
  bus: { nome: 'ônibus', alto: 3, raio: 5, dura: 180, veiculo: true },
  motorcycle: { nome: 'moto', alto: 1.1, raio: 1.3, dura: 180, veiculo: true },
  bicycle: { nome: 'bicicleta', alto: 1.1, raio: 1, dura: 60 },
  person: { nome: 'pessoa', alto: 1.6, raio: .7, dura: 4 },
  dog: { nome: 'cachorro', alto: .6, raio: .7, dura: 4 }
};

export function criaReconhecedor(camera, aoAchar) {
  let detector = null, situacao = '', lidoEm = 0, custo = 0, caixas = [], marcas = [];

  async function liga() {
    if (detector || situacao === 'carregando') return;
    situacao = 'carregando';
    try {
      const { FilesetResolver, ObjectDetector } = await import(BASE + '/vision_bundle.mjs');
      const arquivos = await FilesetResolver.forVisionTasks(BASE + '/wasm');
      detector = await ObjectDetector.createFromOptions(arquivos, { baseOptions: { modelAssetPath: MODELO, delegate: 'CPU' }, runningMode: 'VIDEO', scoreThreshold: .45, maxResults: 8, categoryAllowlist: Object.keys(TIPOS) });
      situacao = '';
    } catch (e) { console.warn('reconhecimento', e); situacao = 'falhou'; }
  }

  // de um ponto do vídeo (pixels) para a direção no mundo; a tela mostra o vídeo recortado ("cover")
  const raio = (x, y, vw, vh) => {
    const escala = Math.max(innerWidth / vw, innerHeight / vh);
    return new THREE.Vector3((x - vw / 2) * escala / innerWidth * 2, -(y - vh / 2) * escala / innerHeight * 2, .5).unproject(camera).sub(camera.position).normalize();
  };
  // a que distância está, pelo pé dele no chão; se o pé não aparece, pelo tamanho
  function localiza(tipo, c, vw, vh) {
    camera.updateMatrixWorld();
    const meio = c.originX + c.width / 2, pe = raio(meio, c.originY + c.height, vw, vh), topo = raio(meio, c.originY, vw, vh);
    const porTamanho = tipo.alto / (2 * Math.tan(Math.max(.01, pe.angleTo(topo)) / 2));
    let d = porTamanho;
    if (c.originY + c.height < vh * .97 && pe.y < -.04) {
      const noChao = camera.position.y / -pe.y * Math.hypot(pe.x, pe.z);
      if (noChao < porTamanho * 2.5) d = noChao;
    }
    d = Math.max(1, Math.min(30, d + (tipo.veiculo ? 1 : 0))); // veículo: o meio dele fica um pouco além do para-choque
    const k = d / (Math.hypot(pe.x, pe.z) || 1);
    return { d, x: camera.position.x + pe.x * k, z: camera.position.z + pe.z * k };
  }

  function anota(tipo, l, agora) {
    let m = marcas.find((q) => q.tipo === tipo && Math.hypot(q.x - l.x, q.z - l.z) < tipo.raio * 1.6);
    if (!m) { m = { tipo, x: l.x, z: l.z, vezes: 0 }; marcas.push(m); }
    m.x += (l.x - m.x) * .4; m.z += (l.z - m.z) * .4; m.vezes++; m.ate = agora + tipo.dura * 1000;
    if (m.vezes === 3 && tipo.veiculo) aoAchar(m); // viu três vezes: não foi engano
    else if (tipo.veiculo && m.vezes > 3 && m.vezes % 6 === 0) aoAchar(m);
  }

  return {
    liga,
    // chamada a cada quadro; lê a imagem poucas vezes por segundo para não pesar
    le(video, depressa) {
      const agora = performance.now();
      marcas = marcas.filter((m) => m.ate > agora);
      const vw = video.videoWidth || video.naturalWidth, vh = video.videoHeight || video.naturalHeight;
      if (!detector || !vw || agora - lidoEm < Math.max(depressa ? 250 : 700, custo * 3)) return;
      lidoEm = agora;
      let achados = [];
      try { achados = detector.detectForVideo(video, agora).detections; } catch (e) { console.warn(e); situacao = 'falhou'; detector = null; return; }
      custo = performance.now() - agora;
      caixas = achados.map((a) => {
        const { categoryName, score } = a.categories[0], tipo = TIPOS[categoryName], l = localiza(tipo, a.boundingBox, vw, vh);
        anota(tipo, l, agora);
        return { tipo, score, c: a.boundingBox, d: l.d, vw, vh };
      });
    },
    // tem um veículo ocupando o lugar (x, z)?
    ocupado(x, z) { return marcas.some((m) => m.tipo.veiculo && m.vezes >= 3 && Math.hypot(m.x - x, m.z - z) < m.tipo.raio + 1); },
    estado() { return situacao === 'carregando' ? 'carregando o reconhecimento…' : situacao === 'falhou' ? 'reconhecimento não funcionou neste celular' : custo ? 'leitura da câmera: ' + Math.round(custo) + ' ms' : ''; },
    // quadrados em volta do que foi reconhecido (para testar)
    desenhaCaixas(tela) {
      const ctx = tela.getContext('2d');
      if (tela.width !== innerWidth || tela.height !== innerHeight) { tela.width = innerWidth; tela.height = innerHeight; }
      ctx.clearRect(0, 0, tela.width, tela.height);
      ctx.lineWidth = 3; ctx.font = '700 13px system-ui';
      caixas.forEach(({ tipo, score, c, d, vw, vh }) => {
        const escala = Math.max(innerWidth / vw, innerHeight / vh);
        const x = (c.originX - vw / 2) * escala + innerWidth / 2, y = (c.originY - vh / 2) * escala + innerHeight / 2;
        const texto = tipo.nome + ' ' + Math.round(score * 100) + '% · ' + Math.round(d) + ' m';
        ctx.strokeStyle = '#ff9d3b'; ctx.strokeRect(x, y, c.width * escala, c.height * escala);
        ctx.fillStyle = '#ff9d3b'; ctx.fillRect(x, Math.max(0, y - 18), ctx.measureText(texto).width + 8, 18);
        ctx.fillStyle = '#1a1000'; ctx.fillText(texto, x + 4, Math.max(13, y - 5));
      });
    },
    // veículos lembrados, no mapinha (ctx já está no centro do círculo)
    desenha(ctx, eu, frente, alcance, R) {
      ctx.fillStyle = '#c58bff';
      marcas.forEach((m) => {
        if (!m.tipo.veiculo || m.vezes < 3) return;
        const dx = m.x - eu.x, dz = m.z - eu.y, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx) - frente;
        if (d < alcance) ctx.fillRect(Math.sin(a) * d / alcance * R - 5, -Math.cos(a) * d / alcance * R - 5, 10, 10);
      });
    }
  };
}
