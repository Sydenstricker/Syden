// O service worker do Syden. De propósito não guarda nada do app em cache: assim uma versão nova nunca fica presa no
// PC de ninguém. Ele existe para duas coisas: o navegador só oferece "Instalar" para sites que têm um, e é ele quem
// recebe o aviso com o Syden fechado (01/01/2027; server/src/push.ts manda os DADOS, e a frase é escrita aqui, na língua
// deste aparelho, com as frases que web/src/push.ts deixou no cache 'syden-avisos').
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

const RESERVA = {
  emCanal: '{quem} em {canal}',
  audio: 'Mensagem de áudio',
  figurinha: 'Figurinha',
  anexo: 'Mandou um arquivo',
  ligacao: '{quem} ligou para você',
  convites: 'Convites em pausa',
  convitesTexto: 'Muita gente entrou em {comunidade} em poucos minutos.',
};

async function frases() {
  try {
    const guardadas = await (await caches.open('syden-avisos')).match('frases.json');
    return { ...RESERVA, ...(guardadas ? await guardadas.json() : {}) };
  } catch {
    return RESERVA;
  }
}

/** O nome isolado, para não embaralhar a frase nas línguas da direita para a esquerda (bidi.ts). */
const isolar = (s) => `\u2068${s}\u2069`;
const montar = (frase, valores) => frase.replace(/\{(\w+)\}/g, (tudo, n) => (valores[n] === undefined ? tudo : isolar(valores[n])));

async function mostrar(aviso) {
  const f = await frases();
  const quem = aviso.quem ?? 'Syden';
  let titulo = 'Syden';
  let body = '';
  let tag = 'syden';
  if (aviso.t === 'mensagem') {
    titulo = aviso.canal ? montar(f.emCanal, { quem, canal: `#${aviso.canal}` }) : quem;
    body = aviso.texto || f[aviso.traz] || '';
    tag = `channel-${aviso.channelId}`;
  } else if (aviso.t === 'ligacao') {
    // "ligou", e não "está ligando": a notificação fica na tela depois de a ligação acabar
    titulo = montar(f.ligacao, { quem });
    tag = `chamada-${aviso.channelId}`;
  } else if (aviso.t === 'convites') {
    titulo = f.convites;
    body = montar(f.convitesTexto, { comunidade: aviso.comunidade });
    tag = `convites-${aviso.communityId}`;
  }
  await self.registration.showNotification(titulo, {
    body,
    tag,
    renotify: true,
    icon: 'icon-192.png?v=d4',
    data: { communityId: aviso.communityId ?? null, channelId: aviso.channelId ?? null },
  });
}

self.addEventListener('push', (event) => {
  let aviso = {};
  try {
    aviso = event.data?.json() ?? {};
  } catch {
    // corpo estranho: o navegador exige mostrar alguma coisa, e sai o nome do Syden
  }
  event.waitUntil(mostrar(aviso));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const abrir = event.notification.data ?? {};
  event.waitUntil(
    (async () => {
      const abas = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((a) => a.url.startsWith(self.registration.scope));
      const aba = abas.find((a) => a.focused) ?? abas[0];
      if (aba) {
        aba.postMessage({ abrir });
        await aba.focus().catch(() => {});
        return;
      }
      await self.clients.openWindow(`./#abrir=${abrir.communityId ?? 'dm'}:${abrir.channelId ?? 0}`);
    })(),
  );
});
