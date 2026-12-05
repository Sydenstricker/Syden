/**
 * UM STUN NOSSO (04/12/2026, para o Modo LAN, modo-lan.ts). O STUN só responde "o seu endereço na internet é este": o
 * computador atrás do roteador de casa descobre por onde o amigo pode alcançá-lo, e a ligação direta tenta por ali.
 *
 * É NOSSO para nenhum terceiro (o Google, por exemplo) ficar sabendo o endereço de quem usa o Syden. Ele só troca uns
 * poucos pacotes na hora de conectar: estar na Alemanha não pesa no atraso do jogo, que vai direto de casa a casa.
 *
 * Só o pedido de Binding da RFC 5389, sem autenticação nem TURN (nada passa por aqui depois de conectar). Escuta em UDP
 * nos dois protocolos (IPv4 e IPv6). Precisa da porta aberta no firewall do servidor (UDP 3478) e de um nome que NÃO
 * passe pela Cloudflare (ela não repassa UDP): por isso o padrão é o domínio do LiveKit, que já é direto.
 *
 * STUN_PORTA muda a porta; STUN_ENDERECO troca o que vai para o navegador ("stun:host:porta", separados por vírgula);
 * STUN_DESLIGADO=sim não sobe o STUN (o Modo LAN segue, só sem descobrir o endereço público).
 */
import { createSocket, type RemoteInfo, type Socket } from 'node:dgram';
import { isIPv4 } from 'node:net';
import { config } from './config.js';

const COOKIE = 0x2112a442;
const BINDING_PEDIDO = 0x0001;
const BINDING_RESPOSTA = 0x0101;
const XOR_MAPPED_ADDRESS = 0x0020;
const SOFTWARE = 0x8022;

export const PORTA_DO_STUN = Number(process.env.STUN_PORTA ?? 3478);
let ligado: Socket | null = null;

/** A resposta a um pedido de Binding, ou null se o pacote não é um pedido válido. Pura, para os testes. */
export function responderStun(pacote: Buffer, de: { address: string; port: number }): Buffer | null {
  if (pacote.length < 20 || pacote.length > 1024) return null;
  // Os dois primeiros bits de toda mensagem STUN são zero; o tipo, o comprimento múltiplo de 4 e o cookie conferem o resto.
  if ((pacote[0] & 0xc0) !== 0) return null;
  if (pacote.readUInt16BE(0) !== BINDING_PEDIDO) return null;
  const comprimento = pacote.readUInt16BE(2);
  if (comprimento % 4 !== 0 || 20 + comprimento !== pacote.length) return null;
  if (pacote.readUInt32BE(4) !== COOKIE) return null;
  const transacao = pacote.subarray(8, 20);

  // O endereço que chegou por IPv6 pode ser um IPv4 embrulhado (::ffff:1.2.3.4): devolve o IPv4.
  const endereco = de.address.startsWith('::ffff:') && isIPv4(de.address.slice(7)) ? de.address.slice(7) : de.address;
  const v4 = isIPv4(endereco);
  const atributo = Buffer.alloc(4 + (v4 ? 8 : 20));
  atributo.writeUInt16BE(XOR_MAPPED_ADDRESS, 0);
  atributo.writeUInt16BE(v4 ? 8 : 20, 2);
  atributo.writeUInt8(0, 4);
  atributo.writeUInt8(v4 ? 0x01 : 0x02, 5);
  atributo.writeUInt16BE(de.port ^ (COOKIE >>> 16), 6);
  const bytes = v4 ? Buffer.from(endereco.split('.').map(Number)) : ipv6EmBytes(endereco);
  const chave = Buffer.concat([Buffer.from([0x21, 0x12, 0xa4, 0x42]), transacao]);
  for (let i = 0; i < bytes.length; i++) atributo[8 + i] = bytes[i] ^ chave[i];

  const nome = Buffer.from('Syden');
  const software = Buffer.alloc(4 + 8);
  software.writeUInt16BE(SOFTWARE, 0);
  software.writeUInt16BE(nome.length, 2);
  nome.copy(software, 4);

  const corpo = Buffer.concat([atributo, software]);
  const cabecalho = Buffer.alloc(20);
  cabecalho.writeUInt16BE(BINDING_RESPOSTA, 0);
  cabecalho.writeUInt16BE(corpo.length, 2);
  cabecalho.writeUInt32BE(COOKIE, 4);
  transacao.copy(cabecalho, 8);
  return Buffer.concat([cabecalho, corpo]);
}

function ipv6EmBytes(endereco: string): Buffer {
  const semZona = endereco.split('%')[0];
  const [esq, dir = ''] = semZona.split('::');
  const a = esq ? esq.split(':') : [];
  const b = semZona.includes('::') ? (dir ? dir.split(':') : []) : [];
  const grupos = semZona.includes('::') ? [...a, ...Array(8 - a.length - b.length).fill('0'), ...b] : a;
  const saida = Buffer.alloc(16);
  grupos.forEach((g, i) => saida.writeUInt16BE(parseInt(g || '0', 16), i * 2));
  return saida;
}

/** O que vai para o navegador montar a conexão. */
export function enderecoDoStun(): string[] {
  if (process.env.STUN_ENDERECO) return process.env.STUN_ENDERECO.split(',').map((s) => s.trim()).filter(Boolean);
  if (/^(sim|1|true)$/i.test(process.env.STUN_DESLIGADO ?? '')) return [];
  let host = 'localhost';
  try {
    host = new URL(config.livekit.url.replace(/^ws/, 'http')).hostname;
  } catch {
    /* fica o localhost */
  }
  return [`stun:${host}:${PORTA_DO_STUN}`];
}

/** Sobe o STUN. Se a porta estiver ocupada (outro servidor de teste, por exemplo), avisa e segue sem ele. */
export function ligarStun() {
  if (ligado || /^(sim|1|true)$/i.test(process.env.STUN_DESLIGADO ?? '')) return;
  const s = createSocket({ type: 'udp6', ipv6Only: false });
  s.on('message', (pacote: Buffer, de: RemoteInfo) => {
    const resposta = responderStun(pacote, de);
    if (resposta) s.send(resposta, de.port, de.address);
  });
  s.on('error', (erro) => {
    console.warn(`STUN do Modo LAN desligado: ${erro.message}`);
    s.close();
    ligado = null;
  });
  s.bind(PORTA_DO_STUN);
  // Não segura o processo: o servidor de teste fecha sem esperar o STUN.
  s.unref();
  ligado = s;
}
