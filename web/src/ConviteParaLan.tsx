import { Network, X } from 'lucide-react';
import { Avatar } from './Avatar';
import { isolar } from './bidi';
import { nomeDe } from './directory';
import { useT } from './i18n';

/** O que chega a quem foi chamado para o Modo LAN pela sala de voz ('lan:convite', em server/src/modo-lan.ts). */
export interface ConviteDeLan {
  id: string;
  de: { id: number; username: string; nomeDeExibicao: string | null };
}

/**
 * O CONVITE DO MODO LAN (04/12/2026, pedido dele: "a solução ideal seria dentro da sala"): um amigo da sala de voz chamou
 * você para testar a ligação direta e jogar. O mesmo cartão do convite para a voz, no canto, sem som e sem roubar o foco.
 * Chega no aparelho em que a pessoa está (o app ou o navegador): sem link, nada abre no navegador por engano.
 */
export function ConviteParaLan({ convite, aoAceitar, aoRecusar }: { convite: ConviteDeLan; aoAceitar: () => void; aoRecusar: () => void }) {
  const t = useT();
  const quem = nomeDe(convite.de);
  return (
    <div className="convite-voz" role="status">
      <Avatar name={quem} userId={convite.de.id} size={40} />
      <div className="convite-voz-texto">
        <strong>
          <Network size={14} aria-hidden="true" /> {t('{quem} chama você para o Modo LAN', { quem: isolar(quem) })}
        </strong>
        <div className="convite-voz-botoes">
          <button type="button" className="btn-primary" onClick={aoAceitar}>
            {t('Aceitar')}
          </button>
          <button type="button" className="btn-secondary" onClick={aoRecusar}>
            {t('Agora não')}
          </button>
        </div>
      </div>
      <button type="button" className="convite-voz-fechar" aria-label={t('Fechar')} title={t('Fechar')} onClick={aoRecusar}>
        <X size={16} />
      </button>
    </div>
  );
}
