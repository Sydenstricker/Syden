// O app mede quanto o próprio Syden gasta (desktop/src/metricas.js, 01/12/2026): núcleos por grupo de processo, memória e
// o monitor. Este teste abre o app de desenvolvimento, pede a medida pela ponte (window.sydenDesktop.uso) e confere que
// ela vem coerente. SYDEN_URL escolhe o site (de fábrica, o do ar; só lê a página de entrada).
//
//   node e2e/uso-do-syden-no-app.mjs
import { _electron } from 'playwright-core';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const pasta = mkdtempSync(join(tmpdir(), 'syden-uso-'));
const env = { ...process.env, SYDEN_URL: process.env.SYDEN_URL ?? 'https://syden.chat/app/', SYDEN_PASTA_DE_DADOS: join(pasta, 'dados') };
delete env.ELECTRON_RUN_AS_NODE;

const app = await _electron.launch({
  executablePath: resolve(process.env.EMPACOTADO ? 'desktop/release/win-unpacked/Syden.exe' : 'node_modules/electron/dist/electron.exe'),
  args: process.env.EMPACOTADO ? [] : [resolve('desktop')],
  env,
});
let falhou = false;
const conferir = (ok, texto) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${texto}`);
  if (!ok) falhou = true;
};
try {
  const pagina = await app.firstWindow();
  await pagina.waitForLoadState('domcontentloaded');
  await pagina.waitForTimeout(3000);
  const uso = await pagina.evaluate(() => window.sydenDesktop?.uso?.());
  console.log(JSON.stringify(uso, null, 1));
  conferir(uso && typeof uso.nucleos === 'number', 'a medida chegou');
  conferir(uso && uso.nucleos > 0 && uso.nucleos < uso.nucleosDaMaquina, `núcleos plausíveis (${uso?.nucleos?.toFixed(2)})`);
  conferir(uso && Math.abs(uso.maquina - uso.nucleos / uso.nucleosDaMaquina) < 1e-9, 'a fração da máquina bate');
  conferir(uso && 'página' in uso.grupos && 'principal' in uso.grupos, `grupos: ${Object.keys(uso?.grupos ?? {}).join(', ')}`);
  conferir(uso && uso.memoriaMb > 50, `memória ${uso?.memoriaMb} MB`);
  // com a página ocupando um núcleo inteiro durante a medida, ela tem de aparecer perto de 1
  const ocupada = await pagina.evaluate(() => {
    const medida = window.sydenDesktop.uso();
    const fim = Date.now() + 2500;
    const ocupar = () => {
      const t = Date.now() + 50;
      while (Date.now() < t);
      if (Date.now() < fim) setTimeout(ocupar, 0);
    };
    ocupar();
    return medida;
  });
  conferir(ocupada.grupos['página'] > 0.7 && ocupada.grupos['página'] < 1.3, `página ocupada: ${ocupada.grupos['página']?.toFixed(2)} núcleo`);
  conferir(uso?.monitor && uso.monitor.largura > 0 && uso.monitor.altura > 0, `monitor ${uso?.monitor?.largura}×${uso?.monitor?.altura} a ${uso?.monitor?.hz} Hz`);
} finally {
  await app.close();
}
process.exit(falhou ? 1 : 0);
