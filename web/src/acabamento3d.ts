// O ACABAMENTO DO SYDEN NO 3D (piloto de 09/12/2026, pedido dele: "o 3D deveria ser uma extensão do mesmo universo do 2D; a
// troca do 3D para o 2D não pode gerar um choque"). Hoje o 3D mistura cinco estilos (Kenney, KayKit, Quaternius, Tiny Treats,
// os nossos por script, o coelho da Meshy pintado), cada um com a sua paleta e a sua luz, e nenhum conversa com o pixel art.
// O acabamento vai POR CIMA de qualquer modelo, sem refazer nenhum:
//   1. DEGRAUS: os materiais viram de sombreado em 3 tons (MeshToonMaterial), como o sombreado do pixel art, no lugar da luz
//      suave e realista. A textura, a cor e a cor nos vértices de cada modelo ficam.
//   2. CONTORNO: o traço escuro de 1 pixel em volta de cada peça, o mesmo dos sprites. Sai da PROFUNDIDADE, já na resolução
//      da cena: o pixel mais perto que tem um vizinho bem mais longe é borda. (O casco invertido do OutlineEffect, medido no
//      piloto, saía pontilhado na resolução baixa.)
//   3. PIXEL: a cena é desenhada em resolução baixa e ampliada sem suavizar (o canvas com image-rendering: pixelated).
//   4. PALETA: cada pixel é PUXADO para a cor mais perto da paleta do 2D (a do quarto, tirada das fotos do quarto de pixel
//      art), na força escolhida (0 a 1). Trocar de vez (força 1), medido no piloto, apagava detalhe: a janela virava mancha.
//   5. PINTURA (a segunda rodada, no mesmo dia, depois de ele ver a primeira: "ficou muito ruim esse formato; o 2D é pixel
//      mas parece uma pintura também; um 3D equivalente não seria como o do novo Zelda? uma pintura"): o filtro de
//      Kuwahara, que junta a imagem em manchas de cor com as bordas firmes, como pinceladas. Com ele, os degraus MACIOS
//      (o sombreado em faixas suaves, não em degraus duros) e o contorno fraco. O pixel fica de fora.
// Cada parte liga e desliga sozinha (para o piloto comparar). Liga-se por localStorage['syden.acabamento3d'], um JSON com
// { degraus, contorno, pixel, paleta } (pixel = quantos pixels da tela por pixel da cena; 0 desliga).
import * as THREE from 'three';
import { PALETA_DO_QUARTO } from './paletaDoQuarto';

export interface OpcoesDoAcabamento {
  /** true: 3 tons duros; 'macio': as faixas suaves da pintura */
  degraus: boolean | 'macio';
  /** a força do traço: true = 1 (escuro), um número entre 0 e 1 para o traço fraco da pintura */
  contorno: boolean | number;
  /** o raio do filtro de pintura, em pixels da cena (0 desliga) */
  pintura?: number;
  /** pixels da tela por pixel da cena (1 = sem ampliar; 0 = desligado, a resolução de sempre) */
  pixel: number;
  /** a força com que as cores vão à paleta do 2D: 0 desliga, 1 troca de vez (true = 0,5) */
  paleta: number | boolean;
}

export const ACABAMENTO_DESLIGADO: OpcoesDoAcabamento = { degraus: false, contorno: false, pixel: 0, paleta: 0 };
export const ACABAMENTO_COMPLETO: OpcoesDoAcabamento = { degraus: 'macio', contorno: 0.45, pixel: 0, paleta: 0.25, pintura: 4 };

/** A escolha guardada no aparelho (só o piloto: nenhuma tela a oferece ainda). */
export function lerAcabamento(): OpcoesDoAcabamento {
  try {
    const v = localStorage.getItem('syden.acabamento3d');
    if (!v) return ACABAMENTO_DESLIGADO;
    if (v === 'sim') return ACABAMENTO_COMPLETO;
    return { ...ACABAMENTO_DESLIGADO, ...(JSON.parse(v) as Partial<OpcoesDoAcabamento>) };
  } catch {
    return ACABAMENTO_DESLIGADO;
  }
}

export function acabamentoLigado(o: OpcoesDoAcabamento): boolean {
  return !!o.degraus || !!o.contorno || o.pixel > 0 || forcaDaPaleta(o) > 0 || (o.pintura ?? 0) > 0;
}

function forcaDoContorno(o: OpcoesDoAcabamento): number {
  return o.contorno === true ? 1 : Number(o.contorno) || 0;
}

function forcaDaPaleta(o: OpcoesDoAcabamento): number {
  return o.paleta === true ? 0.5 : Number(o.paleta) || 0;
}

// ---- 1. os degraus ----

let degrauDeTres: THREE.DataTexture | null = null;
let faixasMacias: THREE.DataTexture | null = null;
let macio = false;
function gradiente(): THREE.DataTexture {
  if (macio) {
    if (faixasMacias) return faixasMacias;
    // a pintura: quatro faixas com a passagem lisa entre elas (o filtro linear), a sombra nunca fechada
    const t = new THREE.DataTexture(new Uint8Array([95, 150, 205, 255]), 4, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return (faixasMacias = t);
  }
  if (degrauDeTres) return degrauDeTres;
  // três tons: a sombra, o meio e a luz (o mesmo número de tons do sombreado dos móveis do 2D)
  const t = new THREE.DataTexture(new Uint8Array([56, 150, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return (degrauDeTres = t);
}

// um cache por modo (duro ou macio): os modelos ficam no cache entre uma cena e outra, e a troca de modo pede outra conversão
const trocadosPorModo = { duro: new WeakMap<THREE.Material, THREE.Material>(), macio: new WeakMap<THREE.Material, THREE.Material>() };
const intocados = new WeakSet<THREE.Material>();
const COMPILAR_PADRAO = THREE.Material.prototype.onBeforeCompile;

/** O material de sombreado em degraus que corresponde a este (o mesmo para todas as peças que o dividem), ou ele mesmo. */
function emDegraus(m: THREE.Material): THREE.Material {
  if (intocados.has(m)) return m;
  const trocados = trocadosPorModo[macio ? 'macio' : 'duro'];
  const pronto = trocados.get(m);
  if (pronto) return pronto;
  // só os materiais de luz física; os que têm shader próprio (o coelho com a troca de paleta, as telas) ficam como estão
  const fisico = m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhongMaterial || m instanceof THREE.MeshLambertMaterial;
  if (!fisico || m.onBeforeCompile !== COMPILAR_PADRAO || m.userData.semAcabamento) {
    intocados.add(m);
    return m;
  }
  const s = m as THREE.MeshStandardMaterial;
  const t = new THREE.MeshToonMaterial({
    color: s.color,
    map: s.map,
    vertexColors: s.vertexColors,
    emissive: s.emissive,
    emissiveMap: s.emissiveMap,
    emissiveIntensity: s.emissiveIntensity,
    alphaMap: s.alphaMap,
    transparent: s.transparent,
    opacity: s.opacity,
    alphaTest: s.alphaTest,
    side: s.side,
    depthWrite: s.depthWrite,
    gradientMap: gradiente(),
  });
  t.name = s.name;
  // a cor e a do brilho são as MESMAS (a noite acende as lâmpadas mexendo no original); a intensidade, ver acompanhar()
  t.color = s.color;
  t.emissive = s.emissive;
  t.userData = { ...s.userData, original: s, intensidade: s.emissiveIntensity, opacidade: s.opacity };
  trocados.set(m, t);
  intocados.add(t);
  return t;
}

/** Troca os materiais da cena pelos de degraus. Barato: cada material é convertido uma vez, e a volta é só um olhar. */
export function aplicarDegraus(raiz: THREE.Object3D) {
  raiz.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh || !malha.material) return;
    if (Array.isArray(malha.material)) malha.material = malha.material.map(emDegraus);
    else malha.material = emDegraus(malha.material);
    for (const m of Array.isArray(malha.material) ? malha.material : [malha.material]) acompanhar(m);
  });
}

/** O que mudou no ORIGINAL desde a última olhada passa ao de degraus (a noite, a lâmpada que acende). Só quando o original
 *  muda: o realce do mouse mexe direto no de degraus, e não pode ser desfeito aqui. */
function acompanhar(m: THREE.Material) {
  const o = m.userData.original as THREE.MeshStandardMaterial | undefined;
  if (!o) return;
  const t = m as THREE.MeshToonMaterial;
  if (o.emissiveIntensity !== m.userData.intensidade) t.emissiveIntensity = m.userData.intensidade = o.emissiveIntensity;
  if (o.opacity !== m.userData.opacidade) t.opacity = m.userData.opacidade = o.opacity;
  t.visible = o.visible;
}

/** Devolve os materiais originais (ao desligar os degraus). */
export function tirarDegraus(raiz: THREE.Object3D) {
  const volta = (m: THREE.Material) => (m.userData.original as THREE.Material | undefined) ?? m;
  raiz.traverse((o) => {
    const malha = o as THREE.Mesh;
    if (!malha.isMesh || !malha.material) return;
    malha.material = Array.isArray(malha.material) ? malha.material.map(volta) : volta(malha.material);
  });
}

// ---- 2 e 4. o passe final: o contorno pela profundidade e a paleta ----

const MAX_CORES = 64;
const FRAG_FINAL = /* glsl */ `
  #include <packing>
  uniform sampler2D tCena;
  uniform sampler2D tFundo;
  uniform vec2 passo;
  uniform float perto;
  uniform float longe;
  uniform bool ortografica;
  uniform bool usarContorno;
  uniform float limiar;
  uniform vec3 corDoContorno;
  uniform vec3 paleta[${MAX_CORES}];
  uniform int nCores;
  uniform float forcaPaleta;
  uniform float forcaContorno;
  uniform int raio;
  varying vec2 vUv;
  // o filtro de Kuwahara: os quatro quadrados em volta do pixel; fica a média do mais LISO (a menor variação de brilho).
  // É o que dá a mancha de cor com a borda firme da pincelada. O que é fundo (transparente) não entra na conta.
  vec3 pintura(vec2 uv) {
    vec3 media[4]; float var_[4];
    for (int q = 0; q < 4; q++) {
      vec2 sinal = vec2(q == 1 || q == 3 ? 1.0 : -1.0, q >= 2 ? 1.0 : -1.0);
      vec3 soma = vec3(0.0); float soma2 = 0.0; float n = 0.0;
      for (int j = 0; j <= 6; j++) {
        if (j > raio) break;
        for (int i = 0; i <= 6; i++) {
          if (i > raio) break;
          vec4 a = texture2D(tCena, uv + sinal * vec2(float(i), float(j)) * passo);
          if (a.a < 0.5) continue;
          float l = dot(a.rgb, vec3(0.299, 0.587, 0.114));
          soma += a.rgb; soma2 += l * l; n += 1.0;
        }
      }
      if (n < 1.0) { media[q] = vec3(0.0); var_[q] = 1e9; continue; }
      media[q] = soma / n;
      float lm = dot(media[q], vec3(0.299, 0.587, 0.114));
      var_[q] = soma2 / n - lm * lm;
    }
    vec3 r = media[0]; float v = var_[0];
    for (int q = 1; q < 4; q++) if (var_[q] < v) { v = var_[q]; r = media[q]; }
    return r;
  }
  float fundoEm(vec2 uv) {
    float d = texture2D(tFundo, uv).x;
    if (d >= 1.0) return 1e6;
    return ortografica ? perto + d * (longe - perto) : -perspectiveDepthToViewZ(d, perto, longe);
  }
  void main() {
    vec4 c = texture2D(tCena, vUv);
    vec2 uvCor = vUv;
    if (c.a < 0.02) {
      // a FRESTA de 1 pixel entre duas malhas (a quina das paredes, o rodapé): na resolução baixa ela vira um pixel vazio,
      // com o fundo da página aparecendo. Vazio com os dois vizinhos opostos cheios é fresta: toma a cor de um deles.
      vec4 e = texture2D(tCena, vUv - vec2(passo.x, 0.0)), d = texture2D(tCena, vUv + vec2(passo.x, 0.0));
      vec4 b = texture2D(tCena, vUv - vec2(0.0, passo.y)), t = texture2D(tCena, vUv + vec2(0.0, passo.y));
      if (e.a > 0.5 && d.a > 0.5) { c = e; uvCor = vUv - vec2(passo.x, 0.0); }
      else if (b.a > 0.5 && t.a > 0.5) { c = t; uvCor = vUv + vec2(0.0, passo.y); }
      else discard;
    }
    gl_FragColor = vec4(raio > 0 ? pintura(uvCor) : c.rgb, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    vec3 a = gl_FragColor.rgb;
    if (forcaPaleta > 0.0) {
      // a cor mais perto, pesando os canais como o olho (o verde pesa mais): em sRGB, onde a paleta foi medida
      vec3 melhor = a;
      float menor = 1e9;
      for (int i = 0; i < ${MAX_CORES}; i++) {
        if (i >= nCores) break;
        vec3 d = (paleta[i] - a) * vec3(0.30, 0.59, 0.11);
        float dd = dot(d, d);
        if (dd < menor) { menor = dd; melhor = paleta[i]; }
      }
      a = mix(a, melhor, forcaPaleta);
    }
    if (usarContorno) {
      // borda: um vizinho (dos quatro) bem mais longe que este pixel. Só o lado de PERTO ganha o traço, como no sprite.
      float z = fundoEm(uvCor);
      float maior = max(max(fundoEm(vUv + vec2(passo.x, 0.0)), fundoEm(vUv - vec2(passo.x, 0.0))),
                        max(fundoEm(vUv + vec2(0.0, passo.y)), fundoEm(vUv - vec2(0.0, passo.y))));
      if (maior - z > limiar) a = mix(a, mix(a * 0.35, corDoContorno, 0.6), forcaContorno);
    }
    gl_FragColor = vec4(a, c.a);
  }
`;
const VERT_TELA = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

function corDe(hex: string): THREE.Vector3 {
  const n = parseInt(hex.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/**
 * O acabamento de uma cena: troca o `renderer.render(cena, camera)` por `acabamento.render(cena, camera)` e o `setSize` por
 * `acabamento.medir(w, h)`. Com tudo desligado, é o render de sempre.
 */
export class AcabamentoSyden {
  private alvo: THREE.WebGLRenderTarget | null = null;
  private telaCena = new THREE.Scene();
  private telaCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private passe: THREE.ShaderMaterial | null = null;
  private razaoOriginal: number;

  constructor(
    private renderer: THREE.WebGLRenderer,
    public opcoes: OpcoesDoAcabamento,
    paleta: readonly string[] = PALETA_DO_QUARTO,
    /** a distância (em unidades da cena) que já conta como borda: o quarto tem ~8 de lado */
    limiar = 0.35,
  ) {
    this.razaoOriginal = renderer.getPixelRatio();
    macio = opcoes.degraus === 'macio';
    if (opcoes.pixel > 0 || opcoes.contorno || forcaDaPaleta(opcoes) > 0 || (opcoes.pintura ?? 0) > 0) {
      const cores = paleta.slice(0, MAX_CORES).map(corDe);
      while (cores.length < MAX_CORES) cores.push(new THREE.Vector3());
      this.passe = new THREE.ShaderMaterial({
        uniforms: {
          tCena: { value: null },
          tFundo: { value: null },
          passo: { value: new THREE.Vector2() },
          perto: { value: 0.1 },
          longe: { value: 100 },
          ortografica: { value: true },
          usarContorno: { value: forcaDoContorno(opcoes) > 0 },
          limiar: { value: limiar },
          // o traço do 2D: escuro e quente, nunca preto puro
          corDoContorno: { value: new THREE.Color(0.11, 0.07, 0.09) },
          paleta: { value: cores },
          nCores: { value: Math.min(paleta.length, MAX_CORES) },
          forcaPaleta: { value: forcaDaPaleta(opcoes) },
          forcaContorno: { value: forcaDoContorno(opcoes) },
          raio: { value: Math.min(6, Math.round(opcoes.pintura ?? 0)) },
        },
        vertexShader: VERT_TELA,
        fragmentShader: FRAG_FINAL,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.passe);
      quad.frustumCulled = false;
      this.telaCena.add(quad);
    }
    if (opcoes.pixel > 0) {
      renderer.setPixelRatio(1);
      renderer.domElement.style.imageRendering = 'pixelated';
    }
  }

  /** O tamanho do canvas na tela (em pixels de CSS). */
  medir(w: number, h: number) {
    const k = this.opcoes.pixel > 0 ? this.opcoes.pixel : 0;
    const rw = k ? Math.max(1, Math.round(w / k)) : w;
    const rh = k ? Math.max(1, Math.round(h / k)) : h;
    this.renderer.setSize(rw, rh, false);
    if (!this.passe) return;
    const ww = k ? rw : Math.round(rw * this.renderer.getPixelRatio());
    const hh = k ? rh : Math.round(rh * this.renderer.getPixelRatio());
    if (!this.alvo) {
      // a cena num alvo do tamanho do canvas, com a profundidade (o contorno); o passe final lê sem suavizar
      this.alvo = new THREE.WebGLRenderTarget(ww, hh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, type: THREE.HalfFloatType });
      this.alvo.depthTexture = new THREE.DepthTexture(ww, hh);
      this.alvo.depthTexture.type = THREE.FloatType;
    } else this.alvo.setSize(ww, hh);
    this.passe.uniforms.passo.value.set(1 / ww, 1 / hh);
  }

  render(cena: THREE.Scene, camera: THREE.Camera) {
    if (this.opcoes.degraus) aplicarDegraus(cena);
    if (!this.passe || !this.alvo) {
      this.renderer.render(cena, camera);
      return;
    }
    const r = this.renderer;
    r.setRenderTarget(this.alvo);
    r.clear();
    r.render(cena, camera);
    r.setRenderTarget(null);
    const u = this.passe.uniforms;
    u.tCena.value = this.alvo.texture;
    u.tFundo.value = this.alvo.depthTexture;
    const cam = camera as THREE.OrthographicCamera | THREE.PerspectiveCamera;
    u.perto.value = cam.near;
    u.longe.value = cam.far;
    u.ortografica.value = (cam as THREE.OrthographicCamera).isOrthographicCamera === true;
    r.clear();
    r.render(this.telaCena, this.telaCamera);
  }

  /** Desliga e devolve o renderer como estava. */
  dispose(cena?: THREE.Object3D) {
    if (cena && this.opcoes.degraus) tirarDegraus(cena);
    this.alvo?.depthTexture?.dispose();
    this.alvo?.dispose();
    this.passe?.dispose();
    this.renderer.setPixelRatio(this.razaoOriginal);
    this.renderer.domElement.style.imageRendering = '';
  }
}
