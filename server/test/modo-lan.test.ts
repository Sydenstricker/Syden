/**
 * O MODO LAN (modo-lan.ts e stun.ts): o STUN responde o endereço certo (RFC 5389), e a sala só junta amigos aceitos,
 * repassa o aperto de mão só entre os dois e fecha quando um sai.
 */
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { io as conectar, type Socket } from 'socket.io-client';
import { criarConta, servidorDeTeste } from './ajuda.js';

const { app, fechar } = await servidorDeTeste();
const { salasAbertas, abrirSessaoDeTeste, temEndereco } = await import('../src/modo-lan.js');
const { responderStun } = await import('../src/stun.js');
const db = await import('../src/db.js');
await app.listen({ port: 0, host: '127.0.0.1' });
const endereco = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
const sockets: Socket[] = [];
after(async () => {
  for (const s of sockets) s.disconnect();
  await fechar();
});

const primeira = await criarConta(app, 'primeira-lan');
const ana = await criarConta(app, 'ana-lan');
const bia = await criarConta(app, 'bia-lan');
const cai = await criarConta(app, 'cai-lan');
db.pedirAmizade(ana.user.id, bia.user.id);
db.aceitarAmizade(bia.user.id, ana.user.id);

const ligar = (token: string) =>
  new Promise<Socket>((ok) => {
    const s = conectar(endereco, { auth: { token }, transports: ['websocket'] });
    sockets.push(s);
    s.on('connect', () => ok(s));
  });
const pedir = <T>(s: Socket, evento: string, dados: unknown) => new Promise<T>((ok) => s.emit(evento, dados, ok));
const esperar = (ms = 150) => new Promise((ok) => setTimeout(ok, ms));

const daAna = await ligar(ana.token);
const daBia = await ligar(bia.token);
const doCai = await ligar(cai.token);

/** Um pedido de Binding com a transação dada. */
function pedido(transacao: Buffer) {
  const b = Buffer.alloc(20);
  b.writeUInt16BE(0x0001, 0);
  b.writeUInt16BE(0, 2);
  b.writeUInt32BE(0x2112a442, 4);
  transacao.copy(b, 8);
  return b;
}
/** Lê o XOR-MAPPED-ADDRESS da resposta, como o navegador faz. */
function lerEndereco(r: Buffer) {
  assert.equal(r.readUInt16BE(0), 0x0101);
  assert.equal(r.readUInt32BE(4), 0x2112a442);
  const chave = Buffer.concat([Buffer.from([0x21, 0x12, 0xa4, 0x42]), r.subarray(8, 20)]);
  let i = 20;
  while (i < r.length) {
    const tipo = r.readUInt16BE(i);
    const tam = r.readUInt16BE(i + 2);
    if (tipo === 0x0020) {
      const familia = r[i + 5];
      const porta = r.readUInt16BE(i + 6) ^ 0x2112;
      const bytes = [...r.subarray(i + 8, i + 8 + (familia === 1 ? 4 : 16))].map((b, k) => b ^ chave[k]);
      const ip =
        familia === 1
          ? bytes.join('.')
          : Array.from({ length: 8 }, (_, k) => ((bytes[k * 2] << 8) | bytes[k * 2 + 1]).toString(16)).join(':');
      return { ip, porta };
    }
    i += 4 + tam + ((4 - (tam % 4)) % 4);
  }
  throw new Error('sem XOR-MAPPED-ADDRESS');
}

test('o STUN devolve o endereço de quem perguntou, em IPv4 e em IPv6', () => {
  const tx = Buffer.from('abcdefghijkl');
  const r4 = responderStun(pedido(tx), { address: '::ffff:200.1.2.3', port: 51234 });
  assert.ok(r4);
  assert.deepEqual(lerEndereco(r4), { ip: '200.1.2.3', porta: 51234 });
  assert.deepEqual(r4.subarray(8, 20), tx);
  const r6 = responderStun(pedido(tx), { address: '2804:7f1:ec41:79e7::8d8d', port: 40000 });
  assert.ok(r6);
  assert.deepEqual(lerEndereco(r6), { ip: '2804:7f1:ec41:79e7:0:0:0:8d8d', porta: 40000 });
});

test('o STUN ignora o que não é um pedido de Binding', () => {
  assert.equal(responderStun(Buffer.from('oi'), { address: '1.2.3.4', port: 1 }), null);
  const semCookie = pedido(Buffer.alloc(12));
  semCookie.writeUInt32BE(0, 4);
  assert.equal(responderStun(semCookie, { address: '1.2.3.4', port: 1 }), null);
  const resposta = pedido(Buffer.alloc(12));
  resposta.writeUInt16BE(0x0101, 0);
  assert.equal(responderStun(resposta, { address: '1.2.3.4', port: 1 }), null);
});

test('só amigo aceito entra, e não na própria sala', async () => {
  const sala = await pedir<{ id: string; stun: string[] }>(daAna, 'lan:abrir', null);
  assert.ok(sala.id);
  assert.ok(Array.isArray(sala.stun));
  assert.deepEqual(await pedir(daAna, 'lan:entrar', { id: sala.id }), { erro: 'voce' });
  assert.deepEqual(await pedir(doCai, 'lan:entrar', { id: sala.id }), { erro: 'amigo' });
  assert.deepEqual(await pedir(daBia, 'lan:entrar', { id: 'inventado-123' }), { erro: 'sala' });
});

test('o aperto de mão vai só entre os dois, e sair fecha a sala dos dois lados', async () => {
  const chegou: { nome: string }[] = [];
  const naAna: string[] = [];
  const naBia: string[] = [];
  const noCai: string[] = [];
  const fins: string[] = [];
  daAna.on('lan:chegou', (x) => chegou.push(x));
  daAna.on('lan:sinal', ({ dados }) => naAna.push(dados));
  daBia.on('lan:sinal', ({ dados }) => naBia.push(dados));
  doCai.on('lan:sinal', ({ dados }) => noCai.push(dados));
  daBia.on('lan:fim', () => fins.push('bia'));

  const sala = await pedir<{ id: string }>(daAna, 'lan:abrir', null);
  const entrou = await pedir<{ id: string; dono: string }>(daBia, 'lan:entrar', { id: sala.id });
  assert.equal(entrou.dono, 'ana-lan');
  // Ocupada: ninguém mais entra.
  assert.deepEqual(await pedir(daBia, 'lan:entrar', { id: sala.id }), { erro: 'sala' });
  await esperar();
  assert.equal(chegou[0]?.nome, 'bia-lan');

  daAna.emit('lan:sinal', { id: sala.id, dados: 'oferta' });
  daBia.emit('lan:sinal', { id: sala.id, dados: 'resposta' });
  // Quem não é da sala não manda nada.
  doCai.emit('lan:sinal', { id: sala.id, dados: 'intruso' });
  await esperar();
  assert.deepEqual(naBia, ['oferta']);
  assert.deepEqual(naAna, ['resposta']);
  assert.deepEqual(noCai, []);

  daAna.emit('lan:fechar', { id: sala.id });
  await esperar();
  assert.deepEqual(fins, ['bia']);
  assert.equal(salasAbertas(), 0);
});

test('o convite direto: chega só a quem foi chamado, só ele entra, e o "Agora não" avisa quem chamou', async () => {
  const convites: { id: string; de: { username: string } }[] = [];
  const convitesFim: string[] = [];
  const finsDaAna: { id: string; motivo: string }[] = [];
  const noCai: unknown[] = [];
  daBia.on('lan:convite', (x) => convites.push(x));
  daBia.on('lan:convite-fim', ({ id }) => convitesFim.push(id));
  daAna.on('lan:fim', (x) => finsDaAna.push(x));
  doCai.on('lan:convite', (x) => noCai.push(x));

  // Só amigo aceito pode ser chamado, e não a si mesmo.
  assert.deepEqual(await pedir(daAna, 'lan:abrir', { para: cai.user.id }), { erro: 'amigo' });
  assert.deepEqual(await pedir(daAna, 'lan:abrir', { para: ana.user.id }), { erro: 'voce' });

  const sala = await pedir<{ id: string }>(daAna, 'lan:abrir', { para: bia.user.id });
  await esperar();
  assert.equal(convites.at(-1)?.id, sala.id);
  assert.equal(convites.at(-1)?.de.username, 'ana-lan');
  assert.deepEqual(noCai, []);
  // A sala do convite é só da bia (o cai nem é amigo; o teste é que o id não abre para mais ninguém).
  assert.deepEqual(await pedir(doCai, 'lan:entrar', { id: sala.id }), { erro: 'sala' });
  // Quem não foi chamado não recusa por ninguém.
  doCai.emit('lan:recusar', { id: sala.id });
  await esperar();
  assert.equal(salasAbertas(), 1);
  // A bia diz "Agora não": a ana fica sabendo, e a sala fecha.
  daBia.emit('lan:recusar', { id: sala.id });
  await esperar();
  assert.deepEqual(finsDaAna.at(-1), { id: sala.id, motivo: 'recusou' });
  assert.ok(convitesFim.includes(sala.id));
  assert.equal(salasAbertas(), 0);

  // Outro convite, aceito: entra, e o cartão some dos outros aparelhos dela.
  const outra = await pedir<{ id: string }>(daAna, 'lan:abrir', { para: bia.user.id });
  const entrou = await pedir<{ id: string }>(daBia, 'lan:entrar', { id: outra.id });
  assert.equal(entrou.id, outra.id);
  await esperar();
  assert.ok(convitesFim.includes(outra.id));
  daAna.emit('lan:fechar', { id: outra.id });
  await esperar();
  assert.equal(salasAbertas(), 0);
});

test('até 4 pessoas: o anfitrião abre até 3 lugares no mesmo grupo, sem repetir quem já foi chamado', async () => {
  const dan = await criarConta(app, 'dan-lan');
  const eva = await criarConta(app, 'eva-lan');
  const fil = await criarConta(app, 'fil-lan');
  for (const x of [dan, eva, fil]) {
    db.pedirAmizade(ana.user.id, x.user.id);
    db.aceitarAmizade(x.user.id, ana.user.id);
  }
  const doDan = await ligar(dan.token);
  const primeiro = await pedir<{ id: string }>(daAna, 'lan:abrir', { para: bia.user.id });
  const grupo = primeiro.id;
  // Grupo que não é dela, recusado.
  assert.deepEqual(await pedir(daAna, 'lan:abrir', { grupo: 'nao-existe', para: dan.user.id }), { erro: 'sala' });
  assert.deepEqual(await pedir(doDan, 'lan:abrir', { grupo, para: ana.user.id }), { erro: 'sala' });
  // A mesma pessoa duas vezes, não.
  assert.deepEqual(await pedir(daAna, 'lan:abrir', { grupo, para: bia.user.id }), { erro: 'ja' });
  const segundo = await pedir<{ id: string }>(daAna, 'lan:abrir', { grupo, para: dan.user.id });
  const terceiro = await pedir<{ id: string }>(daAna, 'lan:abrir', { grupo });
  assert.equal(salasAbertas(), 3);
  // O quarto convidado passaria de 4 pessoas.
  assert.deepEqual(await pedir(daAna, 'lan:abrir', { grupo, para: eva.user.id }), { erro: 'cheia' });
  // Quem entrou num lugar não ocupa outro pelo link.
  assert.equal((await pedir<{ id: string }>(daBia, 'lan:entrar', { id: primeiro.id })).id, primeiro.id);
  assert.deepEqual(await pedir(daBia, 'lan:entrar', { id: terceiro.id }), { erro: 'sala' });
  // O sinal de cada lugar vai só ao convidado daquele lugar.
  assert.equal((await pedir<{ id: string }>(doDan, 'lan:entrar', { id: segundo.id })).id, segundo.id);
  const naBia: unknown[] = [];
  daBia.on('lan:sinal', (x) => naBia.push(x));
  daAna.emit('lan:sinal', { id: segundo.id, dados: 'só para o dan' });
  await esperar();
  assert.deepEqual(naBia, []);
  // Abrir sem o grupo começa outro jogo: os lugares antigos fecham.
  const novo = await pedir<{ id: string }>(daAna, 'lan:abrir', null);
  assert.equal(salasAbertas(), 1);
  daAna.emit('lan:fechar', { id: novo.id });
  doDan.disconnect();
  await esperar();
  assert.equal(salasAbertas(), 0);
  void fil;
});

const http = (token: string, metodo: string, caminho: string, corpo?: unknown) =>
  fetch(endereco + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });

test('o relatório: só quem esteve na sessão manda, sem endereço, e só quem administra lê', async () => {
  abrirSessaoDeTeste('sessao-de-teste', ana.user.id, bia.user.id);
  const dados = { v: 1, papel: 'dono', onde: 'Chrome 158', rede: { ipv6: true, stun: true, candidatos: { 'host-v6': 2 } }, ligacao: { estado: 'ligou', via: 'ipv6' }, medida: { rttMediana: 18 } };
  assert.equal((await http(ana.token, 'POST', '/api/modo-lan/relatorio', { sessao: 'sessao-de-teste', dados })).status, 200);
  assert.equal((await http(bia.token, 'POST', '/api/modo-lan/relatorio', { sessao: 'sessao-de-teste', dados: { ...dados, papel: 'convidado' } })).status, 200);
  // Quem não esteve na sessão, não.
  assert.equal((await http(cai.token, 'POST', '/api/modo-lan/relatorio', { sessao: 'sessao-de-teste', dados })).status, 404);
  // Com cara de endereço, recusado.
  assert.equal((await http(ana.token, 'POST', '/api/modo-lan/relatorio', { sessao: 'sessao-de-teste', dados: { ...dados, x: '200.1.2.3' } })).status, 400);
  assert.equal((await http(ana.token, 'POST', '/api/modo-lan/relatorio', { sessao: 'sessao-de-teste', dados: { ...dados, x: '2804:7f1:ec41:79e7::8d8d' } })).status, 400);
  // Ler: só quem administra.
  assert.equal((await http(ana.token, 'GET', '/api/modo-lan/relatorios')).status, 403);
  const r = (await (await http(primeira.token, 'GET', '/api/modo-lan/relatorios')).json()) as { sessoes: { sessao: string; lados: { papel: string; nome: string }[] }[] };
  const s = r.sessoes.find((x) => x.sessao === 'sessao-de-teste');
  assert.ok(s);
  assert.deepEqual(s.lados.map((l) => l.papel).sort(), ['anfitriao', 'convidado']);
});

test('o detector de endereço não confunde os números do relatório', () => {
  assert.equal(temEndereco(JSON.stringify({ onde: 'app 0.1.14', res: '640x360', ice: ['checking@120', 'connected@340'], codec: 'video/VP8', rtt: 12.5 })), false);
  assert.equal(temEndereco('192.168.15.4'), true);
  assert.equal(temEndereco('fe80::7ae9:cfff:fe2d:b150'), true);
});
