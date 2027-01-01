/**
 * O AVISO COM O SYDEN FECHADO (01/01/2027, pedido dele), do lado do site. A pessoa liga POR APARELHO, em Configurações →
 * Notificações; o navegador cria um endereço de aviso (do Google, da Mozilla, da Apple ou da Microsoft), e o servidor manda
 * por ele, cifrado, as mensagens privadas, as menções, as respostas e as ligações (server/src/push.ts). Quem escreve a
 * frase na tela é o public/sw.js, com as frases que ficam guardadas aqui na língua do aparelho.
 *
 * No app de desktop não existe (ele já fica na bandeja avisando). No iPhone, só com o Syden na Tela de Início.
 */
import type { Socket } from 'socket.io-client';
import { api } from './api';
import { desktopBridge } from './desktop';
import { t } from './i18n';
import { getSettings } from './settings';

export const podeAvisarFechado = () =>
  !desktopBridge && typeof Notification !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;

/** iPhone ou iPad fora da Tela de Início: a Apple só deixa avisar o site que a pessoa adicionou a ela. */
export const faltaATelaDeInicio = () =>
  !desktopBridge && !('PushManager' in window) && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const marca = (userId: number) => `syden.push:${userId}`;
export function querAvisoFechado(userId: number): boolean {
  try {
    return localStorage.getItem(marca(userId)) === '1';
  } catch {
    return false;
  }
}
function guardarEscolha(userId: number, quer: boolean) {
  try {
    if (quer) localStorage.setItem(marca(userId), '1');
    else localStorage.removeItem(marca(userId));
  } catch {
    // sem onde guardar: vale até a próxima abertura
  }
}

/** O endereço deste aparelho, para o servidor saber qual é a aba que já avisa sozinha. */
let endereco: string | null = null;
let aoMudarEndereco = () => {};

async function guardarFrases() {
  const frases = {
    emCanal: t('{quem} em {canal}'),
    audio: t('Mensagem de áudio'),
    figurinha: t('Figurinha'),
    anexo: t('Mandou um arquivo'),
    ligacao: t('{quem} ligou para você'),
    convites: t('Convites em pausa'),
    convitesTexto: t('Muita gente entrou em {comunidade} em poucos minutos.'),
  };
  // o endereço é relativo ao sw.js, que mora na raiz do app
  await (await caches.open('syden-avisos')).put(new URL('frases.json', document.baseURI), new Response(JSON.stringify(frases)));
}

const registro = () => navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { scope: './' }).then(() => navigator.serviceWorker.ready);

function bytes(base64url: string): Uint8Array<ArrayBuffer> {
  const cru = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
  const b = new Uint8Array(cru.length);
  for (let i = 0; i < cru.length; i++) b[i] = cru.charCodeAt(i);
  return b;
}
const iguais = (a: ArrayBuffer | null | undefined, b: Uint8Array) => {
  const x = a && new Uint8Array(a);
  return Boolean(x && x.length === b.length && x.every((v, i) => v === b[i]));
};

async function inscrever() {
  await guardarFrases();
  const reg = await registro();
  const chave = bytes((await api<{ chave: string }>('/api/push/chave')).chave);
  let sub = await reg.pushManager.getSubscription();
  // a chave do servidor mudou: a inscrição antiga não serve mais
  if (sub && !iguais(sub.options.applicationServerKey, chave)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chave });
  const { endpoint, keys } = sub.toJSON();
  await api('/api/push', { method: 'POST', body: { endpoint, p256dh: keys?.p256dh, auth: keys?.auth } });
  endereco = endpoint ?? null;
  aoMudarEndereco();
}

/** Liga neste aparelho. Precisa vir de um clique (a pergunta do navegador). False: a pessoa não deixou. */
export async function ligarAvisoFechado(userId: number): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await inscrever();
  guardarEscolha(userId, true);
  return true;
}

/** Tira este aparelho: aqui e no servidor. */
export async function desligarAvisoFechado(userId: number) {
  guardarEscolha(userId, false);
  await esquecerAparelho();
}

/**
 * Saiu da conta: este aparelho não pode continuar recebendo as mensagens dela. A escolha fica, para quando a pessoa voltar.
 * O token vai de fora porque quem sai o apaga logo em seguida.
 */
export async function esquecerAparelho(token?: string) {
  if (!podeAvisarFechado()) return;
  const sub = await (await navigator.serviceWorker.getRegistration(document.baseURI))?.pushManager.getSubscription();
  endereco = null;
  aoMudarEndereco();
  if (!sub) return;
  await Promise.allSettled([
    api('/api/push/desligar', { method: 'POST', body: { endpoint: sub.endpoint }, ...(token ? { token } : {}) }),
    sub.unsubscribe(),
  ]);
}

/** Ao abrir: renova a inscrição (o navegador a troca de vez em quando) e as frases, se a pessoa ligou neste aparelho. */
export async function renovarAvisoFechado(userId: number) {
  if (!podeAvisarFechado() || !querAvisoFechado(userId) || Notification.permission !== 'granted') return;
  await inscrever();
}

// ---------- O aviso da página aberta ----------

/** No Android e no iPhone a página não pode criar notificação (`new Notification` estoura): lá, só o sw.js avisa. */
const noToque = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches;
export const aPaginaAvisa = () => getSettings().notifications && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !noToque();

/** A notificação da página, ou null quando ela não pode (sem permissão, desligada, no celular). */
export function notificar(titulo: string, opcoes: NotificationOptions, aoClicar: () => void): Notification | null {
  if (!aPaginaAvisa()) return null;
  try {
    const n = new Notification(titulo, opcoes);
    n.onclick = () => {
      desktopBridge?.focus();
      window.focus();
      aoClicar();
      n.close();
    };
    return n;
  } catch {
    return null;
  }
}

/** Sem mexer no Syden por isto, a pessoa não está mais diante dele, mesmo com a janela na frente. */
const PARADA_MS = 5 * 60_000;

/** Conta ao servidor se a pessoa está diante do Syden agora: é o que decide se o celular dela toca. */
export function contarSeEstouAqui(socket: Socket): () => void {
  let mexeu = Date.now();
  let dito = '';
  const contar = () => {
    const ativo = document.visibilityState === 'visible' && document.hasFocus() && Date.now() - mexeu < PARADA_MS;
    const agora = { ativo, endpoint: endereco, avisaSozinha: aPaginaAvisa() };
    const texto = JSON.stringify(agora);
    if (texto === dito || !socket.connected) return;
    dito = texto;
    socket.emit('aparelho', agora);
  };
  const aoMexer = () => {
    const voltou = Date.now() - mexeu >= PARADA_MS;
    mexeu = Date.now();
    if (voltou) contar();
  };
  const aoVoltar = () => {
    mexeu = Date.now();
    contar();
  };
  const aoConectar = () => {
    dito = '';
    contar();
  };
  const relogio = setInterval(contar, 60_000);
  socket.on('connect', aoConectar);
  window.addEventListener('focus', aoVoltar);
  window.addEventListener('blur', contar);
  document.addEventListener('visibilitychange', contar);
  for (const e of ['pointerdown', 'pointermove', 'keydown'] as const) window.addEventListener(e, aoMexer, { passive: true });
  aoMudarEndereco = contar;
  contar();
  return () => {
    clearInterval(relogio);
    socket.off('connect', aoConectar);
    window.removeEventListener('focus', aoVoltar);
    window.removeEventListener('blur', contar);
    document.removeEventListener('visibilitychange', contar);
    for (const e of ['pointerdown', 'pointermove', 'keydown'] as const) window.removeEventListener(e, aoMexer);
    aoMudarEndereco = () => {};
  };
}

// ---------- O clique na notificação ----------

export interface Destino {
  communityId: number | null;
  channelId: number | null;
}

/** '#abrir=12:345' (um canal) ou '#abrir=dm:345' (uma conversa privada). Canal 0: só a comunidade. */
export function destinoDoEndereco(hash = window.location.hash): Destino | null {
  const m = /^#abrir=(dm|\d{1,12}):(\d{1,12})$/.exec(hash);
  if (!m) return null;
  const d = { communityId: m[1] === 'dm' ? null : Number(m[1]), channelId: Number(m[2]) || null };
  return d.communityId === null && d.channelId === null ? null : d;
}

/** Chama `abrir` para o destino do endereço (o Syden estava fechado) e para cada clique com ele já aberto. */
export function aoClicarNoAviso(abrir: (d: Destino) => void): () => void {
  const doEndereco = () => {
    const d = destinoDoEndereco();
    if (!d) return;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    abrir(d);
  };
  const doSw = (e: MessageEvent) => e.data?.abrir && abrir(e.data.abrir as Destino);
  doEndereco();
  window.addEventListener('hashchange', doEndereco);
  navigator.serviceWorker?.addEventListener('message', doSw);
  return () => {
    window.removeEventListener('hashchange', doEndereco);
    navigator.serviceWorker?.removeEventListener('message', doSw);
  };
}
