/**
 * OS MINI-GAMES NA CHAMADA PRIVADA (30/11/2026, pedido de quem usa: "jogar os joguinhos em call privada"). A chamada da
 * conversa é sala: quem está nela começa e joga; quem é da conversa e não entrou na chamada vê, mas não começa; quem não é
 * da conversa nem enxerga. O aviso de que a partida mudou vai só a quem é da conversa.
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as conectar, type Socket } from 'socket.io-client';
import { comToken, criarConta, servidorDeTeste } from './ajuda.js';

const { app, fechar } = await servidorDeTeste();
await app.listen({ port: 0, host: '127.0.0.1' });
const endereco = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const sockets: Socket[] = [];
after(async () => {
  for (const s of sockets) s.disconnect();
  await fechar();
});

await criarConta(app, 'primeira-jogo-privado');
const contaAna = await criarConta(app, 'ana-jogo-privado');
const contaBia = await criarConta(app, 'bia-jogo-privado');
const contaCaio = await criarConta(app, 'caio-jogo-privado');
const ana = comToken(app, contaAna.token);
const bia = comToken(app, contaBia.token);
const caio = comToken(app, contaCaio.token);

const comunidade = (await ana('POST', '/api/communities', { name: 'Turma do jogo privado' })).json();
for (const quem of [bia, caio]) await quem('POST', '/api/communities/join', { code: comunidade.inviteCode });
const conversa = (await ana('POST', '/api/direct', { userIds: [contaBia.user.id] })).json() as { id: number };

const ligar = (token: string) =>
  new Promise<Socket>((ok) => {
    const s = conectar(endereco, { auth: { token }, transports: ['websocket'] });
    sockets.push(s);
    s.on('connect', () => ok(s));
  });
const entrar = (s: Socket, channelId: number) => new Promise<{ ok: boolean }>((ok) => s.emit('voice:join', { channelId }, ok));
const esperar = () => new Promise((ok) => setTimeout(ok, 150));

const daAna = await ligar(contaAna.token);
const daBia = await ligar(contaBia.token);
const doCaio = await ligar(contaCaio.token);
const avisos = new Map<string, number[]>([['bia', []], ['caio', []]]);
daBia.on('minijogo:mudou', (e: { channelId: number }) => avisos.get('bia')!.push(e.channelId));
doCaio.on('minijogo:mudou', (e: { channelId: number }) => avisos.get('caio')!.push(e.channelId));

test('fora da chamada, quem é da conversa não começa; quem não é, nem enxerga', async () => {
  const fora = await ana('POST', `/api/channels/${conversa.id}/minijogo`, { jogo: 'gomoku' });
  assert.equal(fora.statusCode, 403);
  assert.equal((await caio('GET', `/api/channels/${conversa.id}/minijogo`)).statusCode, 404);
});

test('na chamada, os dois jogam, e o aviso vai só a quem é da conversa', async () => {
  assert.equal((await entrar(daAna, conversa.id)).ok, true);
  assert.equal((await entrar(daBia, conversa.id)).ok, true);
  await esperar();
  const comecou = await ana('POST', `/api/channels/${conversa.id}/minijogo`, { jogo: 'gomoku' });
  assert.equal(comecou.statusCode, 200, comecou.body);
  await esperar();
  assert.ok(avisos.get('bia')!.includes(conversa.id), 'a Bia, da conversa, fica sabendo');
  assert.equal(avisos.get('caio')!.length, 0, 'o Caio, que não é da conversa, não');
  const daBiaVe = await bia('GET', `/api/channels/${conversa.id}/minijogo`);
  assert.equal(daBiaVe.statusCode, 200);
  assert.equal(daBiaVe.json().partida?.jogo, 'gomoku');
  assert.equal((await ana('DELETE', `/api/channels/${conversa.id}/minijogo`)).statusCode, 200);
});

test('um jogo de convite: a Bia aceita e a Ana dá a largada', async () => {
  const convite = await ana('POST', `/api/channels/${conversa.id}/minijogo`, { jogo: 'mitologia', convidar: true });
  assert.equal(convite.statusCode, 200, convite.body);
  const aceite = await bia('POST', `/api/channels/${conversa.id}/minijogo/convite`, { resposta: 'jogar' });
  assert.equal(aceite.statusCode, 200, aceite.body);
  const largada = await ana('POST', `/api/channels/${conversa.id}/minijogo/largada`);
  assert.equal(largada.statusCode, 200, largada.body);
  assert.equal(largada.json().partida?.jogo, 'mitologia');
  assert.equal((await ana('DELETE', `/api/channels/${conversa.id}/minijogo`)).statusCode, 200);
});
