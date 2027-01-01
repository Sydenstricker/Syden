import { nomeDe } from './directory';
import { MessagesSquare, Plus, Users } from 'lucide-react';
import { Avatar } from './Avatar';
import { isUnread } from './unread';
import type { DirectChannel, UserRef } from './types';
import { useT } from './i18n';
import { resumoDaMensagem } from './MessageItem';

/**
 * A prévia da conversa na lista: o resumo da última mensagem (o texto, "GIF", a enquete, "Figurinha", "Anexo"), e só
 * "Sem mensagens ainda" quando não há mensagem nenhuma. Antes ela mostrava o texto cru, e uma conversa que terminava numa
 * figurinha ou num anexo, que não têm texto, dizia que estava vazia (relato dele, 09/11/2026); um GIF mostrava o link.
 */
function previaDaConversa(c: DirectChannel, t: ReturnType<typeof useT>): string {
  if (c.lastMessageId === null) return '';
  if (c.lastMessageFigurinha && !c.lastMessage) return t('Figurinha');
  return resumoDaMensagem({ content: c.lastMessage ?? '', anexos: c.lastMessageAnexos ?? 0, audio: c.lastMessageAudio, enquete: c.lastMessageEnquete ?? null }, t);
}

/**
 * A conversa ficou sem a outra pessoa — ou seja, a conta dela foi excluída.
 *
 * NÃO É "SÓ VOCÊ", e a diferença não é de palavra. Conversa consigo mesmo NÃO EXISTE no Syden: o
 * servidor recusa criar uma (ver `POST /api/direct`, que exige pelo menos uma outra pessoa). Então
 * quando sobra só você numa conversa, a única explicação é que a conta do outro lado sumiu.
 *
 * O rótulo antigo dizia "Só você" e deixava quem mandou mensagem esperando resposta de alguém que
 * não existe mais.
 */
export function contaExcluida(conversa: DirectChannel, selfId: number): boolean {
  return !conversa.name && conversa.members.filter((m) => m.id !== selfId).length === 0;
}

/** Nome que aparece na lista: o do grupo, ou o da outra pessoa numa conversa de dois. */
export function directName(conversa: DirectChannel, selfId: number, t: (s: string) => string): string {
  if (conversa.name) return conversa.name;
  const outros = conversa.members.filter((m) => m.id !== selfId);
  if (outros.length === 0) return t('Conta excluída');
  return outros.map((m) => nomeDe(m)).join(', ');
}

/** Quem ilustra a conversa: a outra pessoa, ou (no grupo) a primeira que não é você. */
function faceOf(conversa: DirectChannel, selfId: number): UserRef | undefined {
  return conversa.members.find((m) => m.id !== selfId) ?? conversa.members[0];
}

/**
 * Barra lateral no modo "Conversas": as conversas privadas no lugar dos canais da comunidade,
 * da mais recente para a mais antiga.
 */
export function DirectList({
  conversas,
  selectedId,
  selfId,
  onSelect,
  onNewGroup,
}: {
  conversas: DirectChannel[];
  selectedId: number | null;
  selfId: number;
  onSelect: (conversa: DirectChannel) => void;
  onNewGroup: () => void;
}) {
  const t = useT();
  return (
    <div className="channel-list">
      <div className="channel-group">
        <div className="channel-group-title">
          <span>{t('Conversas')}</span>
          <button className="icon-plain" title={t('Nova conversa em grupo')} aria-label={t('Nova conversa em grupo')} onClick={onNewGroup}>
            <Plus size={16} />
          </button>
        </div>

        {conversas.length === 0 && (
          <p className="direct-empty">
            {/* No toque não há botão direito: o caminho é a lista de pessoas e o cartão de perfil (20/11/2026). */}
            {typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
              ? t('Nenhuma conversa ainda. Toque em alguém na lista de pessoas da comunidade e escolha "Enviar mensagem".')
              : t('Nenhuma conversa ainda. Clique com o botão direito em alguém da comunidade e escolha "Enviar mensagem".')}
          </p>
        )}

        {conversas.map((conversa) => {
          const face = faceOf(conversa, selfId);
          const grupo = conversa.members.length > 2;
          const nova = isUnread(conversa) && conversa.id !== selectedId;
          return (
            <button
              key={conversa.id}
              className={`direct-row${conversa.id === selectedId ? ' active' : ''}${nova ? ' unread' : ''}`}
              onClick={() => onSelect(conversa)}
            >
              {grupo ? (
                <span className="direct-group-icon">
                  <Users size={18} />
                </span>
              ) : (
                <Avatar name={face ? nomeDe(face) : '?'} userId={face?.id} size={32} />
              )}
              <span className="direct-info">
                <span className="direct-name">{directName(conversa, selfId, t)}</span>
                <span className="direct-preview">
                  {previaDaConversa(conversa, t) ||
                    (grupo ? t('{n} pessoas', { n: conversa.members.length }) : conversa.lastMessageId === null ? t('Sem mensagens ainda') : '')}
                </span>
              </span>
              {nova && <span className="direct-row-dot" aria-label={t('mensagem nova')} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Botão do topo da coluna de comunidades que abre as conversas privadas. */
export function DirectRailButton({ active, unread, onClick }: { active: boolean; unread: number; onClick: () => void }) {
  const t = useT();
  return (
    <button
      className={`rail-item rail-action direct-rail${active ? ' active' : ''}`}
      title={
        unread === 1
          ? t('Conversas (1 com mensagem nova)')
          : unread > 0
            ? t('Conversas ({n} com mensagem nova)', { n: unread })
            : t('Conversas')
      }
      aria-label={
        unread === 1
          ? t('Conversas, 1 com mensagem nova')
          : unread > 0
            ? t('Conversas, {n} com mensagem nova', { n: unread })
            : t('Conversas')
      }
      aria-current={active}
      onClick={onClick}
    >
      <MessagesSquare size={20} />
      {unread > 0 && <span className="direct-unread">{unread > 9 ? '9+' : unread}</span>}
    </button>
  );
}
