// O PILOTO DO ACABAMENTO 3D (09/12/2026, pedido dele: "a troca do 3D para o 2D não pode gerar um choque"). Fotografa o
// quarto de pixel art e o quarto 3D em cada variação do acabamento (web/src/acabamento3d.ts), de dia e de noite, e monta as
// folhas lado a lado em e2e/fotos/acabamento-3d/. As fotos do 2D são também a fonte da paleta (web/src/paletaDoQuarto.ts,
// por e2e/acabamento-3d-paleta.py): rodar este, a paleta, e este de novo.
//
//   node e2e/acabamento-3d.mjs   (API de teste na 3099 e site de desenvolvimento na 5174)
//   MESHY=1 node e2e/acabamento-3d.mjs   o tema "meshy" do quarto 3D (os móveis gerados a partir do 2D), sem e com a pintura
import fs from 'node:fs';
import path from 'node:path';
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo } from './ajuda.mjs';

const MESHY = process.env.MESHY === '1';
const FOTOS = path.join('e2e', 'fotos', MESHY ? 'acabamento-3d-meshy' : 'acabamento-3d');
fs.mkdirSync(FOTOS, { recursive: true });
const s = Date.now().toString().slice(-5);
const VARIACOES = MESHY
  ? { '0-de-hoje': null, '1-meshy': { meshy: true }, '2-meshy-pintura': { meshy: true, pintura: 3 } }
  : {
  '0-de-hoje': null,
  // a segunda rodada (09/12/2026, ele: "um 3D equivalente seria uma pintura"): o filtro de pintura, sem pixel
  '1-pintura-so': { pintura: 3 },
  '2-pintura-macia': { pintura: 4, degraus: 'macio', contorno: 0.45, paleta: 0.25 },
  '3-pintura-forte': { pintura: 6, degraus: 'macio', contorno: 0.45, paleta: 0.25 },
};

const { browser } = await abrirNavegador({ viewport: { width: 1300, height: 950 } });
try {
  const contexto = await browser.newContext({ viewport: { width: 1300, height: 950 } });
  const p = await contexto.newPage();
  p.on('pageerror', (e) => /acabamento|quarto3d/.test(String(e.stack ?? e)) && falhou('erro: ' + String(e).slice(0, 200)));
  await cadastrar(p, 'acab' + s);
  await dispensarPresentes(p);
  await p.locator('.rail-logo').click();
  const botao = p.locator('.quarto-estilo-botao');
  await botao.waitFor({ timeout: 30_000 });

  const foto2d = async (nome) => {
    await p.locator('.quarto-novo iframe').waitFor({ timeout: 30_000 });
    await p.waitForTimeout(4000);
    await p.locator('.quarto-novo').screenshot({ path: path.join(FOTOS, nome + '.png') });
  };
  const ir3d = async (variacao) => {
    await p.evaluate((v) => {
      const { meshy, ...acab } = v ?? {};
      // o tema "meshy" do quarto 3D (temas.ts): os móveis gerados a partir dos sprites do 2D
      if (meshy) localStorage.setItem('syden:quarto3d-tema', 'meshy');
      else localStorage.removeItem('syden:quarto3d-tema');
      window.dispatchEvent(new Event('syden:quarto3d-tema'));
      if (Object.keys(acab).length) localStorage.setItem('syden.acabamento3d', JSON.stringify(acab));
      else localStorage.removeItem('syden.acabamento3d');
    }, variacao);
    // a cena 3D lê o acabamento ao nascer: ida ao 2D e volta recria a cena
    if (await p.locator('.quarto3d-caixa:not(.escondida) canvas').count()) {
      await botao.click();
      await p.locator('.quarto-novo iframe').waitFor({ timeout: 30_000 });
    }
    await botao.click();
    await p.locator('.quarto3d-caixa:not(.escondida) canvas').waitFor({ timeout: 30_000 });
    await p.waitForFunction(() => window.quarto3dDoTeste?.medida().desenhados > 20, null, { timeout: 30_000 });
    await p.waitForTimeout(2500);
  };
  const foto3d = (nome) => p.locator('.quarto3d-caixa').screenshot({ path: path.join(FOTOS, nome + '.png') });

  for (const hora of ['a', 'b']) {
    await foto2d(`${hora}-2d`);
    for (const [nome, v] of Object.entries(VARIACOES)) {
      await ir3d(v);
      await foto3d(`${hora}-3d-${nome}`);
      const m = await p.evaluate(() => window.quarto3dDoTeste.medida());
      console.log(`   ${hora} ${nome}: ${m.ms.toFixed(2)} ms por quadro`);
    }
    ok(`hora ${hora}: o 2D e ${Object.keys(VARIACOES).length} variações do 3D`);
    if (hora === 'a') {
      // o abajur troca o dia e a noite (o coelho anda até ele antes)
      const pt = await p.evaluate(() => window.quarto3dDoTeste.pontoDaFuncao('abajur'));
      const caixa = await p.locator('.quarto3d-caixa').boundingBox();
      await p.mouse.click(caixa.x + pt.x, caixa.y + pt.y);
      await p.waitForTimeout(6000);
      await botao.click();
    }
  }
  await p.evaluate(() => (localStorage.removeItem('syden.acabamento3d'), localStorage.removeItem('syden:quarto3d-tema')));
} finally {
  await browser.close();
}
resumo();
