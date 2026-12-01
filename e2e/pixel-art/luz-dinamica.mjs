// A ILUMINAÇÃO DINÂMICA NO QUARTO E NO SALÃO (01/12/2026, a opção em Configurações → Gráficos, só com placa de vídeo). Monta a
// página de teste de cada cena e confere, de noite:
//   - com a opção DESLIGADA, a placa e o processador continuam dando o mesmo quadro (compararGpuDoTeste);
//   - com ela LIGADA e placa de verdade, a opção está ativa, a luz nos móveis muda (o relevo) e o chão não;
//   - sem placa de verdade (o Chrome forçado ao SwiftShader, o desenho por software), a opção é ignorada: o quadro é o de sempre;
//   - e quanto custa o passe da luz, nos dois modos.
// Fotos em e2e/fotos/luz-dinamica/. Abre o Chrome COM JANELA (sem janela ele não usa a placa).
//
//   node e2e/pixel-art/luz-dinamica.mjs           (as duas cenas)
//   CENA=salao node e2e/pixel-art/luz-dinamica.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { abrirNavegador, falhou, ok, resumo } from '../ajuda.mjs';

const require = createRequire(import.meta.url);
const { PNG } = require('pngjs');
const AQUI = path.dirname(fileURLToPath(import.meta.url));
// o montar.mjs lê o próprio caminho com o drive em maiúscula
const MONTAR = path.join(AQUI, 'quarto', 'novo', 'quarto', 'montar.mjs').replace(/^([a-z]):/, (_, d) => d.toUpperCase() + ':');
const FOTOS = path.join(AQUI, '..', 'fotos', 'luz-dinamica');
const PAGINAS = path.join(os.tmpdir(), 'syden-luz-dinamica');
fs.mkdirSync(FOTOS, { recursive: true });
fs.mkdirSync(PAGINAS, { recursive: true });
const CENAS = process.env.CENA ? [process.env.CENA] : ['quarto', 'salao'];

const salvar = (nome, { w, h, dados }) => {
  const png = new PNG({ width: w, height: h });
  png.data = Buffer.from(dados);
  fs.writeFileSync(path.join(FOTOS, nome), PNG.sync.write(png));
};

for (const [rotulo, comJanela] of [['com a placa', true], ['sem a placa (SwiftShader)', false]]) {
  // (o Chrome sem janela também usa a placa; o caso sem placa é forçado: o SwiftShader, como num computador sem driver)
  const { browser } = await abrirNavegador({ comJanela, viewport: { width: 1240, height: 1000 }, argsExtras: comJanela ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const cena of CENAS) {
      const pagina = path.join(PAGINAS, `${cena}.html`);
      if (!fs.existsSync(pagina) || comJanela) execFileSync(process.execPath, [MONTAR, ...(cena === 'salao' ? ['salao'] : [])], { env: { ...process.env, SAIDA_DA_PAGINA: pagina }, stdio: 'ignore' });
      const p = await browser.newPage({ viewport: { width: 1240, height: 1000 } });
      const erros = [];
      p.on('pageerror', (e) => erros.push(String(e).slice(0, 300)));
      p.on('console', (m) => m.type() === 'warning' && /shader|programa da luz/.test(m.text()) && erros.push(m.text().slice(0, 300)));
      await p.goto('file:///' + pagina.replaceAll('\\', '/'));
      await p.waitForFunction(() => window.vestirDoTeste && document.getElementById('tela')?.width > 0, null, { timeout: 120000 });
      await p.waitForTimeout(1500);
      await p.evaluate(() => { window.congelarDoTeste = true; window.movimentoDoTeste?.(false); if (window.pessoasDoTeste) window.pessoasDoTeste([]); });
      const base = await p.evaluate(() => JSON.parse(JSON.stringify(window.retratoDoTeste())));
      base.cores = { ...base.cores, pet: 'nenhum' };
      await p.evaluate((a) => window.vestirDoTeste(a), base);
      await p.click('#noite');
      await p.waitForTimeout(500);

      /** Liga ou desliga a opção pelo mesmo lugar que o app usa, e devolve o quadro e o tempo médio do passe. */
      const quadro = async (luz) => {
        await p.evaluate((luz) => {
          const g = JSON.parse(localStorage.getItem('syden:graficos') ?? '{}');
          localStorage.setItem('syden:graficos', JSON.stringify({ ...g, luz }));
          window.dispatchEvent(new StorageEvent('storage', { key: 'syden:graficos' }));
        }, luz);
        await p.waitForTimeout(1500);
        return p.evaluate(() => {
          const c = document.getElementById('tela');
          return { w: c.width, h: c.height, dados: Array.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data), estado: window.luzDinamicaDoTeste(), gpu: window.gpuDoTeste() };
        });
      };
      const desligada = await quadro(false);
      const paridade = await p.evaluate(() => window.compararGpuDoTeste());
      const ligada = await quadro(true);
      salvar(`${cena}-${comJanela ? 'placa' : 'swiftshader'}-desligada.png`, desligada);
      salvar(`${cena}-${comJanela ? 'placa' : 'swiftshader'}-ligada.png`, ligada);
      // quais pixels mudaram, e se são de móvel
      const pecas = await p.evaluate(() => window.pixelsDasPecasDoTeste());
      const deMovel = new Uint8Array(desligada.w * desligada.h);
      for (const ks of Object.values(pecas)) for (const k of ks) deMovel[k] = 1;
      let mudouMovel = 0, mudouFora = 0;
      for (let k = 0; k < desligada.w * desligada.h; k++) {
        const d = Math.abs(desligada.dados[k * 4] - ligada.dados[k * 4]) + Math.abs(desligada.dados[k * 4 + 1] - ligada.dados[k * 4 + 1]) + Math.abs(desligada.dados[k * 4 + 2] - ligada.dados[k * 4 + 2]);
        if (d > 6) (deMovel[k] ? mudouMovel++ : mudouFora++);
      }
      const prefixo = `${cena}, ${rotulo}:`;
      erros.length ? falhou(`${prefixo} erros na página: ${erros.join(' | ')}`) : ok(`${prefixo} sem erros na página (${ligada.gpu})`);
      paridade && paridade.maior <= 2 ? ok(`${prefixo} desligada, placa e processador iguais (maior diferença ${paridade.maior})`) : paridade ? falhou(`${prefixo} desligada, placa e processador diferem: ${JSON.stringify(paridade)}`) : ok(`${prefixo} sem placa, só o processador`);
      if (comJanela) {
        ligada.estado.ativa ? ok(`${prefixo} a opção está ativa`) : falhou(`${prefixo} a opção não ativou: ${JSON.stringify(ligada.estado)}`);
        mudouMovel > 200 ? ok(`${prefixo} a luz mudou em ${mudouMovel} pixels de móvel (e em ${mudouFora} fora deles)`) : falhou(`${prefixo} quase nada mudou nos móveis (${mudouMovel})`);
      } else {
        !ligada.estado.ativa ? ok(`${prefixo} sem placa de verdade, a opção é ignorada`) : falhou(`${prefixo} ativou sem placa: ${JSON.stringify(ligada.estado)}`);
        mudouMovel + mudouFora === 0 ? ok(`${prefixo} e o quadro é o de sempre`) : falhou(`${prefixo} o quadro mudou sem placa (${mudouMovel + mudouFora} pixels)`);
      }
      await p.close();
    }
  } catch (erro) {
    falhou(String(erro));
  } finally {
    await browser.close();
  }
}
resumo('iluminação dinâmica');
