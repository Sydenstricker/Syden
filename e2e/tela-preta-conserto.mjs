// A TELA PRETA SE CONSERTA SOZINHA (01/12/2026, relato: "a tela está preta na live desde a atualização", de quem assiste
// pelo navegador). Desde 30/11 a tela de quem tem placa sai em H.264 HIGH; o Firefox que decodifica pelo OpenH264 só abre
// o baseline e recebia os quadros sem decodificar nenhum. Este teste monta exatamente isso:
//
// - a Ana transmite pelo Chrome COM JANELA (sai em H.264 high pela placa);
// - a Bia assiste num Firefox com o decodificador do sistema desligado (o OpenH264): a imagem não abre;
// - em ~12 s a Bia pede VP8, a Ana republica, e a imagem APARECE para a Bia, sem ninguém clicar em nada;
// - o diário ganha as três linhas: o pedido, a troca e "voltou a aparecer";
// - a transmissão seguinte da Ana já sai em VP8;
// - a Cris, que transmite na mesma sala e a quem a Bia não assiste, continua em H.264: o pedido é só para a Ana (24/12/2026:
//   com a cifra, o pedido chegava a todos, e uma tela que não abria trocava a de três pessoas).
//
// PRECISA DE UMA PLACA QUE CODIFIQUE H.264 HIGH e do Firefox do Playwright (npx playwright-core install firefox).
//   API de teste na 3099 (banco server/teste.db), site na 5174 e o LiveKit local
//   node e2e/tela-preta-conserto.mjs
import { DatabaseSync } from 'node:sqlite';
import { firefox } from 'playwright-core';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador({ comJanela: true });
const ff = await firefox.launch({
  headless: false,
  firefoxUserPrefs: {
    'media.navigator.streams.fake': true,
    'media.navigator.permission.disabled': true,
    // o LiveKit do teste está na mesma máquina, e o Firefox recusa candidatos de loopback por padrão
    'media.peerconnection.ice.loopback': true,
    'media.peerconnection.ice.obfuscate_host_addresses': false,
    // O CASO: sem o decodificador do sistema, o H.264 vai pelo OpenH264, que só abre o baseline
    'media.navigator.mediadatadecoder_h264_enabled': false,
  },
});
const s = Date.now().toString().slice(-5);

const PREPARO = () => {
  window.__conexoes = [];
  const Original = window.RTCPeerConnection;
  window.RTCPeerConnection = function (...args) {
    const pc = new Original(...args);
    window.__conexoes.push(pc);
    return pc;
  };
  window.RTCPeerConnection.prototype = Original.prototype;
  Object.setPrototypeOf(window.RTCPeerConnection, Original);
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1920, height: 1080 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => {
      n++;
      ctx.fillStyle = `hsl(${(n * 7) % 360} 70% 50%)`;
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.fillStyle = '#fff';
      ctx.fillRect((n * 9) % 1920, 400, 200, 200);
    }, 1000 / 30);
    return canvas.captureStream(30);
  };
};

/** O codec da tela que sai da Ana AGORA: a que codifica quadros novos (a faixa anterior fica no relatório, parada). */
const codecSaindo = (page) =>
  page.evaluate(async () => {
    const ler = async () => {
      const mapa = new Map();
      for (const pc of window.__conexoes) {
        if (pc.connectionState === 'closed') continue;
        const r = await pc.getStats();
        r.forEach((e) => {
          if (e.type !== 'outbound-rtp' || e.kind !== 'video') return;
          const c = r.get(e.codecId);
          mapa.set(e.id, { quadros: e.framesEncoded ?? 0, codec: `${c?.mimeType} ${/profile-level-id=(\w+)/.exec(c?.sdpFmtpLine ?? '')?.[1] ?? ''}`.trim() });
        });
      }
      return mapa;
    };
    const antes = await ler();
    await new Promise((pronto) => setTimeout(pronto, 1500));
    const depois = await ler();
    for (const [id, v] of depois) if (v.quadros > (antes.get(id)?.quadros ?? 0)) return v.codec;
    return null;
  });

/** O brilho médio do que a Bia vê (0: preto ou sem imagem). */
const brilhoDaBia = (page) =>
  page.locator('.stage-main video').first().evaluate((v) => {
    if (!v.videoWidth) return 0;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const x = c.getContext('2d');
    x.drawImage(v, 0, 0, 64, 36);
    const d = x.getImageData(0, 0, 64, 36).data;
    let soma = 0;
    for (let i = 0; i < d.length; i += 4) soma += d[i] + d[i + 1] + d[i + 2];
    return soma / (d.length / 4) / 3;
  }).catch(() => 0);

async function entrar(nome, nav) {
  const ctx = await nav.newContext({ viewport: { width: 1400, height: 900 }, locale: 'pt-BR', ...(nav === browser ? { permissions: ['microphone', 'camera'] } : {}) });
  const page = vigiar(await ctx.newPage());
  await page.addInitScript(PREPARO);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  await page.locator('.channel-name', { hasText: /^Sala 2$/ }).first().click();
  await page.locator('.stage-controls').waitFor({ timeout: 30000 });
  return page;
}

const linhaDoDiario = (padrao) => {
  const banco = new DatabaseSync('server/teste.db', { readOnly: true });
  try {
    return banco.prepare("SELECT detail FROM health_events WHERE kind = 'app:transmissão' AND detail LIKE ? ORDER BY id DESC LIMIT 1").get(padrao)?.detail ?? null;
  } finally {
    banco.close();
  }
};

try {
  const ana = await entrar('ana' + s, browser);
  const temHigh = await ana.evaluate(() =>
    RTCRtpSender.getCapabilities('video').codecs.some((c) => c.mimeType === 'video/H264' && /profile-level-id=(64|4d)/.test(c.sdpFmtpLine ?? '')),
  );
  if (!temHigh) {
    console.log('— esta máquina não codifica H.264 high pela placa: não há o que medir aqui.');
  } else {
    const bia = await entrar('bia' + s, ff);
    ok('a Ana (Chrome) e a Bia (Firefox, só baseline) entraram na Sala 2');

    await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
    await ana.locator('.screenshare-option').first().click();

    const cris = await entrar('cris' + s, browser);
    await cris.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
    await cris.locator('.screenshare-option').first().click();
    // a Ana assiste à Cris: sem ninguém assistindo, a tela dela nem seria codificada
    await ana.locator('.stream-invite', { hasText: 'cris' + s }).getByRole('button', { name: 'Assistir' }).click();
    await bia.locator('.stream-invite', { hasText: 'ana' + s }).getByRole('button', { name: 'Assistir' }).click();
    await bia.locator('.stage-main video').first().waitFor({ timeout: 20000 });
    await ana.waitForTimeout(3000);
    const antes = await codecSaindo(ana);
    /H264 64/.test(antes ?? '') ? ok(`a tela sai em ${antes}, o que este Firefox não abre`) : falhou('a tela não saiu em H.264 high: ' + antes);

    // Sem ninguém tocar em nada: a imagem tem de aparecer.
    let brilho = 0;
    let segundos = 0;
    for (; segundos < 45 && brilho < 20; segundos++) {
      await bia.waitForTimeout(1000);
      brilho = await brilhoDaBia(bia);
    }
    brilho >= 20 ? ok(`a imagem aparece para a Bia sozinha, em ~${segundos} s (brilho ${brilho.toFixed(0)})`) : falhou('a imagem não apareceu para a Bia em 45 s');
    const depois = await codecSaindo(ana);
    /VP8/.test(depois ?? '') ? ok(`a Ana passou a transmitir em ${depois}`) : falhou('a Ana não trocou de codec: ' + depois);

    const daCris = await codecSaindo(cris);
    /H264 64/.test(daCris ?? '') ? ok(`a Cris, a quem ninguém pediu nada, continua em ${daCris}`) : falhou('a tela da Cris mudou: ' + daCris);
    linhaDoDiario(`cris${s}%tela trocada%`) ? falhou('a Cris trocou com um pedido que não era para ela') : ok('e o diário não tem troca nenhuma da Cris');

    await bia.waitForTimeout(5000);
    const pedido = linhaDoDiario(`bia${s}%pedi VP8%`);
    pedido ? ok('o diário tem o pedido da Bia: ' + pedido) : falhou('sem a linha do pedido');
    const troca = linhaDoDiario(`ana${s}%tela trocada%`);
    troca ? ok('o diário tem a troca da Ana: ' + troca) : falhou('sem a linha da troca');
    const voltou = linhaDoDiario(`bia${s}%voltou a aparecer%`);
    voltou ? ok('e o diário sabe que resolveu: ' + voltou) : falhou('sem a linha de que a imagem voltou');

    // A transmissão seguinte da Ana já nasce em VP8.
    await ana.locator('.stage-controls button[aria-label="Opções da transmissão"]').click();
    await ana.getByRole('menuitem', { name: 'Parar de compartilhar' }).or(ana.locator('.screenshare-menu .danger')).first().click();
    await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').waitFor({ timeout: 10000 });
    {
      await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
      await ana.locator('.screenshare-option').first().click();
      await ana.waitForTimeout(6000);
      const segunda = await codecSaindo(ana);
      /VP8/.test(segunda ?? '') ? ok('a transmissão seguinte já sai em VP8') : falhou('a seguinte saiu em ' + segunda);
      let b2 = 0;
      for (let i = 0; i < 15 && b2 < 20; i++) {
        await bia.waitForTimeout(1000);
        b2 = await brilhoDaBia(bia);
      }
      if (b2 >= 20) ok('e a Bia a vê de primeira');
      else {
        await bia.screenshot({ path: 'e2e/fotos/tela-preta-segunda.png' });
        if (process.env.DIAGNOSTICO) {
          for (let i = 0; i < 6; i++) {
            const st = await bia.evaluate(async () => {
              const o = [];
              for (const pc of window.__conexoes) {
                if (pc.connectionState === 'closed') continue;
                const r = await pc.getStats();
                r.forEach((e) => {
                  if (e.type === 'inbound-rtp' && e.kind === 'video')
                    o.push({ mid: e.mid, bytes: e.bytesReceived, rec: e.framesReceived, dec: e.framesDecoded, drop: e.framesDropped, pli: e.pliCount, fir: e.firCount, nack: e.nackCount, codec: r.get(e.codecId)?.mimeType });
                });
              }
              return o;
            });
            console.log('  bia', i * 5, 's:', JSON.stringify(st));
            await bia.waitForTimeout(5000);
          }
          console.log('  diário da bia:', linhaDoDiario(`bia${s}%tela preta%`));
          console.log('  brilho no fim:', (await brilhoDaBia(bia)).toFixed(0));
        }
        falhou('a Bia não viu a segunda transmissão (foto em e2e/fotos/tela-preta-segunda.png)');
      }
    }
  }
} catch (erro) {
  falhou(String(erro));
} finally {
  await browser.close();
  await ff.close();
  resumo('a tela preta se conserta sozinha');
}
