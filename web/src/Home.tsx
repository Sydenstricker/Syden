import { ExternalLink, Gamepad2, Lightbulb, Network, Send, Volume2 } from 'lucide-react';
import { Mascote } from './Mascote';
import { emOrdemAlfabetica, FicharioDeGeneros, naFicha, useFicha } from './FicharioDeGeneros';
import { type IdDoJogo, JOGOS, JOGOS_PARA_BAIXAR, nomeDoIdioma, pedirParaAbrirAoEntrar, sitesParaMim, usarMinijogoSolo } from './minijogos';
import { PainelDoMinijogo } from './Minijogo';
import type { Socket } from 'socket.io-client';
import { SiteEmbutido } from './SiteEmbutido';
import { type CSSProperties, type FormEvent, useRef, useState } from 'react';
import monitorUrl from './assets/quarto/monitor.png';
import { TelaDoComputador } from './TelaDoComputador';
import { api } from './api';
import { nomeDe, useDirectory } from './directory';
import { getTheme, toggleTheme } from './theme';
import type { Channel, Community, VoiceMember } from './types';
import { Farol, atividadeAgora } from './Farol';
import { type AcoesDoQuarto, Quarto } from './Quarto';
import { Trofeus } from './Trofeus';
import { CorticaDeAvisos } from './CorticaDeAvisos';
import { usarCenaNova } from './cenaNova';
import { ENDERECO_DO_QUARTO, type EstadoNoQuarto, QuartoNovo } from './QuartoNovo';
import { CapaDoJogo } from './CapasDosJogos';
import { QuartoComEstilo } from './QuartoComEstilo';
import { loadMyStatus } from './presenceStatus';
import { idiomaAtual, useT } from './i18n';
import { IconeDeHud } from './iconesDeHud';

// Tela inicial do Syden: o quarto do coelho (Quarto.tsx). Um lugar para chegar, dar uma olhada no que mudou e cutucar
// o coelho antes de entrar numa sala. Os objetos não são enfeite: cada um leva a uma parte de verdade do app. Até
// 08/10/2026 era a vila, que saiu do projeto em 17/10/2026.

/**
 * A caixa de ideias da vila. Por baixo não existe caixa nenhuma: o que a pessoa escreve vira uma
 * mensagem privada para quem cuida do Syden, na mesma conversa de sempre — assim ele lê no lugar em que
 * já lê tudo, e pode responder ali mesmo.
 */
function CaixaDeIdeias({ souODono }: { souODono: boolean }) {
  const t = useT();
  const { members } = useDirectory();
  const dono = [...members.values()].find((m) => m.isOwner);
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'enviado'>('parado');
  const [erro, setErro] = useState<string | null>(null);


  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (texto.trim().length < 4) return setErro(t('Escreva um pouco mais sobre a sua ideia.'));
    setEstado('enviando');
    setErro(null);
    try {
      await api('/api/suggestions', { method: 'POST', body: { content: texto.trim() } });
      setTexto('');
      setEstado('enviado');
    } catch (e) {
      setErro((e as Error).message);
      setEstado('parado');
    }
  }

  // Quem RECEBE as ideias não manda ideia a si mesmo: para ele a caixa fica como demonstração, para
  // saber o que os amigos veem aqui e por onde as ideias chegam.
  if (souODono) {
    return (
      <section className="ideias exemplo" aria-label={t('Caixa de ideias (como os outros veem)')}>
        <h2>
          <Lightbulb size={20} aria-hidden="true" />
          {t('Sentiu falta de algo no Syden?')}
        </h2>
        <form onSubmit={(e) => e.preventDefault()} aria-hidden="true">
          <textarea rows={3} placeholder={t('Seria bom se…')} disabled />
          <div className="ideias-rodape">
            <span className="ideias-conta" />
            <button type="button" disabled>
              <Send size={16} aria-hidden="true" />
              {t('Enviar')}
            </button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="ideias" aria-label={t('Sugestões de melhoria')}>
      <h2>
        <Lightbulb size={20} aria-hidden="true" />
        {t('Sentiu falta de algo no Syden?')}
      </h2>
      <p className="ideias-lead">
        {t('Conte aqui, para {nome} poder implementar. A resposta chega na conversa privada.', { nome: dono ? nomeDe(dono) : t('quem cuida do Syden') })}
      </p>
      {estado === 'enviado' ? (
        <div className="ideias-obrigado">
          <p>{t('Chegou. Obrigado!')}</p>
          <button onClick={() => setEstado('parado')}>{t('Mandar outra')}</button>
        </div>
      ) : (
        <form onSubmit={enviar}>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={1500}
            rows={3}
            placeholder={t('Seria bom se…')}
            aria-label={t('Sua ideia')}
          />
          <div className="ideias-rodape">
            <span className="ideias-conta">{texto.length > 0 && `${texto.length}/1500`}</span>
            <button type="submit" disabled={estado === 'enviando'}>
              <Send size={16} aria-hidden="true" />
              {estado === 'enviando' ? t('Enviando…') : t('Enviar')}
            </button>
          </div>
          {erro && <p className="form-error">{erro}</p>}
        </form>
      )}
    </section>
  );
}

/** A hora da cena: de noite o quarto é o da noite; de dia, a nuance segue o relógio. */
type Periodo = 'manha' | 'tarde' | 'entardecer' | 'noite';

/** De dia a cena segue o relógio; se já for noite pelo relógio, mostra a tarde. */
function periodoClaro(): Periodo {
  const hora = new Date().getHours();
  if (hora >= 6 && hora < 12) return 'manha';
  if (hora >= 12 && hora < 17) return 'tarde';
  return 'entardecer';
}

export function Home({
  comunidade,
  salas,
  naVoz,
  aoEntrar,
  aoAbrirGuardaRoupa,
  aoAbrirGraficos,
  ajustesAbertos,
  aoAbrirAmigos,
  aoExplorar,
  souODono,
  comunidades,
  vozDeTodas,
  eu,
  socket,
  aoIrParaComunidade,
  aoAbrirCanal,
}: {
  /** Nome da comunidade aberta agora, se houver. */
  comunidade?: string;
  /** As salas de voz dessa comunidade. */
  salas: Channel[];
  /** Quem está em cada sala, para a lista mostrar companhia. */
  naVoz: VoiceMember[];
  aoEntrar: (channelId: number) => void;
  aoAbrirGuardaRoupa: () => void;
  /** A engrenagem do Editar do quarto: Configurações → Gráficos. */
  aoAbrirGraficos?: () => void;
  /** As configurações (o Guarda-roupa, que o guarda-roupa do quarto abre) estão abertas: ao fechar, o quarto fecha as portas. */
  ajustesAbertos?: boolean;
  aoAbrirAmigos: () => void;
  aoExplorar: () => void;
  /** Quem cuida do Syden recebe as ideias em vez de mandar: para ele a caixa não aparece. */
  souODono: boolean;
  /** Todas as comunidades da pessoa, e quem está em chamada em cada uma: é o que acende o farol. */
  comunidades: Community[];
  vozDeTodas: Record<number, VoiceMember[]>;
  eu: number;
  /** O aviso do servidor de que a partida solo andou (a rodada que acaba sozinha). */
  socket: Socket | null;
  aoIrParaComunidade: (communityId: number) => void;
  /** A cortiça leva ao canal de avisos de onde o aviso veio. */
  aoAbrirCanal: (communityId: number, channelId: number) => void;
}) {
  const t = useT();
  // O céu segue o relógio, mas dá para mudar na mão clicando no sol — e isso troca o tema do app.
  const [periodo, setPeriodo] = useState<Periodo>(() => (getTheme() === 'light' ? periodoClaro() : 'noite'));
  const [salasAbertas, setSalasAbertas] = useState(false);
  // A cortiça abre os avisos das comunidades (23/11/2026; antes ela levava à caixa de ideias, que segue embaixo do quarto).
  const [avisosAbertos, setAvisosAbertos] = useState(false);
  const [jogosAbertos, setJogosAbertos] = useState(false);
  const [ficha, setFicha] = useFicha();
  /** Os troféus da Corrida dos coelhos, na estante de troféus do quarto (03/11/2026). */
  const [trofeusAbertos, setTrofeusAbertos] = useState(false);
  // JOGAR SOZINHO PELO COMPUTADOR DO QUARTO (24/10/2026): os jogos da aba Solo, sem entrar em sala nenhuma.
  const solo = usarMinijogoSolo(socket);
  const [soloAberto, setSoloAberto] = useState(false);
  const [soloCom, setSoloCom] = useState<IdDoJogo | null>(null);
  /** Do computador do quarto: fecha a tela dele e abre o jogo. Escolher outro troca a partida solo de antes (é uma só por pessoa). */
  const jogarSozinho = (jogo: IdDoJogo) => {
    setJogosAbertos(false);
    void (solo.partida ? solo.encerrar() : Promise.resolve()).finally(() => {
      setSoloCom(jogo);
      setSoloAberto(true);
    });
  };
  // O QUARTO NOVO, para todo mundo desde 16/10/2026; o antigo só se a página do novo não puder abrir (cenaNova.ts).
  const quarto = usarCenaNova(ENDERECO_DO_QUARTO);
  /** O jogo de parceiro aberto aqui dentro (SiteEmbutido.tsx). */
  const [siteAberto, setSiteAberto] = useState<{ nome: string; endereco: string } | null>(null);
  const ideiasRef = useRef<HTMLDivElement | null>(null);


  function alternarLuz() {
    setPeriodo(toggleTheme() === 'light' ? periodoClaro() : 'noite');
  }

  // Cada função da home mora num objeto do quarto. O computador abre os Mini-games (desde 12/10/2026). O gabinete e o
  // vaso (Plantar cenoura) ficam só como desenho até essas funções existirem: objeto que acende e não leva a lugar
  // nenhum afirmaria o que não é. O pôster também: ele abria a escolha entre OurBunny e BigChunkus, que não aparecem mais em lugar nenhum da
  // home (o coelho do quarto é o da pintura), e a escolha saiu até haver outros coelhos (09/10/2026).
  const acoes: AcoesDoQuarto = {
    fone: {
      rotulo: t('Salas'),
      sub: comunidade ? t('Converse e jogue em {nome}', { nome: comunidade }) : t('Converse e jogue'),
      onClick: () => {
        setJogosAbertos(false);
        setSalasAbertas((aberto) => !aberto);
      },
    },
    quadro: { rotulo: t('Amigos'), sub: t('Quem anda com você'), onClick: aoAbrirAmigos },
    gavetas: { rotulo: t('Guarda-roupa'), sub: t('Enfeites, sons e emojis'), onClick: aoAbrirGuardaRoupa },
    janela: { rotulo: t('Explorar'), sub: t('Entrar em outra comunidade'), onClick: aoExplorar },
    cortica: {
      rotulo: t('Avisos'),
      sub: t('O que as suas comunidades avisaram'),
      onClick: () => {
        setSalasAbertas(false);
        setJogosAbertos(false);
        setAvisosAbertos((aberto) => !aberto);
      },
    },
    abajur: { rotulo: t('Dia e noite'), onClick: alternarLuz },
    // a estante de troféus: o pódio das corridas na sala (os troféus do quarto, decisão dele de 03/11/2026)
    trofeu: { rotulo: t('Troféus'), sub: t('Os pódios e as conquistas da turma'), onClick: () => setTrofeusAbertos(true) },
    computador: {
      rotulo: t('Mini-games'),
      sub: t('Jogar com a turma'),
      onClick: () => {
        setSalasAbertas(false);
        setJogosAbertos((aberto) => !aberto);
      },
    },
  };

  const atividade = atividadeAgora(comunidades, vozDeTodas, eu);
  // O estado de verdade, para o coelho do quarto novo: em alguma chamada, ou ausente pela escolha da pessoa.
  const estadoNoQuarto: EstadoNoQuarto = Object.values(vozDeTodas).some((lista) => lista.some((m) => m.userId === eu))
    ? 'call'
    : loadMyStatus() === 'ausente'
      ? 'ausente'
      : 'atoa';

  return (
    <div className="home">
      <div className="home-cena">
        {/* (conferindo: o lugar fica guardado, sem afirmar nenhum dos dois) */}
        {/* o quarto em pixel art ou em 3D, pelo botão do canto ou por Gráficos (QuartoComEstilo.tsx, 06/11/2026) */}
        <QuartoComEstilo noite={periodo === 'noite'} acoes={acoes} estado={estadoNoQuarto} titulo={t('Início')}>
          {quarto.cena === 'nova' ? (
            <QuartoNovo noite={periodo === 'noite'} acoes={acoes} estado={estadoNoQuarto} aoFalhar={quarto.desistir} ajustesAbertos={ajustesAbertos} aoConfigurar={aoAbrirGraficos} />
          ) : quarto.cena === 'antiga' ? (
            <Quarto noite={periodo === 'noite'} acoes={acoes} />
          ) : (
            <div className="quarto-novo-caixa" aria-hidden="true">
              {/* o mascote esperando (a espera não diz qual quarto vem: só espera) */}
              <div className="quarto-novo editor-esperando">
                <Mascote nome="ocioso" tamanho={180} />
              </div>
            </div>
          )}
        </QuartoComEstilo>
        {avisosAbertos && <CorticaDeAvisos aoFechar={() => setAvisosAbertos(false)} aoAbrirCanal={aoAbrirCanal} />}
        {salasAbertas && (
          <div className="vila-painel" role="dialog" aria-label={t('Salas de voz')}>
            <header>
              <h3>{comunidade ? t('Salas de {nome}', { nome: comunidade }) : t('Salas')}</h3>
              <button className="vila-painel-fechar" aria-label={t('Fechar')} onClick={() => setSalasAbertas(false)}>
                ✕
              </button>
            </header>
            {salas.length === 0 ? (
              <p className="vila-painel-vazio">
                {comunidade ? t('Esta comunidade ainda não tem sala de voz.') : t('Entre numa comunidade para ver as salas.')}
              </p>
            ) : (
              <ul>
                {salas.map((sala) => {
                  const gente = naVoz.filter((m) => m.channelId === sala.id);
                  return (
                    <li key={sala.id}>
                      <button
                        onClick={() => {
                          setSalasAbertas(false);
                          aoEntrar(sala.id);
                        }}
                      >
                        <Volume2 size={16} aria-hidden="true" />
                        <span className="vila-sala-nome">{sala.name}</span>
                        <span className={`vila-sala-gente${gente.length > 0 ? ' cheia' : ''}`}>
                          {gente.length === 0 ? t('vazia') : gente.map((g) => nomeDe(g)).join(', ')}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
        {jogosAbertos && (
          // A TELA DO COMPUTADOR (pedido dele, 10/11/2026: "eu clico através de um PC no quarto"): a lista aparece dentro
          // do MESMO monitor que está na mesa (a moldura é um 9-slice, feita por código: e2e/pixel-art/monitor/escuro.mjs). Dentro, a área de
          // trabalho retrô (TelaDoComputador.tsx, 11/11/2026): o ícone Mini-games abre a lista numa janela. Só aqui: o fliperama do salão e o
          // botão da sala abrem o painel de sempre. Abaixo de 480 px a moldura afina para 1 px por pixel.
          <div
            className="monitor-do-quarto"
            role="dialog"
            aria-label={t('Mini-games')}
            style={{ '--monitor': `url(${monitorUrl})` } as CSSProperties}
          >
            <TelaDoComputador
              aoDesligar={() => setJogosAbertos(false)}
              aoAbrirTrofeus={() => {
                setJogosAbertos(false);
                setTrofeusAbertos(true);
              }}
              escutarEsc={!siteAberto}
              eu={eu}
              aoJogar={jogarSozinho}
            >
            {/* Sozinho, aqui mesmo: a partida é só sua, e não precisa de sala nem de chamada. */}
            <section className="jogos-do-syden jogos-solo">
              <h4>
                <IconeDeHud nome="singleplayer" /> {t('Solo')}
              </h4>
              <FicharioDeGeneros jogos={JOGOS.filter((jogo) => jogo.abas.includes('solo')).map((j) => j.id)} ficha={ficha} aoEscolher={setFicha} />
              <ul>
                {emOrdemAlfabetica(naFicha(JOGOS.filter((jogo) => jogo.abas.includes('solo')), ficha), t).map((jogo) => (
                  <li key={jogo.id}>
                    <button
                      title={t(jogo.dica)}
                      onClick={() => jogarSozinho(jogo.id)}
                    >
                      <CapaDoJogo jogo={jogo.id} />
                      <span className="vila-sala-nome">{t(jogo.nome)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
            <section className="jogos-do-syden">
              <h4>
                <IconeDeHud nome="multiplayer" /> {t('Na sala de voz, com a turma')}
              </h4>
              <p>{emOrdemAlfabetica(JOGOS.filter((jogo) => jogo.abas.includes('coletivo')), t).map((jogo) => t(jogo.nome)).join(' · ')}</p>
              {salas.length === 0 ? (
                <p className="vila-painel-vazio">
                  {comunidade ? t('Esta comunidade ainda não tem sala de voz.') : t('Entre numa comunidade para ver as salas.')}
                </p>
              ) : (
                <>
                  <p className="jogos-escolha">{t('Escolha a sala para jogar com a turma:')}</p>
                  <ul>
                    {salas.map((sala) => {
                      const gente = naVoz.filter((m) => m.channelId === sala.id);
                      return (
                        <li key={sala.id}>
                          <button
                            onClick={() => {
                              setJogosAbertos(false);
                              pedirParaAbrirAoEntrar(sala.id);
                              aoEntrar(sala.id);
                            }}
                          >
                            <Volume2 size={16} aria-hidden="true" />
                            <span className="vila-sala-nome">{sala.name}</span>
                            <span className={`vila-sala-gente${gente.length > 0 ? ' cheia' : ''}`}>
                              {gente.length === 0 ? t('vazia') : gente.map((g) => nomeDe(g)).join(', ')}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
            {/* Os de fora: sem anúncio (medido em 07/10/2026). Os que deixam ser embutidos rodam aqui dentro, depois
                do clique (SiteEmbutido.tsx); os outros abrem no navegador, e quem joga transmite. */}
            <section className="jogos-de-fora">
              <h4>{t('Para jogar fora e transmitir')}</h4>
              <ul>
                {sitesParaMim().map((site) => {
                  const conteudo = (
                    <>
                      {site.embutir ? <Gamepad2 size={14} aria-hidden="true" /> : <ExternalLink size={14} aria-hidden="true" />}
                      <span className="vila-sala-nome">{site.nome}</span>
                      <span className="vila-sala-gente">
                        {t(site.dica)}
                        {/* O site de uma língua só aparece para todo mundo, com o nome da língua (decisão dele). */}
                        {site.idioma && !idiomaAtual().startsWith(site.idioma) && (
                          <span className="jogos-idioma"> · {nomeDoIdioma(site.idioma, idiomaAtual())}</span>
                        )}
                      </span>
                    </>
                  );
                  return (
                    <li key={site.endereco}>
                      {site.embutir ? (
                        <button type="button" onClick={() => setSiteAberto(site)}>
                          {conteudo}
                        </button>
                      ) : (
                        <a href={site.endereco} target="_blank" rel="noopener noreferrer">
                          {conteudo}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
            {/* Os jogos de computador livres e de graça (JOGOS_PARA_BAIXAR): a página oficial de baixar, fora do Syden. */}
            <section className="jogos-de-fora">
              <h4>{t('Para baixar e jogar junto')}</h4>
              <ul>
                {JOGOS_PARA_BAIXAR.map((jogo) => (
                  <li key={jogo.endereco}>
                    <a href={jogo.endereco} target="_blank" rel="noopener noreferrer">
                      <ExternalLink size={14} aria-hidden="true" />
                      <span className="vila-sala-nome">{jogo.nome}</span>
                      <span className="vila-sala-gente">{t(jogo.dica)}</span>
                    </a>
                  </li>
                ))}
                {/* O Modo LAN (modoLan.ts): por enquanto, o teste da ligação direta entre dois amigos. Abre pelo endereço, como o link do amigo. */}
                <li>
                  <button type="button" onClick={() => (window.location.hash = '#modo-lan')}>
                    <Network size={14} aria-hidden="true" />
                    <span className="vila-sala-nome">{t('Modo LAN')}</span>
                    <span className="vila-sala-gente">{t('Teste: liga o seu computador direto ao de um amigo')}</span>
                  </button>
                </li>
              </ul>
            </section>
            </TelaDoComputador>
          </div>
        )}
      </div>

      <Farol atividade={atividade} aoIr={aoIrParaComunidade} />
      {trofeusAbertos && <Trofeus aoFechar={() => setTrofeusAbertos(false)} />}
      {siteAberto && <SiteEmbutido nome={siteAberto.nome} endereco={siteAberto.endereco} aoFechar={() => setSiteAberto(null)} />}
      {soloAberto && (
        <div className="minijogo-no-quarto">
          <PainelDoMinijogo
            key={soloCom ?? 'estante'}
            partida={solo.partida}
            eu={eu}
            podeEncerrar
            aoComecar={(jogo, escolhas) => solo.comecar(jogo, escolhas)}
            aoAgir={solo.agir}
            aoEncerrar={solo.encerrar}
            aoResponder={async () => {}}
            aoLargar={async () => {}}
            aoFechar={() => {
              setSoloAberto(false);
              setSoloCom(null);
            }}
            socket={socket}
            channelId={0}
            aoAbrirSite={(site) => {
              setSoloAberto(false);
              setSiteAberto(site);
            }}
            soSolo
            comecarCom={soloCom}
          />
        </div>
      )}


      <div ref={ideiasRef}>
        <CaixaDeIdeias souODono={souODono} />
      </div>
    </div>
  );
}
