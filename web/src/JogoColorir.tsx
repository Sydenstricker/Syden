import { Check, ChevronLeft, ChevronRight, Download, Eraser, LocateFixed, Maximize, Palette, Play, RotateCcw, Share2, Undo2, UserPlus, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { baixar, compartilhar, imagemDaPintura } from './colorir/exportar';
import { areaDoToque, contarAreas, type Folha, grande, LADO, lerFolha, type Mudanca, mudancasDaPintura, type Tinta, tintasDaImagem } from './colorir/folha';
import { type CorDaPagina, gabaritoDe, mudancasGuiadas, progressoDasCores } from './colorir/gabaritos';
import { linkDoColorir, type Mesa, pedir, type Pessoa } from './colorir/juntos';
import { amostra, CORES_DE_COLORIR, corDoPixel, ehMagica, pintarArea, TINTAS_MAGICAS, tintaValida } from './colorir/tintas';
import { chave, useT } from './i18n';
import { useJanelaComFoco } from './janelaComFoco';
import { mandarLink } from './linkDeConvite';
import { useMusicaDaPartida } from './musicaDosJogos';
import { tocar } from './somDosJogos';

/**
 * O COLORIR DA TOCA (07/12/2026, pedido dele: "um minigame como Bobbie Goods, um jogo bem relaxante de pintura"). Só a IDEIA do
 * gênero (páginas fofas para pintar sem pressa): nada da arte, dos personagens ou do nome de ninguém. As páginas são NOSSAS,
 * feitas no PixelLab (e2e/pixel-art/colorir/paginas.mjs), limpas em preto (o traço) e branco (o que se pinta) por limpar.py, e
 * moram em web/public/colorir/. Escolhe-se a cor e toca-se numa área. Sem relógio, sem pontos e sem recorde: o que se pinta fica
 * NO APARELHO (localStorage). Página nova: o PNG em web/public/colorir/, a linha em PAGINAS e a do servidor (colorir-juntos.ts).
 *
 * Desde 25/12/2026 (pedidos dele): o ZOOM (roda, pinça, botões; arrastar move), o toque que acha a área pequena (folha.ts), as
 * tintas mágicas (tintas.ts), baixar e compartilhar (exportar.ts), e PINTAR JUNTO por um link (juntos.ts).
 *
 * O MODO GUIADO (01/01/2027, pedido dele): as cores já estão escolhidas (gabaritos.ts) e cada toque pinta a área na cor certa.
 * Segurar e arrastar pinta várias (com o mouse e a folha inteira, só arrastar); tocar numa cor acende onde ela falta; a mira leva à
 * próxima área, sem limite. Cada modo guarda a sua pintura. Rever a pintura (nos dois) toca as áreas na ordem em que foram pintadas.
 */
export const PAGINAS_DE_COLORIR: { id: string; nome: string }[] = [
  { id: 'cacau', nome: chave('Chocolate quente') },
  { id: 'horta', nome: chave('A toca na horta') },
  { id: 'cafe', nome: chave('Mesa do café') },
];
const ZOOM_MAXIMO = 8;
/** Quanto o toque pode errar o traço, em pixels da tela: o dedo é mais grosso que o mouse. */
const RAIO = { mouse: 8, dedo: 22 };
/** Só a área pequena acende com o mouse em cima: é a difícil de acertar, e acender o fundo inteiro piscaria a folha. */
const AREA_QUE_ACENDE = 500;
const guardadoAntigo = (id: string) => 'syden:colorir:' + id;
const guardado = (id: string) => 'syden:colorir-areas:' + id;
const guardadaMesa = (id: string) => 'syden:colorir-mesa:' + id;
const OUTRA_COR = 'syden:colorir-outra-cor';
const MODO = 'syden:colorir-modo';
/** Quanto se segura parado, no modo guiado, para arrastar passar a pintar em vez de mover. */
const SEGURAR_MS = 280;

const ler = (c: string) => { try { return localStorage.getItem(c); } catch { return null; } };
const gravar = (c: string, v: string | null) => { try { if (v === null) localStorage.removeItem(c); else localStorage.setItem(c, v); } catch { /* sem guardar: vale só nesta vez */ } };
const carregar = (src: string) => new Promise<HTMLImageElement>((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = erro; im.src = src; });
/** O que está pintado, na ordem em que se pintou: é ela que o "Rever" toca, e ela vai junto no que se guarda e na mesa. */
const pintadas = (e: { tintas: Tinta[]; ordem: Set<number> } | null): Mudanca[] => (e ? [...e.ordem].map((a) => [a, e.tintas[a]]) : []);

type Vista = { z: number; x: number; y: number };
const INTEIRA: Vista = { z: 1, x: 0, y: 0 };
/** O zoom `z` com o ponto (fx, fy) da janela, de 0 a 1, parado no lugar; a folha nunca sai da janela. */
export function comZoom(v: Vista, z: number, fx: number, fy: number, ate = { fx, fy }): Vista {
  const novo = Math.max(1, Math.min(ZOOM_MAXIMO, z));
  const preso = (p: number) => Math.max(0, Math.min(1 - 1 / novo, p));
  return { z: novo, x: preso(v.x + fx / v.z - ate.fx / novo), y: preso(v.y + fy / v.z - ate.fy / novo) };
}

/** Quem chega pelo link: descobre qual é a folha e só então abre o quadro. */
function PeloConvite({ socket, convite, eu }: { socket: Socket; convite: string; eu: number }) {
  const t = useT();
  const [r, setR] = useState<Awaited<ReturnType<typeof pedir>> | null>(null);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    setR(null);
    void pedir(socket, 'colorir:entrar', { id: convite }).then((x) => vivo && setR(x));
    return () => { vivo = false; };
  }, [socket, convite, vez]);
  if (!r) return <p className="colorir-recado">{t('Conectando…')}</p>;
  if (!('erro' in r)) return <Quadro socket={socket} eu={eu} convite={r} />;
  return (
    <div className="colorir-recado">
      <p>{r.erro === 'cheia' ? t('Esta folha já está cheia.') : r.erro === 'mesa' ? t('Este link não vale mais') : t('Não deu para conectar agora.')}</p>
      {r.erro !== 'mesa' && <button type="button" className="btn-secondary" onClick={() => setVez((v) => v + 1)}>{t('Tentar de novo')}</button>}
    </div>
  );
}

export function JogoColorir({ socket, eu, convite, aoVoltar }: { socket: Socket | null; eu: number; convite?: string; aoVoltar?: () => void }) {
  if (convite && socket) return <PeloConvite socket={socket} convite={convite} eu={eu} />;
  return <Quadro socket={socket} eu={eu} aoVoltar={aoVoltar} />;
}

function Quadro({ socket, eu, convite, aoVoltar }: { socket: Socket | null; eu: number; convite?: Mesa; aoVoltar?: () => void }) {
  const t = useT();
  const tela = useRef<HTMLCanvasElement>(null);
  const janela = useRef<HTMLDivElement>(null);
  const [pagina, setPagina] = useState(() => Math.max(0, PAGINAS_DE_COLORIR.findIndex((p) => p.id === convite?.pagina)));
  const { id: idDaPagina, nome } = PAGINAS_DE_COLORIR[pagina];
  // na folha de outra pessoa, nada se guarda por cima da minha pintura desta página
  const minha = !convite || convite.dono === eu;
  const [querGuiado, setQuerGuiado] = useState(() => ler(MODO) === 'guiado');
  // na folha de um amigo, o modo é o dela
  const guiado = convite ? convite.guiado === true : querGuiado;
  const folhaId = idDaPagina + (guiado ? ':guiado' : '');
  const [cores, setCores] = useState<CorDaPagina[]>([]);
  const [acesa, setAcesa] = useState<string | null>(null);
  const [alvo, setAlvo] = useState(-1);
  const [revendo, setRevendo] = useState(false);
  const filme = useRef<ImageData | null>(null);
  const [tinta, setTinta] = useState<string>(CORES_DE_COLORIR[5]);
  const [outraCor, setOutraCor] = useState(() => { const c = ler(OUTRA_COR); return c && /^#[0-9a-f]{6}$/.test(c) ? c : '#ff5fa2'; });
  const [borracha, setBorracha] = useState(false);
  const [conta, setConta] = useState({ total: 0, pintadas: 0 });
  const [podeDesfazer, setPodeDesfazer] = useState(false);
  const [temMagica, setTemMagica] = useState(false);
  const [vista, setVista] = useState(INTEIRA);
  const [mesa, setMesa] = useState<{ id: string; gente: Pessoa[] } | null>(null);
  const [ligado, setLigado] = useState(true);
  const [recado, setRecado] = useState<string | null>(null);
  const [abrindo, setAbrindo] = useState(false);
  const estado = useRef<{ folha: Folha; img: ImageData; tintas: Tinta[]; ordem: Set<number>; certas: Tinta[] | null; pilha: [number, Tinta, Tinta][][] } | null>(null);
  const mira = useRef(-1);
  const mesaRef = useRef(mesa);
  mesaRef.current = mesa;
  const comFoco = useJanelaComFoco();
  const menosMovimento = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const amostras = useMemo(() => new Map(TINTAS_MAGICAS.map((m) => [m.id, amostra(m.id)])), []);
  useMusicaDaPartida('colorir', true);
  const escolhida: Tinta = borracha ? null : tinta;

  /** Mostra a folha; a área pequena debaixo do mouse aparece meio pintada, para se ver onde a cor vai cair. */
  const mostrar = useCallback(() => {
    const e = estado.current, g = tela.current?.getContext('2d');
    if (!e || !g) return;
    g.putImageData(filme.current ?? e.img, 0, 0);
    if (filme.current) return;
    if (e.certas && (acesa !== null || alvo >= 0))
      e.certas.forEach((c, area) => {
        if (c === null || e.tintas[area] !== null || (c !== acesa && e.folha.dona[area] !== alvo && area !== alvo)) return;
        // listrado na própria cor e num tom mais escuro dela: não se confunde com o branco nem com o já pintado
        const [r, v, b] = corDoPixel(c, 0, 0, 0, 0);
        const tons = [`rgb(${r}, ${v}, ${b})`, `rgb(${r * 0.72}, ${v * 0.72}, ${b * 0.72})`];
        for (const k of e.folha.pixels[area]) { const x = k % LADO, y = (k / LADO) | 0; g.fillStyle = tons[(x + y) % 4 < 2 ? 0 : 1]; g.fillRect(x, y, 1, 1); }
      });
    const a = mira.current;
    if (a < 0) return;
    const { x0, y0 } = e.folha.caixas[a], cor = e.certas ? e.certas[a] : escolhida;
    for (const k of e.folha.pixels[a]) {
      const x = k % LADO, y = (k / LADO) | 0;
      const [r, v, b] = cor === null ? [255, 255, 255] : corDoPixel(cor, x, y, (x - x0 + y - y0) / 40, 0);
      g.fillStyle = `rgba(${r}, ${v}, ${b}, 0.6)`;
      g.fillRect(x, y, 1, 1);
    }
  }, [escolhida, acesa, alvo]);

  const atualizar = useCallback(() => {
    const e = estado.current;
    if (!e) return;
    setConta(contarAreas(e.folha, e.tintas));
    setPodeDesfazer(e.pilha.length > 0);
    setTemMagica(e.tintas.some(ehMagica));
    setCores(e.certas ? progressoDasCores(e.folha, e.tintas, e.certas) : []);
    if (minha) gravar(guardado(folhaId), JSON.stringify(pintadas(e)));
    mostrar();
  }, [mostrar, minha, folhaId]);
  const atualizarRef = useRef(atualizar);
  atualizarRef.current = atualizar;

  const aplicar = useCallback((mudancas: Mudanca[]) => {
    const e = estado.current;
    if (!e) return;
    for (const [a, veio] of mudancas) {
      if (a < 0 || a >= e.tintas.length || !tintaValida(veio)) continue;
      // no guiado só existe a cor certa, venha de onde vier
      const nova = veio !== null && e.certas ? e.certas[a] : veio;
      e.tintas[a] = nova;
      if (nova === null) e.ordem.delete(a); else e.ordem.add(a);
      pintarArea(e.folha, e.img.data, a, nova);
    }
    atualizarRef.current();
  }, []);
  /** A folha inteira como está no servidor. */
  const trocarTudo = useCallback((tintas: [number, string][]) => {
    const e = estado.current;
    if (!e) return;
    const novas = new Map(tintas);
    e.ordem.clear();
    aplicar([...e.tintas.flatMap((_, a): Mudanca[] => (novas.has(a) ? [] : [[a, null]])), ...tintas]);
  }, [aplicar]);

  /** O que se pinta ARRASTANDO vai aos amigos em pacotes: uma mensagem por área passaria do limite do servidor. */
  const porMandar = useRef<{ id: string; mudancas: Mudanca[]; relogio: number } | null>(null);
  const esvaziar = useCallback(() => {
    const p = porMandar.current;
    if (!p) return;
    clearTimeout(p.relogio);
    porMandar.current = null;
    socket?.emit('colorir:pintar', { id: p.id, mudancas: p.mudancas });
  }, [socket]);

  /** Senta na mesa. Se ela sumiu (o servidor reiniciou), quem a abriu a refaz com o mesmo id, e os outros esperam por isso. */
  const sentar = useCallback(async (id: string, vivo: () => boolean) => {
    if (!socket) return;
    for (let i = 0; i < 6; i++) {
      let r = await pedir(socket, 'colorir:entrar', { id });
      if (!vivo()) return;
      if ('erro' in r && r.erro === 'mesa' && minha) {
        r = await pedir(socket, 'colorir:abrir', { id, pagina: idDaPagina, guiado, tintas: pintadas(estado.current) });
        if (!vivo()) return;
      }
      if (!('erro' in r)) {
        // o id já era de uma mesa que não é minha: fico só com a minha folha
        if (minha && !convite && r.dono !== eu) { socket.emit('colorir:sair', { id: r.id }); break; }
        trocarTudo(r.tintas);
        setMesa({ id: r.id, gente: r.gente });
        setLigado(true);
        if (minha) gravar(guardadaMesa(folhaId), r.id);
        return;
      }
      if (r.erro === 'cheia' || r.erro === 'barreira') break;
      await new Promise((ok) => setTimeout(ok, 2000));
      if (!vivo()) return;
    }
    if (minha) gravar(guardadaMesa(folhaId), null);
    setMesa(null);
    setLigado(true);
    if (!minha) setRecado(t('Este link não vale mais'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, minha, folhaId, trocarTudo, eu]);

  useEffect(() => {
    let vivo = true;
    const g = tela.current?.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    estado.current = null;
    mira.current = -1;
    setVista(INTEIRA);
    setRecado(null);
    setAcesa(null);
    setAlvo(-1);
    setRevendo(false);
    (async () => {
      const base = await carregar(`${import.meta.env.BASE_URL}colorir/${idDaPagina}.png`);
      if (!vivo) return;
      g.drawImage(base, 0, 0);
      const img = g.getImageData(0, 0, LADO, LADO), traco = new Uint8Array(LADO * LADO);
      for (let k = 0; k < traco.length; k++) traco[k] = img.data[k * 4] < 128 ? 1 : 0;
      const folha = lerFolha(traco);
      const certas = guiado ? gabaritoDe(idDaPagina, folha) : null;
      let tintas: Tinta[] = folha.pixels.map(() => null);
      const ordem = new Set<number>();
      if (minha) {
        try {
          const novo = ler(guardado(folhaId)), antigo = guiado ? null : ler(guardadoAntigo(idDaPagina));
          if (novo) for (const [a, c] of JSON.parse(novo) as Mudanca[]) { if (a in tintas && c !== null && tintaValida(c)) { tintas[a] = certas ? certas[a] : c; ordem.add(a); } }
          else if (antigo) {
            const s = await carregar(antigo);
            if (!vivo) return;
            g.drawImage(s, 0, 0);
            tintas = tintasDaImagem(folha, g.getImageData(0, 0, LADO, LADO).data);
            tintas.forEach((c, a) => { if (c !== null) ordem.add(a); });
          }
        } catch { /* guardado estragado: a página limpa */ }
      }
      estado.current = { folha, img, tintas, ordem, certas, pilha: [] };
      tintas.forEach((c, a) => pintarArea(folha, img.data, a, c));
      atualizarRef.current();
      const idDaMesa = convite?.id ?? ler(guardadaMesa(folhaId));
      if (idDaMesa) void sentar(idDaMesa, () => vivo);
    })().catch(() => {});
    return () => {
      vivo = false;
      esvaziar();
      if (mesaRef.current) socket?.emit('colorir:sair', { id: mesaRef.current.id });
      setMesa(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folhaId, minha, sentar]);

  // o que chega dos amigos
  const idDaMesa = mesa?.id ?? null;
  useEffect(() => {
    if (!socket || !idDaMesa) return;
    let vivo = true;
    const meu = <T extends { id: string }>(f: (d: T) => void) => (d: T) => { if (d.id === idDaMesa) f(d); };
    const pintou = meu((d: { id: string; mudancas: Mudanca[] }) => aplicar(d.mudancas));
    const folha = meu((d: { id: string; tintas: [number, string][] }) => trocarTudo(d.tintas));
    const gente = meu((d: { id: string; gente: Pessoa[] }) => setMesa({ id: d.id, gente: d.gente }));
    const fim = meu(() => { if (minha) gravar(guardadaMesa(folhaId), null); setMesa(null); });
    const caiu = () => setLigado(false);
    const voltou = () => void sentar(idDaMesa, () => vivo);
    socket.on('colorir:pintou', pintou).on('colorir:folha', folha).on('colorir:gente', gente).on('colorir:fim', fim).on('disconnect', caiu).on('connect', voltou);
    return () => {
      vivo = false;
      socket.off('colorir:pintou', pintou).off('colorir:folha', folha).off('colorir:gente', gente).off('colorir:fim', fim).off('disconnect', caiu).off('connect', voltou);
    };
  }, [socket, idDaMesa, aplicar, trocarTudo, sentar, minha, folhaId]);

  // as tintas mágicas se mexem: dez vezes por segundo, só com uma delas na folha, com foco e sem "menos movimento"
  useEffect(() => {
    if (!temMagica || !comFoco || menosMovimento) return;
    const relogio = setInterval(() => {
      const e = estado.current;
      if (!e) return;
      const s = performance.now() / 1000;
      e.tintas.forEach((c, a) => { if (ehMagica(c)) pintarArea(e.folha, e.img.data, a, c, s); });
      mostrar();
    }, 100);
    return () => clearInterval(relogio);
  }, [temMagica, comFoco, menosMovimento, mostrar]);
  useEffect(() => mostrar(), [mostrar]);

  // REVER A PINTURA: as áreas aparecem na ordem em que foram pintadas, as lasquinhas junto com a grande. Só quando a pessoa pede.
  useEffect(() => {
    const e = estado.current;
    if (!revendo || !e) return;
    const copia = new ImageData(new Uint8ClampedArray(e.img.data), LADO, LADO);
    e.tintas.forEach((_, a) => pintarArea(e.folha, copia.data, a, null));
    filme.current = copia;
    const ordem = [...e.ordem];
    const passo = Math.max(40, Math.min(160, 7000 / Math.max(1, ordem.filter((a) => grande(e.folha, a)).length)));
    let i = 0, espera = 0;
    mostrar();
    const relogio = setInterval(() => {
      if (!document.hasFocus()) return;
      if (i >= ordem.length) { if (++espera * passo > 500) setRevendo(false); return; }
      do { pintarArea(e.folha, copia.data, ordem[i], e.tintas[ordem[i]]); i++; } while (i < ordem.length && !grande(e.folha, ordem[i]));
      mostrar();
    }, passo);
    return () => { clearInterval(relogio); filme.current = null; mostrar(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revendo]);

  /** Faz uma mudança minha: na tela na hora, na pilha do Desfazer e, pintando junto, para os outros. */
  const fazer = (mudancas: Mudanca[], como: 'novo' | 'desfazendo' | 'arrastando' = 'novo') => {
    const e = estado.current;
    if (!e || !mudancas.length || (mesa && !ligado)) return;
    if (como !== 'desfazendo') {
      const passos = mudancas.map(([a, depois]): [number, Tinta, Tinta] => [a, e.tintas[a], depois]);
      // uma arrastada é um Desfazer só
      if (como === 'arrastando' && gesto.current?.pintou) e.pilha.at(-1)?.push(...passos);
      else e.pilha.push(passos);
      if (e.pilha.length > 60) e.pilha.shift();
    }
    const faltava = e.certas ? contarAreas(e.folha, e.tintas) : null;
    aplicar(mudancas);
    if (faltava && faltava.pintadas < faltava.total && contarAreas(e.folha, e.tintas).pintadas === faltava.total) tocar('medalha');
    if (!mesa) return;
    if (como !== 'arrastando') { esvaziar(); socket?.emit('colorir:pintar', { id: mesa.id, mudancas }); }
    else if (porMandar.current) porMandar.current.mudancas.push(...mudancas);
    else porMandar.current = { id: mesa.id, mudancas: [...mudancas], relogio: window.setTimeout(esvaziar, 120) };
  };
  const desfazer = () => {
    const e = estado.current;
    if (!e?.pilha.length || (mesa && !ligado)) return;
    // só volta o que ainda está como eu deixei: o que um amigo pintou por cima é dele
    const volta = [...new Map(e.pilha.pop()!.map((p) => [p[0], p])).values()].filter(([a, , depois]) => e.tintas[a] === depois).map(([a, antes]): Mudanca => [a, antes]);
    if (volta.length) fazer(volta, 'desfazendo');
    else atualizar();
  };
  // começar de novo também vai para o Desfazer: nada se perde por um clique
  const limpar = () => fazer(pintadas(estado.current).map(([a]) => [a, null]));

  const areaEm = (clientX: number, clientY: number, raio: number) => {
    const e = estado.current, r = tela.current?.getBoundingClientRect();
    if (!e || !r) return -1;
    return areaDoToque(e.folha, ((clientX - r.left) / r.width) * LADO, ((clientY - r.top) / r.height) * LADO, (raio / r.width) * LADO);
  };

  // O GESTO: um toque parado pinta ao soltar; arrastar move a folha aproximada; dois dedos aproximam e movem, e não pintam.
  // No guiado, segurar um instante e arrastar pinta por onde passa (`varre`).
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ x: number; y: number; vista: Vista; andou: boolean; varre: { x: number; y: number } | null; pintou: boolean; pinca: { d: number; fx: number; fy: number } | null } | null>(null);
  const segurando = useRef(0);
  useEffect(() => () => clearTimeout(segurando.current), []);
  const naJanela = (x: number, y: number) => {
    const r = janela.current!.getBoundingClientRect();
    return { fx: (x - r.left) / r.width, fy: (y - r.top) / r.height };
  };
  const pinca = () => {
    const [a, b] = [...dedos.current.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), ...naJanela((a.x + b.x) / 2, (a.y + b.y) / 2) };
  };
  const acender = (a: number) => {
    const e = estado.current;
    const nova = e && a >= 0 && e.folha.pixels[a].length <= AREA_QUE_ACENDE && (e.certas ? e.tintas[a] === null : e.tintas[a] !== escolhida) ? a : -1;
    if (nova === mira.current) return;
    mira.current = nova;
    mostrar();
  };
  const varrerAte = (x: number, y: number) => {
    const g = gesto.current, e = estado.current;
    if (!g?.varre || !e?.certas) return;
    const de = g.varre, passos = Math.max(1, Math.ceil(Math.hypot(x - de.x, y - de.y) / 4));
    for (let i = 1; i <= passos; i++) {
      const a = areaEm(de.x + ((x - de.x) * i) / passos, de.y + ((y - de.y) * i) / passos, 0);
      const mudancas = a < 0 ? [] : mudancasGuiadas(e.folha, e.tintas, e.certas, a);
      if (!mudancas.length) continue;
      tocar('clique');
      fazer(mudancas, 'arrastando');
      g.pintou = true;
    }
    g.varre = { x, y };
  };
  const comecarAVarrer = () => {
    const g = gesto.current;
    if (!g || g.andou || g.varre || dedos.current.size !== 1) return;
    acender(-1);
    g.varre = { x: g.x, y: g.y };
    varrerAte(g.x, g.y);
  };
  const aoDescer = (ev: React.PointerEvent) => {
    if (ev.button !== 0) return;
    clearTimeout(segurando.current);
    if (revendo) return setRevendo(false);
    janela.current?.setPointerCapture(ev.pointerId);
    dedos.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (dedos.current.size === 1) {
      gesto.current = { x: ev.clientX, y: ev.clientY, vista, andou: false, varre: null, pintou: false, pinca: null };
      if (guiado) segurando.current = window.setTimeout(comecarAVarrer, SEGURAR_MS);
    }
    else if (dedos.current.size === 2 && gesto.current) gesto.current = { ...gesto.current, vista, andou: true, varre: null, pinca: pinca() };
  };
  const aoMover = (ev: React.PointerEvent) => {
    const g = gesto.current;
    if (!dedos.current.has(ev.pointerId) || !g) {
      if (ev.pointerType === 'mouse') acender(areaEm(ev.clientX, ev.clientY, RAIO.mouse));
      return;
    }
    dedos.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (g.pinca && dedos.current.size >= 2) {
      const p = pinca();
      setVista(comZoom(g.vista, (g.vista.z * p.d) / g.pinca.d, g.pinca.fx, g.pinca.fy, p));
      return;
    }
    if (g.pinca) return;
    if (g.varre) return varrerAte(ev.clientX, ev.clientY);
    if (!g.andou && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > (ev.pointerType === 'mouse' ? 5 : 10)) {
      clearTimeout(segurando.current);
      // com a folha inteira não há o que mover: no mouse, arrastar já pinta (no dedo, rola o painel)
      if (guiado && ev.pointerType === 'mouse' && vista.z <= 1) { comecarAVarrer(); return varrerAte(ev.clientX, ev.clientY); }
      g.andou = true;
      acender(-1);
    }
    if (g.andou) { const de = naJanela(g.x, g.y); setVista(comZoom(g.vista, g.vista.z, de.fx, de.fy, naJanela(ev.clientX, ev.clientY))); }
  };
  const aoSoltar = (ev: React.PointerEvent, valeu: boolean) => {
    clearTimeout(segurando.current);
    if (!dedos.current.delete(ev.pointerId)) return;
    const g = gesto.current, e = estado.current;
    if (dedos.current.size) return;
    gesto.current = null;
    if (!valeu || !g || g.andou || g.varre || !e) return;
    const a = areaEm(g.x, g.y, ev.pointerType === 'mouse' ? RAIO.mouse : RAIO.dedo);
    if (a < 0) return;
    const mudancas = e.certas ? mudancasGuiadas(e.folha, e.tintas, e.certas, a) : mudancasDaPintura(e.folha, e.tintas, a, escolhida);
    if (!mudancas.length) return;
    mira.current = -1;
    tocar('clique');
    fazer(mudancas);
  };
  useEffect(() => {
    const el = janela.current;
    if (!el) return;
    const roda = (ev: WheelEvent) => {
      // na folha inteira, rolar para baixo continua rolando o painel
      if (el.dataset.zoom === '1' && ev.deltaY > 0) return;
      ev.preventDefault();
      const { fx, fy } = naJanela(ev.clientX, ev.clientY);
      setVista((v) => comZoom(v, v.z * Math.exp(-Math.max(-120, Math.min(120, ev.deltaY)) * 0.0022), fx, fy));
    };
    // dois dedos são sempre da folha, e o dedo que pinta arrastando também: sem isto, o celular rola a página no meio
    const doisDedos = (ev: TouchEvent) => { if ((ev.touches.length > 1 || gesto.current?.varre) && ev.cancelable) ev.preventDefault(); };
    el.addEventListener('wheel', roda, { passive: false });
    el.addEventListener('touchstart', doisDedos, { passive: false });
    el.addEventListener('touchmove', doisDedos, { passive: false });
    return () => { el.removeEventListener('wheel', roda); el.removeEventListener('touchstart', doisDedos); el.removeEventListener('touchmove', doisDedos); };
  }, []);
  /** Leva à próxima área que falta (da cor acesa, se ainda falta dela), com a folha perto o bastante para tocar. */
  const acharAProxima = () => {
    const e = estado.current;
    if (!e?.certas) return;
    const daAcesa = cores.find((c) => c.cor === acesa)?.faltam ?? [];
    const faltam = daAcesa.length ? daAcesa : cores.flatMap((c) => c.faltam).sort((a, b) => a - b);
    if (!faltam.length) return;
    const a = faltam.find((x) => x > alvo) ?? faltam[0], { x0, y0, x1, y1 } = e.folha.caixas[a];
    setAlvo(a);
    const z = Math.max(1, Math.min(6, (LADO * 0.4) / Math.max(x1 - x0 + 1, y1 - y0 + 1)));
    setVista(comZoom(INTEIRA, z, (x0 + x1 + 1) / 2 / LADO, (y0 + y1 + 1) / 2 / LADO, { fx: 0.5, fy: 0.5 }));
  };
  const trocarDeModo = (g: boolean) => { setQuerGuiado(g); gravar(MODO, g ? 'guiado' : 'livre'); };
  const aproximar = (vezes: number) => setVista((v) => comZoom(v, v.z * vezes, 0.5, 0.5));

  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]')) return;
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); desfazer(); }
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  });

  const arquivo = `syden-${idDaPagina}.png`;
  const aoBaixar = async () => { if (estado.current) baixar(await imagemDaPintura(estado.current.img), arquivo); };
  const aoCompartilhar = async () => {
    if (!estado.current) return;
    setRecado(null);
    const r = await compartilhar(await imagemDaPintura(estado.current.img), arquivo, t(nome));
    if (r === 'copiado') setRecado(t('Imagem copiada! É só colar na conversa.'));
    else if (r === 'falhou') setRecado(t('Não deu para compartilhar daqui. Baixe a imagem e mande o arquivo.'));
  };
  const aoConvidar = async () => {
    if (!socket || !estado.current || abrindo) return;
    setRecado(null);
    let id = mesa?.id;
    if (!id) {
      setAbrindo(true);
      const r = await pedir(socket, 'colorir:abrir', { pagina: idDaPagina, guiado, tintas: pintadas(estado.current) });
      setAbrindo(false);
      if ('erro' in r) return setRecado(t('Não deu para conectar agora.'));
      id = r.id;
      gravar(guardadaMesa(folhaId), id);
      setMesa({ id, gente: r.gente });
      setLigado(true);
    }
    const link = linkDoColorir(id);
    const m = await mandarLink(link, t('Colorir da toca'));
    if (m === 'copiado') setRecado(t('Link copiado! Mande a um amigo: quem abrir pinta esta folha com você.'));
    else if (m === 'falhou') setRecado(link);
  };
  const pararDePintarJunto = () => {
    if (mesa) socket?.emit('colorir:sair', { id: mesa.id });
    gravar(guardadaMesa(folhaId), null);
    setMesa(null);
    setRecado(null);
  };

  const ir = (d: number) => setPagina((p) => (p + d + PAGINAS_DE_COLORIR.length) % PAGINAS_DE_COLORIR.length);
  const escolher = (c: string) => { setTinta(c); setBorracha(false); };
  const outros = mesa?.gente.filter((p) => p.id !== eu) ?? [];
  const pronta = conta.total > 0 && conta.pintadas === conta.total;
  const usandoOutra = !borracha && tinta === outraCor && !CORES_DE_COLORIR.includes(tinta);
  return (
    <div className="colorir">
      <div className="colorir-topo">
        {!convite && <button type="button" className="btn-secondary" onClick={() => ir(-1)} aria-label={t('Anterior')}><ChevronLeft size={18} aria-hidden="true" /></button>}
        <span className="colorir-nome">{t(nome)}</span>
        {!convite && <button type="button" className="btn-secondary" onClick={() => ir(1)} aria-label={t('Próxima')}><ChevronRight size={18} aria-hidden="true" /></button>}
        {!convite && (
          <div className="colorir-modos" role="group" aria-label={t('Modo')}>
            <button type="button" aria-pressed={!guiado} onClick={() => trocarDeModo(false)}>{t('Livre')}</button>
            <button type="button" aria-pressed={guiado} onClick={() => trocarDeModo(true)}>{t('Guiado')}</button>
          </div>
        )}
      </div>
      <div className="colorir-mesa">
        <div className="colorir-quadro">
          <div className="colorir-folha">
            <div
              ref={janela}
              className={`colorir-janela${vista.z > 1 ? ' de-perto' : ''}`}
              data-zoom={vista.z}
              onPointerDown={aoDescer}
              onPointerMove={aoMover}
              onPointerUp={(ev) => aoSoltar(ev, true)}
              onPointerCancel={(ev) => aoSoltar(ev, false)}
              onPointerLeave={() => acender(-1)}
              onContextMenu={(ev) => ev.preventDefault()}
            >
              <canvas ref={tela} width={LADO} height={LADO} aria-label={t(nome)} style={{ transform: `scale(${vista.z}) translate(${-vista.x * 100}%, ${-vista.y * 100}%)` }} />
            </div>
          </div>
          <div className="colorir-ferramentas">
            <button type="button" className="btn-secondary" onClick={() => aproximar(1 / 1.6)} disabled={vista.z <= 1} aria-label={t('Afastar')} title={t('Afastar')}><ZoomOut size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={() => aproximar(1.6)} disabled={vista.z >= ZOOM_MAXIMO} aria-label={t('Aproximar')} title={t('Aproximar')}><ZoomIn size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={() => setVista(INTEIRA)} disabled={vista.z <= 1} aria-label={t('Imagem inteira')} title={t('Imagem inteira')}><Maximize size={18} aria-hidden="true" /></button>
            <span className="colorir-separa" aria-hidden="true" />
            {guiado
              ? <button type="button" className="btn-secondary" onClick={acharAProxima} disabled={pronta} aria-label={t('Achar a próxima área')} title={t('Achar a próxima área')}><LocateFixed size={18} aria-hidden="true" /></button>
              : <button type="button" className={borracha ? 'btn-primary' : 'btn-secondary'} aria-pressed={borracha} onClick={() => setBorracha((b) => !b)} aria-label={t('Borracha')} title={t('Borracha')}><Eraser size={18} aria-hidden="true" /></button>}
            <button type="button" className="btn-secondary" onClick={desfazer} disabled={!podeDesfazer} aria-label={t('Desfazer')} title={t('Desfazer')}><Undo2 size={18} aria-hidden="true" /></button>
            {/* na folha de um amigo, quem começa de novo é ele */}
            {minha && <button type="button" className="btn-secondary" onClick={limpar} aria-label={t('De novo')} title={t('De novo')}><RotateCcw size={18} aria-hidden="true" /></button>}
            <button type="button" className={revendo ? 'btn-primary' : 'btn-secondary'} aria-pressed={revendo} disabled={conta.pintadas < 2} onClick={() => { setVista(INTEIRA); setRevendo((r) => !r); }} aria-label={t('Rever a pintura')} title={t('Rever a pintura')}><Play size={18} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="colorir-estojo">
          {guiado && (
            <div className="colorir-cores guiadas" role="group" aria-label={t('Cor')}>
              {cores.map((c, i) => (
                <button key={c.cor} type="button" data-cor={c.cor} style={{ background: c.cor }} disabled={!c.faltam.length} aria-label={t('Cor {n}: faltam {faltam}', { n: i + 1, faltam: c.faltam.length })} aria-pressed={acesa === c.cor && c.faltam.length > 0} onClick={() => { setAlvo(-1); setAcesa((a) => (a === c.cor ? null : c.cor)); }}>
                  <span aria-hidden="true">{c.faltam.length || <Check size={13} />}</span>
                </button>
              ))}
            </div>
          )}
          {guiado && conta.total > 0 && conta.pintadas === 0 && <p className="colorir-aviso">{t('Toque numa área e ela ganha a cor certa. Segure e arraste para pintar várias.')}</p>}
          {!guiado && <>
          <div className="colorir-cores" role="group" aria-label={t('Cor')}>
            {CORES_DE_COLORIR.map((c, i) => (
              <button key={c} type="button" style={{ background: c }} aria-label={`${t('Cor')} ${i + 1}`} aria-pressed={!borracha && tinta === c} onClick={() => escolher(c)} />
            ))}
          </div>
          <div className="colorir-cores magicas" role="group" aria-label={t('Cores mágicas')}>
            {TINTAS_MAGICAS.map((m) => (
              <button key={m.id} type="button" data-tinta={m.id} style={{ backgroundImage: `url(${amostras.get(m.id)})` }} aria-label={t(m.nome)} title={t(m.nome)} aria-pressed={!borracha && tinta === m.id} onClick={() => escolher(m.id)} />
            ))}
          </div>
          <label className={`colorir-outra${usandoOutra ? ' ativa' : ''}`}>
            <Palette size={16} aria-hidden="true" />
            <span>{t('Outra cor')}</span>
            <input type="color" value={outraCor} onClick={() => escolher(outraCor)} onChange={(ev) => { const c = ev.target.value.toLowerCase(); setOutraCor(c); gravar(OUTRA_COR, c); escolher(c); }} />
          </label>
          </>}
          <div className="colorir-progresso" aria-live="polite">
            <span>{t('{n} de {total} áreas pintadas', { n: conta.pintadas, total: conta.total })}</span>
            <div className="colorir-barra"><b style={{ width: `${conta.total ? (conta.pintadas / conta.total) * 100 : 0}%` }} /></div>
          </div>
          <div className="colorir-saidas">
            <button type="button" className="btn-secondary" onClick={() => void aoBaixar()}><Download size={16} aria-hidden="true" /> {t('Baixar imagem')}</button>
            <button type="button" className="btn-secondary" onClick={() => void aoCompartilhar()}><Share2 size={16} aria-hidden="true" /> {t('Compartilhar')}</button>
            {socket && <button type="button" className="btn-secondary" disabled={abrindo} onClick={() => void aoConvidar()}><UserPlus size={16} aria-hidden="true" /> {t('Pintar junto')}</button>}
          </div>
          {recado && <p className="colorir-aviso" role="status">{recado}</p>}
          {mesa && (
            <div className="colorir-gente" role="status">
              <Users size={16} aria-hidden="true" />
              <span>{!ligado ? t('Conectando…') : outros.length ? t('Pintando com você: {nomes}', { nomes: outros.map((p) => p.nome).join(', ') }) : t('Esperando alguém abrir o link…')}</span>
              {!convite && <button type="button" className="btn-secondary" onClick={pararDePintarJunto}>{t('Parar')}</button>}
            </div>
          )}
          {aoVoltar && <button type="button" className="btn-secondary" onClick={aoVoltar}>{t('Mini-games')}</button>}
        </div>
      </div>
    </div>
  );
}
