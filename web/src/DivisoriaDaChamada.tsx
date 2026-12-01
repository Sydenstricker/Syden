import { ChevronDown, ChevronUp } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useT } from './i18n';

// A CHAMADA DA CONVERSA PRIVADA TEM A ALTURA QUE A PESSOA QUISER (30/11/2026, relato de quem usa: "a sala privada tem que
// poder abaixar o chat, senão fica travada no meio da tela e corta as coisas, até a câmera e os jogos"). A chamada ficava
// presa em 46% da altura, com o painel dos mini-games e as câmeras cortados. Agora, como no Discord: a divisória entre a
// chamada e a conversa se arrasta (ou se move com as setas), e o botão no meio dela recolhe a conversa, deixando a
// chamada com a altura toda. As duas escolhas ficam no aparelho.

const CHAVE_ALTURA = 'syden.alturaDaChamada';
const CHAVE_RECOLHIDA = 'syden.conversaRecolhida';
const MINIMO = 20;
const MAXIMO = 85;
const PADRAO = 46;

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function guardar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // sem localStorage, vale só nesta sessão
  }
}

const limitar = (n: number) => Math.min(MAXIMO, Math.max(MINIMO, Math.round(n)));

export function useChamadaDaConversa() {
  const [altura, setAltura] = useState(() => {
    const guardada = Number(ler(CHAVE_ALTURA));
    return Number.isFinite(guardada) && guardada > 0 ? limitar(guardada) : PADRAO;
  });
  const [recolhida, setRecolhida] = useState(() => ler(CHAVE_RECOLHIDA) === 'sim');
  const mudarAltura = useCallback((n: number) => {
    const v = limitar(n);
    setAltura(v);
    guardar(CHAVE_ALTURA, String(v));
  }, []);
  const alternar = useCallback(() => {
    setRecolhida((r) => {
      guardar(CHAVE_RECOLHIDA, r ? 'nao' : 'sim');
      return !r;
    });
  }, []);
  return { altura, recolhida, mudarAltura, alternar };
}

export function DivisoriaDaChamada({
  altura,
  recolhida,
  aoMudarAltura,
  aoAlternar,
}: {
  altura: number;
  recolhida: boolean;
  aoMudarAltura: (porcento: number) => void;
  aoAlternar: () => void;
}) {
  const t = useT();
  const arrastando = useRef(false);

  const porcentoDoPonteiro = (elemento: HTMLElement, y: number) => {
    const main = elemento.closest('.main');
    if (!main) return altura;
    const caixa = main.getBoundingClientRect();
    return ((y - caixa.top) / Math.max(1, caixa.height)) * 100;
  };

  return (
    <div
      className={`divisoria-da-chamada${recolhida ? ' recolhida' : ''}`}
      role="separator"
      aria-orientation="horizontal"
      aria-valuenow={recolhida ? 100 : altura}
      aria-valuemin={MINIMO}
      aria-valuemax={recolhida ? 100 : MAXIMO}
      aria-label={t('Altura da chamada')}
      tabIndex={recolhida ? -1 : 0}
      onPointerDown={(e) => {
        if (recolhida || (e.target as HTMLElement).closest('button')) return;
        arrastando.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        if (!arrastando.current) return;
        aoMudarAltura(porcentoDoPonteiro(e.currentTarget, e.clientY));
      }}
      onPointerUp={(e) => {
        arrastando.current = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onPointerCancel={() => {
        arrastando.current = false;
      }}
      onKeyDown={(e) => {
        if (recolhida) return;
        if (e.key === 'ArrowUp') aoMudarAltura(altura - 5);
        else if (e.key === 'ArrowDown') aoMudarAltura(altura + 5);
        else return;
        e.preventDefault();
      }}
    >
      <button
        className="divisoria-da-chamada-botao"
        onClick={aoAlternar}
        title={recolhida ? t('Mostrar a conversa') : t('Esconder a conversa')}
        aria-label={recolhida ? t('Mostrar a conversa') : t('Esconder a conversa')}
        aria-expanded={!recolhida}
      >
        {recolhida ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>
    </div>
  );
}
