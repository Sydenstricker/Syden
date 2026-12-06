// O MODO LAN (04/12/2026, ver web/src/modoLan.ts): a ana abre pelo computador do quarto, manda o link à bia (amiga
// aceita), a bia abre, os dois computadores se ligam direto (aqui, na mesma máquina) e os dois veem o resultado: por onde
// ligou, o atraso e o envio. O cai, que não é amigo, recebe a recusa.
//
//   node e2e/modo-lan.mjs   (API de teste na 3099, site na 5174)
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const API = process.env.API ?? 'http://localhost:3099';
const { browser } = await abrirNavegador();
const s = Date.now().toString().slice(-5);

async function entrar(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone', 'clipboard-read', 'clipboard-write'] });
  const page = vigiar(await ctx.newPage());
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  return page;
}
const token = (page) => page.evaluate(() => localStorage.getItem('janja.token'));
async function api(page, metodo, caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: metodo,
    headers: { Authorization: `Bearer ${await token(page)}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  return r.json().catch(() => ({}));
}

try {
  const ana = await entrar('ana' + s);
  const bia = await entrar('bia' + s);
  const cai = await entrar('cai' + s);

  // A amizade pela API (o caminho da tela de Amigos é testado em outro lugar).
  await api(ana, 'POST', '/api/amigos', { username: 'bia' + s });
  const pedidos = await api(bia, 'GET', '/api/amigos');
  const daAna = (pedidos.amigos ?? pedidos.pedidos ?? pedidos).find?.((a) => a.username === 'ana' + s) ?? null;
  const idDaAna = daAna?.id ?? daAna?.userId;
  await api(bia, 'POST', `/api/amigos/${idDaAna}/aceitar`);

  // A ana abre pelo endereço (o botão do computador do quarto faz o mesmo).
  await ana.evaluate(() => (window.location.hash = '#modo-lan'));
  const campo = ana.locator('.modo-lan-link input');
  await campo.waitFor({ timeout: 15000 });
  const link = await campo.inputValue();
  /#lan=[\w-]+$/.test(link) ? ok('a ana tem o link do Modo LAN') : falhou(`link estranho: ${link}`);
  await ana.screenshot({ path: 'e2e/fotos/modo-lan-link.png' });

  // O cai não é amigo: recusado.
  await cai.goto(link);
  await cai.locator('.modo-lan').getByText('só entre amigos aceitos').waitFor({ timeout: 20000 })
    .then(() => ok('o cai, que não é amigo, é recusado'))
    .catch(() => falhou('o cai não viu a recusa'));

  // A bia abre o link: a medida começa sozinha nos dois.
  await bia.goto(link);
  const pronto = (page) => page.locator('.modo-lan .modo-lan-numeros').waitFor({ timeout: 90000 });
  await Promise.all([pronto(ana), pronto(bia)]);
  ok('a ana e a bia veem o resultado');
  for (const [nome, page] of [['ana', ana], ['bia', bia]]) {
    const titulo = await page.locator('.modo-lan .modo-lan-bom, .modo-lan .modo-lan-ruim').first().innerText();
    const numeros = await page.locator('.modo-lan-numeros').innerText();
    console.log(`  ${nome}: ${titulo} | ${numeros.replace(/\n/g, ' ')}`);
    /Ligou direto/.test(titulo) ? ok(`${nome}: ligou direto`) : falhou(`${nome}: ${titulo}`);
  }
  await ana.screenshot({ path: 'e2e/fotos/modo-lan-resultado.png' });
  await ana.locator('.modo-lan').getByRole('button', { name: 'Copiar o resultado' }).click();
  console.log('  copiado:\n' + (await ana.evaluate(() => navigator.clipboard.readText())).replace(/^/gm, '    '));

  // O TESTE DE JOGAR JUNTO: a ana roda a Corrida, a bia vê a imagem e dirige com as setas.
  await ana.locator('.modo-lan').getByRole('button', { name: 'Jogar a Corrida juntos' }).click();
  await ana.locator('.modo-lan-corrida canvas').first().waitFor({ timeout: 30000 });
  ok('a Corrida abriu na janela da ana');
  const videoDaBia = bia.locator('.modo-lan-video');
  await videoDaBia.waitFor({ timeout: 20000 });
  await bia.waitForFunction(() => {
    const v = document.querySelector('.modo-lan-video');
    return v && v.videoWidth > 0 && v.readyState >= 2;
  }, null, { timeout: 20000 })
    .then(() => ok('a bia recebe a imagem da Corrida'))
    .catch(() => falhou('a imagem da Corrida não chegou à bia'));
  // A bia acelera por 8 s, virando no fim (a contagem da largada leva uns 3 s). A janela da ANA fica na frente: sem foco,
  // a Corrida pausa (em casa são dois computadores, cada um com a sua janela na frente).
  await ana.bringToFront();
  await bia.keyboard.down('ArrowUp');
  await bia.waitForTimeout(4000);
  const andou1 = await ana.evaluate(() => window.corridaProgresso ?? 0);
  await bia.waitForTimeout(3000);
  const andou2 = await ana.evaluate(() => window.corridaProgresso ?? 0);
  // O progresso é a fração da volta: a largada fica antes da linha (~0,99) e passa a 0 ao cruzá-la.
  const andou = (andou2 - andou1 + 1) % 1;
  andou > 0.02 && andou < 0.9
    ? ok(`o kart da ana anda com o acelerador da bia (${(andou * 100).toFixed(1)}% da volta em 3 s)`)
    : falhou(`o kart não andou: ${andou1} → ${andou2}`);
  // O SOM (06/12/2026): o ronco do kart da ana chega à bia pela ligação direta, junto com a imagem.
  const som = await bia.evaluate(async () => {
    const v = document.querySelector('.modo-lan-video');
    const faixa = v?.srcObject?.getAudioTracks?.()[0];
    if (!faixa) return { faixa: false };
    const ctx = new AudioContext();
    await ctx.resume().catch(() => {});
    const analisador = ctx.createAnalyser();
    ctx.createMediaStreamSource(new MediaStream([faixa])).connect(analisador);
    const amostra = new Float32Array(analisador.fftSize);
    let pico = 0;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 100));
      analisador.getFloatTimeDomainData(amostra);
      for (const x of amostra) pico = Math.max(pico, Math.abs(x));
    }
    void ctx.close();
    return { faixa: true, estado: faixa.readyState, pico, mudo: v.muted, volume: v.volume };
  });
  som.faixa && som.estado === 'live' && som.pico > 0.001
    ? ok(`o som da Corrida chega à bia (pico ${som.pico.toFixed(3)}${som.mudo ? ', o navegador começou mudo' : ''})`)
    : falhou(`o som não chegou: ${JSON.stringify(som)}`);
  await bia.keyboard.down('ArrowRight');
  await bia.waitForTimeout(800);
  const naAna = await ana.evaluate(() => window.lanControles ?? null);
  naAna && naAna.n > 30 && naAna.ultimo.a && naAna.ultimo.direcao === 1
    ? ok(`o comando da bia chega à ana (${naAna.n} recebidos, acelerando e virando)`)
    : falhou(`o comando não chegou como devia: ${JSON.stringify(naAna)}`);
  await bia.keyboard.up('ArrowRight');
  await bia.keyboard.up('ArrowUp');
  const numeros = await bia.locator('.modo-lan-jogo .modo-lan-numeros').innerText();
  console.log('  bia jogando: ' + numeros.replace(/\n/g, ' '));
  await ana.screenshot({ path: 'e2e/fotos/modo-lan-jogo-anfitriao.png' });
  await bia.screenshot({ path: 'e2e/fotos/modo-lan-jogo-convidado.png' });
  // Parar: a imagem some da bia.
  await ana.locator('.modo-lan-jogo').getByRole('button', { name: 'Parar o jogo' }).click();
  await videoDaBia.waitFor({ state: 'detached', timeout: 10000 })
    .then(() => ok('parar o jogo tira a imagem da bia'))
    .catch(() => falhou('a imagem continuou na bia depois de parar'));
  const solto = await ana.evaluate(() => window.lanControles?.n ?? 0);
  await ana.waitForTimeout(1000);
  (await ana.evaluate(() => window.lanControles?.n ?? 0)) === solto
    ? ok('depois de parar, a ana não obedece mais ao controle da bia')
    : falhou('a ana continuou recebendo o controle depois de parar');

  // O RELATÓRIO: os dois lados mandaram os números sozinhos (o banco da API de teste, server/teste.db).
  await ana.waitForTimeout(1500);
  const sessao = link.split('#lan=')[1];
  const { DatabaseSync } = await import('node:sqlite');
  const banco = new DatabaseSync(process.env.BANCO ?? 'server/teste.db', { readOnly: true });
  const lados = banco.prepare('SELECT papel, dados FROM lan_relatorios WHERE sessao = ?').all(sessao).map((l) => ({ papel: l.papel, d: JSON.parse(l.dados) }));
  banco.close();
  const anf = lados.find((l) => l.papel === 'anfitriao')?.d;
  const conv = lados.find((l) => l.papel === 'convidado')?.d;
  anf && conv ? ok('os dois lados mandaram o relatório') : falhou(`relatórios: ${lados.map((l) => l.papel).join(', ') || 'nenhum'}`);
  if (anf && conv) {
    anf.ligacao.estado === 'ligou' && conv.ligacao.estado === 'ligou' && anf.medida?.rttMediana !== undefined
      ? ok(`a ligação e a medida estão no relatório (${anf.ligacao.via}, ${anf.ligacao.tipoLocal}↔${anf.ligacao.tipoRemoto}, ligou em ${anf.ligacao.ligouEmMs} ms)`)
      : falhou('faltou a ligação ou a medida no relatório');
    const rc = conv.jogo?.retratos?.at(-1);
    const ra = anf.jogo?.retratos?.at(-1);
    rc && ra && rc.fps !== null && ra.controlesPorS > 0
      ? ok(`os retratos do jogo chegaram (convidado: ${rc.fps} fps, espera ${rc.buffer} ms, botão→tela ${rc.total} ms; anfitrião: ${ra.kbps} kbps, ${ra.controlesPorS} comandos/s, folga máx ${ra.maiorLacuna} ms)`)
      : falhou(`retratos: convidado ${JSON.stringify(rc)} anfitrião ${JSON.stringify(ra)}`);
    console.log('  caminhos achados (anfitrião): ' + JSON.stringify(anf.rede.candidatos));
  }
} catch (e) {
  falhou(String(e?.stack ?? e));
} finally {
  await browser.close();
  resumo();
}
