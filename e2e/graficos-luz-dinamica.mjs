// A OPÇÃO "ILUMINAÇÃO DINÂMICA" EM CONFIGURAÇÕES → GRÁFICOS (01/12/2026): com placa de vídeo, ela liga e grava em
// 'syden:graficos' (onde o quarto e o salão leem); sem placa (o Chrome forçado ao SwiftShader), ela aparece travada, com o aviso.
// Fotos em e2e/fotos/luz-dinamica/.
//
//   API de teste na 3099 e site na 5174
//   node e2e/graficos-luz-dinamica.mjs
import { abrirNavegador, cadastrar, dispensarPresentes, falhou, ok, resumo, vigiar } from './ajuda.mjs';

const s = Date.now().toString().slice(-5);
for (const [rotulo, args] of [['com a placa', []], ['sem a placa', ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']]]) {
  const { browser } = await abrirNavegador({ argsExtras: args });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1300, height: 900 } });
    const p = vigiar(await ctx.newPage());
    await cadastrar(p, `luz${rotulo === 'com a placa' ? 'a' : 'b'}${s}`);
    await dispensarPresentes(p);
    await p.locator('button[aria-label="Configurações"]').first().click();
    await p.locator('.settings-tab', { hasText: /Gráficos/ }).first().click();
    const linha = p.locator('.graficos-dos-ambientes .toggle-row', { hasText: 'Iluminação dinâmica' });
    await linha.waitFor({ timeout: 10000 });
    await linha.screenshot({ path: `e2e/fotos/luz-dinamica/graficos-${rotulo === 'com a placa' ? 'placa' : 'sem-placa'}.png` });
    const chave = linha.getByRole('switch');
    if (rotulo === 'com a placa') {
      (await chave.isEnabled()) ? ok(`${rotulo}: a opção está disponível`) : falhou(`${rotulo}: a opção veio travada`);
      (await linha.innerText()).includes('placa de vídeo') ? ok(`${rotulo}: o aviso de que é só com placa de vídeo está lá`) : falhou(`${rotulo}: sem o aviso`);
      await linha.click();
      const gravado = await p.evaluate(() => JSON.parse(localStorage.getItem('syden:graficos') ?? '{}').luz);
      gravado === true ? ok(`${rotulo}: ligar grava onde o quarto e o salão leem`) : falhou(`${rotulo}: não gravou (${gravado})`);
    } else {
      !(await chave.isEnabled()) ? ok(`${rotulo}: a opção fica travada`) : falhou(`${rotulo}: a opção ficou disponível sem placa`);
      (await linha.innerText()).includes('sem placa de vídeo') ? ok(`${rotulo}: e diz por quê`) : falhou(`${rotulo}: sem dizer por quê`);
    }
  } catch (erro) {
    falhou(String(erro));
  } finally {
    await browser.close();
  }
}
resumo('a opção de iluminação dinâmica');
