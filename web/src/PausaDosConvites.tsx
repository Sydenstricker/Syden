import { useEffect, useState } from 'react';
import { api } from './api';
import { idiomaAtual, useT } from './i18n';

/**
 * A PAUSA DOS CONVITES (01/01/2027, pedido dele), em Configurações → Membros, para quem administra: fecha a porta por um
 * tempo ou até reabrir, e diz com quanta gente em 10 minutos o Syden a fecha sozinho, por 1 hora. Os limites são os de
 * server/src/pausa-dos-convites.ts.
 */
const LIMITES = [0, 10, 20, 50];

interface Estado {
  /** Até quando (ISO); ano 9999: até reabrir. Null: abertos. */
  ate: string | null;
  limite: number;
}

export function PausaDosConvites({ communityId }: { communityId: number }) {
  const t = useT();
  const [estado, setEstado] = useState<Estado | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const url = `/api/communities/${communityId}/pausa-dos-convites`;

  useEffect(() => {
    setEstado(null);
    api<Estado>(url).then(setEstado, (e) => setErro((e as Error).message));
  }, [url]);

  async function mudar(body: { pausa?: string | null; limite?: number }) {
    setOcupado(true);
    setErro(null);
    try {
      setEstado(await api<Estado>(url, { method: 'PUT', body }));
    } catch (e) {
      setErro((e as Error).message);
    }
    setOcupado(false);
  }

  if (!estado) return erro ? <p className="form-error">{erro}</p> : null;
  const pausado = estado.ate !== null;
  return (
    <div className={`pausa-dos-convites${pausado ? ' pausada' : ''}`}>
      <p role="status">
        <strong>{pausado ? t('Convites em pausa') : t('Convites abertos')}</strong>{' '}
        {!pausado
          ? t('Quem tem um link de convite entra.')
          : estado.ate!.startsWith('9999')
            ? t('Ninguém entra por convite até você reabrir.')
            : t('Ninguém entra por convite até {hora}.', { hora: new Date(estado.ate!).toLocaleString(idiomaAtual(), { dateStyle: 'short', timeStyle: 'short' }) })}
      </p>
      {erro && <p className="form-error">{erro}</p>}
      <div className="pausa-dos-convites-botoes">
        {pausado ? (
          <button type="button" className="btn-primary" disabled={ocupado} onClick={() => void mudar({ pausa: null })}>
            {t('Reabrir os convites')}
          </button>
        ) : (
          (
            [
              ['1h', t('Pausar por 1 hora')],
              ['1d', t('Pausar por 1 dia')],
              ['reabrir', t('Pausar até eu reabrir')],
            ] as const
          ).map(([pausa, nome]) => (
            <button key={pausa} type="button" className="btn-secondary" disabled={ocupado} onClick={() => void mudar({ pausa })}>
              {nome}
            </button>
          ))
        )}
      </div>
      <label>
        {t('Pausar sozinho por 1 hora quando entrar muita gente')}
        <select value={estado.limite} disabled={ocupado} onChange={(e) => void mudar({ limite: Number(e.target.value) })}>
          {LIMITES.map((n) => (
            <option key={n} value={n}>
              {n === 0 ? t('Desligado') : t('{n} pessoas em 10 minutos', { n })}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
