/** O COLORIR JUNTO (colorir-juntos.ts): o link basta, menos com bloqueio; todos veem a mesma folha; a mesa sobrevive ao reinício. */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as conectar, type Socket } from 'socket.io-client';
import { criarConta, servidorDeTeste } from './ajuda.js';

const { app, fechar } = await servidorDeTeste();
const { esquecerMesas, lerMudancas, limparMesas, MAXIMO_DE_GENTE, quantasMesas, VALIDADE_MS } = await import('../src/colorir-juntos.js');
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
type R = { id: string; pagina: string; dono: number; guiado: boolean; tintas: [number, string][]; gente: { id: number; nome: string }[]; erro?: string };
const pedir = (s: Socket, evento: string, dados: unknown) => new Promise<R>((ok) => s.emit(evento, dados, ok));
const chega = <T>(s: Socket, evento: string) => new Promise<T>((ok, erro) => { const r = setTimeout(() => erro(new Error('não chegou ' + evento)), 2000); s.once(evento, (d: T) => { clearTimeout(r); ok(d); }); });

const ana = await criarConta(app, 'ana-cor');
const bia = await criarConta(app, 'bia-cor');
const cai = await criarConta(app, 'cai-cor');
const daAna = await ligar(ana.token), daBia = await ligar(bia.token), doCai = await ligar(cai.token);

test('quem abre o link recebe a folha como está, e a pintura de um chega a todos, inclusive a quem pintou', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'horta', tintas: [[3, '#f7b2bd'], [7, 'ouro']] });
  assert.match(mesa.id, /^[\w-]{16}$/);
  const gente = chega<{ gente: { id: number }[] }>(daAna, 'colorir:gente');
  const r = await pedir(daBia, 'colorir:entrar', { id: mesa.id });
  assert.equal(r.pagina, 'horta');
  assert.equal(r.dono, ana.user.id);
  assert.deepEqual(r.tintas, [[3, '#f7b2bd'], [7, 'ouro']]);
  assert.deepEqual((await gente).gente.map((g) => g.id).sort(), [ana.user.id, bia.user.id].sort());
  const [a, b] = [chega<{ mudancas: unknown }>(daAna, 'colorir:pintou'), chega<{ mudancas: unknown }>(daBia, 'colorir:pintou')];
  daBia.emit('colorir:pintar', { id: mesa.id, mudancas: [[3, null], [9, 'noite']] });
  assert.deepEqual((await a).mudancas, [[3, null], [9, 'noite']]);
  assert.deepEqual((await b).mudancas, [[3, null], [9, 'noite']]);
  assert.deepEqual((await pedir(doCai, 'colorir:entrar', { id: mesa.id })).tintas, [[7, 'ouro'], [9, 'noite']]);
});

test('quem abre o link de uma folha guiada cai no modo guiado, e a ordem da pintura se mantém', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'cafe', guiado: true, tintas: [[9, '#f5c518'], [2, '#9fd8d0']] });
  const r = await pedir(daBia, 'colorir:entrar', { id: mesa.id });
  assert.equal(r.guiado, true);
  assert.deepEqual(r.tintas, [[9, '#f5c518'], [2, '#9fd8d0']]);
  const livre = await pedir(daAna, 'colorir:abrir', { pagina: 'cafe', guiado: 'sim', tintas: [] });
  assert.equal((await pedir(daBia, 'colorir:entrar', { id: livre.id })).guiado, false);
});

test('quem não está na mesa não pinta, e tinta estranha é recusada com a folha certa de volta', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'cafe', tintas: [[1, '#ffffff']] });
  daBia.emit('colorir:pintar', { id: mesa.id, mudancas: [[1, 'ouro']] });
  const volta = chega<{ tintas: unknown }>(daAna, 'colorir:folha');
  daAna.emit('colorir:pintar', { id: mesa.id, mudancas: [[1, 'url(http://x)']] });
  assert.deepEqual((await volta).tintas, [[1, '#ffffff']]);
  assert.equal(lerMudancas([[0, '#ABCDEF']]), null);
  assert.equal(lerMudancas([[500, 'ouro']]), null);
  assert.equal(lerMudancas([[1.5, 'ouro']]), null);
  assert.equal(lerMudancas('x'), null);
  assert.equal((await pedir(daAna, 'colorir:abrir', { pagina: 'outra', tintas: [] })).erro, 'mesa');
});

test('com bloqueio, o link responde como se não existisse', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'cacau', tintas: [] });
  db.bloquear(ana.user.id, cai.user.id);
  assert.deepEqual(await pedir(doCai, 'colorir:entrar', { id: mesa.id }), await pedir(doCai, 'colorir:entrar', { id: 'nao-existe-00000' }));
  db.desbloquear(ana.user.id, cai.user.id);
});

test('o servidor reiniciou: quem abriu refaz a mesa com o mesmo id, e o link continua valendo', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'cacau', tintas: [[2, 'prata']] });
  esquecerMesas();
  assert.equal((await pedir(daBia, 'colorir:entrar', { id: mesa.id })).erro, 'mesa');
  assert.equal((await pedir(daAna, 'colorir:abrir', { id: mesa.id, pagina: 'cacau', tintas: [[2, 'prata']] })).id, mesa.id);
  assert.deepEqual((await pedir(daBia, 'colorir:entrar', { id: mesa.id })).tintas, [[2, 'prata']]);
  // o id de uma mesa que existe não é tomado por outra pessoa
  assert.notEqual((await pedir(doCai, 'colorir:abrir', { id: mesa.id, pagina: 'cacau', tintas: [] })).id, mesa.id);
});

test('a mesa tem lugar para um número certo de pessoas', async () => {
  const mesa = await pedir(daAna, 'colorir:abrir', { pagina: 'cacau', tintas: [] });
  for (let i = 1; i < MAXIMO_DE_GENTE; i++) {
    const c = await criarConta(app, `cor-${i}`);
    assert.equal((await pedir(await ligar(c.token), 'colorir:entrar', { id: mesa.id })).erro, undefined);
  }
  assert.equal((await pedir(daBia, 'colorir:entrar', { id: mesa.id })).erro, 'cheia');
});

test('a mesa vazia espera um dia pelo amigo e depois some', async () => {
  for (const s of sockets) s.disconnect();
  await new Promise((ok) => setTimeout(ok, 200));
  limparMesas(Date.now() + VALIDADE_MS - 60_000);
  assert.ok(quantasMesas() > 0);
  limparMesas(Date.now() + VALIDADE_MS + 60_000);
  assert.equal(quantasMesas(), 0);
});

test('os mais jogados: as partidas e os recordes contam, o antigo pesa menos, e é só da pessoa', async () => {
  for (let i = 0; i < 3; i++) db.registrarPartida('stop', 1, 1, ana.user.id, [ana.user.id, bia.user.id]);
  db.registrarPartida('arena', 1, 1, ana.user.id, [ana.user.id]);
  db.guardarRecordeDoSolo(ana.user.id, 'cozinha-paciencia', '', 10, false);
  const ler = async (token: string) => (await app.inject({ method: 'GET', url: '/api/me/mais-jogados', headers: { authorization: `Bearer ${token}` } })).json().jogos as Record<string, number>;
  const dela = await ler(ana.token);
  assert.deepEqual(Object.keys(dela).sort(), ['bichos', 'cozinha', 'stop']);
  assert.ok(dela.stop > 2.9 && dela.cozinha > 0.9);
  assert.deepEqual(Object.keys(await ler(bia.token)), ['stop']);
  assert.ok(Math.abs(db.maisJogadosDe(ana.user.id, Date.now() + 21 * 86_400_000).stop - 1.5) < 0.05);
});
