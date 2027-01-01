import { useEffect, useState } from 'react';
import { api } from './api';
import { type IdDoJogo, JOGOS } from './minijogos';

/**
 * OS JOGOS QUE A PESSOA MAIS JOGA (25/12/2026, relato dele: "tem que clicar muitos botões e procurar na lista grande"). Eles
 * viram ícones na área de trabalho do computador do quarto (TelaDoComputador.tsx), a um clique. Duas fontes, sem guardar nada
 * novo no servidor: as partidas na sala e os recordes que ele já tem (GET /api/me/mais-jogados) e, neste aparelho, cada partida
 * do Solo que começa. O que se jogou há mais tempo pesa menos (metade a cada 21 dias), para a lista acompanhar a pessoa.
 */
const MEIA_VIDA_MS = 21 * 86_400_000;
export const QUANTOS = 8;
type Pesos = Record<string, [peso: number, em: number]>;

const chaveDe = (eu: number) => `syden:mais-jogados:${eu}`;
const pesoAgora = ([peso, em]: [number, number], agora: number) => peso * 0.5 ** (Math.max(0, agora - em) / MEIA_VIDA_MS);

function ler(eu: number): Pesos {
  try {
    const p = JSON.parse(localStorage.getItem(chaveDe(eu)) ?? '{}') as Pesos;
    return p && typeof p === 'object' ? Object.fromEntries(Object.entries(p).filter(([, v]) => Array.isArray(v) && v.every(Number.isFinite))) : {};
  } catch {
    return {};
  }
}

/** Uma partida do Solo começou. */
export function anotarJogada(eu: number, jogo: IdDoJogo, agora = Date.now()) {
  const pesos = ler(eu);
  pesos[jogo] = [(pesos[jogo] ? pesoAgora(pesos[jogo], agora) : 0) + 1, agora];
  try {
    localStorage.setItem(chaveDe(eu), JSON.stringify(pesos));
  } catch {
    /* sem guardar: a lista fica só com o que o servidor sabe */
  }
}

/** Os que dão para abrir ali mesmo (os do Solo), do mais jogado ao menos. */
export function maisJogados(locais: Pesos, doServidor: Record<string, number>, agora = Date.now()): IdDoJogo[] {
  const total = (id: string) => (locais[id] ? pesoAgora(locais[id], agora) : 0) + (doServidor[id] ?? 0);
  return JOGOS.filter((j) => j.abas.includes('solo') && total(j.id) > 0)
    .map((j) => j.id)
    .sort((a, b) => total(b) - total(a))
    .slice(0, QUANTOS);
}

export function useMaisJogados(eu: number): IdDoJogo[] {
  const [lista, setLista] = useState(() => maisJogados(ler(eu), {}));
  useEffect(() => {
    let vivo = true;
    api<{ jogos: Record<string, number> }>('/api/me/mais-jogados')
      .then((r) => vivo && setLista(maisJogados(ler(eu), r.jogos)))
      .catch(() => {});
    return () => {
      vivo = false;
    };
  }, [eu]);
  return lista;
}
