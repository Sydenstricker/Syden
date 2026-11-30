import { desktopBridge } from './desktop';
import { aoReagirNaChamada, DURACAO_DA_REACAO_MS, imagemDaReacao, type Reacao } from './reacoes';

// Põe um vídeo da chamada numa janela separada, para quem tem dois monitores.
//
// A IDEIA VEIO NO LUGAR DE UM LAYOUT ARRASTÁVEL, e é melhor por uma razão simples: quem tem duas telas
// não quer reorganizar painéis, quer ver duas coisas ao mesmo tempo. Uma janela de verdade resolve isso
// sem pedir que ninguém projete a própria interface — e ninguém pode se perder, porque fechar a janela
// devolve tudo ao normal.
//
// USA A Document Picture-in-Picture API, e não o PiP comum de vídeo. O PiP comum só sabe mostrar um
// <video> nu: sem nome de quem transmite, sem botão nenhum, e com os controles do navegador por cima. O
// Document PiP abre uma JANELA COM UM DOCUMENTO DENTRO, onde cabe o que a gente quiser desenhar.
//
// Existe no Chrome, no Edge e no app de desktop (Electron 44). Não existe no Firefox nem no Safari — daí
// `janelaDestacadaDisponivel()`: o botão só aparece onde funciona, em vez de aparecer e falhar.

interface JanelaPiP extends Window {
  document: Document;
}

interface DocumentPiP {
  requestWindow(opcoes?: { width?: number; height?: number }): Promise<JanelaPiP>;
  window: JanelaPiP | null;
}

const api = (): DocumentPiP | undefined =>
  (window as unknown as { documentPictureInPicture?: DocumentPiP }).documentPictureInPicture;

/**
 * NO APP, O PiP COMUM DE VÍDEO (12/11/2026, relato: "o botão do meio não funciona para assistir em outra janela"). O
 * Electron tem a Document PiP na página, mas não do lado de fora: negada (a regra de janelas novas do app), ela falha com
 * "no window"; liberada, a janela abre e fecha no mesmo instante (medido no Electron 44). O PiP comum funciona. Por isso,
 * no app, a janela à parte é a de vídeo: sem o nome em cima, mas com a imagem ao vivo, sempre por cima, e o LiveKit a
 * reconhece (baixa a camada do tamanho dela e não a pausa com a janela principal minimizada).
 */
const pipDeVideo = () => desktopBridge !== undefined && document.pictureInPictureEnabled === true;

export const janelaDestacadaDisponivel = () => pipDeVideo() || typeof api()?.requestWindow === 'function';

/**
 * Leva o CSS do Syden para dentro da janela nova.
 *
 * A janela nasce com um documento VAZIO — sem folha de estilo nenhuma. Sem isto, o vídeo apareceria
 * cru, encostado no canto, com a letra padrão do navegador.
 *
 * As folhas de outro domínio (a fonte do Google) estouram ao ler `cssRules`, por regra do navegador, e
 * por isso entram como <link> em vez de texto copiado.
 */
function levarOsEstilos(destino: Document) {
  for (const folha of Array.from(document.styleSheets)) {
    try {
      const texto = Array.from(folha.cssRules)
        .map((regra) => regra.cssText)
        .join('\n');
      const estilo = destino.createElement('style');
      estilo.textContent = texto;
      destino.head.append(estilo);
    } catch {
      if (!folha.href) continue;
      const link = destino.createElement('link');
      link.rel = 'stylesheet';
      link.href = folha.href;
      destino.head.append(link);
    }
  }
  // O tema é um atributo no <html>, e não uma folha de estilo: sem copiá-lo, a janela nova abriria no
  // tema escuro mesmo para quem usa o claro.
  const tema = document.documentElement.getAttribute('data-theme');
  if (tema) destino.documentElement.setAttribute('data-theme', tema);
  // A paleta e a cor escolhida, pelo mesmo motivo: sem elas a janela abriria na D4 e no âmbar.
  const paleta = document.documentElement.getAttribute('data-paleta');
  if (paleta) destino.documentElement.setAttribute('data-paleta', paleta);
  const proprio = document.documentElement.style;
  for (const nome of ['--accent', '--accent-hover', '--accent-texto']) {
    const valor = proprio.getPropertyValue(nome);
    if (valor) destino.documentElement.style.setProperty(nome, valor);
  }
}

export interface JanelaAberta {
  fechar(): void;
}

/**
 * Abre a janela com o vídeo de alguém dentro.
 *
 * O VÍDEO É COPIADO, E NÃO MOVIDO, e essa é a decisão que faz isto ser seguro. Mover o elemento de
 * verdade para outro documento funciona — a Document PiP existe para isso — mas o elemento é gerenciado
 * pelo React, e React que vai remover um nó de um pai que não é mais o dele estoura com
 * "node to be removed is not a child". Aconteceria quando alguém saísse da chamada com a janela aberta.
 *
 * Copiar custa uma decodificação de vídeo a mais e não custa nenhuma reconexão: o MediaStream pode
 * alimentar dois <video> ao mesmo tempo, e os dois mostram a mesma imagem ao vivo.
 */
export async function destacarVideo(
  origem: HTMLVideoElement,
  titulo: string,
  aoFechar?: () => void,
  faixa?: Faixa,
): Promise<JanelaAberta | null> {
  let aberta = false;
  const janela = await abrirDestacado(origem, titulo, () => {
    if (aberta) {
      aberta = false;
      destacadas--;
      for (const f of ouvintesDasDestacadas) f();
    }
    aoFechar?.();
  }, faixa);
  if (janela) {
    aberta = true;
    destacadas++;
    for (const f of ouvintesDasDestacadas) f();
  }
  return janela;
}

/**
 * Quantas janelas destacadas estão abertas agora. Com uma aberta, o vídeo continua sendo baixado mesmo com a janela
 * principal fora da vista (ver o "à vista" em useVoice.ts): a janelinha é justamente o que fica à vista sobre o jogo.
 */
let destacadas = 0;
const ouvintesDasDestacadas = new Set<() => void>();
export const haJanelaDestacada = () => destacadas > 0;
export function aoMudarDestacadas(f: () => void): () => void {
  ouvintesDasDestacadas.add(f);
  return () => ouvintesDasDestacadas.delete(f);
}

async function abrirDestacado(
  origem: HTMLVideoElement,
  titulo: string,
  aoFechar?: () => void,
  /** A faixa do LiveKit, quando houver: a janela nova é ligada a ela por `attach` (ver abaixo). */
  faixa?: { attach(elemento: HTMLVideoElement): HTMLMediaElement; detach(elemento: HTMLVideoElement): HTMLMediaElement },
): Promise<JanelaAberta | null> {
  if (pipDeVideo()) return destacarNoPipDeVideo(origem, aoFechar, faixa);
  const pip = api();
  if (!pip?.requestWindow) return null;

  // Abre com a proporção do vídeo, para não nascer com tarjas pretas dos dois lados.
  const largura = origem.videoWidth || 960;
  const altura = origem.videoHeight || 540;
  const escala = Math.min(1, 720 / Math.max(largura, 1));

  const janela = await pip.requestWindow({
    width: Math.round(largura * escala),
    height: Math.round(altura * escala),
  });

  levarOsEstilos(janela.document);
  janela.document.title = titulo;
  janela.document.body.classList.add('janela-destacada');

  const video = janela.document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  // Mudo de propósito: o som continua saindo pela janela principal, onde o volume de cada pessoa já é
  // ajustável. Dois elementos tocando o mesmo áudio dariam eco.
  video.muted = true;
  // LIGADA PELO LIVEKIT, E NÃO SÓ PELO srcObject (04/11/2026). O LiveKit só baixa a camada do tamanho em que o
  // vídeo aparece, e pausa o vídeo que não está à vista (adaptiveStream, em useVoice.ts). Com a cópia por
  // fora, ele só enxergava o quadro da janela principal: a transmissão destacada vinha na camada pequena
  // quando o quadro de origem estava na faixa de baixo, e CONGELAVA quando a janela principal era minimizada,
  // que é o uso de quem destaca. Ligado por `attach`, o elemento da janela nova entra na conta dele (o LiveKit
  // reconhece o Document Picture-in-Picture). Sem faixa (a própria câmera), a cópia de sempre.
  if (faixa) faixa.attach(video);
  else video.srcObject = origem.srcObject;

  const rotulo = janela.document.createElement('span');
  rotulo.className = 'janela-destacada-nome';
  rotulo.textContent = titulo;

  janela.document.body.append(video, rotulo);
  const pararReacoes = reacoesNoDocumento(janela.document);
  void video.play().catch(() => {
    // Alguns navegadores recusam tocar sem gesto; o autoplay de vídeo mudo costuma passar, e se não
    // passar a pessoa clica no vídeo. Travar a abertura por causa disso seria pior.
  });

  janela.addEventListener('pagehide', () => {
    pararReacoes();
    if (faixa) faixa.detach(video);
    video.srcObject = null;
    aoFechar?.();
  });

  return {
    fechar() {
      janela.close();
    },
  };
}

type Faixa = { attach(elemento: HTMLVideoElement): HTMLMediaElement; detach(elemento: HTMLVideoElement): HTMLMediaElement };

/**
 * O PiP comum, com um <video> NOSSO (pela mesma razão da cópia acima: o do quadro é do React e do LiveKit, e trocar o
 * quadro de lugar o desmontaria, fechando a janela). Ele mora fora da vista na página, ligado à faixa por `attach`.
 */
async function destacarNoPipDeVideo(origem: HTMLVideoElement, aoFechar?: () => void, faixa?: Faixa): Promise<JanelaAberta | null> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText = 'position:fixed;left:-10000px;top:0;width:320px;height:180px;opacity:0;pointer-events:none';
  document.body.append(video);
  if (faixa) faixa.attach(video);
  else video.srcObject = origem.srcObject;

  let fechada = false;
  // As reações por cima (ver compositorDeReacoes): só trocam a imagem da janelinha enquanto há uma no ar.
  const reacoes = compositorDeReacoes(video);
  const limpar = () => {
    if (fechada) return;
    fechada = true;
    reacoes.parar();
    if (faixa) faixa.detach(video);
    video.srcObject = null;
    video.remove();
    aoFechar?.();
  };
  try {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA) {
      await new Promise<void>((ok, falha) => {
        video.addEventListener('loadedmetadata', () => ok(), { once: true });
        setTimeout(() => falha(new Error('sem imagem')), 4000);
      });
    }
    await video.play();
    await video.requestPictureInPicture();
  } catch {
    limpar();
    return null;
  }
  video.addEventListener('leavepictureinpicture', limpar, { once: true });
  return {
    fechar() {
      if (document.pictureInPictureElement === video) void document.exitPictureInPicture().catch(() => {});
      limpar();
    },
  };
}

/** Menos movimento no sistema: o balão aparece e some, sem pular nem subir. */
const menosMovimento = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/**
 * AS REAÇÕES NA JANELA DESTACADA (30/11/2026, relato de quem usa: "os emojis que aparecem por cima da câmera não aparecem na
 * janela flutuante"). Quem destaca uma transmissão para ver por cima do jogo deixava de ver a turma reagindo. Chegam as
 * reações de TODA a chamada (não só de quem está na janela), como balões subindo no pé da imagem.
 *
 * Na Document PiP (Chrome e Edge) é HTML por cima do vídeo, com a mesma animação do quadro.
 */
function reacoesNoDocumento(doc: Document): () => void {
  const camada = doc.createElement('div');
  camada.className = 'janela-destacada-reacoes';
  camada.setAttribute('aria-hidden', 'true');
  doc.body.append(camada);
  return aoReagirNaChamada((reacao) => {
    const img = doc.createElement('img');
    // a janela nasce em about:blank: o endereço vai inteiro
    img.src = new URL(imagemDaReacao(reacao), location.href).href;
    img.alt = '';
    img.className = 'janela-reacao';
    img.style.left = `${6 + Math.random() * 70}%`;
    camada.append(img);
    setTimeout(() => img.remove(), DURACAO_DA_REACAO_MS);
  });
}

/**
 * No PiP de VÍDEO (o do app), nada se desenha por cima: a janela só mostra um <video>. Então, ENQUANTO HÁ UMA REAÇÃO NO AR,
 * a janelinha passa a mostrar um canvas com a imagem da transmissão e os balões por cima, e volta à faixa de sempre quando
 * o último some. Medido no Chrome: trocar o srcObject do vídeo em PiP não fecha a janela, nos dois sentidos.
 *
 * O elemento continua o mesmo, ligado à faixa pelo LiveKit e em PiP: ele segue baixando a camada certa e não pausa. A
 * imagem do canvas vem de um <video> à parte com a MESMA faixa (o LiveKit não o conhece, e não precisa). Fora das reações,
 * nada roda: o custo é só o dos 3,5 s de cada balão.
 */
export function compositorDeReacoes(video: HTMLVideoElement): { parar(): void } {
  const imagens = new Map<Reacao, HTMLImageElement>();
  const imagem = (r: Reacao) => {
    let img = imagens.get(r);
    if (!img) {
      img = new Image();
      img.src = imagemDaReacao(r);
      imagens.set(r, img);
    }
    return img;
  };
  const vivas: { img: HTMLImageElement; nasceu: number; x: number }[] = [];
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let saida: MediaStream | null = null;
  let original: MediaStream | null = null;
  let fonte: HTMLVideoElement | null = null;
  let laco = 0;

  function desligar() {
    window.clearInterval(laco);
    laco = 0;
    // se o LiveKit religou a faixa no meio (ela recomeçou), o vídeo já não é o nosso: fica como ele deixou
    if (saida && video.srcObject === saida) {
      video.srcObject = original;
      void video.play().catch(() => {});
    }
    saida?.getTracks().forEach((faixa) => faixa.stop());
    saida = null;
    if (fonte) fonte.srcObject = null;
    fonte = null;
    original = null;
    canvas = null;
    ctx = null;
  }

  function desenhar() {
    if (!canvas || !ctx) return;
    const agora = performance.now();
    for (let i = vivas.length - 1; i >= 0; i--) if (agora - vivas[i].nasceu >= DURACAO_DA_REACAO_MS) vivas.splice(i, 1);
    if (vivas.length === 0) return desligar();
    // a imagem de baixo: a da faixa à parte, assim que tiver quadro; até lá, a do próprio vídeo (ainda a original)
    const base = fonte && fonte.readyState >= 2 ? fonte : video.srcObject === original && video.readyState >= 2 ? video : null;
    if (!base) return; // sem quadro novo, o canvas fica com o último
    const { width: w, height: h } = canvas;
    ctx.drawImage(base, 0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    const lado = Math.round(h * 0.16);
    const parado = menosMovimento();
    for (const v of vivas) {
      if (!v.img.complete || v.img.naturalWidth === 0) continue;
      const t = (agora - v.nasceu) / DURACAO_DA_REACAO_MS;
      // a mesma curva do balão no quadro (reacao-pop, styles.css): entra pulando, fica, sobe um pouco e some
      const escala = parado ? 1 : t < 0.1 ? 0.3 + (t / 0.1) * 0.85 : t < 0.18 ? 1.15 - ((t - 0.1) / 0.08) * 0.15 : 1;
      const sobe = parado ? 0 : t * h * 0.08;
      const alfa = t < 0.08 ? t / 0.08 : t > 0.85 ? (1 - t) / 0.15 : 1;
      const tam = lado * escala;
      ctx.globalAlpha = Math.max(0, Math.min(1, alfa));
      ctx.drawImage(v.img, v.x * w - tam / 2, h * 0.86 - sobe - tam, tam, tam);
      ctx.globalAlpha = 1;
    }
  }

  function ligar(): boolean {
    if (saida) return true;
    const stream = video.srcObject;
    if (!(stream instanceof MediaStream) || video.videoWidth === 0) return false;
    const escala = Math.min(1, 1280 / video.videoWidth);
    const tela = document.createElement('canvas');
    tela.width = Math.round(video.videoWidth * escala);
    tela.height = Math.round(video.videoHeight * escala);
    const contexto = tela.getContext('2d');
    if (!contexto || typeof tela.captureStream !== 'function') return false;
    canvas = tela;
    ctx = contexto;
    original = stream;
    fonte = document.createElement('video');
    fonte.muted = true;
    fonte.playsInline = true;
    fonte.srcObject = new MediaStream(stream.getVideoTracks());
    void fonte.play().catch(() => {});
    saida = tela.captureStream(30);
    desenhar(); // o primeiro quadro antes da troca, para a janelinha não piscar preta
    // por intervalo, e não por quadro de animação: a janela principal pode estar escondida atrás do jogo
    laco = window.setInterval(desenhar, 33);
    video.srcObject = saida;
    void video.play().catch(() => {});
    return true;
  }

  const pararDeOuvir = aoReagirNaChamada((reacao) => {
    vivas.push({ img: imagem(reacao), nasceu: performance.now(), x: 0.1 + Math.random() * 0.7 });
    if (!ligar()) vivas.length = 0;
  });
  return {
    parar() {
      pararDeOuvir();
      vivas.length = 0;
      desligar();
    },
  };
}
