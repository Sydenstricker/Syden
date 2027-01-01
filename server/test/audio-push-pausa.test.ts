/** As três de 01/01/2027: a mensagem de áudio, o aviso com o Syden fechado (push.ts) e a pausa dos convites. */
import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { after, test } from 'node:test';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { io as conectar, type Socket } from 'socket.io-client';
import { criarConta, servidorDeTeste } from './ajuda.js';

const { app, fechar } = await servidorDeTeste();
const push = await import('../src/push.js');
const { contarEntrada } = await import('../src/pausa-dos-convites.js');
const db = await import('../src/db.js');
await app.listen({ port: 0, host: '127.0.0.1' });
const endereco = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const sockets: Socket[] = [];
after(async () => {
  for (const s of sockets) s.disconnect();
  await fechar();
});
const ligar = (token: string) =>
  new Promise<Socket>((ok) => {
    const s = conectar(endereco, { auth: { token }, transports: ['websocket'], forceNew: true });
    sockets.push(s);
    s.on('connect', () => ok(s));
  });
const pausa = (ms = 120) => new Promise((ok) => setTimeout(ok, ms));
type Conta = Awaited<ReturnType<typeof criarConta>>;
const pedir = async (c: Conta, method: 'GET' | 'POST' | 'PUT', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, headers: { authorization: `Bearer ${c.token}` }, ...(payload === undefined ? {} : { payload: payload as object }) });
  return { codigo: r.statusCode, corpo: r.json() };
};

/** O que o navegador faz ao receber: decifra com a chave privada do aparelho. */
function decifrar(corpo: Buffer, privada: Buffer, auth: Buffer) {
  const sal = corpo.subarray(0, 16), deles = corpo.subarray(21, 86), cifrado = corpo.subarray(86);
  const e = createECDH('prime256v1');
  e.setPrivateKey(privada);
  const h = (s: Buffer, i: Buffer, info: Buffer, n: number) => Buffer.from(hkdfSync('sha256', i, s, info, n));
  const ikm = h(auth, e.computeSecret(deles), Buffer.concat([Buffer.from('WebPush: info\0'), e.getPublicKey(), deles]), 32);
  const d = createDecipheriv('aes-128-gcm', h(sal, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), h(sal, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
  d.setAuthTag(cifrado.subarray(-16));
  const claro = Buffer.concat([d.update(cifrado.subarray(0, -16)), d.final()]);
  assert.equal(claro.at(-1), 2);
  return claro.subarray(0, -1).toString();
}
function aparelho(nome: string, servico = 'https://fcm.googleapis.com/fcm/send/') {
  const e = createECDH('prime256v1');
  e.generateKeys();
  const auth = randomBytes(16);
  return { endpoint: servico + nome, p256dh: e.getPublicKey().toString('base64url'), auth: auth.toString('base64url'), ler: (c: Buffer) => JSON.parse(decifrar(c, e.getPrivateKey(), auth)) };
}
const cartas: { endpoint: string; corpo: Buffer; cab: Record<string, string> }[] = [];
let resposta = 201;
push.trocarCarteiro(async (endpoint, corpo, cab) => { cartas.push({ endpoint, corpo, cab }); return resposta; });
const recolher = async () => { await pausa(); return cartas.splice(0); };

const ana = await criarConta(app, 'ana-av');
const bia = await criarConta(app, 'bia-av');
const cai = await criarConta(app, 'cai-av');
const comunidade = (await pedir(ana, 'POST', '/api/communities', { name: 'Avisos' })).corpo as { id: number; inviteCode: string };
await pedir(bia, 'POST', '/api/communities/join', { code: comunidade.inviteCode });
const canal = (await pedir(ana, 'GET', `/api/communities/${comunidade.id}/channels`)).corpo.find((c: { type: string }) => c.type === 'text') as { id: number };
const conversa = (await pedir(ana, 'POST', '/api/direct', { userIds: [bia.user.id] })).corpo as { id: number };
const daAna = await ligar(ana.token);
const escrever = (channelId: number, content: string, replyTo?: number) => new Promise<{ ok: boolean }>((ok) => daAna.emit('message:send', { channelId, content, replyTo }, ok));
const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), randomBytes(400)]);
const audio = (c: Conta, canalId: number, q: string, payload: Buffer = webm) =>
  app.inject({ method: 'POST', url: `/api/channels/${canalId}/audio?${q}`, headers: { authorization: `Bearer ${c.token}`, 'content-type': 'application/octet-stream' }, payload });

test('a cifra bate com o exemplo da RFC 8291', () => {
  const b = (s: string) => Buffer.from(s, 'base64url');
  const corpo = push.cifrar(
    'When I grow up, I want to be a watermelon',
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
    'BTBZMqHH6r4Tts7J_aSIgg',
    { sal: b('DGv6ra1nlYgDCS1FRnbzlw'), privada: b('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw') },
  );
  assert.equal(
    corpo.toString('base64url'),
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  );
});

test('só se guarda endereço de serviço de avisos que existe', async () => {
  const bom = aparelho('x');
  for (const endpoint of ['http://fcm.googleapis.com/a', 'https://127.0.0.1/a', 'https://fcm.googleapis.com.mal.com/a', 'https://fcm.googleapis.com:8443/a', 'https://a@fcm.googleapis.com/a'])
    assert.equal((await pedir(bia, 'POST', '/api/push', { ...bom, endpoint })).codigo, 400, endpoint);
  assert.equal((await pedir(bia, 'POST', '/api/push', { ...bom, p256dh: Buffer.alloc(65, 4).toString('base64url') })).codigo, 400, 'ponto fora da curva');
  for (const s of ['https://web.push.apple.com/', 'https://updates.push.services.mozilla.com/wpush/v2/', 'https://wns2-par02p.notify.windows.com/w/']) assert.ok(push.aparelhoValido(aparelho('y', s)), s);
});

test('com o Syden fechado: chegam a conversa privada, a menção e a resposta; a mensagem comum do canal, não', async () => {
  const dela = aparelho('bia-celular');
  assert.equal((await pedir(bia, 'POST', '/api/push', dela)).codigo, 200);
  await escrever(conversa.id, 'oi, bia');
  let [c] = await recolher();
  assert.equal(c.endpoint, dela.endpoint);
  assert.deepEqual(dela.ler(c.corpo), { t: 'mensagem', quem: 'ana-av', canal: null, texto: 'oi, bia', traz: null, communityId: null, channelId: conversa.id });
  // a assinatura confere com a chave que o navegador recebeu
  const chave = Buffer.from((await pedir(bia, 'GET', '/api/push/chave')).corpo.chave, 'base64url');
  const [, token, k] = /^vapid t=(.+), k=(.+)$/.exec(c.cab.authorization)!;
  assert.equal(k, chave.toString('base64url'));
  const jwk = { kty: 'EC', crv: 'P-256', x: chave.subarray(1, 33).toString('base64url'), y: chave.subarray(33).toString('base64url') };
  assert.equal((await jwtVerify(token, createLocalJWKSet({ keys: [jwk] }), { audience: 'https://fcm.googleapis.com' })).payload.sub, 'https://syden.chat');

  await escrever(canal.id, 'bom dia');
  await escrever(canal.id, 'oi @bia-avulsa');
  assert.equal((await recolher()).length, 0);
  await escrever(canal.id, 'olha isso @bia-av');
  [c] = await recolher();
  assert.equal(dela.ler(c.corpo).communityId, comunidade.id);
  const daBia = db.createMessage(canal.id, bia.user.id, 'eu acho que sim', null);
  await escrever(canal.id, 'também acho', daBia.id);
  assert.equal((await recolher()).length, 1);
});

test('não avisa quem está usando o Syden, quem a própria página já avisa, nem quem bloqueou', async () => {
  const daBia = await ligar(bia.token);
  const [dela] = db.aparelhosDe(bia.user.id);
  const contar = async (aba: object) => { daBia.emit('aparelho', aba); await pausa(60); await escrever(conversa.id, 'e aí'); return (await recolher()).length; };
  assert.equal(await contar({ ativo: true, endpoint: null }), 0, 'em uso noutro aparelho');
  assert.equal(await contar({ ativo: false, endpoint: dela.endpoint, avisaSozinha: true }), 0, 'a aba aberta já avisa');
  assert.equal(await contar({ ativo: false, endpoint: dela.endpoint, avisaSozinha: false }), 1, 'o celular com a tela apagada');
  daBia.emit('presence:set', 'ocupado');
  assert.equal(await contar({ ativo: false, endpoint: null }), 0, 'não perturbe');
  daBia.disconnect();
  await pausa(60);
  db.bloquear(bia.user.id, ana.user.id);
  await escrever(canal.id, '@bia-av');
  assert.equal((await recolher()).length, 0, 'bloqueio');
  db.desbloquear(bia.user.id, ana.user.id);
});

test('o aparelho que sumiu sai da lista, e derrubar as sessões tira todos', async () => {
  resposta = 410;
  await escrever(conversa.id, 'some');
  assert.equal((await recolher()).length, 1);
  resposta = 201;
  assert.equal(db.aparelhosDe(bia.user.id).length, 0);
  for (let i = 0; i < 12; i++) db.guardarAparelho(bia.user.id, aparelho('n' + i));
  assert.equal(db.aparelhosDe(bia.user.id).length, 10);
  // outra conta no mesmo aparelho: o endereço passa para ela
  db.guardarAparelho(cai.user.id, aparelho('n11'));
  assert.equal(db.aparelhosDe(bia.user.id).length, 9);
  const edu = await criarConta(app, 'edu-av');
  db.guardarAparelho(edu.user.id, aparelho('edu'));
  db.bumpSessionVersion(edu.user.id);
  assert.equal(db.aparelhosDe(edu.user.id).length, 0);
});

test('a mensagem de áudio: chega com a duração e a onda, vira áudio, e não se edita', async () => {
  const r = await audio(ana, conversa.id, 'ms=4200&onda=0az9');
  assert.equal(r.statusCode, 200, r.body);
  const a = r.json().attachments[0];
  assert.deepEqual([a.mime, a.audioMs, a.onda], ['audio/webm', 4200, '0az9']);
  const arquivo = await app.inject({ method: 'GET', url: `/api/attachments/${a.id}/${a.key}` });
  assert.equal(arquivo.headers['content-type'], 'audio/webm');
  const lida = (await pedir(bia, 'GET', `/api/channels/${conversa.id}/messages`)).corpo.at(-1);
  assert.equal(lida.attachments[0].audioMs, 4200);
  assert.equal((await pedir(bia, 'GET', '/api/direct')).corpo.find((c: { id: number }) => c.id === conversa.id).lastMessageAudio, true);
  const resp = await audio(bia, conversa.id, `ms=900&onda=a&replyTo=${lida.id}`);
  assert.equal(resp.json().replyTo.audio, true);
  const edicao = await app.inject({ method: 'PATCH', url: `/api/messages/${lida.id}`, headers: { authorization: `Bearer ${ana.token}` }, payload: { content: 'x' } });
  assert.equal(edicao.statusCode, 400);
});

test('áudio torto, longo demais ou de quem não está na conversa é recusado', async () => {
  for (const q of ['ms=100&onda=a', 'ms=400000&onda=a', 'ms=NaN&onda=a', 'ms=1000&onda=', 'ms=1000&onda=%3Cb%3E', 'ms=1000']) assert.equal((await audio(ana, conversa.id, q)).statusCode, 400, q);
  assert.equal((await audio(ana, conversa.id, 'ms=1000&onda=a', Buffer.from('GIF89a......'))).statusCode, 400);
  assert.equal((await audio(cai, conversa.id, 'ms=1000&onda=a')).statusCode, 404);
});

test('à mão: com os convites em pausa ninguém entra, por nenhum código, e reabrir devolve', async () => {
  const url = `/api/communities/${comunidade.id}/pausa-dos-convites`;
  const aMais = (await pedir(bia, 'POST', `/api/communities/${comunidade.id}/convites`, { validade: '1d', usos: null })).corpo.code;
  assert.equal((await pedir(bia, 'PUT', url, { pausa: '1h' })).codigo, 403);
  assert.equal((await pedir(cai, 'PUT', url, { pausa: '1h' })).codigo, 404);
  assert.equal((await pedir(ana, 'PUT', url, { pausa: 'constructor' })).codigo, 400);
  assert.ok((await pedir(ana, 'PUT', url, { pausa: 'reabrir' })).corpo.ate.startsWith('9999'));
  for (const code of [comunidade.inviteCode, aMais]) {
    const r = await pedir(cai, 'POST', '/api/communities/join', { code });
    assert.equal(r.codigo, 410);
    assert.match(r.corpo.error, /pausa/);
  }
  assert.equal((await pedir(ana, 'PUT', url, { pausa: null })).corpo.ate, null);
  assert.equal((await pedir(cai, 'POST', '/api/communities/join', { code: aMais })).codigo, 200);
});

test('sozinha: muita gente em 10 minutos pausa por 1 hora e avisa quem administra; reaberta, espera um dia', async () => {
  const nova = (await pedir(ana, 'POST', '/api/communities', { name: 'Cheia' })).corpo as { id: number };
  const io = { to: () => ({ emit: (e: string, d: unknown) => avisos.push([e, d]) }), sockets: { adapter: { rooms: new Map() }, sockets: new Map() } } as never;
  const avisos: [string, { quantos: number }][] = [] as never;
  db.definirEntradaEmMassa(nova.id, 10);
  const agora = Date.now();
  for (let i = 0; i < 9; i++) contarEntrada(io, nova.id, 1000 + i, agora - 11 * 60_000);
  for (let i = 0; i < 9; i++) contarEntrada(io, nova.id, 2000 + (i % 9), agora);
  contarEntrada(io, nova.id, 2000, agora);
  assert.equal(db.pausaDosConvites(nova.id).ate, null, 'os de antes não contam, nem a mesma pessoa duas vezes');
  contarEntrada(io, nova.id, 3000, agora);
  assert.ok(db.pausaDosConvites(nova.id).ate);
  assert.equal(db.pausaDosConvites(nova.id, agora + 61 * 60_000).ate, null, 'acaba sozinha');
  assert.deepEqual([avisos.length, avisos[0][0], avisos[0][1].quantos], [1, 'convites:pausados', 10]);
  const [linha] = (await pedir(ana, 'GET', `/api/communities/${nova.id}/registro`)).corpo.entradas ?? (await pedir(ana, 'GET', `/api/communities/${nova.id}/registro`)).corpo;
  assert.deepEqual([linha.acao, linha.peloSyden, linha.detalhe], ['convites.pausa-automatica', true, '10']);
  await pedir(ana, 'PUT', `/api/communities/${nova.id}/pausa-dos-convites`, { pausa: null });
  for (let i = 0; i < 12; i++) contarEntrada(io, nova.id, 4000 + i, agora);
  assert.equal(db.pausaDosConvites(nova.id).ate, null);
});
