import { Maximize2, Minimize2, Pause, Smartphone, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from './i18n';
import { aoMudarSomDosJogos, silenciarJogos, somDosJogosMudo } from './somDosJogos';
import './molduraDoJogo.css';

/**
 * A MOLDURA COMUM DOS JOGOS DE AÇÃO (01/01/2027, a auditoria dos 51 jogos: no celular a cena ocupava de 10% a 25% da tela, com
 * o placar, as teclas e os botões de toque empilhados embaixo). Tirada do que a Caça revisada já fazia:
 *
 * - NO CELULAR, A TELA CHEIA, sozinha: o jogo deitado (girado 90° se o aparelho está em pé) ou em pé, se a cena for alta;
 * - O PLACAR DENTRO DA CENA (`placar`), e os botões de toque (`controles`) nos cantos, por cima dela;
 * - A AJUDA APARECE E SOME (`dica`): uma frase em cima da cena no começo, e não um parágrafo embaixo o tempo todo;
 * - no computador, a mesma coisa no painel, com um botão de tela cheia.
 *
 * O JOGO NÃO REINICIA ao ir e voltar da tela cheia: ele mora num elemento só (`casa`), que muda de lugar na página. Um portal
 * comum desmontaria o canvas, e cada jogo teria de refazer o laço.
 *
 * QUEM LÊ A POSIÇÃO DO DEDO precisa saber que a cena pode estar girada: `pontoNaCena` faz a conta. Os botões do grupo de toque
 * (toqueDosJogos.tsx) são achados pelo retângulo na tela, que gira junto, e a alavanca já desconta o giro.
 */

/** Saiu da tela cheia: a próxima partida desta visita também abre no painel. */
let escolhida: boolean | null = null;
const celular = () => matchMedia('(pointer: coarse)').matches && Math.min(innerWidth, innerHeight) < 600;
const DICA_MS = 7000;

/** O dedo (ou o mouse) em unidades da cena, 0 … 1 em cada eixo, com a cena deitada ou não. */
export function pontoNaCena(cena: Element, clientX: number, clientY: number): { x: number; y: number } {
  const r = cena.getBoundingClientRect();
  return cena.closest('.moldura.deitada')
    ? { x: (clientY - r.top) / r.height, y: (r.right - clientX) / r.width }
    : { x: (clientX - r.left) / r.width, y: (clientY - r.top) / r.height };
}

export function MolduraDoJogo({
  proporcao,
  placar,
  controles,
  dica,
  comandos,
  aoPausar,
  area,
  children,
}: {
  /** largura ÷ altura da cena; abaixo de 1, a tela cheia do celular fica em pé. */
  proporcao: number;
  placar?: ReactNode;
  /** Os botões de toque: só aparecem onde o dedo é o controle. */
  controles?: ReactNode;
  /** O que fazer, numa frase: aparece no começo e some. */
  dica?: string | null;
  /** As teclas em figuras, embaixo da cena no computador. */
  comandos?: ReactNode;
  /** No Solo que pausa: o botão de pausa da tela cheia (no celular não há Esc). */
  aoPausar?: () => void;
  /** O ponteiro na tela inteira, e não só na cena (o dedo embaixo dela não a cobre). */
  area?: React.HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}) {
  const t = useT();
  const [cheia, setCheia] = useState(() => escolhida ?? celular());
  const [emPe, setEmPe] = useState(() => innerHeight > innerWidth);
  useEffect(() => {
    const medir = () => setEmPe(innerHeight > innerWidth);
    addEventListener('resize', medir);
    return () => removeEventListener('resize', medir);
  }, []);
  const [dedo] = useState(() => matchMedia('(pointer: coarse)').matches);
  const deitada = cheia && dedo && emPe && proporcao > 1;
  const [mudo, setMudo] = useState(somDosJogosMudo);
  useEffect(() => aoMudarSomDosJogos(setMudo), []);

  const [casa] = useState(() => document.createElement('div'));
  const lugar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    casa.className = `moldura${cheia ? ' cheia' : ''}${deitada ? ' deitada' : ''}${proporcao < 1 ? ' alta' : ''}`;
    casa.style.setProperty('--proporcao', String(proporcao));
    const onde = cheia ? document.body : lugar.current;
    if (onde && casa.parentElement !== onde) onde.append(casa);
  }, [casa, cheia, deitada, proporcao]);
  useLayoutEffect(() => () => casa.remove(), [casa]);

  const [novata, setNovata] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setNovata(false), DICA_MS);
    return () => clearTimeout(id);
  }, []);
  const trocar = (sim: boolean) => {
    escolhida = sim;
    setCheia(sim);
  };

  return (
    <div ref={lugar} className="moldura-lugar">
      {createPortal(
        <>
          <div className="moldura-area">
            <div className="moldura-palco" {...(cheia ? area : undefined)}>
              <div className="moldura-cena">
                {children}
                {!cheia && (
                  <button type="button" className="moldura-botao moldura-abrir" aria-label={t('Tela cheia')} title={t('Tela cheia')} onClick={() => trocar(true)}>
                    <Maximize2 size={16} />
                  </button>
                )}
              </div>
              {placar && <div className="moldura-placar">{placar}</div>}
              {novata && dica && <p className="moldura-dica">{dica}</p>}
              {cheia && (
                // o toque num botão destes não é do jogo (a Esquadrilha lê o dedo na tela inteira)
                <div className="moldura-cantos" onPointerDown={(e) => e.stopPropagation()}>
                  <button type="button" className="moldura-botao" aria-label={t('Sair da tela cheia')} title={t('Sair da tela cheia')} onClick={() => trocar(false)}>
                    <Minimize2 size={20} />
                  </button>
                  <button type="button" className="moldura-botao" aria-label={t('Silenciar')} aria-pressed={mudo} title={t('Silenciar')} onClick={() => silenciarJogos(!mudo)}>
                    {mudo ? <VolumeX size={20} /> : <Volume2 size={20} />}
                  </button>
                  {aoPausar && (
                    <button type="button" className="moldura-botao" aria-label={t('Pausar')} title={t('Pausar')} onClick={aoPausar}>
                      <Pause size={20} />
                    </button>
                  )}
                </div>
              )}
              {dedo && controles && <div className="moldura-controles">{controles}</div>}
            </div>
          </div>
          {deitada && novata && (
            <span className="moldura-gire" aria-hidden="true">
              <Smartphone size={34} />
            </span>
          )}
          {!cheia && !dedo && comandos}
        </>,
        casa,
      )}
    </div>
  );
}
