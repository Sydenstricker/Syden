import { Copy, Gamepad2, Network } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { lerControle } from './controleDosJogos';
import { controleDoTeclado, type EstadoDoLan, MedidaDoLan, type PedidoDoLan, resultadoEmTexto } from './modoLan';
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

  useEffect(() => {
    const m = new MedidaDoLan(socket, pedido.papel, setEstado);
    medida.current = m;
    m.aoJogo = (ativo, v) => {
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
              <button type="button" className="btn-primary modo-lan-jogar" onClick={() => setJogando(true)}>
                <Gamepad2 size={16} aria-hidden="true" /> {t('Jogar a Corrida juntos')}
              </button>
            )}
            {pedido.papel === 'convidado' && !jogando && estado.resultado.direto && (
              <p className="modo-lan-nota">{t('Quando {nome} começar a Corrida, a imagem aparece aqui e você dirige.', { nome: estado.outro })}</p>
            )}
            {jogando && medida.current && (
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
  const tela = useRef<HTMLVideoElement>(null);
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
    if (tela.current && video) tela.current.srcObject = video;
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
          <video ref={tela} className="modo-lan-video" autoPlay playsInline muted />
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
