import { ChevronLeft, ChevronRight, Download, Eraser, Maximize, Palette, RotateCcw, Share2, Undo2, UserPlus, Users, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { baixar, compartilhar, imagemDaPintura } from './colorir/exportar';
import { areaDoToque, contarAreas, type Folha, LADO, lerFolha, type Mudanca, mudancasDaPintura, type Tinta, tintasDaImagem } from './colorir/folha';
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

const ler = (c: string) => { try { return localStorage.getItem(c); } catch { return null; } };
const gravar = (c: string, v: string | null) => { try { if (v === null) localStorage.removeItem(c); else localStorage.setItem(c, v); } catch { /* sem guardar: vale só nesta vez */ } };
const carregar = (src: string) => new Promise<HTMLImageElement>((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = erro; im.src = src; });
const pintadas = (tintas: Tinta[]): Mudanca[] => tintas.flatMap((t, a): Mudanca[] => (t === null ? [] : [[a, t]]));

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
  const estado = useRef<{ folha: Folha; img: ImageData; tintas: Tinta[]; pilha: [number, Tinta, Tinta][][] } | null>(null);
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
    g.putImageData(e.img, 0, 0);
    const a = mira.current;
    if (a < 0) return;
    const { x0, y0 } = e.folha.caixas[a];
    for (const k of e.folha.pixels[a]) {
      const x = k % LADO, y = (k / LADO) | 0;
      const [r, v, b] = escolhida === null ? [255, 255, 255] : corDoPixel(escolhida, x, y, (x - x0 + y - y0) / 40, 0);
      g.fillStyle = `rgba(${r}, ${v}, ${b}, 0.6)`;
      g.fillRect(x, y, 1, 1);
    }
  }, [escolhida]);

  const atualizar = useCallback(() => {
    const e = estado.current;
    if (!e) return;
    setConta(contarAreas(e.folha, e.tintas));
    setPodeDesfazer(e.pilha.length > 0);
    setTemMagica(e.tintas.some(ehMagica));
    if (minha) gravar(guardado(idDaPagina), JSON.stringify(pintadas(e.tintas)));
    mostrar();
  }, [mostrar, minha, idDaPagina]);
  const atualizarRef = useRef(atualizar);
  atualizarRef.current = atualizar;

  const aplicar = useCallback((mudancas: Mudanca[]) => {
    const e = estado.current;
    if (!e) return;
    for (const [a, nova] of mudancas) {
      if (a < 0 || a >= e.tintas.length || !tintaValida(nova)) continue;
      e.tintas[a] = nova;
      pintarArea(e.folha, e.img.data, a, nova);
    }
    atualizarRef.current();
  }, []);
  /** A folha inteira como está no servidor. */
  const trocarTudo = useCallback((tintas: [number, string][]) => {
    const e = estado.current;
    if (!e) return;
    const novas = new Map(tintas);
    aplicar(e.tintas.map((_, a): Mudanca => [a, novas.get(a) ?? null]));
  }, [aplicar]);

  /** Senta na mesa. Se ela sumiu (o servidor reiniciou), quem a abriu a refaz com o mesmo id, e os outros esperam por isso. */
  const sentar = useCallback(async (id: string, vivo: () => boolean) => {
    if (!socket) return;
    for (let i = 0; i < 6; i++) {
      let r = await pedir(socket, 'colorir:entrar', { id });
      if (!vivo()) return;
      if ('erro' in r && r.erro === 'mesa' && minha) {
        r = await pedir(socket, 'colorir:abrir', { id, pagina: idDaPagina, tintas: pintadas(estado.current?.tintas ?? []) });
        if (!vivo()) return;
      }
      if (!('erro' in r)) {
        // o id já era de uma mesa que não é minha: fico só com a minha folha
        if (minha && !convite && r.dono !== eu) { socket.emit('colorir:sair', { id: r.id }); break; }
        trocarTudo(r.tintas);
        setMesa({ id: r.id, gente: r.gente });
        setLigado(true);
        if (minha) gravar(guardadaMesa(idDaPagina), r.id);
        return;
      }
      if (r.erro === 'cheia' || r.erro === 'barreira') break;
      await new Promise((ok) => setTimeout(ok, 2000));
      if (!vivo()) return;
    }
    if (minha) gravar(guardadaMesa(idDaPagina), null);
    setMesa(null);
    setLigado(true);
    if (!minha) setRecado(t('Este link não vale mais'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socket, minha, idDaPagina, trocarTudo, eu]);

  useEffect(() => {
    let vivo = true;
    const g = tela.current?.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    estado.current = null;
    mira.current = -1;
    setVista(INTEIRA);
    setRecado(null);
    (async () => {
      const base = await carregar(`${import.meta.env.BASE_URL}colorir/${idDaPagina}.png`);
      if (!vivo) return;
      g.drawImage(base, 0, 0);
      const img = g.getImageData(0, 0, LADO, LADO), traco = new Uint8Array(LADO * LADO);
      for (let k = 0; k < traco.length; k++) traco[k] = img.data[k * 4] < 128 ? 1 : 0;
      const folha = lerFolha(traco);
      let tintas: Tinta[] = folha.pixels.map(() => null);
      if (minha) {
        try {
          const novo = ler(guardado(idDaPagina)), antigo = ler(guardadoAntigo(idDaPagina));
          if (novo) for (const [a, c] of JSON.parse(novo) as Mudanca[]) { if (a in tintas && tintaValida(c)) tintas[a] = c; }
          else if (antigo) {
            const s = await carregar(antigo);
            if (!vivo) return;
            g.drawImage(s, 0, 0);
            tintas = tintasDaImagem(folha, g.getImageData(0, 0, LADO, LADO).data);
          }
        } catch { /* guardado estragado: a página limpa */ }
      }
      estado.current = { folha, img, tintas, pilha: [] };
      tintas.forEach((c, a) => pintarArea(folha, img.data, a, c));
      atualizarRef.current();
      const idDaMesa = convite?.id ?? ler(guardadaMesa(idDaPagina));
      if (idDaMesa) void sentar(idDaMesa, () => vivo);
    })().catch(() => {});
    return () => {
      vivo = false;
      if (mesaRef.current) socket?.emit('colorir:sair', { id: mesaRef.current.id });
      setMesa(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idDaPagina, minha, sentar]);

  // o que chega dos amigos
  const idDaMesa = mesa?.id ?? null;
  useEffect(() => {
    if (!socket || !idDaMesa) return;
    let vivo = true;
    const meu = <T extends { id: string }>(f: (d: T) => void) => (d: T) => { if (d.id === idDaMesa) f(d); };
    const pintou = meu((d: { id: string; mudancas: Mudanca[] }) => aplicar(d.mudancas));
    const folha = meu((d: { id: string; tintas: [number, string][] }) => trocarTudo(d.tintas));
    const gente = meu((d: { id: string; gente: Pessoa[] }) => setMesa({ id: d.id, gente: d.gente }));
    const fim = meu(() => { if (minha) gravar(guardadaMesa(idDaPagina), null); setMesa(null); });
    const caiu = () => setLigado(false);
    const voltou = () => void sentar(idDaMesa, () => vivo);
    socket.on('colorir:pintou', pintou).on('colorir:folha', folha).on('colorir:gente', gente).on('colorir:fim', fim).on('disconnect', caiu).on('connect', voltou);
    return () => {
      vivo = false;
      socket.off('colorir:pintou', pintou).off('colorir:folha', folha).off('colorir:gente', gente).off('colorir:fim', fim).off('disconnect', caiu).off('connect', voltou);
    };
  }, [socket, idDaMesa, aplicar, trocarTudo, sentar, minha, idDaPagina]);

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

  /** Faz uma mudança minha: na tela na hora, na pilha do Desfazer e, pintando junto, para os outros. */
  const fazer = (mudancas: Mudanca[], desfazendo = false) => {
    const e = estado.current;
    if (!e || !mudancas.length || (mesa && !ligado)) return;
    if (!desfazendo) {
      e.pilha.push(mudancas.map(([a, depois]) => [a, e.tintas[a], depois]));
      if (e.pilha.length > 60) e.pilha.shift();
    }
    aplicar(mudancas);
    if (mesa) socket?.emit('colorir:pintar', { id: mesa.id, mudancas });
  };
  const desfazer = () => {
    const e = estado.current;
    if (!e?.pilha.length || (mesa && !ligado)) return;
    // só volta o que ainda está como eu deixei: o que um amigo pintou por cima é dele
    const volta = e.pilha.pop()!.filter(([a, , depois]) => e.tintas[a] === depois).map(([a, antes]): Mudanca => [a, antes]);
    if (volta.length) fazer(volta, true);
    else atualizar();
  };
  // começar de novo também vai para o Desfazer: nada se perde por um clique
  const limpar = () => fazer(pintadas(estado.current?.tintas ?? []).map(([a]) => [a, null]));

  const areaEm = (clientX: number, clientY: number, raio: number) => {
    const e = estado.current, r = tela.current?.getBoundingClientRect();
    if (!e || !r) return -1;
    return areaDoToque(e.folha, ((clientX - r.left) / r.width) * LADO, ((clientY - r.top) / r.height) * LADO, (raio / r.width) * LADO);
  };

  // O GESTO: um toque parado pinta ao soltar; arrastar move a folha aproximada; dois dedos aproximam e movem, e não pintam.
  const dedos = useRef(new Map<number, { x: number; y: number }>());
  const gesto = useRef<{ x: number; y: number; vista: Vista; andou: boolean; pinca: { d: number; fx: number; fy: number } | null } | null>(null);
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
    const nova = e && a >= 0 && e.folha.pixels[a].length <= AREA_QUE_ACENDE && e.tintas[a] !== escolhida ? a : -1;
    if (nova === mira.current) return;
    mira.current = nova;
    mostrar();
  };
  const aoDescer = (ev: React.PointerEvent) => {
    if (ev.button !== 0) return;
    janela.current?.setPointerCapture(ev.pointerId);
    dedos.current.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (dedos.current.size === 1) gesto.current = { x: ev.clientX, y: ev.clientY, vista, andou: false, pinca: null };
    else if (dedos.current.size === 2 && gesto.current) gesto.current = { ...gesto.current, vista, andou: true, pinca: pinca() };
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
    if (!g.andou && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) > (ev.pointerType === 'mouse' ? 5 : 10)) { g.andou = true; acender(-1); }
    if (g.andou) { const de = naJanela(g.x, g.y); setVista(comZoom(g.vista, g.vista.z, de.fx, de.fy, naJanela(ev.clientX, ev.clientY))); }
  };
  const aoSoltar = (ev: React.PointerEvent, valeu: boolean) => {
    if (!dedos.current.delete(ev.pointerId)) return;
    const g = gesto.current, e = estado.current;
    if (dedos.current.size) return;
    gesto.current = null;
    if (!valeu || !g || g.andou || !e) return;
    const a = areaEm(g.x, g.y, ev.pointerType === 'mouse' ? RAIO.mouse : RAIO.dedo);
    if (a < 0) return;
    const mudancas = mudancasDaPintura(e.folha, e.tintas, a, escolhida);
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
    // dois dedos são sempre da folha: sem isto, o celular rola a página no meio da pinça
    const doisDedos = (ev: TouchEvent) => { if (ev.touches.length > 1 && ev.cancelable) ev.preventDefault(); };
    el.addEventListener('wheel', roda, { passive: false });
    el.addEventListener('touchstart', doisDedos, { passive: false });
    el.addEventListener('touchmove', doisDedos, { passive: false });
    return () => { el.removeEventListener('wheel', roda); el.removeEventListener('touchstart', doisDedos); el.removeEventListener('touchmove', doisDedos); };
  }, []);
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
      const r = await pedir(socket, 'colorir:abrir', { pagina: idDaPagina, tintas: pintadas(estado.current.tintas) });
      setAbrindo(false);
      if ('erro' in r) return setRecado(t('Não deu para conectar agora.'));
      id = r.id;
      gravar(guardadaMesa(idDaPagina), id);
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
    gravar(guardadaMesa(idDaPagina), null);
    setMesa(null);
    setRecado(null);
  };

  const ir = (d: number) => setPagina((p) => (p + d + PAGINAS_DE_COLORIR.length) % PAGINAS_DE_COLORIR.length);
  const escolher = (c: string) => { setTinta(c); setBorracha(false); };
  const outros = mesa?.gente.filter((p) => p.id !== eu) ?? [];
  const usandoOutra = !borracha && tinta === outraCor && !CORES_DE_COLORIR.includes(tinta);
  return (
    <div className="colorir">
      <div className="colorir-topo">
        {!convite && <button type="button" className="btn-secondary" onClick={() => ir(-1)} aria-label={t('Anterior')}><ChevronLeft size={18} aria-hidden="true" /></button>}
        <span className="colorir-nome">{t(nome)}</span>
        {!convite && <button type="button" className="btn-secondary" onClick={() => ir(1)} aria-label={t('Próxima')}><ChevronRight size={18} aria-hidden="true" /></button>}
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
            >
              <canvas ref={tela} width={LADO} height={LADO} aria-label={t(nome)} style={{ transform: `scale(${vista.z}) translate(${-vista.x * 100}%, ${-vista.y * 100}%)` }} />
            </div>
          </div>
          <div className="colorir-ferramentas">
            <button type="button" className="btn-secondary" onClick={() => aproximar(1 / 1.6)} disabled={vista.z <= 1} aria-label={t('Afastar')} title={t('Afastar')}><ZoomOut size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={() => aproximar(1.6)} disabled={vista.z >= ZOOM_MAXIMO} aria-label={t('Aproximar')} title={t('Aproximar')}><ZoomIn size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={() => setVista(INTEIRA)} disabled={vista.z <= 1} aria-label={t('Imagem inteira')} title={t('Imagem inteira')}><Maximize size={18} aria-hidden="true" /></button>
            <span className="colorir-separa" aria-hidden="true" />
            <button type="button" className={borracha ? 'btn-primary' : 'btn-secondary'} aria-pressed={borracha} onClick={() => setBorracha((b) => !b)} aria-label={t('Borracha')} title={t('Borracha')}><Eraser size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={desfazer} disabled={!podeDesfazer} aria-label={t('Desfazer')} title={t('Desfazer')}><Undo2 size={18} aria-hidden="true" /></button>
            {/* na folha de um amigo, quem começa de novo é ele */}
            {minha && <button type="button" className="btn-secondary" onClick={limpar} aria-label={t('De novo')} title={t('De novo')}><RotateCcw size={18} aria-hidden="true" /></button>}
          </div>
        </div>
        <div className="colorir-estojo">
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
