import { Link2, Network } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { Avatar } from './Avatar';
import { nomeDe } from './directory';
import { IconButton } from './IconButton';
import { abrirModoLan } from './modoLan';
import { useT } from './i18n';
import type { VoiceMember } from './types';

/**
 * O MODO LAN NA SALA DE VOZ (04/12/2026, pedido dele, depois do primeiro teste entre duas casas: o link abriu no
 * navegador em vez do app, e o amigo fechou a janela ao ir mandá-lo; "a solução ideal seria dentro da sala"). O botão da
 * barra lista quem está NESTA sala e é amigo aceito; um clique chama a pessoa, e o convite chega no aparelho em que ela
 * está (ConviteParaLan.tsx). O link continua no fim da lista, para quem não está na sala.
 */
export function BotaoModoLan({ members, eu }: { members: VoiceMember[]; eu: number }) {
  const t = useT();
  const [aberto, setAberto] = useState(false);
  const [amigos, setAmigos] = useState<Set<number> | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    let vivo = true;
    setAmigos(null);
    api<{ amigos: { userId: number; situacao: 'pendente' | 'aceita' }[] }>('/api/amigos')
      .then((r) => vivo && setAmigos(new Set(r.amigos.filter((a) => a.situacao === 'aceita').map((a) => a.userId))))
      .catch(() => vivo && setAmigos(new Set()));
    const fora = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setAberto(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('pointerdown', fora);
    window.addEventListener('keydown', esc);
    return () => {
      vivo = false;
      window.removeEventListener('pointerdown', fora);
      window.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  const daSala = members.filter((m) => m.userId !== eu);
  const chamaveis = amigos ? daSala.filter((m) => amigos.has(m.userId)) : [];

  return (
    <div className="mais-anchor" ref={ref}>
      <IconButton label={t('Modo LAN')} active={aberto} onClick={() => setAberto(!aberto)}>
        <Network />
      </IconButton>
      {aberto && (
        <div className="lan-na-sala" role="menu" aria-label={t('Modo LAN')}>
          <p className="lan-na-sala-titulo">{t('Chamar para o Modo LAN')}</p>
          {amigos === null && <p className="lan-na-sala-nota">{t('Carregando…')}</p>}
          {amigos !== null && chamaveis.length === 0 && (
            <p className="lan-na-sala-nota">{t('Ninguém nesta sala é seu amigo aceito.')}</p>
          )}
          {chamaveis.map((m) => {
            const nome = nomeDe(m);
            return (
              <button
                key={m.userId}
                type="button"
                role="menuitem"
                onClick={() => {
                  setAberto(false);
                  abrirModoLan({ papel: 'dono', para: { id: m.userId, nome } });
                }}
              >
                <Avatar name={nome} userId={m.userId} size={24} /> {nome}
              </button>
            );
          })}
          <button
            type="button"
            role="menuitem"
            className="lan-na-sala-link"
            onClick={() => {
              setAberto(false);
              abrirModoLan({ papel: 'dono' });
            }}
          >
            <Link2 size={16} aria-hidden="true" /> {t('Por link')}
          </button>
        </div>
      )}
    </div>
  );
}
