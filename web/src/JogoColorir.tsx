import { ChevronLeft, ChevronRight, Eraser, RotateCcw, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { chave, useT } from './i18n';
import { useMusicaDaPartida } from './musicaDosJogos';
import { tocar } from './somDosJogos';

/**
 * O COLORIR DA TOCA (07/12/2026, pedido dele: "um minigame como Bobbie Goods, um jogo bem relaxante de pintura"). Só a IDEIA do
 * gênero (páginas fofas para pintar sem pressa): nada da arte, dos personagens ou do nome de ninguém. As páginas são NOSSAS,
 * feitas no PixelLab (e2e/pixel-art/colorir/paginas.mjs), limpas em preto (o traço) e branco (o que se pinta) por limpar.py, e
 * moram em web/public/colorir/. Escolhe-se a cor e toca-se numa área: o balde a enche (4-vizinhos: o traço de 1 px na diagonal
 * segura a tinta). Sem relógio, sem pontos, sem recorde e sem servidor: o que se pinta fica NO APARELHO (localStorage), uma
 * imagem por página. Página nova: o PNG em web/public/colorir/ e a linha em PAGINAS.
 */
export const PAGINAS_DE_COLORIR: { id: string; nome: string }[] = [
  { id: 'cacau', nome: chave('Chocolate quente') },
  { id: 'horta', nome: chave('A toca na horta') },
  { id: 'cafe', nome: chave('Mesa do café') },
];
// cores de giz, suaves (a paleta da página: quentes, verdes, azuis, lilases, terras e cinzas)
export const CORES_DE_COLORIR = ['#f7b2bd', '#f4a582', '#f9d77e', '#fff1a8', '#b8e0a2', '#7cc48a', '#9fd8d0', '#a9cdf0', '#7fa3d9', '#c6b3e6', '#e6a3cf', '#d98d6c', '#c79a6b', '#8d6748', '#f2e6d4', '#d9d4cc', '#9a9fa8', '#5c5a66'];
const LADO = 256;
const MINIMO_DA_AREA = 20; // área menor que isso (o miolo de um traço) não conta no "pintadas"
const guardado = (id: string) => 'syden:colorir:' + id;

/** As áreas pintáveis (de MINIMO_DA_AREA px ou mais) e quantas já não estão brancas. */
export function contarAreas(traco: Uint8Array, d: Uint8ClampedArray) {
  const visto = new Uint8Array(LADO * LADO);
  let total = 0, pintadas = 0;
  for (let k = 0; k < LADO * LADO; k++) {
    if (traco[k] || visto[k]) continue;
    const fila = [k];
    visto[k] = 1;
    let n = 0;
    const branco = d[k * 4] === 255 && d[k * 4 + 1] === 255 && d[k * 4 + 2] === 255;
    while (fila.length) {
      const q = fila.pop()!;
      n++;
      const x = q % LADO, y = (q / LADO) | 0;
      for (const v of [x > 0 ? q - 1 : -1, x < LADO - 1 ? q + 1 : -1, y > 0 ? q - LADO : -1, y < LADO - 1 ? q + LADO : -1]) if (v >= 0 && !traco[v] && !visto[v]) { visto[v] = 1; fila.push(v); }
    }
    if (n >= MINIMO_DA_AREA) { total++; if (!branco) pintadas++; }
  }
  return { total, pintadas };
}

/** O balde: enche a área de (x, y) com a cor, sem passar pelo traço. Devolve false se não mudou nada. */
export function encher(traco: Uint8Array, d: Uint8ClampedArray, x: number, y: number, [r, g, b]: [number, number, number]) {
  const k0 = y * LADO + x;
  if (traco[k0]) return false;
  const o = k0 * 4, r0 = d[o], g0 = d[o + 1], b0 = d[o + 2];
  if (r0 === r && g0 === g && b0 === b) return false;
  const fila = [k0], visto = new Uint8Array(LADO * LADO);
  visto[k0] = 1;
  while (fila.length) {
    const q = fila.pop()!, p = q * 4;
    d[p] = r; d[p + 1] = g; d[p + 2] = b; d[p + 3] = 255;
    const qx = q % LADO, qy = (q / LADO) | 0;
    for (const v of [qx > 0 ? q - 1 : -1, qx < LADO - 1 ? q + 1 : -1, qy > 0 ? q - LADO : -1, qy < LADO - 1 ? q + LADO : -1]) {
      if (v < 0 || visto[v] || traco[v]) continue;
      const s = v * 4;
      if (d[s] === r0 && d[s + 1] === g0 && d[s + 2] === b0) { visto[v] = 1; fila.push(v); }
    }
  }
  return true;
}

const corEmRgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
const carregar = (src: string) => new Promise<HTMLImageElement>((ok, erro) => { const im = new Image(); im.onload = () => ok(im); im.onerror = erro; im.src = src; });

export function JogoColorir({ aoVoltar }: { aoVoltar: () => void }) {
  const t = useT();
  const tela = useRef<HTMLCanvasElement>(null);
  const [pagina, setPagina] = useState(0);
  const [cor, setCor] = useState(CORES_DE_COLORIR[5]);
  const [borracha, setBorracha] = useState(false);
  const [conta, setConta] = useState({ total: 0, pintadas: 0 });
  const [podeDesfazer, setPodeDesfazer] = useState(false);
  const estado = useRef<{ traco: Uint8Array; img: ImageData; pilha: Uint8ClampedArray[] } | null>(null);
  useMusicaDaPartida('colorir', true);

  const mostrar = useCallback(() => {
    const e = estado.current, g = tela.current?.getContext('2d');
    if (!e || !g) return;
    g.putImageData(e.img, 0, 0);
    setConta(contarAreas(e.traco, e.img.data));
    setPodeDesfazer(e.pilha.length > 0);
  }, []);
  const guardar = () => {
    try { if (tela.current) localStorage.setItem(guardado(PAGINAS_DE_COLORIR[pagina].id), tela.current.toDataURL('image/png')); } catch { /* sem guardar: a página fica só nesta vez */ }
  };

  useEffect(() => {
    let vivo = true;
    const g = tela.current?.getContext('2d', { willReadFrequently: true });
    if (!g) return;
    (async () => {
      const id = PAGINAS_DE_COLORIR[pagina].id;
      const base = await carregar(`${import.meta.env.BASE_URL}colorir/${id}.png`);
      if (!vivo) return;
      g.clearRect(0, 0, LADO, LADO);
      g.drawImage(base, 0, 0);
      const d0 = g.getImageData(0, 0, LADO, LADO).data, traco = new Uint8Array(LADO * LADO);
      for (let k = 0; k < traco.length; k++) traco[k] = d0[k * 4] < 128 ? 1 : 0;
      let salvo: string | null = null;
      try { salvo = localStorage.getItem(guardado(id)); } catch { /* sem guardado */ }
      if (salvo) { try { const s = await carregar(salvo); if (!vivo) return; g.drawImage(s, 0, 0); } catch { /* guardado estragado: a página limpa */ } }
      estado.current = { traco, img: g.getImageData(0, 0, LADO, LADO), pilha: [] };
      mostrar();
    })().catch(() => {});
    return () => { vivo = false; };
  }, [pagina, mostrar]);

  const pintar = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const e = estado.current, r = tela.current?.getBoundingClientRect();
    if (!e || !r) return;
    const x = Math.floor(((ev.clientX - r.left) / r.width) * LADO), y = Math.floor(((ev.clientY - r.top) / r.height) * LADO);
    if (x < 0 || y < 0 || x >= LADO || y >= LADO) return;
    const antes = new Uint8ClampedArray(e.img.data);
    if (!encher(e.traco, e.img.data, x, y, borracha ? [255, 255, 255] : corEmRgb(cor))) return;
    e.pilha.push(antes);
    if (e.pilha.length > 40) e.pilha.shift();
    tocar('clique');
    mostrar();
    guardar();
  };
  const desfazer = () => {
    const e = estado.current;
    if (!e?.pilha.length) return;
    e.img.data.set(e.pilha.pop()!);
    mostrar();
    guardar();
  };
  // começar de novo também vai para o Desfazer: nada se perde por um clique
  const limpar = () => {
    const e = estado.current;
    if (!e) return;
    e.pilha.push(new Uint8ClampedArray(e.img.data));
    for (let k = 0; k < e.traco.length; k++) if (!e.traco[k]) { const p = k * 4; e.img.data[p] = e.img.data[p + 1] = e.img.data[p + 2] = 255; e.img.data[p + 3] = 255; }
    mostrar();
    guardar();
  };
  useEffect(() => {
    const tecla = (ev: KeyboardEvent) => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); desfazer(); } };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  });

  const ir = (d: number) => setPagina((p) => (p + d + PAGINAS_DE_COLORIR.length) % PAGINAS_DE_COLORIR.length);
  return (
    <div className="colorir">
      <div className="colorir-topo">
        <button type="button" className="btn-secondary" onClick={() => ir(-1)} aria-label={t('Anterior')}><ChevronLeft size={18} aria-hidden="true" /></button>
        <span className="colorir-nome">{t(PAGINAS_DE_COLORIR[pagina].nome)}</span>
        <button type="button" className="btn-secondary" onClick={() => ir(1)} aria-label={t('Próxima')}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
      <div className="colorir-mesa">
        <div className="colorir-folha">
          <canvas ref={tela} width={LADO} height={LADO} onPointerDown={pintar} aria-label={t(PAGINAS_DE_COLORIR[pagina].nome)} />
        </div>
        <div className="colorir-estojo">
          <div className="colorir-cores" role="group" aria-label={t('Cor')}>
            {CORES_DE_COLORIR.map((c, i) => (
              <button key={c} type="button" style={{ background: c }} aria-label={`${t('Cor')} ${i + 1}`} aria-pressed={!borracha && cor === c} onClick={() => { setCor(c); setBorracha(false); }} />
            ))}
          </div>
          <div className="minijogo-acoes">
            <button type="button" className={borracha ? 'btn-primary' : 'btn-secondary'} aria-pressed={borracha} onClick={() => setBorracha((b) => !b)} aria-label={t('Borracha')} title={t('Borracha')}><Eraser size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={desfazer} disabled={!podeDesfazer} aria-label={t('Desfazer')} title={t('Desfazer')}><Undo2 size={18} aria-hidden="true" /></button>
            <button type="button" className="btn-secondary" onClick={limpar} aria-label={t('De novo')} title={t('De novo')}><RotateCcw size={18} aria-hidden="true" /></button>
          </div>
          <div className="colorir-progresso" aria-live="polite">
            <span>{t('{n} de {total} áreas pintadas', { n: conta.pintadas, total: conta.total })}</span>
            <div className="colorir-barra"><b style={{ width: `${conta.total ? (conta.pintadas / conta.total) * 100 : 0}%` }} /></div>
          </div>
          <button type="button" className="btn-secondary" onClick={aoVoltar}>{t('Mini-games')}</button>
        </div>
      </div>
    </div>
  );
}
