// TODOS OS JOGOS DO COLETIVO, COM AMIGOS (30/11/2026, pedido dele: "veja se todos os jogos coletivos estão conseguindo jogar
// com os amigos"). Duas pessoas (ou mais, com PESSOAS=4) na mesma sala de voz; para cada jogo da aba Coletivo:
//
// - quem começa abre a partida com convite (pela API, com a largada de fábrica de cada jogo, sem escolher nada);
// - o convite aparece na tela de cada amigo, e ele aperta "Jogar" (na mesa, "Sentar");
// - quem começou aperta "Começar" na sala de espera (a mesa começa sozinha quando alguém senta);
// - depois de alguns segundos, para TODOS: a partida é deste jogo, já começou, a pessoa é jogadora, o painel está na tela,
//   e não houve erro de JavaScript nem resposta 4xx/5xx da API. Fotos de cada um em e2e/fotos/coletivos/.
//
//   node e2e/coletivos-com-amigos.mjs   (API de teste na 3099, site na 5174, LiveKit local na 7880)
//   JOGOS="mitologia,animais" para escolher; PESSOAS=4 (o Lobisomem pede 4)
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo } from './ajuda.mjs';

const API = 'http://localhost:3099';
const FOTOS = process.env.FOTOS ?? path.join('e2e', 'fotos', 'coletivos');
fs.mkdirSync(FOTOS, { recursive: true });
const s = Date.now().toString().slice(-5);
const N = Number(process.env.PESSOAS ?? 2);
const MESA = new Set(['gomoku', 'mancala', 'damas', 'naval', 'partida-de-xadrez', 'bichos']);

// a lista da aba Coletivo, tirada do próprio site
const fonte = fs.readFileSync(path.join('web', 'src', 'minijogos.ts'), 'utf8');
const bloco = fonte.slice(fonte.indexOf('export const JOGOS:'), fonte.indexOf('\n];', fonte.indexOf('export const JOGOS:')));
const TODOS = [...bloco.matchAll(/id: '([^']+)',[\s\S]*?abas: \[([^\]]*)\]/g)].filter((m) => m[2].includes('coletivo')).map((m) => m[1]);
const JOGOS = process.env.JOGOS ? process.env.JOGOS.split(',') : TODOS.filter((j) => j !== 'lobisomem' || N >= 4);

const { browser } = await abrirNavegador();
const pessoas = [];
const relatorio = [];
try {
  for (let i = 0; i < N; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 }, permissions: ['microphone', 'camera'] });
    const page = await ctx.newPage();
    const p = { page, nome: `amigo${i}x${s}`, erros: [] };
    page.on('pageerror', (e) => p.erros.push('JS: ' + String(e).slice(0, 200)));
    page.on('response', (r) => {
      if (r.url().startsWith(API + '/api/') && r.status() >= 400) p.erros.push(`${r.status()} ${r.request().method()} ${r.url().replace(API, '')}`);
    });
    await cadastrar(page, p.nome);
    await dispensarPresentes(page);
    p.token = await page.evaluate(() => localStorage.getItem('janja.token'));
    pessoas.push(p);
  }
  const api = async (p, metodo, caminho, corpo) => {
    const r = await fetch(API + caminho, {
      method: metodo,
      headers: { authorization: 'Bearer ' + p.token, ...(corpo ? { 'content-type': 'application/json' } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const [dono, ...amigos] = pessoas;
  const comunidade = (await api(dono, 'POST', '/api/communities', { name: 'Coletivos ' + s })).json;
  for (const a of amigos) await api(a, 'POST', '/api/communities/join', { code: comunidade.inviteCode });
  const canais = (await api(dono, 'GET', `/api/communities/${comunidade.id}/channels`)).json;
  const sala = canais.find((c) => c.name === 'Sala 1');
  for (const p of pessoas) {
    await p.page.reload();
    await dispensarPresentes(p.page);
    await p.page.locator('.rail-item', { hasText: /^C/ }).first().click().catch(() => {});
    await p.page.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
    await p.page.locator('.stage-controls').waitFor({ timeout: 30000 });
  }
  ok(`${N} pessoas na Sala 1; ${JOGOS.length} jogos para conferir`);

  for (const jogo of JOGOS) {
    const problemas = [];
    for (const p of pessoas) p.erros.length = 0;
    // A insígnia do fliperama (5 jogos diferentes com gente) cobre a tela: quem a ganha resgata, como faria uma pessoa.
    for (const p of pessoas) if (await p.page.locator('.revelacao').count()) await dispensarPresentes(p.page);
    // ainda na voz? (o painel da chamada na tela)
    for (const p of pessoas)
      if (!(await p.page.locator('.stage-controls').count())) problemas.push(`${p.nome}: saiu da sala de voz antes deste jogo`);
    try {
      const comeco = await api(dono, 'POST', `/api/channels/${sala.id}/minijogo`, { jogo, convidar: true });
      if (comeco.status !== 200) throw new Error(`começar: ${comeco.status} ${JSON.stringify(comeco.json)}`);
      for (const a of amigos) {
        const convite = a.page.locator('.minijogo-convite');
        await convite.waitFor({ timeout: 10000 }).catch(() => problemas.push(`${a.nome}: o convite não apareceu`));
        if (await convite.count()) await convite.locator('.btn-primary').click({ timeout: 8000 });
      }
      if (!MESA.has(jogo)) {
        const botao = dono.page.locator('.minijogo').getByRole('button', { name: 'Começar', exact: true }).last();
        try {
          await dono.page.waitForFunction(
            async ([api, t, id, n]) => {
              const r = await fetch(`${api}/api/channels/${id}/minijogo`, { headers: { authorization: 'Bearer ' + t } });
              const j = await r.json();
              return (j.partida?.convite?.presentes ?? 0) >= n;
            },
            [API, dono.token, sala.id, N],
            { timeout: 10000, polling: 300 },
          );
          await botao.click({ timeout: 8000 });
        } catch {
          problemas.push('o "Começar" da sala de espera não deu (largada pela API)');
          const l = await api(dono, 'POST', `/api/channels/${sala.id}/minijogo/largada`);
          if (l.status !== 200) problemas.push(`largada pela API: ${l.status} ${JSON.stringify(l.json)}`);
        }
      }
      await dono.page.waitForTimeout(4000);
      for (const p of pessoas) {
        const e = (await api(p, 'GET', `/api/channels/${sala.id}/minijogo`)).json?.partida;
        if (!e) problemas.push(`${p.nome}: sem partida`);
        else {
          if (e.jogo !== jogo) problemas.push(`${p.nome}: a partida é ${e.jogo}`);
          if (e.convite) problemas.push(`${p.nome}: ainda no convite`);
          if (e.souJogador === false) problemas.push(`${p.nome}: não é jogador`);
          if (e.terminada) problemas.push(`${p.nome}: já terminou`);
          if (MESA.has(jogo) && e.fase === 'esperando') problemas.push(`${p.nome}: a mesa ainda espera`);
        }
        const painel = p.page.locator('.minijogo');
        if (!(await painel.count())) problemas.push(`${p.nome}: o painel do jogo não está na tela`);
        if (await p.page.locator('text=/Algo deu errado|quebrou/i').count()) problemas.push(`${p.nome}: a tela de erro`);
        await p.page.screenshot({ path: path.join(FOTOS, `${jogo}-${pessoas.indexOf(p)}.png`) });
        for (const x of p.erros) problemas.push(`${p.nome}: ${x}`);
      }
    } catch (e) {
      problemas.push(String(e.message ?? e).split('\n')[0].slice(0, 300));
      for (const p of pessoas) await p.page.screenshot({ path: path.join(FOTOS, `${jogo}-${pessoas.indexOf(p)}-falha.png`) }).catch(() => {});
    }
    relatorio.push({ jogo, problemas });
    problemas.length ? falhou(`${jogo}: ${problemas.join(' | ')}`) : ok(`${jogo}: os ${N} jogando`);
    await api(dono, 'DELETE', `/api/channels/${sala.id}/minijogo`);
    for (const p of pessoas) await p.page.locator('.minijogo').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});
    await dono.page.waitForTimeout(400);
  }
} catch (e) {
  falhou(e.stack ?? String(e));
} finally {
  fs.writeFileSync(path.join(FOTOS, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
  await browser.close();
  resumo('os coletivos com amigos');
}
