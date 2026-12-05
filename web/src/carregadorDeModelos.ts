import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/**
 * O CARREGADOR DE MODELOS 3D DO SYDEN (04/12/2026, relato dele: "visitei o quarto de amigo e o coelho aparece branco; fui
 * jogar o golfe e também; esse problema é recorrente"). TODO modelo 3D carrega por aqui, nunca por `new GLTFLoader()`.
 *
 * O porquê: no Chrome e no app (Chromium), o GLTFLoader abre as imagens pelo ImageBitmapLoader, que faz `fetch()` do
 * endereço da imagem. A imagem EMBUTIDA num .glb vira um endereço `blob:` (e a de um .gltf, às vezes, `data:`), e a política
 * de segurança do site não deixa BUSCAR nenhum dos dois (o connect-src só tem a API e o LiveKit; ver
 * e2e/politica-de-seguranca.mjs). A textura falhava calada e o modelo saía branco: o coelho em todo lugar, e qualquer modelo
 * com a pintura dentro do arquivo. No site de desenvolvimento não há política, e por isso nenhum teste via.
 *
 * O conserto é usar o TextureLoader, o mesmo que o three.js já usa no Firefox e no Safari: ele abre a imagem num `<img>`,
 * e o img-src permite `blob:` e `data:`. A política continua fechada como está. (Regra do CLAUDE.md: nada de fetch em
 * endereço data: ou blob: no site.)
 */
export function novoCarregador(manager?: THREE.LoadingManager): GLTFLoader {
  const carregador = new GLTFLoader(manager);
  carregador.register((parser) => {
    const p = parser as unknown as { textureLoader: THREE.Loader; options: { manager: THREE.LoadingManager; crossOrigin: string; requestHeader: Record<string, string> } };
    const t = new THREE.TextureLoader(p.options.manager);
    t.setCrossOrigin(p.options.crossOrigin);
    t.setRequestHeader(p.options.requestHeader);
    p.textureLoader = t;
    return { name: 'syden_imagens_por_img' };
  });
  return carregador;
}
