import { Heart, Maximize2, Minimize2, Smartphone } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { type Animacao, type Direcao, quadroDoCoelho, quadrosDe } from './coelho/montar';
import { RECEITA_DO_MASCOTE } from './coelho/receita';
import { ComandosDoJogo } from './ComandosDosJogos';
import { useT } from './i18n';
import { menosMovimentoNoSistema } from './impacto';
import { Placar } from './Minijogo';
import type { EstadoCaca, Partida } from './minijogos';
import { tocar } from './somDosJogos';
import { elenco } from './caca/bichosPixel';
import { atualizarRoubos, CORES_DO_ACERTO, desenharCena, espalhar, type Estado, H, LEGUMES, memoriaNova, type Memoria, U, W } from './caca/cena';
import { ALTURA, AMIGO_PENA, ehAmigo, ehPraga, LARGURA, multiplicador, pontosDoAcerto, posicao, pragaAtingida, RAIO } from './caca/voo';

/**
 * A CAÇA ÀS PRAGAS DA HORTA (04/11/2026, server/src/minijogo-caca.ts), REVISADA em 01/01/2027 a partir de três revisores que só viram as fotos do jogo (direção de arte, design e
 * quem joga pela primeira vez). O que mudou, e por quê:
 *   - A HORTA É O PLACAR: a praga que foge leva um legume, e o buraco fica até o fim. Fugir passou a doer, sem mexer em regra.
 *   - UMA CENA SÓ, do "prepare-se" ao fim: o placar da onda e o fim acontecem em cima da horta que sobrou.
 *   - UM ESTILO SÓ, em pixel art, com o nosso mascote em cena, e a hora do dia andando com as ondas.
 *   - NO CELULAR, a tela cheia e deitada (os alvos ficam com o dobro do tamanho) e uma folga no toque.
 * O voo, os pontos e o servidor são os mesmos de antes. Ele comparou as duas e ficou com esta (01/01/2027); a barraca de tiro saiu.
 *
 * O TIRO É CONFERIDO AQUI, para a praga cair na hora, e DE NOVO NO SERVIDOR, que é quem conta: os dois fazem a mesma conta do voo
 * (caca/voo.ts, igual byte a byte à do servidor). O tiro vai com o lugar e o instante da onda em que foi dado; se as duas pontas
 * discordarem, a tela se acerta pelo servidor quando os tiros param de ir e vir.
 */
type Extra = { bonus?: boolean; categoria?: string; errosRestantes?: number };
type MeuExtra = { combo?: number; perfeita?: boolean; pragasAbatidas?: number };
const INTERVALO_MS = 150;
/** A folga do dedo, em unidades do voo: o toque é puxado para o bicho mais perto, a joaninha também (o risco continua). */
const FOLGA_DO_DEDO = 9;
/** O piloto do e2e espera isto depois de a praga aparecer, como gente, e deixa passar uma em cada quatro. */
const REACAO_DO_PILOTO = 800;

async function carregarCoelho(): Promise<NonNullable<Estado['coelho']>> {
  const tira = async (a: Animacao, d: Direcao) => {
    const n = await quadrosDe('mascote', a, d);
    return Promise.all(Array.from({ length: n }, (_, k) => quadroDoCoelho(RECEITA_DO_MASCOTE, a, d, k)));
  };
  const [costas, frente, parado] = await Promise.all([tira('parado', 'north-east'), tira('acenando', 'south-east'), tira('parado', 'south-east')]);
  return { costas, frente, parado };
}

/** A memória da horta sobrevive a um recarregar da página (só nesta aba). */
const guardada = (id: string): Memoria => {
  try {
    const m = JSON.parse(sessionStorage.getItem('syden:caca:' + id) ?? 'null');
    if (m) return { levados: new Set(m.levados), maiorCombo: m.maiorCombo, salvos: m.salvos };
  } catch { /* sem armazenamento: começa inteira */ }
  return memoriaNova();
};
const guardar = (id: string, m: Memoria) => {
  try {
    sessionStorage.setItem('syden:caca:' + id, JSON.stringify({ ...m, levados: [...m.levados] }));
  } catch { /* idem */ }
};

const pequena = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;

export function JogoCaca({ estado, eu, jogador, agir }: { estado: EstadoCaca & Partida; eu: number; jogador: boolean; agir: (corpo: Record<string, unknown>) => unknown }) {
  const t = useT();
  const extra = estado as Extra;
  const bonus = extra.bonus === true;
  const tresErros = extra.categoria === 'tres-erros';
  const fim = estado.terminada || estado.fase === 'fim';
  const fase = fim ? 'fim' : estado.fase;
  const souJogador = jogador && estado.meu !== null && estado.placar.some((l) => l.userId === eu);
  const meu = estado.meu as (EstadoCaca['meu'] & MeuExtra) | null;

  const tela = useRef<HTMLCanvasElement>(null);
  const [cheia, setCheia] = useState(pequena);
  const [emPe, setEmPe] = useState(() => innerHeight > innerWidth);
  useEffect(() => {
    const medir = () => setEmPe(innerHeight > innerWidth);
    addEventListener('resize', medir);
    return () => removeEventListener('resize', medir);
  }, []);
  const naCheia = cheia && !fim;

  const memoria = useRef<Memoria | null>(null);
  memoria.current ??= guardada(estado.partidaId);

  // O QUE É DA ONDA: recomeça quando ela muda
  const chave = `${estado.onda}${bonus ? 'b' : ''}`;
  const onda = useRef({ chave: '', inicio: null as number | null, pragas: estado.pragas, abatidas: new Set<number>(), roubos: new Map<number, number>(), fechada: false });
  if (onda.current.chave !== chave && !fim) onda.current = { chave, inicio: null, pragas: estado.pragas, abatidas: new Set(estado.meu?.abatidas ?? []), roubos: new Map(), fechada: false };
  const o = onda.current;
  if (estado.pragas.length) o.pragas = estado.pragas;
  if (o.inicio === null) {
    if (fase === 'preparando') o.inicio = estado.recebidaEm + estado.restanteMs;
    else if (fase === 'jogando' && estado.decorridoMs !== null) o.inicio = estado.recebidaEm - estado.decorridoMs;
  }

  // o que esta tela antecipa; o servidor corrige quando os tiros param de ir e vir
  const conta = useRef({ pontos: meu?.pontos ?? 0, municao: meu?.municao ?? 0, combo: meu?.combo ?? 0, erros: extra.errosRestantes ?? 3, pontosEm: 0, quebra: null as Estado['quebra'] });
  const [, redesenharTexto] = useState(0);
  const pendentes = useRef(0);
  const calmoDesde = useRef(0);
  useLayoutEffect(() => {
    if (!meu || pendentes.current > 0 || Date.now() - calmoDesde.current < 300) return;
    onda.current.abatidas = new Set(meu.abatidas);
    Object.assign(conta.current, { pontos: meu.pontos, municao: meu.municao, combo: meu.combo ?? conta.current.combo });
    if (typeof extra.errosRestantes === 'number') conta.current.erros = extra.errosRestantes;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.meu, chave]);

  const efeitos = useRef({ abates: [] as Estado['abates'], soltas: [] as Estado['soltas'], tiros: [] as Estado['tiros'], congelaAte: 0 });
  const mira = useRef<{ x: number; y: number } | null>(null);

  // a onda fechou: o que não caiu levou o seu legume (também quando a munição acabou antes de todas passarem)
  useEffect(() => {
    if ((fase !== 'placar' && fase !== 'fim') || o.fechada || bonus || !souJogador) return;
    o.fechada = true;
    const m = memoria.current!;
    o.pragas.forEach((p, i) => {
      if (!ehPraga(p) || o.abatidas.has(i)) return;
      // o terceiro erro acaba no meio da onda: quem nem apareceu não levou nada
      if (tresErros && fase === 'fim' && Date.now() - (o.inicio ?? 0) < p.t) return;
      const l = o.roubos.get(i) ?? LEGUMES.findIndex((_, k) => !m.levados.has(k) && ![...o.roubos.values()].includes(k));
      if (l < 0 || m.levados.has(l)) return;
      m.levados.add(l);
      espalhar(efeitos.current.soltas, LEGUMES[l].x, LEGUMES[l].y - 6, CORES_DO_ACERTO.toupeira, 6, 60, Date.now());
    });
    o.roubos.clear();
    guardar(estado.partidaId, m);
    redesenharTexto((n) => n + 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, chave]);

  const alegre = bonus || (meu?.pragasAbatidas ?? 0) >= Math.ceil(o.pragas.filter(ehPraga).length * 0.6);
  useEffect(() => {
    if (fase === 'placar') tocar(meu?.perfeita ? 'torcida' : alegre ? 'medalha' : 'derrota');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, chave]);

  const atirar = (x: number, y: number, dedo: boolean) => {
    const ms = o.inicio === null ? null : Date.now() - o.inicio;
    const c = conta.current;
    if (!souJogador || fase !== 'jogando' || ms === null || ms < 0 || c.municao === 0 || (tresErros && c.erros <= 0)) return;
    const agora = Date.now();
    const ultimo = efeitos.current.tiros[efeitos.current.tiros.length - 1];
    if (ultimo && agora - ultimo.em < INTERVALO_MS) return;
    if (dedo && pragaAtingida(o.pragas, o.abatidas, x, y, ms) < 0) {
      let menor = Infinity;
      let alvo: { x: number; y: number } | null = null;
      o.pragas.forEach((p, i) => {
        const pos = o.abatidas.has(i) ? null : posicao(p, ms);
        const d = pos ? Math.hypot(pos.x - x, pos.y - y) - RAIO[p.tipo] : Infinity;
        if (d < FOLGA_DO_DEDO && d < menor) {
          menor = d;
          alvo = pos;
        }
      });
      if (alvo) ({ x, y } = alvo as { x: number; y: number });
    }
    if (!bonus && c.municao > 0) c.municao--;
    tocar('tiro');
    const i = pragaAtingida(o.pragas, o.abatidas, x, y, ms);
    const fx = efeitos.current;
    // o e2e confere por aqui que o toque no palco deitado cai no lugar certo
    if (import.meta.env.DEV) (window as { cacaUltimoTiro?: { x: number; y: number } }).cacaUltimoTiro = { x, y };
    fx.tiros.push({ x: x * U, y: y * U, em: agora, acertou: i >= 0 });
    const quebrar = () => {
      if (c.combo > 0) c.quebra = { em: agora, de: c.combo };
      c.combo = 0;
      if (tresErros) c.erros--;
    };
    if (i >= 0) {
      const p = o.pragas[i];
      const pos = posicao(p, ms)!;
      o.abatidas.add(i);
      let pontos = pontosDoAcerto(p, ms);
      let legume: number | null = null;
      const m = memoria.current!;
      if (ehAmigo(p)) {
        quebrar();
        tocar('dano');
        pontos = -AMIGO_PENA;
      } else if (bonus) {
        // a cenoura apanhada no ar volta para a horta: cada uma tapa um buraco
        tocar('moeda');
        const buraco = [...m.levados][0];
        if (buraco !== undefined) {
          m.levados.delete(buraco);
          legume = buraco;
          guardar(estado.partidaId, m);
        }
      } else {
        c.combo++;
        m.maiorCombo = Math.max(m.maiorCombo, c.combo);
        pontos *= multiplicador(c.combo);
        legume = o.roubos.get(i) ?? null;
        if (legume !== null) {
          o.roubos.delete(i);
          m.salvos++;
        }
        tocar(legume !== null ? 'cura' : p.dourada ? 'moeda' : c.combo === 4 || c.combo === 8 ? 'combo' : 'acerto');
        fx.congelaAte = performance.now() + (p.dourada || c.combo === 8 ? 80 : 45);
      }
      c.pontos = Math.max(0, c.pontos + pontos);
      c.pontosEm = agora;
      fx.abates.push({ i, p, x: pos.x * U, y: pos.y * U, em: agora, pontos, legume, combo: c.combo });
      espalhar(fx.soltas, pos.x * U, pos.y * U, CORES_DO_ACERTO[p.dourada ? 'dourada' : p.tipo], p.dourada ? 20 : 11, p.dourada ? 170 : 120, agora);
    } else if (!bonus) {
      quebrar();
      tocar('erro');
    }
    pendentes.current++;
    void Promise.resolve(agir({ tipo: 'tiro', x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, ms: Math.round(ms) })).finally(() => {
      pendentes.current--;
      calmoDesde.current = Date.now();
    });
  };
  const atirarRef = useRef(atirar);
  atirarRef.current = atirar;

  // O LAÇO: um só, da primeira onda ao fim; lê sempre o estado mais novo
  const coelho = useRef<Estado['coelho']>(null);
  const vista = useRef({ fase, bonus, tresErros, souJogador, alegre, ondaN: estado.onda, duracao: estado.duracaoMs });
  vista.current = { fase, bonus, tresErros, souJogador, alegre, ondaN: estado.onda, duracao: estado.duracaoMs || vista.current.duracao };
  useEffect(() => {
    const ctx = tela.current?.getContext('2d');
    if (!ctx) return;
    elenco();
    if (!coelho.current) void carregarCoelho().then((c) => (coelho.current = c), () => undefined);
    const baixa = document.createElement('canvas');
    baixa.width = W;
    baixa.height = H;
    const g = baixa.getContext('2d')!;
    const menosMovimento = menosMovimentoNoSistema();
    let id = 0;
    let pilotoEm = 0;
    const quadro = () => {
      id = requestAnimationFrame(quadro);
      const piloto = import.meta.env.DEV && (window as { cacaPilotoAutomatico?: boolean }).cacaPilotoAutomatico;
      if ((document.hidden || !document.hasFocus()) && !piloto) return;
      const v = vista.current;
      const w = onda.current;
      const agora = Date.now();
      const ms = w.inicio === null || v.fase !== 'jogando' || agora < w.inicio ? null : agora - w.inicio;
      if (piloto && ms !== null && agora > pilotoEm) {
        const i = w.pragas.findIndex((p, k) => !ehAmigo(p) && k % 4 !== 3 && !w.abatidas.has(k) && posicao(p, ms - REACAO_DO_PILOTO) && posicao(p, ms));
        if (i >= 0) {
          const pos = posicao(w.pragas[i], ms)!;
          pilotoEm = agora + 400;
          mira.current = pos;
          atirarRef.current(pos.x, pos.y, false);
        }
      }
      const m = memoria.current!;
      const fx = efeitos.current;
      if (ms !== null && v.souJogador && !v.bonus) {
        const antes = m.levados.size;
        for (const i of atualizarRoubos({ pragas: w.pragas, abatidas: w.abatidas, roubos: w.roubos, memoria: m }, ms)) {
          const l = LEGUMES[w.roubos.get(i)!];
          espalhar(fx.soltas, l.x, l.y - 4, CORES_DO_ACERTO.toupeira, 7, 70, agora);
          tocar('queda');
        }
        if (m.levados.size !== antes) {
          tocar('quebra');
          guardar(estado.partidaId, m);
        }
      }
      // a pausa no acerto: a tela fica parada no golpe (só o desenho)
      if (performance.now() < fx.congelaAte && fx.abates.length && agora - fx.abates[fx.abates.length - 1].em > 12) return;
      fx.abates = fx.abates.filter((a) => agora - a.em < 1700);
      fx.soltas = fx.soltas.filter((p) => agora - p.em < p.dura);
      fx.tiros = fx.tiros.filter((x, k) => k === fx.tiros.length - 1 || agora - x.em < 450);
      const c = conta.current;
      desenharCena(g, {
        hora: v.ondaN - 1,
        agora,
        ms,
        pragas: w.pragas,
        abatidas: w.abatidas,
        roubos: w.roubos,
        memoria: m,
        abates: fx.abates,
        soltas: fx.soltas,
        tiros: fx.tiros,
        mira: v.souJogador && v.fase === 'jogando' && mira.current ? { x: mira.current.x * U, y: mira.current.y * U } : null,
        combo: v.bonus ? 0 : c.combo,
        quebra: c.quebra,
        pontos: c.pontos,
        pontosEm: c.pontosEm,
        municao: v.souJogador ? c.municao : null,
        erros: v.tresErros ? c.erros : null,
        resta: ms === null || !v.duracao ? null : Math.max(0, 1 - ms / v.duracao),
        humor: v.fase === 'placar' || v.fase === 'fim' ? (v.alegre ? 'alegre' : 'triste') : 'mirando',
        coelho: coelho.current,
        menosMovimento,
        semPlacar: v.fase === 'placar' || v.fase === 'fim',
      });
      // a tela visível tem o dobro: os pixels saem iguais em qualquer tamanho de janela
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(baixa, 0, 0, W * 2, H * 2);
    };
    id = requestAnimationFrame(quadro);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [naCheia]);

  /** O ponteiro em unidades da horta; com o palco deitado (girado 90°), os eixos trocam. */
  const naHorta = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return naCheia && emPe
      ? { x: ((e.clientY - r.top) / r.height) * LARGURA, y: ((r.right - e.clientX) / r.width) * ALTURA }
      : { x: ((e.clientX - r.left) / r.width) * LARGURA, y: ((e.clientY - r.top) / r.height) * ALTURA };
  };

  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    if (fase !== 'preparando') return;
    const id = setInterval(() => setAgora(Date.now()), 200);
    return () => clearInterval(id);
  }, [fase, chave]);
  const contagem = fase === 'preparando' && o.inicio !== null ? Math.max(1, Math.min(3, Math.ceil((o.inicio - agora) / 1000))) : null;
  const dedo = matchMedia('(pointer: coarse)').matches;
  const daOnda = o.pragas.filter(ehPraga).length;
  const sobraram = LEGUMES.length - memoria.current.levados.size;
  const horta = (
    <span className="caca-horta">
      <span className="caca-cenoura" aria-hidden="true" /> {t('Horta: {n} de {total}', { n: sobraram, total: LEGUMES.length })}
    </span>
  );
  const turma = estado.placar.filter((l) => l.posicao !== null);

  const palco = (
    <div className={`caca caca-palco${naCheia ? ' cheia' : ''}${naCheia && emPe ? ' deitada' : ''}`} data-fase={fase}>
      <div className="caca-quadro">
        <canvas
          ref={tela}
          className={`caca-tela${souJogador && fase === 'jogando' ? ' caca-mirando' : ''}`}
          width={W * 2}
          height={H * 2}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse') mira.current = naHorta(e);
          }}
          onPointerLeave={() => {
            mira.current = null;
          }}
          onPointerDown={(e) => {
            if (e.button > 0) return;
            const p = naHorta(e);
            const toque = e.pointerType !== 'mouse';
            if (!toque) mira.current = p;
            atirarRef.current(p.x, p.y, toque);
          }}
        />
        <span className="caca-so-leitor" data-pontos>{t('Pontos: {n}', { n: meu?.pontos ?? 0 })}</span>
        {souJogador && !fim && (
          <span className="caca-so-leitor" data-municao={meu?.municao}>
            {(meu?.municao ?? 0) < 0 ? t('Sem limite de tiros') : t('Munição: {n}', { n: meu?.municao ?? 0 })}
            {tresErros && <> {t('Erros que sobram: {n}', { n: Math.max(0, extra.errosRestantes ?? 0) })}</>}
          </span>
        )}
        {tresErros && fase === 'jogando' && <span className="caca-onda">{t('Onda {n}', { n: estado.onda })}</span>}
        {!fim && !naCheia && (
          <button type="button" className="caca-cheia" aria-label={t('Tela cheia')} title={t('Tela cheia')} onClick={() => setCheia(true)}>
            <Maximize2 size={16} />
          </button>
        )}
        {contagem !== null && (
          <div className="caca-letreiro">
            {!bonus && <strong>{t('Onda {n}', { n: estado.onda })}</strong>}
            <span key={contagem} className="caca-conta" aria-hidden="true">{contagem}</span>
            <p>
              {bonus
                ? t('Rodada bônus: acerte as cenouras que sobem, sem limite de tiros.')
                : tresErros && estado.onda === 1
                  ? t('Tiros sem limite, mas o terceiro erro acaba a caçada.')
                  : o.pragas.some(ehAmigo) && estado.onda === 2
                    ? t('Não atire na joaninha: ela é amiga da horta.')
                    : estado.onda === 1
                      ? dedo ? t('Toque nas pragas antes que levem a sua horta. Cada tiro gasta uma cenoura.') : t('Mire e clique nas pragas antes que fujam. Cada tiro gasta uma cenoura.')
                      : ''}
            </p>
          </div>
        )}
        {fase === 'jogando' && souJogador && conta.current.municao === 0 && <p className="caca-aviso">{t('Acabou a munição desta onda.')}</p>}
        {fase === 'placar' && (
          <div className="caca-resumo">
            {meu?.perfeita && <strong className="caca-destaque">{t('Onda perfeita!')}</strong>}
            {meu && !bonus && <strong className="caca-acertos">{meu.pragasAbatidas ?? 0}<small>/{daOnda}</small></strong>}
            {meu && <span className="caca-ganho">{t('Nesta onda')}: +{meu.daOnda}</span>}
            {meu && <span className="caca-antes">{t('Pontos: {n}', { n: meu.pontos })}</span>}
            {souJogador && horta}
            {turma.length > 1 && (
              <ol>{turma.map((l) => <li key={l.userId} className={l.userId === eu ? 'eu' : undefined}><span>{l.username}</span><b>{l.pontos}</b></li>)}</ol>
            )}
          </div>
        )}
        {fim && meu && (
          <div className="caca-resumo caca-fim">
            <strong className="caca-titulo">{t('Fim de jogo!')}</strong>
            {estado.recorde?.novo && <strong className="caca-destaque">{t('Novo recorde!')}</strong>}
            <strong className="caca-total">{meu.pontos}</strong>
            {estado.recorde && !estado.recorde.novo && estado.recorde.antes !== null && <span className="caca-antes">{t('Seu recorde: {n} pontos', { n: estado.recorde.antes })}</span>}
            <span className="caca-linha">
              {horta}
              <span>{t('Acertos: {n}', { n: estado.placar.find((l) => l.userId === eu)?.acertos ?? 0 })}</span>
              <span>{t('Maior combo: {n}', { n: memoria.current.maiorCombo })}</span>
              {tresErros && <span>{t('Onda {n}', { n: estado.onda })}</span>}
            </span>
          </div>
        )}
      </div>
      {naCheia && (
        <button type="button" className="caca-cheia" aria-label={t('Sair da tela cheia')} title={t('Sair da tela cheia')} onClick={() => setCheia(false)}>
          <Minimize2 size={20} />
        </button>
      )}
      {/* o aviso de virar o aparelho, só na figura, na faixa de cima, até a primeira onda acabar */}
      {naCheia && emPe && estado.onda === 1 && fase !== 'placar' && (
        <span className="caca-gire" aria-hidden="true">
          <Smartphone size={34} />
        </span>
      )}
    </div>
  );
  return (
    <>
      {naCheia ? createPortal(palco, document.body) : palco}
      {fim && turma.length > 1 && <Placar eu={eu} linhas={turma.map((l) => ({ ...l, valor: String(l.pontos), posicao: l.posicao ?? undefined }))} />}
      {!fim && souJogador && !tresErros && !naCheia && estado.onda === 1 && <ComandosDoJogo itens={[{ teclas: ['mouse-clique'], toque: 'toque', rotulo: t('Atirar') }]} />}
    </>
  );
}

/**
 * A ESCOLHA DO MODO (21/11/2026, só no Solo): as cinco ondas de sempre, ou "até errar três" (as ondas não acabam, sem limite de
 * munição; o terceiro tiro errado acaba). Cada modo tem o seu recorde.
 */
export function EscolhaDaCaca({ aoEscolher, aoVoltar }: { aoEscolher: (modo: string | null) => void; aoVoltar: () => void }) {
  const t = useT();
  return (
    <div className="corrida-escolha">
      <ul className="corrida-pistas">
        <li>
          <button type="button" className="corrida-pista-botao" onClick={() => aoEscolher(null)}>
            <span className="caca-placa" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((k) => (
                <span key={k} className="caca-marca abatida" />
              ))}
            </span>
            <strong>{t('Cinco ondas')}</strong>
          </button>
        </li>
        <li>
          <button type="button" className="corrida-pista-botao" onClick={() => aoEscolher('tres-erros')}>
            <span className="caca-erros" aria-hidden="true">
              {[0, 1, 2].map((k) => (
                <Heart key={k} size={18} />
              ))}
            </span>
            <strong>{t('Até errar três')}</strong>
          </button>
        </li>
      </ul>
      <div className="minijogo-acoes">
        <button type="button" className="btn-secondary" onClick={aoVoltar}>
          {t('Outros jogos')}
        </button>
      </div>
    </div>
  );
}
