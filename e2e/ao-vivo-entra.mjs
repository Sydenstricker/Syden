// O CLIQUE NO "AO VIVO" ENTRA E ASSISTE (10/12/2026, relato: "ele clica no ao vivo e não acontece nada"). A ana transmite
// na Sala 1; a bia, FORA da chamada, passa o mouse no selo (a espiada) e clica: entra na sala já vendo a transmissão.
//   node e2e/ao-vivo-entra.mjs   (API de teste na 3099, site na 5174 e LiveKit local)
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const { browser } = await abrirNavegador({ argsExtras: ['--autoplay-policy=no-user-gesture-required'] });
const s = Date.now().toString().slice(-5);
const TELA_FALSA = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
    const ctx = canvas.getContext('2d');
    let n = 0;
    setInterval(() => { ctx.fillStyle = `hsl(${(n += 7) % 360} 70% 50%)`; ctx.fillRect(0, 0, 640, 360); }, 1000 / 15);
    return canvas.captureStream(15);
  };
};
async function conta(nome) {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, permissions: ['microphone'] });
  const page = vigiar(await ctx.newPage());
  page.on('console', (m) => { if (m.type() === 'error') console.log(`[${nome} ${m.type()}]`, m.text().slice(0, 300)); });
  await page.addInitScript(TELA_FALSA);
  await cadastrar(page, nome);
  await dispensarPresentes(page);
  await page.locator('.rail-list .rail-item').first().click();
  return page;
}
const ana = await conta('ana' + s);
await ana.locator('.channel-name', { hasText: /^Sala 1$/ }).first().click();
await ana.locator('.stage-controls').waitFor({ timeout: 30000 });
await ana.locator('.stage-controls button[aria-label="Compartilhar tela"]').click();
await ana.locator('.screenshare-option').first().click();
ok('ana transmite');

const bia = await conta('bia' + s);
await bia.waitForTimeout(4000);
await bia.screenshot({ path: 'e2e/fotos/ao-vivo-entra-bia-inicio.png' });
const selo = bia.locator('.live-badge').first();
await selo.hover(); await bia.waitForTimeout(3000);
const espiada = await bia.evaluate(() => { const v = document.querySelector('.live-preview video'); return v ? { w: v.videoWidth, t: v.currentTime } : (document.querySelector('.live-preview')?.textContent || 'sem espiada'); });
console.log('espiada:', JSON.stringify(espiada));
await bia.screenshot({ path: 'e2e/fotos/ao-vivo-entra-bia-espiada.png' });
await selo.click(); await bia.waitForTimeout(3000);
await bia.locator('.stage-controls').waitFor({ timeout: 20000 }).then(() => ok('clicar no AO VIVO entra na sala'), () => falhou('clicar no AO VIVO não entrou na sala'));
await bia.waitForTimeout(5000);
const v1 = await bia.evaluate(() => [...document.querySelectorAll('.stage-main video')].map((v) => ({ w: v.videoWidth, t: v.currentTime })));
console.log('vídeos depois do AO VIVO:', JSON.stringify(v1));
v1.some((v) => v.w > 0 && v.t > 0) ? ok('e já abre a transmissão, sem outro clique') : falhou('entrou, mas a transmissão não abriu');
(await bia.locator('.stream-invite').count()) === 0 ? ok('sem o convite "Assistir" pendente') : falhou('o convite Assistir continua lá');
await bia.screenshot({ path: 'e2e/fotos/ao-vivo-entra-bia-clicou-selo.png' });
await bia.waitForTimeout(8000);
await bia.screenshot({ path: 'e2e/fotos/ao-vivo-entra-bia-depois.png' });
const naChamada = await bia.locator('.stage-controls').count();
naChamada ? ok('a bia entrou na chamada') : falhou('a bia não entrou na chamada');
const video = await bia.evaluate(() => [...document.querySelectorAll('video')].map((v) => ({ w: v.videoWidth, h: v.videoHeight, t: v.currentTime })));
console.log('vídeos da bia:', JSON.stringify(video));
video.some((v) => v.w > 0 && v.t > 0) ? ok('a transmissão aparece para a bia') : falhou('a transmissão não aparece para a bia');
await resumo('o AO VIVO entra e assiste');
await browser.close();
