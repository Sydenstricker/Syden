// OS OITO CORPOS NO QUARTO 3D DA MESHY (10/12/2026): cada corpo do criador com o NOSSO esqueleto (glb.py com GLB_CORPO), no
// tema "meshy". Fotografa o quarto com cada um e monta uma folha em e2e/fotos/coelhos-meshy-3d/.
//
//   node e2e/coelhos-meshy-3d.mjs   (API de teste na 3099 e site de desenvolvimento na 5174)
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo } from './ajuda.mjs';

const FOTOS = path.join('e2e', 'fotos', 'coelhos-meshy-3d');
fs.mkdirSync(FOTOS, { recursive: true });
const CORPOS = ['mascote', 'mascote-f', 'mascote-f-moletom', 'orelha-caida', 'orelha-caida-f-moletom', 'musculoso', 'musculoso-f', 'musculoso-f-curta'];
const codigo = (corpo) => 'SYD1-' + Buffer.from(JSON.stringify({ c: corpo })).toString('base64').replace(/=+$/, '');
const s = Date.now().toString().slice(-5);

const { browser } = await abrirNavegador({ viewport: { width: 1300, height: 950 } });
try {
  const contexto = await browser.newContext({ viewport: { width: 1300, height: 950 } });
  const p = await contexto.newPage();
  p.on('pageerror', (e) => falhou('erro: ' + String(e).slice(0, 200)));
  await cadastrar(p, 'cmesh' + s);
  await dispensarPresentes(p);
  await p.locator('.rail-logo').click();
  const botao = p.locator('.quarto-estilo-botao');
  await botao.waitFor({ timeout: 30_000 });
  await p.evaluate(() => {
    localStorage.setItem('syden:quarto3d-tema', 'meshy');
    window.dispatchEvent(new Event('syden:quarto3d-tema'));
  });
  for (const corpo of CORPOS) {
    // a cena lê o corpo ao nascer: ida ao 2D e volta recria a cena
    if (await p.locator('.quarto3d-caixa:not(.escondida) canvas').count()) {
      await botao.click();
      await p.locator('.quarto-novo iframe').waitFor({ timeout: 30_000 });
    }
    await p.evaluate((c) => (window.coelhoAvatarDoTeste = c), codigo(corpo));
    await botao.click();
    await p.locator('.quarto3d-caixa:not(.escondida) canvas').waitFor({ timeout: 30_000 });
    await p.waitForFunction(() => window.quarto3dDoTeste?.medida().desenhados > 20, null, { timeout: 30_000 });
    await p.waitForTimeout(3000);
    await p.locator('.quarto3d-caixa').screenshot({ path: path.join(FOTOS, corpo + '.png') });
    ok(corpo);
  }
} catch (e) {
  falhou(String(e.stack ?? e));
} finally {
  await browser.close();
  resumo();
}
