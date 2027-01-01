import { Gamepad2, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { useT } from './i18n';
import { JogoColorir } from './JogoColorir';
import { aoMudarSomDosJogos, silenciarJogos, somDosJogosMudo } from './somDosJogos';

/** A folha de um amigo, aberta pelo link '#colorir=<id>' (25/12/2026): o mesmo painel do computador do quarto, em qualquer tela. */
export function ColorirPeloLink({ socket, eu, convite, aoFechar }: { socket: Socket; eu: number; convite: string; aoFechar: () => void }) {
  const t = useT();
  const [mudo, setMudo] = useState(somDosJogosMudo);
  useEffect(() => aoMudarSomDosJogos(setMudo), []);
  return (
    <div className="minijogo-no-quarto">
      <div className="minijogo jogando-colorir" role="dialog" aria-label={t('Colorir da toca')}>
        <div className="minijogo-topo">
          <strong><Gamepad2 size={16} aria-hidden="true" /> {t('Colorir da toca')}</strong>
          <button type="button" className="icon-plain" style={{ marginInlineStart: 'auto' }} aria-label={t('Silenciar')} aria-pressed={mudo} title={t('Silenciar')} onClick={() => silenciarJogos(!mudo)}>
            {mudo ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
          </button>
          <button type="button" className="icon-plain" aria-label={t('Fechar')} title={t('Fechar')} onClick={aoFechar}><X size={18} aria-hidden="true" /></button>
        </div>
        <JogoColorir socket={socket} eu={eu} convite={convite} />
      </div>
    </div>
  );
}
