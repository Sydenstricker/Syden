import { Copy, Gamepad2, Keyboard, Network, ShieldAlert, UserPlus, Volume2, VolumeX, X } from 'lucide-react';
import { Fragment, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { lerControle } from './controleDosJogos';
import { desktopBridge } from './desktop';
import { captureAppAudio } from './screenAudio';
import { CONTROLE_EM_TECLAS, controleDoTeclado, EVENTO_DO_LUGAR, type EstadoDoLan, type Jogador, MAXIMO_DE_AMIGOS, MedidaDoLan, type PedidoDoLan, resultadoEmTexto, TECLAS_DO_EMULADOR, TECLAS_DOS_JOGADORES, teclasDoControle, type TipoDoJogo, transmitirParaTodos } from './modoLan';
import { somDaPagina } from './somDoLan';
import { useT } from './i18n';

// A Corrida só carrega quando o anfitrião começa a jogar (o pedaço dela é grande).
const CorridaContraRobos = lazy(() => import('./JogoCorrida').then((m) => ({ default: m.CorridaContraRobos })));

/** Um lugar do anfitrião: um amigo, com a ligação direta dele (até 3: 4 pessoas com o anfitrião). */
interface Lugar {
  chave: number;
  medida: MedidaDoLan;
  estado: EstadoDoLan;
}

/** O nome do amigo de um lugar, quando já se sabe. */
const nomeDoLugar = (e: EstadoDoLan) => ('outro' in e ? e.outro : e.fase === 'esperando' ? e.para : null);

/**
 * O MODO LAN, a janela (a lógica e o porquê em modoLan.ts). Abre pelo endereço: '#modo-lan' para quem abre a sala (o
 * botão na lista "Para baixar e jogar junto" do computador do quarto), '#lan=<id>' para o amigo que recebeu o link, e pelo
 * botão da sala de voz. ATÉ 4 PESSOAS (06/12/2026): o anfitrião tem até 3 LUGARES, cada um com a ligação direta de um amigo;
 * chamar mais alguém pela sala de voz com a janela aberta acrescenta um lugar (EVENTO_DO_LUGAR).
 */
export function ModoLan({ socket, eu, pedido, aoFechar }: { socket: Socket; eu: number; pedido: PedidoDoLan; aoFechar: () => void }) {
  const t = useT();
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const lugaresRef = useRef<Lugar[]>([]);
  lugaresRef.current = lugares;
  const proxima = useRef(0);
  const idDoConvite = pedido.papel === 'convidado' ? pedido.id : undefined;
  const para = pedido.papel === 'dono' ? pedido.para : undefined;
  const paraId = para?.id;
  const paraNome = para?.nome;
  /** O jogo: no anfitrião, a Corrida rodando ou a janela do emulador; no convidado, a imagem que chega. */
  const [jogando, setJogando] = useState(false);
  const [video, setVideo] = useState<MediaStream | null>(null);
  const [meuJogador, setMeuJogador] = useState<Jogador | null>(2);
  const [tipo, setTipo] = useState<TipoDoJogo>('corrida');
  const [comEmulador, setComEmulador] = useState(false);
  const [avisoDoLugar, setAvisoDoLugar] = useState<string | null>(null);
  useEffect(() => {
    void desktopBridge?.lan?.disponivel().then(setComEmulador).catch(() => {});
  }, []);

  /** Abre um lugar (o primeiro cria o grupo; os outros entram nele). */
  const abrirLugar = useCallback(
    (comQuem?: { id: number; nome: string }, grupo?: string, idParaEntrar?: string) => {
      const chave = ++proxima.current;
      const m = new MedidaDoLan(socket, pedido.papel, (estado) => setLugares((ls) => ls.map((l) => (l.chave === chave ? { ...l, estado } : l))));
      m.aoJogo = (ativo, v, qual, jogador) => {
        setTipo(qual);
        setJogando(ativo);
        setVideo(ativo ? v : null);
        setMeuJogador(jogador);
      };
      setLugares((ls) => [...ls, { chave, medida: m, estado: { fase: 'abrindo' } }]);
      void m.comecar(idParaEntrar, comQuem, grupo);
      return m;
    },
    [socket, pedido.papel],
  );

  useEffect(() => {
    const m = abrirLugar(paraId !== undefined && paraNome !== undefined ? { id: paraId, nome: paraNome } : undefined, undefined, idDoConvite);
    return () => {
      m.fechar();
      for (const l of lugaresRef.current) l.medida.fechar();
      setLugares([]);
    };
  }, [abrirLugar, idDoConvite, paraId, paraNome]);

  const grupo = pedido.papel === 'dono' ? (lugares[0]?.medida.sala || null) : null;
  const cabeMais = pedido.papel === 'dono' && !!grupo && lugares.length < MAXIMO_DE_AMIGOS;

  const chamarMais = useCallback(
    (comQuem?: { id: number; nome: string }) => {
      setAvisoDoLugar(null);
      if (!grupo) return;
      if (lugaresRef.current.length >= MAXIMO_DE_AMIGOS) return setAvisoDoLugar(t('O Modo LAN já tem 4 pessoas.'));
      if (comQuem && lugaresRef.current.some((l) => nomeDoLugar(l.estado) === comQuem.nome)) return setAvisoDoLugar(t('{nome} já está no Modo LAN.', { nome: comQuem.nome }));
      abrirLugar(comQuem, grupo);
    },
    [abrirLugar, grupo, t],
  );

  // Chamar mais alguém pela sala de voz com a janela aberta: mais um lugar, no mesmo grupo.
  useEffect(() => {
    if (pedido.papel !== 'dono') return;
    const aoPedir = (e: Event) => chamarMais((e as CustomEvent<{ id: number; nome: string }>).detail);
    window.addEventListener(EVENTO_DO_LUGAR, aoPedir);
    return () => window.removeEventListener(EVENTO_DO_LUGAR, aoPedir);
  }, [chamarMais, pedido.papel]);

  const tirar = (chave: number) => {
    const l = lugaresRef.current.find((x) => x.chave === chave);
    if (!l || lugaresRef.current[0]?.chave === chave) return;
    l.medida.fechar();
    setLugares((ls) => ls.filter((x) => x.chave !== chave));
  };

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !jogando && aoFechar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aoFechar, jogando]);

  const prontos = lugares.filter((l) => l.estado.fase === 'pronto' && l.estado.resultado.direto);
  const medidasProntas = prontos.map((l) => l.medida);
  const nomesProntos = prontos.map((l) => nomeDoLugar(l.estado) ?? '');
  const parar = () => {
    for (const l of lugaresRef.current) l.medida.pararJogo();
    setJogando(false);
  };
  const unico = lugares[0];

  return (
    // Fora do jogo, a janela NÃO prende o resto do Syden: dá para ir à conversa colar o link com ela aberta.
    <div className={jogando ? 'dialog-backdrop' : 'dialog-backdrop modo-lan-fundo'}>
      <div className={jogando ? 'dialog modo-lan jogando' : 'dialog modo-lan'} role="dialog" aria-label={t('Modo LAN')} onClick={(e) => e.stopPropagation()}>
        <h2>
          <Network size={20} aria-hidden="true" /> {t('Modo LAN')} <span className="modo-lan-selo">{t('teste')}</span>
        </h2>
        <p className="modo-lan-nota">{t('Mede se o seu computador e o de um amigo conseguem se ligar direto, sem passar pelo servidor, e com que atraso.')}</p>

        {!jogando &&
          lugares.map((l, i) => (
            <div key={l.chave} className={lugares.length > 1 ? 'modo-lan-lugar' : undefined}>
              {lugares.length > 1 && (
                <div className="modo-lan-lugar-topo">
                  <span>{t('Jogador {n}', { n: i + 2 })}</span>
                  {i > 0 && (
                    <button type="button" className="btn-icon" onClick={() => tirar(l.chave)} aria-label={t('Tirar do Modo LAN')} title={t('Tirar do Modo LAN')}>
                      <X size={14} />
                    </button>
                  )}
                </div>
              )}
              <VistaDoLugar estado={l.estado} papel={pedido.papel} />
            </div>
          ))}

        {!jogando && cabeMais && (
          <div className="modo-lan-mais">
            <button type="button" className="btn-secondary" onClick={() => chamarMais()}>
              <UserPlus size={14} aria-hidden="true" /> {t('Mais um lugar (por link)')}
            </button>
            <p className="modo-lan-nota">{t('Até 4 pessoas: você e mais 3. Pela sala de voz, o botão do Modo LAN chama mais alguém.')}</p>
          </div>
        )}
        {avisoDoLugar && <p className="modo-lan-ruim" role="alert">{avisoDoLugar}</p>}

        {pedido.papel === 'dono' && !jogando && prontos.length > 0 && (
          <>
            <button type="button" className="btn-primary modo-lan-jogar" onClick={() => { setTipo('corrida'); setJogando(true); }}>
              <Gamepad2 size={16} aria-hidden="true" /> {t('Jogar a Corrida juntos')}
            </button>
            {prontos.length > 1 && <p className="modo-lan-nota">{t('Na Corrida, {nome} dirige e os outros assistem.', { nome: nomesProntos[0] })}</p>}
            {comEmulador && (
              <button type="button" className="btn-secondary modo-lan-jogar" onClick={() => { setTipo('emulador'); setJogando(true); }}>
                <Keyboard size={16} aria-hidden="true" /> {t('Jogar um emulador juntos')}
              </button>
            )}
          </>
        )}
        {pedido.papel === 'convidado' && !jogando && unico?.estado.fase === 'pronto' && unico.estado.resultado.direto && (
          <p className="modo-lan-nota">{t('Quando {nome} começar a Corrida, a imagem aparece aqui e você dirige.', { nome: unico.estado.outro })}</p>
        )}

        {jogando && pedido.papel === 'dono' && medidasProntas.length > 0 && tipo === 'emulador' && (
          <EmuladorJunto medidas={medidasProntas} nomes={nomesProntos} papel="dono" jogador={null} video={null} aoParar={parar} />
        )}
        {jogando && pedido.papel === 'dono' && medidasProntas.length > 0 && tipo === 'corrida' && (
          <JogoJunto medidas={medidasProntas} nomes={nomesProntos} papel="dono" eu={eu} jogador={null} video={null} aoParar={parar} />
        )}
        {jogando && pedido.papel === 'convidado' && unico && tipo === 'emulador' && (
          <EmuladorJunto medidas={[unico.medida]} nomes={[nomeDoLugar(unico.estado) ?? '']} papel="convidado" jogador={meuJogador} video={video} aoParar={parar} />
        )}
        {jogando && pedido.papel === 'convidado' && unico && tipo === 'corrida' && (
          <JogoJunto medidas={[unico.medida]} nomes={[nomeDoLugar(unico.estado) ?? '']} papel="convidado" eu={eu} jogador={meuJogador} video={video} aoParar={parar} />
        )}

        <p className="modo-lan-nota">{t('Para ver os endereços de verdade, o navegador pede o microfone. Nada é gravado.')}</p>
        <div className="dialog-actions">
          <button type="button" className="link-button" onClick={aoFechar}>
            {t('Fechar')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** O que se sabe de um lugar: esperando, ligando, medindo, o resultado ou o erro. */
function VistaDoLugar({ estado, papel }: { estado: EstadoDoLan; papel: 'dono' | 'convidado' }) {
  const t = useT();
  const [copiado, setCopiado] = useState<'link' | 'resultado' | null>(null);
  const copiar = (texto: string, qual: 'link' | 'resultado') => {
    void navigator.clipboard?.writeText(texto).then(() => {
      setCopiado(qual);
      setTimeout(() => setCopiado(null), 2000);
    });
  };
  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  void papel;
  return (
    <>
      {estado.fase === 'abrindo' && <p role="status">{t('Preparando…')}</p>}

      {estado.fase === 'esperando' && estado.para && (
        <p role="status">{t('Convite mandado a {nome}. Quando aceitar, a medida começa sozinha.', { nome: estado.para })}</p>
      )}

      {estado.fase === 'esperando' && !estado.para && (
        <>
          <p>{t('Mande este link a um amigo. Quando ele abrir, a medida começa sozinha.')}</p>
          <div className="modo-lan-link">
            <input readOnly value={estado.link} aria-label={t('Link do Modo LAN')} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn-secondary" onClick={() => copiar(estado.link, 'link')}>
              <Copy size={14} aria-hidden="true" /> {copiado === 'link' ? t('Copiado') : t('Copiar')}
            </button>
          </div>
          <p className="modo-lan-nota">{t('Só amigos aceitos podem entrar. Deixe esta janela aberta.')}</p>
        </>
      )}

      {estado.fase === 'conectando' && <p role="status">{t('Ligando direto com {nome}…', { nome: estado.outro })}</p>}

      {estado.fase === 'medindo' && (
        <p role="status">
          {estado.etapa === 'atraso' ? t('Medindo o atraso com {nome}…', { nome: estado.outro }) : t('Medindo quanto dá para mandar…')}
        </p>
      )}

      {estado.fase === 'pronto' && (
        <>
          <p className={estado.resultado.direto ? 'modo-lan-bom' : 'modo-lan-ruim'}>
            {estado.resultado.direto
              ? estado.resultado.via === 'ipv6'
                ? t('Ligou direto com {nome}, por IPv6.', { nome: estado.outro })
                : estado.resultado.via === 'rede'
                  ? t('Ligou direto com {nome}, pela mesma rede.', { nome: estado.outro })
                  : t('Ligou direto com {nome}, por IPv4.', { nome: estado.outro })
              : t('Não ligou direto com {nome}.', { nome: estado.outro })}
          </p>
          <dl className="modo-lan-numeros">
            <dt>{t('Atraso de ida e volta')}</dt>
            <dd>{ms(estado.resultado.rttMediana)}</dd>
            <dt>{t('Nos piores momentos')}</dt>
            <dd>{ms(estado.resultado.rttP95)}</dd>
            <dt>{t('Variação')}</dt>
            <dd>{ms(estado.resultado.variacao)}</dd>
            <dt>{t('Pacotes perdidos')}</dt>
            <dd>{estado.resultado.perdidos === null ? '—' : `${(estado.resultado.perdidos * 100).toFixed(1)}%`}</dd>
            <dt>{t('Envio de quem abriu')}</dt>
            <dd>{estado.resultado.envio === null ? '—' : t('pelo menos {n} Mbps', { n: estado.resultado.envio.toFixed(1) })}</dd>
          </dl>
          <button type="button" className="btn-secondary" onClick={() => copiar(resultadoEmTexto(estado.outro, estado.resultado, estado.minhaRede), 'resultado')}>
            <Copy size={14} aria-hidden="true" /> {copiado === 'resultado' ? t('Copiado') : t('Copiar o resultado')}
          </button>
        </>
      )}

      {estado.fase === 'falhou' && (
        <>
          <p className="modo-lan-ruim">{t('Não deu para ligar direto com {nome}.', { nome: estado.outro })}</p>
          <ul className="modo-lan-rede">
            <li>{estado.minhaRede.ipv6 ? t('Seu computador tem IPv6.') : t('Seu computador não tem IPv6.')}</li>
            <li>{estado.minhaRede.stun ? t('O servidor achou o seu endereço de fora.') : t('O servidor não achou o seu endereço de fora.')}</li>
            {!estado.minhaRede.enderecosReais && <li>{t('O navegador escondeu os endereços: libere o microfone e tente de novo.')}</li>}
          </ul>
        </>
      )}

      {estado.fase === 'saiu' && <p>{t('{nome} saiu antes de terminar.', { nome: estado.outro })}</p>}

      {estado.fase === 'recusou' && <p>{t('{nome} disse agora não.', { nome: estado.outro })}</p>}

      {estado.fase === 'erro' && (
        <p className="modo-lan-ruim" role="alert">
          {estado.motivo === 'amigo'
            ? t('O Modo LAN é só entre amigos aceitos.')
            : estado.motivo === 'voce'
              ? t('Este link é seu: mande a um amigo.')
              : estado.motivo === 'sala'
                ? t('Este link não vale mais. Peça um novo.')
                : estado.motivo === 'cheia'
                  ? t('O Modo LAN já tem 4 pessoas.')
                  : estado.motivo === 'ja'
                    ? t('Esta pessoa já está no Modo LAN.')
                    : t('Não deu para abrir o Modo LAN agora. Tente de novo.')}
        </p>
      )}
    </>
  );
}

/**
 * O TESTE DE JOGAR JUNTO (o passo 1 do Modo LAN, 04/12/2026): o anfitrião roda a Corrida contra o computador e manda a
 * imagem e o som dela pela ligação direta; o convidado vê, ouve e dirige com o controle ou o teclado dele. O comando entra
 * no jogo pelo `lerControle()` (controleDosJogos.ts), dentro da página: nada chega ao Windows de ninguém. Com mais de um
 * amigo (até 4 pessoas), só o primeiro dirige: o kart é um só; os outros assistem.
 */
function JogoJunto({ medidas, nomes, papel, eu, jogador, video, aoParar }: { medidas: MedidaDoLan[]; nomes: string[]; papel: 'dono' | 'convidado'; eu: number; jogador: Jogador | null; video: MediaStream | null; aoParar: () => void }) {
  const t = useT();
  const area = useRef<HTMLDivElement>(null);
  const medida = medidas[0];
  const [numeros, setNumeros] = useState<{ atraso: number | null; buffer: number | null; fps: number | null; total: number | null }>({ atraso: null, buffer: null, fps: null, total: null });
  const [atrasos, setAtrasos] = useState<(number | null)[]>([]);
  const [semImagem, setSemImagem] = useState(false);

  // O anfitrião: espera o canvas da Corrida aparecer e começa a mandar a imagem e o som a todos.
  useEffect(() => {
    if (papel !== 'dono') return;
    let vivo = true;
    let faixa: MediaStreamTrack | null = null;
    let som: ReturnType<typeof somDaPagina> = null;
    const procurar = setInterval(() => {
      const c = area.current?.querySelector('canvas.corrida-canvas, .corrida-tela canvas') as HTMLCanvasElement | null;
      if (!c || !vivo) return;
      clearInterval(procurar);
      faixa = c.captureStream(30).getVideoTracks()[0] ?? null;
      if (!faixa) return setSemImagem(true);
      som = somDaPagina();
      void transmitirParaTodos(medidas, faixa, 'corrida', 3_000_000, som, [2, null, null]).then((ok) => vivo && !ok && setSemImagem(true));
    }, 200);
    return () => {
      vivo = false;
      clearInterval(procurar);
      faixa?.stop();
      som?.stop();
    };
  }, [medidas, papel]);

  // O convidado que dirige: o controle (ou o teclado) a cada quadro. Quem assiste não manda nada.
  useEffect(() => {
    if (papel !== 'convidado' || jogador === null) return;
    const teclas = new Set<string>();
    const JOGO = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    const desce = (e: KeyboardEvent) => {
      teclas.add(e.code);
      if (JOGO.includes(e.code)) e.preventDefault();
    };
    const sobe = (e: KeyboardEvent) => teclas.delete(e.code);
    const solta = () => teclas.clear();
    window.addEventListener('keydown', desce);
    window.addEventListener('keyup', sobe);
    window.addEventListener('blur', solta);
    let quadro = 0;
    const laco = () => {
      medida.mandarControle(controleDoTeclado(teclas, lerControle()));
      quadro = requestAnimationFrame(laco);
    };
    quadro = requestAnimationFrame(laco);
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener('keydown', desce);
      window.removeEventListener('keyup', sobe);
      window.removeEventListener('blur', solta);
    };
  }, [medida, papel, video, jogador]);

  // Os números, a cada segundo: o atraso da rede (no anfitrião, o de cada amigo) e, no convidado, o que o vídeo segura.
  useEffect(() => {
    const i = setInterval(() => {
      void (async () => {
        const atraso = medida.atrasoAgora();
        setAtrasos(medidas.map((m) => m.atrasoAgora()));
        const v = papel === 'convidado' ? await medida.videoAgora() : null;
        // Do botão à tela, estimado: o comando vai (meio atraso), a imagem volta (meio atraso), mais um quadro do jogo,
        // o que o vídeo espera no buffer e a decodificação. Não conta o monitor nem o controle.
        const total = atraso !== null && v ? atraso + 33 + (v.buffer ?? 0) + (v.decodifica ?? 0) : null;
        setNumeros({ atraso, buffer: v?.buffer ?? null, fps: v?.fps ?? null, total });
      })();
    }, 1000);
    return () => clearInterval(i);
  }, [medida, medidas, papel]);

  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  return (
    <div className="modo-lan-jogo">
      {papel === 'dono' ? (
        <>
          <p className="modo-lan-nota">{t('{nome} dirige o kart. Deixe esta janela em primeiro plano: sem foco, a Corrida pausa.', { nome: nomes[0] })}</p>
          {nomes.length > 1 && <p className="modo-lan-nota">{t('Assistindo: {nomes}.', { nomes: nomes.slice(1).join(', ') })}</p>}
          <div className="modo-lan-corrida" ref={area}>
            <Suspense fallback={<p role="status">{t('Preparando…')}</p>}>
              <CorridaContraRobos opcoes={{ escolha: 'horta-1', dificuldade: 'facil', espelho: false, rapida: false }} eu={eu} meuAvatar={null} aoEscolher={aoParar} aoVoltar={aoParar} />
            </Suspense>
          </div>
          {semImagem && <p className="modo-lan-ruim">{t('Não deu para mandar a imagem do jogo.')}</p>}
        </>
      ) : (
        <>
          <p className="modo-lan-nota">
            {jogador === null ? t('Você assiste: só um amigo dirige o kart.') : t('Dirija com o controle ou com as setas: Espaço derrapa, E usa o item.')}
          </p>
          <TelaDoJogo video={video} />
        </>
      )}
      <dl className="modo-lan-numeros">
        {papel === 'dono' && medidas.length > 1 ? (
          nomes.map((n, i) => (
            <Fragment key={i}>
              <dt>{t('Atraso com {nome}', { nome: n })}</dt>
              <dd>{ms(atrasos[i] ?? null)}</dd>
            </Fragment>
          ))
        ) : (
          <>
            <dt>{t('Atraso de ida e volta')}</dt>
            <dd>{ms(numeros.atraso)}</dd>
          </>
        )}
        {papel === 'convidado' && (
          <>
            <dt>{t('Espera do vídeo')}</dt>
            <dd>{ms(numeros.buffer)}</dd>
            <dt>{t('Quadros por segundo')}</dt>
            <dd>{numeros.fps ?? '—'}</dd>
            <dt>{t('Do botão à tela (estimado)')}</dt>
            <dd>{ms(numeros.total)}</dd>
          </>
        )}
      </dl>
      {papel === 'dono' && (
        <button type="button" className="btn-secondary" onClick={aoParar}>
          {t('Parar o jogo')}
        </button>
      )}
    </div>
  );
}

/** O mapa de um jogador, para ler: "↑ T · ↓ G · ← F · → H · A=B · B=V …". */
function mapaDoJogador(j: Jogador) {
  const m = TECLAS_DOS_JOGADORES[j];
  const n = nomeDaTecla;
  if (j === 2) return `↑↓←→ · A=${n(m.a)} · B=${n(m.b)} · X=${n(m.x)} · Y=${n(m.y)} · LB=${n(m.ombroEsquerdo)} · RB=${n(m.ombroDireito)} · Start=${n(m.start)} · Select=${n(m.select)}`;
  return `↑${n(m.cima)} ↓${n(m.baixo)} ←${n(m.esquerda)} →${n(m.direita)} · A=${n(m.a)} · B=${n(m.b)} · X=${n(m.x)} · Y=${n(m.y)} · LB=${n(m.ombroEsquerdo)} · RB=${n(m.ombroDireito)} · Start=${n(m.start)} · Select=${n(m.select)}`;
}

/**
 * O EMULADOR JUNTO (o passo 2 do Modo LAN, 06/12/2026; a regra de 23/11 reaberta só para isto). O anfitrião escolhe a
 * JANELA do emulador no seletor do app; a imagem e o som dela vão a cada amigo pela ligação direta dele. O comando só vale
 * depois do "sim" do anfitrião NESTA sessão, e quem o leva ao Windows é o app, com as proteções de desktop/src/comando-lan.js.
 * ATÉ 4 PESSOAS: cada amigo é um jogador (2, 3 e 4), e as teclas dele são trocadas pelas do jogador dele
 * (TECLAS_DOS_JOGADORES); o app recebe a soma das teclas de todos.
 */
function EmuladorJunto({ medidas, nomes, papel, jogador, video, aoParar }: { medidas: MedidaDoLan[]; nomes: string[]; papel: 'dono' | 'convidado'; jogador: Jogador | null; video: MediaStream | null; aoParar: () => void }) {
  const t = useT();
  const medida = medidas[0];
  const [fase, setFase] = useState<'escolher' | 'vendo' | 'armado'>('escolher');
  const [aviso, setAviso] = useState<string | null>(null);
  const [atrasos, setAtrasos] = useState<(number | null)[]>([]);
  const lan = desktopBridge?.lan;
  /** Os originais da imagem e do som (cada amigo recebe uma cópia): param quando o jogo acaba. */
  const originais = useRef<{ faixa: MediaStreamTrack | null; som: { stop: () => void } | null }>({ faixa: null, som: null });
  const nomesJuntos = nomes.join(', ');
  const varios = nomes.length > 1;

  const tirarComando = useCallback(() => {
    for (const m of medidas) m.aoTeclas = null;
  }, [medidas]);

  // O anfitrião: ao sair (parar, fechar), desarma e para a imagem e o som. E ouve a tecla de emergência e a janela que fechou.
  useEffect(() => {
    if (papel !== 'dono') return;
    const tirar = lan?.aoDesarmar((motivo) => {
      tirarComando();
      setFase('vendo');
      setAviso(motivo === 'emergencia' ? t('Cortado pela tecla de emergência.') : t('A janela do emulador fechou.'));
    });
    const o = originais.current;
    return () => {
      tirar?.();
      tirarComando();
      void lan?.desarmar();
      o.faixa?.stop();
      o.som?.stop();
    };
  }, [papel, lan, t, tirarComando]);

  const escolher = async () => {
    setAviso(null);
    try {
      desktopBridge?.prepararSeletor?.('window');
      // audio: true só faz o seletor do app mostrar o "compartilhar áudio"; o som vem da captura do app, só do programa
      // da janela escolhida (screenAudio.ts), e não pelo navegador.
      const fluxo = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 60 }, audio: true });
      for (const a of fluxo.getAudioTracks()) a.stop();
      const faixa = fluxo.getVideoTracks()[0];
      if (!faixa) return;
      faixa.contentHint = 'motion';
      originais.current.faixa?.stop();
      originais.current.som?.stop();
      const som = desktopBridge?.somEscolhido?.() !== false ? await captureAppAudio() : null;
      originais.current = { faixa, som };
      if (await transmitirParaTodos(medidas, faixa, 'emulador', 8_000_000, som, [2, 3, 4])) setFase('vendo');
      else setAviso(t('Não deu para mandar a imagem do jogo.'));
    } catch {
      // desistiu no seletor: fica onde estava
    }
  };

  const armar = async () => {
    if (!lan) return;
    setAviso(null);
    const r = await lan.armar(varios ? t('{nomes} estão no controle · Ctrl+Shift+F12 corta', { nomes: nomesJuntos }) : t('{nome} está no controle · Ctrl+Shift+F12 corta', { nome: nomesJuntos }));
    if ('erro' in r) {
      setAviso(
        r.erro === 'janela' || r.erro === 'syden'
          ? t('Escolha a JANELA do emulador (não a tela inteira).')
          : r.erro === 'atalho'
            ? t('Outro programa usa Ctrl+Shift+F12: sem a tecla de emergência, o comando não liga.')
            : t('Não deu para ligar o comando agora.'),
      );
      return;
    }
    // A soma das teclas de todos os amigos (cada um já nas teclas do jogador dele) vai ao app de uma vez.
    const deCada = medidas.map(() => [] as string[]);
    medidas.forEach((m, i) => {
      m.aoTeclas = (teclas) => {
        deCada[i] = teclas;
        lan.teclas([...new Set(deCada.flat())]);
      };
    });
    setFase('armado');
  };

  const cortar = () => {
    tirarComando();
    void lan?.desarmar();
    setFase('vendo');
  };

  // O convidado: as teclas que segura (o teclado e o controle, este já em teclas), a cada mudança e a cada 50 ms.
  useEffect(() => {
    if (papel !== 'convidado') return;
    const teclas = new Set<string>();
    const desce = (e: KeyboardEvent) => {
      if (!TECLAS_DO_EMULADOR.has(e.code)) return;
      e.preventDefault();
      teclas.add(e.code);
    };
    const sobe = (e: KeyboardEvent) => {
      if (teclas.delete(e.code)) e.preventDefault();
    };
    const solta = () => teclas.clear();
    window.addEventListener('keydown', desce);
    window.addEventListener('keyup', sobe);
    window.addEventListener('blur', solta);
    let antes = '';
    let ultimoEnvio = 0;
    let quadro = 0;
    const laco = () => {
      const agora = [...new Set([...teclas, ...teclasDoControle(lerControle())])];
      const chave = agora.join(',');
      if (chave !== antes || performance.now() - ultimoEnvio > 50) {
        medida.mandarTeclas(agora);
        antes = chave;
        ultimoEnvio = performance.now();
      }
      quadro = requestAnimationFrame(laco);
    };
    quadro = requestAnimationFrame(laco);
    return () => {
      cancelAnimationFrame(quadro);
      medida.mandarTeclas([]);
      window.removeEventListener('keydown', desce);
      window.removeEventListener('keyup', sobe);
      window.removeEventListener('blur', solta);
    };
  }, [medida, papel, video]);

  useEffect(() => {
    const i = setInterval(() => setAtrasos(medidas.map((m) => m.atrasoAgora())), 1000);
    return () => clearInterval(i);
  }, [medidas]);

  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  const numerosDosAtrasos = (
    <dl className="modo-lan-numeros">
      {papel === 'dono' && medidas.length > 1 ? (
        nomes.map((n, i) => (
          <Fragment key={i}>
            <dt>{t('Atraso com {nome}', { nome: n })}</dt>
            <dd>{ms(atrasos[i] ?? null)}</dd>
          </Fragment>
        ))
      ) : (
        <>
          <dt>{t('Atraso de ida e volta')}</dt>
          <dd>{ms(atrasos[0] ?? null)}</dd>
        </>
      )}
    </dl>
  );

  if (papel === 'convidado') {
    return (
      <div className="modo-lan-jogo">
        <p className="modo-lan-nota">
          {t('Você é o jogador {n}.', { n: jogador ?? 2 })} {t('Jogue com o teclado ou com o controle. Estas são as teclas e os botões:')}
        </p>
        <p className="modo-lan-nota modo-lan-mapa">{mapaDoJogador(2)}</p>
        <TelaDoJogo video={video} />
        {numerosDosAtrasos}
      </div>
    );
  }

  return (
    <div className="modo-lan-jogo">
      {fase === 'escolher' && (
        <>
          <p>{varios ? t('Escolha a janela do emulador. {nomes} veem só ela.', { nomes: nomesJuntos }) : t('Escolha a janela do emulador. {nome} vê só ela.', { nome: nomesJuntos })}</p>
          <button type="button" className="btn-primary" onClick={() => void escolher()}>
            {t('Escolher a janela')}
          </button>
        </>
      )}
      {fase === 'vendo' && (
        <>
          <p>{varios ? t('{nomes} estão vendo a janela.', { nomes: nomesJuntos }) : t('{nome} está vendo a janela.', { nome: nomesJuntos })}</p>
          <p className="modo-lan-nota">
            <ShieldAlert size={14} aria-hidden="true" /> {varios
              ? t('Ao deixar, cada um aperta as teclas do seu jogador neste computador, só nesta janela e só com ela na frente. Alt, Ctrl, Windows, Tab, Esc e as teclas F não passam. Ctrl+Shift+F12 corta a qualquer hora.')
              : t('Ao deixar, {nome} aperta teclas neste computador, só nesta janela e só com ela na frente. Alt, Ctrl, Windows, Tab, Esc e as teclas F não passam. Ctrl+Shift+F12 corta a qualquer hora.', { nome: nomesJuntos })}
          </p>
          <p className="modo-lan-nota">{t('No emulador, configure cada jogador com estas teclas:')}</p>
          {nomes.map((n, i) => (
            <p key={i} className="modo-lan-nota modo-lan-mapa">
              {t('Jogador {n} ({nome})', { n: i + 2, nome: n })}: {mapaDoJogador((i + 2) as Jogador)}
            </p>
          ))}
          <button type="button" className="btn-primary" onClick={() => void armar()}>
            {varios ? t('Deixar {nomes} mandarem no teclado', { nomes: nomesJuntos }) : t('Deixar {nome} mandar no teclado', { nome: nomesJuntos })}
          </button>
        </>
      )}
      {fase === 'armado' && (
        <>
          <p className="modo-lan-bom">{varios ? t('{nomes} mandam no teclado da janela do emulador.', { nomes: nomesJuntos }) : t('{nome} manda no teclado da janela do emulador.', { nome: nomesJuntos })}</p>
          <p className="modo-lan-nota">{t('Volte para o emulador: com outra janela na frente, o comando não passa.')}</p>
          <button type="button" className="btn-secondary" onClick={cortar}>
            {t('Cortar o comando')}
          </button>
        </>
      )}
      {aviso && <p className="modo-lan-ruim" role="alert">{aviso}</p>}
      {numerosDosAtrasos}
      <button type="button" className="btn-secondary" onClick={aoParar}>
        {t('Parar o jogo')}
      </button>
    </div>
  );
}

/** "KeyX" → "X", "ShiftRight" → "Shift": o nome que está na tecla. */
function nomeDaTecla(code: string) {
  const sinais: Record<string, string> = { Period: '.', Comma: ',', Minus: '-' };
  return sinais[code] ?? code.replace(/^Key|^Digit/, '').replace(/Right$|Left$/, '');
}

/**
 * O que o convidado vê E OUVE (o som do jogo desde 06/12/2026), com o volume dele, lembrado no aparelho. Se o navegador
 * não deixar tocar com som sozinho, toca mudo e o botão do alto-falante liga.
 */
function TelaDoJogo({ video }: { video: MediaStream | null }) {
  const t = useT();
  const tela = useRef<HTMLVideoElement>(null);
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem('syden.lanVolume') ?? '0.8');
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.8;
  });
  const [mudo, setMudo] = useState(false);
  useEffect(() => {
    const v = tela.current;
    if (!v || !video) return;
    v.srcObject = video;
    v.muted = false;
    void v.play().catch(() => {
      v.muted = true;
      setMudo(true);
      void v.play().catch(() => {});
    });
  }, [video]);
  useEffect(() => {
    if (tela.current) tela.current.volume = volume;
    localStorage.setItem('syden.lanVolume', String(volume));
  }, [volume]);
  const alternar = () => {
    const v = tela.current;
    if (!v) return;
    v.muted = !mudo;
    setMudo(!mudo);
    if (!v.muted) void v.play().catch(() => {});
  };
  return (
    <>
      <video ref={tela} className="modo-lan-video" autoPlay playsInline />
      <div className="modo-lan-som">
        <button type="button" className="btn-icon" onClick={alternar} aria-label={mudo ? t('Ligar o som do jogo') : t('Desligar o som do jogo')} title={mudo ? t('Ligar o som do jogo') : t('Desligar o som do jogo')}>
          {mudo ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
        <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label={t('Volume do jogo')} />
      </div>
    </>
  );
}
