import { Copy, Gamepad2, Keyboard, Network, ShieldAlert, Volume2, VolumeX } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { lerControle } from './controleDosJogos';
import { desktopBridge } from './desktop';
import { captureAppAudio } from './screenAudio';
import { CONTROLE_EM_TECLAS, controleDoTeclado, type EstadoDoLan, MedidaDoLan, type PedidoDoLan, resultadoEmTexto, TECLAS_DO_EMULADOR, teclasDoControle, type TipoDoJogo } from './modoLan';
import { useT } from './i18n';

// A Corrida só carrega quando o anfitrião começa a jogar (o pedaço dela é grande).
const CorridaContraRobos = lazy(() => import('./JogoCorrida').then((m) => ({ default: m.CorridaContraRobos })));

/**
 * O MODO LAN, a janela (a lógica e o porquê em modoLan.ts). Abre pelo endereço: '#modo-lan' para quem abre a sala (o
 * botão na lista "Para baixar e jogar junto" do computador do quarto), '#lan=<id>' para o amigo que recebeu o link.
 * Hoje só mede a ligação direta entre os dois computadores; é um TESTE, e a tela diz isso.
 */
export function ModoLan({ socket, eu, pedido, aoFechar }: { socket: Socket; eu: number; pedido: PedidoDoLan; aoFechar: () => void }) {
  const t = useT();
  const [estado, setEstado] = useState<EstadoDoLan>({ fase: 'abrindo' });
  const [copiado, setCopiado] = useState<'link' | 'resultado' | null>(null);
  const medida = useRef<MedidaDoLan | null>(null);
  const idDoConvite = pedido.papel === 'convidado' ? pedido.id : undefined;
  const para = pedido.papel === 'dono' ? pedido.para : undefined;
  const paraId = para?.id;
  const paraNome = para?.nome;
  /** O teste de jogar junto: no anfitrião, a Corrida rodando; no convidado, a imagem que chega. */
  const [jogando, setJogando] = useState(false);
  const [video, setVideo] = useState<MediaStream | null>(null);
  /** O que se joga: a Corrida do Syden, ou a janela de um emulador (só no app, que leva o comando ao Windows). */
  const [tipo, setTipo] = useState<TipoDoJogo>('corrida');
  const [comEmulador, setComEmulador] = useState(false);
  useEffect(() => {
    void desktopBridge?.lan?.disponivel().then(setComEmulador).catch(() => {});
  }, []);

  useEffect(() => {
    const m = new MedidaDoLan(socket, pedido.papel, setEstado);
    medida.current = m;
    m.aoJogo = (ativo, v, qual) => {
      setTipo(qual);
      setJogando(ativo);
      setVideo(ativo ? v : null);
    };
    void m.comecar(idDoConvite, paraId !== undefined && paraNome !== undefined ? { id: paraId, nome: paraNome } : undefined);
    return () => m.fechar();
  }, [socket, pedido.papel, idDoConvite, paraId, paraNome]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !jogando && aoFechar();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [aoFechar, jogando]);

  const copiar = (texto: string, qual: 'link' | 'resultado') => {
    void navigator.clipboard?.writeText(texto).then(() => {
      setCopiado(qual);
      setTimeout(() => setCopiado(null), 2000);
    });
  };

  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);

  return (
    // Fora do jogo, a janela NÃO prende o resto do Syden: dá para ir à conversa colar o link com ela aberta.
    <div className={jogando ? 'dialog-backdrop' : 'dialog-backdrop modo-lan-fundo'}>
      <div className={jogando ? 'dialog modo-lan jogando' : 'dialog modo-lan'} role="dialog" aria-label={t('Modo LAN')} onClick={(e) => e.stopPropagation()}>
        <h2>
          <Network size={20} aria-hidden="true" /> {t('Modo LAN')} <span className="modo-lan-selo">{t('teste')}</span>
        </h2>
        <p className="modo-lan-nota">{t('Mede se o seu computador e o de um amigo conseguem se ligar direto, sem passar pelo servidor, e com que atraso.')}</p>

        {estado.fase === 'abrindo' && <p role="status">{t('Preparando…')}</p>}

        {estado.fase === 'esperando' && estado.para && (
          <p role="status">{t('Convite mandado a {nome}. Quando aceitar, a medida começa sozinha.', { nome: estado.para })}</p>
        )}

        {estado.fase === 'esperando' && !estado.para && (
          <>
            <p>{t('Mande este link a um amigo. Quando ele abrir, a medida começa sozinha.')}</p>
            <div className="modo-lan-link">
              <input readOnly value={estado.link} aria-label={t('Link do Modo LAN')} onFocus={(e) => e.currentTarget.select()} />
              <button type="button" onClick={() => copiar(estado.link, 'link')}>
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
            <button type="button" onClick={() => copiar(resultadoEmTexto(estado.outro, estado.resultado, estado.minhaRede), 'resultado')}>
              <Copy size={14} aria-hidden="true" /> {copiado === 'resultado' ? t('Copiado') : t('Copiar o resultado')}
            </button>
            {pedido.papel === 'dono' && !jogando && estado.resultado.direto && (
              <button type="button" className="btn-primary modo-lan-jogar" onClick={() => { setTipo('corrida'); setJogando(true); }}>
                <Gamepad2 size={16} aria-hidden="true" /> {t('Jogar a Corrida juntos')}
              </button>
            )}
            {pedido.papel === 'dono' && !jogando && estado.resultado.direto && comEmulador && (
              <button type="button" className="btn-secondary modo-lan-jogar" onClick={() => { setTipo('emulador'); setJogando(true); }}>
                <Keyboard size={16} aria-hidden="true" /> {t('Jogar um emulador juntos')}
              </button>
            )}
            {pedido.papel === 'convidado' && !jogando && estado.resultado.direto && (
              <p className="modo-lan-nota">{t('Quando {nome} começar a Corrida, a imagem aparece aqui e você dirige.', { nome: estado.outro })}</p>
            )}
            {jogando && medida.current && tipo === 'emulador' && (
              <EmuladorJunto medida={medida.current} papel={pedido.papel} outro={estado.outro} video={video} aoParar={() => {
                medida.current?.pararJogo();
                setJogando(false);
              }} />
            )}
            {jogando && medida.current && tipo === 'corrida' && (
              <JogoJunto medida={medida.current} papel={pedido.papel} eu={eu} outro={estado.outro} video={video} aoParar={() => {
                medida.current?.pararJogo();
                setJogando(false);
              }} />
            )}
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
                  : t('Não deu para abrir o Modo LAN agora. Tente de novo.')}
          </p>
        )}

        <p className="modo-lan-nota">{t('Para ver os endereços de verdade, o navegador pede o microfone. Nada é gravado.')}</p>
        <div className="dialog-actions">
          <button type="button" onClick={aoFechar}>
            {t('Fechar')}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * O TESTE DE JOGAR JUNTO (o passo 1 do Modo LAN, 04/12/2026): o anfitrião roda a Corrida contra o computador e manda a
 * imagem dela pela ligação direta; o convidado vê e dirige com o controle ou o teclado dele. O comando entra no jogo pelo
 * `lerControle()` (controleDosJogos.ts), dentro da página: nada chega ao Windows de ninguém.
 */
function JogoJunto({ medida, papel, eu, outro, video, aoParar }: { medida: MedidaDoLan; papel: 'dono' | 'convidado'; eu: number; outro: string; video: MediaStream | null; aoParar: () => void }) {
  const t = useT();
  const area = useRef<HTMLDivElement>(null);
  const [numeros, setNumeros] = useState<{ atraso: number | null; buffer: number | null; fps: number | null; total: number | null }>({ atraso: null, buffer: null, fps: null, total: null });
  const [semImagem, setSemImagem] = useState(false);

  // O anfitrião: espera o canvas da Corrida aparecer e começa a mandar a imagem.
  useEffect(() => {
    if (papel !== 'dono') return;
    let vivo = true;
    const procurar = setInterval(() => {
      const c = area.current?.querySelector('canvas.corrida-canvas, .corrida-tela canvas') as HTMLCanvasElement | null;
      if (!c || !vivo) return;
      clearInterval(procurar);
      void medida.transmitirJogo(c).then((ok) => vivo && !ok && setSemImagem(true));
    }, 200);
    return () => {
      vivo = false;
      clearInterval(procurar);
    };
  }, [medida, papel]);

  // O convidado: a imagem no vídeo, e o controle (ou o teclado) a cada quadro.
  useEffect(() => {
    if (papel !== 'convidado') return;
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
  }, [medida, papel, video]);

  // Os números, a cada segundo: o atraso da rede e, no convidado, o que o vídeo segura.
  useEffect(() => {
    const i = setInterval(() => {
      void (async () => {
        const atraso = medida.atrasoAgora();
        const v = papel === 'convidado' ? await medida.videoAgora() : null;
        // Do botão à tela, estimado: o comando vai (meio atraso), a imagem volta (meio atraso), mais um quadro do jogo,
        // o que o vídeo espera no buffer e a decodificação. Não conta o monitor nem o controle.
        const total = atraso !== null && v ? atraso + 33 + (v.buffer ?? 0) + (v.decodifica ?? 0) : null;
        setNumeros({ atraso, buffer: v?.buffer ?? null, fps: v?.fps ?? null, total });
      })();
    }, 1000);
    return () => clearInterval(i);
  }, [medida, papel]);

  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);
  return (
    <div className="modo-lan-jogo">
      {papel === 'dono' ? (
        <>
          <p className="modo-lan-nota">{t('{nome} dirige o kart. Deixe esta janela em primeiro plano: sem foco, a Corrida pausa.', { nome: outro })}</p>
          <div className="modo-lan-corrida" ref={area}>
            <Suspense fallback={<p role="status">{t('Preparando…')}</p>}>
              <CorridaContraRobos opcoes={{ escolha: 'horta-1', dificuldade: 'facil', espelho: false, rapida: false }} eu={eu} meuAvatar={null} aoEscolher={aoParar} aoVoltar={aoParar} />
            </Suspense>
          </div>
          {semImagem && <p className="modo-lan-ruim">{t('Não deu para mandar a imagem do jogo.')}</p>}
        </>
      ) : (
        <>
          <p className="modo-lan-nota">{t('Dirija com o controle ou com as setas: Espaço derrapa, E usa o item.')}</p>
          <TelaDoJogo video={video} />
        </>
      )}
      <dl className="modo-lan-numeros">
        <dt>{t('Atraso de ida e volta')}</dt>
        <dd>{ms(numeros.atraso)}</dd>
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

/**
 * O EMULADOR JUNTO (o passo 2 do Modo LAN, 06/12/2026; a regra de 23/11 reaberta só para isto). O anfitrião escolhe a
 * JANELA do emulador no seletor do app; a imagem dela vai ao amigo pela ligação direta. O comando do amigo só vale depois
 * do "sim" do anfitrião NESTA sessão (o botão "Deixar … mandar"), e quem o leva ao Windows é o app, com as proteções de
 * desktop/src/comando-lan.js: só as teclas da lista, só com a janela na frente, a tecla de emergência e o aviso à vista.
 */
function EmuladorJunto({ medida, papel, outro, video, aoParar }: { medida: MedidaDoLan; papel: 'dono' | 'convidado'; outro: string; video: MediaStream | null; aoParar: () => void }) {
  const t = useT();
  const [fase, setFase] = useState<'escolher' | 'vendo' | 'armado'>('escolher');
  const [aviso, setAviso] = useState<string | null>(null);
  const [atraso, setAtraso] = useState<number | null>(null);
  const lan = desktopBridge?.lan;

  // O anfitrião: ao sair (parar, fechar), desarma e para a imagem. E ouve a tecla de emergência e a janela que fechou.
  useEffect(() => {
    if (papel !== 'dono' || !lan) return;
    const tirar = lan.aoDesarmar((motivo) => {
      medida.aoTeclas = null;
      setFase('vendo');
      setAviso(motivo === 'emergencia' ? t('Cortado pela tecla de emergência.') : t('A janela do emulador fechou.'));
    });
    return () => {
      tirar();
      medida.aoTeclas = null;
      void lan.desarmar();
    };
  }, [medida, papel, lan, t]);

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
      const som = desktopBridge?.somEscolhido?.() !== false ? await captureAppAudio() : null;
      if (await medida.transmitirFaixa(faixa, 'emulador', 8_000_000, som)) setFase('vendo');
      else setAviso(t('Não deu para mandar a imagem do jogo.'));
    } catch {
      // desistiu no seletor: fica onde estava
    }
  };

  const armar = async () => {
    if (!lan) return;
    setAviso(null);
    const r = await lan.armar(t('{nome} está no controle · Ctrl+Shift+F12 corta', { nome: outro }));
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
    medida.aoTeclas = (teclas) => lan.teclas(teclas);
    setFase('armado');
  };

  const cortar = () => {
    medida.aoTeclas = null;
    void lan?.desarmar();
    setFase('vendo');
  };

  // O convidado: a imagem, e as teclas que segura (o teclado e o controle, este já em teclas), a cada mudança e a cada 50 ms.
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
    const i = setInterval(() => setAtraso(medida.atrasoAgora()), 1000);
    return () => clearInterval(i);
  }, [medida]);

  const mapa = `↑↓←→ · A=${nomeDaTecla(CONTROLE_EM_TECLAS.a)} · B=${nomeDaTecla(CONTROLE_EM_TECLAS.b)} · X=${nomeDaTecla(CONTROLE_EM_TECLAS.x)} · Y=${nomeDaTecla(CONTROLE_EM_TECLAS.y)} · LB=${nomeDaTecla(CONTROLE_EM_TECLAS.ombroEsquerdo)} · RB=${nomeDaTecla(CONTROLE_EM_TECLAS.ombroDireito)} · Start=Enter · Select=Shift`;
  const ms = (v: number | null) => (v === null ? '—' : `${Math.round(v)} ms`);

  if (papel === 'convidado') {
    return (
      <div className="modo-lan-jogo">
        <p className="modo-lan-nota">{t('Jogue com o teclado ou com o controle. O controle vira estas teclas no computador de {nome}:', { nome: outro })}</p>
        <p className="modo-lan-nota modo-lan-mapa">{mapa}</p>
        <TelaDoJogo video={video} />
        <dl className="modo-lan-numeros">
          <dt>{t('Atraso de ida e volta')}</dt>
          <dd>{ms(atraso)}</dd>
        </dl>
      </div>
    );
  }

  return (
    <div className="modo-lan-jogo">
      {fase === 'escolher' && (
        <>
          <p>{t('Escolha a janela do emulador. {nome} vê só ela.', { nome: outro })}</p>
          <button type="button" className="btn-primary" onClick={() => void escolher()}>
            {t('Escolher a janela')}
          </button>
        </>
      )}
      {fase === 'vendo' && (
        <>
          <p>{t('{nome} está vendo a janela.', { nome: outro })}</p>
          <p className="modo-lan-nota">
            <ShieldAlert size={14} aria-hidden="true" /> {t('Ao deixar, {nome} aperta teclas neste computador, só nesta janela e só com ela na frente. Alt, Ctrl, Windows, Tab, Esc e as teclas F não passam. Ctrl+Shift+F12 corta a qualquer hora.', { nome: outro })}
          </p>
          <p className="modo-lan-nota">{t('No emulador, configure o jogador de {nome} com estas teclas:', { nome: outro })}</p>
          <p className="modo-lan-nota modo-lan-mapa">{mapa}</p>
          <button type="button" className="btn-primary" onClick={() => void armar()}>
            {t('Deixar {nome} mandar no teclado', { nome: outro })}
          </button>
        </>
      )}
      {fase === 'armado' && (
        <>
          <p className="modo-lan-bom">{t('{nome} manda no teclado da janela do emulador.', { nome: outro })}</p>
          <p className="modo-lan-nota">{t('Volte para o emulador: com outra janela na frente, o comando não passa.')}</p>
          <button type="button" className="btn-secondary" onClick={cortar}>
            {t('Cortar o comando')}
          </button>
        </>
      )}
      {aviso && <p className="modo-lan-ruim" role="alert">{aviso}</p>}
      <dl className="modo-lan-numeros">
        <dt>{t('Atraso de ida e volta')}</dt>
        <dd>{ms(atraso)}</dd>
      </dl>
      <button type="button" className="btn-secondary" onClick={aoParar}>
        {t('Parar o jogo')}
      </button>
    </div>
  );
}

/** "KeyX" → "X", "ShiftRight" → "Shift": o nome que está na tecla. */
function nomeDaTecla(code: string) {
  return code.replace(/^Key|^Digit/, '').replace(/Right$|Left$/, '');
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
