// O COMANDO DO MODO LAN NO WINDOWS DE VERDADE (06/12/2026): o comando-lan.js e o teclado.cpp num Electron, e o "emulador"
// num SEGUNDO Electron (outro processo, como um emulador de verdade), que anota as teclas que chegam. Confere: a tela
// inteira e a janela do próprio Syden não armam; tecla da lista chega (por scancode, com a seta estendida); tecla de
// sistema não; com outra janela na frente, nada é apertado; sem comando por 500 ms, solta; a tecla de emergência corta.
//
//   cd desktop && npx electron test/comando-lan-electron.js     (precisa do módulo nativo: npm run build:native)
//
// Aperta teclas de verdade (só na janela do teste, pela trava da frente). Rodar com o computador parado: com alguém usando,
// o Windows não deixa a janela do teste vir para a frente, e o teste avisa em vez de passar.
const { app, BrowserWindow } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PAGINA = (titulo) => `<!doctype html><body style="background:#223;color:#fff;font:20px sans-serif"><h1>${titulo}</h1><script>
addEventListener('keydown', (e) => !e.repeat && console.log('TECLA +' + e.code));
addEventListener('keyup', (e) => console.log('TECLA -' + e.code));
</script>`;
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ================= o "emulador": outro processo, que diz o hwnd e anota as teclas =================
if (process.argv.includes('--alvo')) {
  app.whenReady().then(async () => {
    const w = new BrowserWindow({ width: 520, height: 320, x: 80, y: 80, title: 'emulador de teste' });
    w.webContents.on('console-message', (_e, _n, msg) => msg.startsWith('TECLA ') && process.stdout.write(msg + '\n'));
    await w.loadURL('data:text/html,' + encodeURIComponent(PAGINA('emulador de teste')));
    process.stdout.write(`HWND ${w.getNativeWindowHandle().readBigUInt64LE(0)}\n`);
    process.stdin.on('data', (d) => {
      if (String(d).includes('frente')) {
        // O Windows só deixa trazer à frente quem recebeu a última entrada: uma tecla solta injetada (Alt) resolve.
        const n = require(path.join(__dirname, '..', 'native', 'build', 'Release', 'syden_audio.node'));
        n.teclado(Number(w.getNativeWindowHandle().readBigUInt64LE(0)), [[0x38, 0, 0]]);
        w.show();
        app.focus({ steal: true });
        w.focus();
        w.moveTop();
      }
    });
  });
  return;
}

// ================= o Syden =================
const { setupComandoLan, fonteEscolhidaParaLan } = require('../src/comando-lan.js');
const native = require(path.join(__dirname, '..', 'native', 'build', 'Release', 'syden_audio.node'));
let falhas = 0;
let pulado = false;
const ok = (cond, msg) => {
  console.log(cond ? '✔' : '✘', msg);
  if (!cond) falhas++;
};

app.whenReady().then(async () => {
  setupComandoLan({ native, ehDoApp: () => true });
  const filho = spawn(process.execPath, [__filename, '--alvo'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const recebidas = [];
  let hwnd = 0;
  let resto = '';
  filho.stdout.on('data', (d) => {
    resto += d;
    const linhas = resto.split('\n');
    resto = linhas.pop();
    for (const l of linhas) {
      if (l.startsWith('HWND ')) hwnd = Number(l.slice(5));
      else if (l.startsWith('TECLA ')) recebidas.push(l.slice(6).trim());
    }
  });
  const tirar = () => recebidas.splice(0);

  const quem = new BrowserWindow({ width: 520, height: 320, x: 640, y: 80, webPreferences: { nodeIntegration: true, contextIsolation: false } });
  const daPagina = [];
  quem.webContents.on('console-message', (_e, _n, msg) => msg.startsWith('TECLA ') && daPagina.push(msg.slice(6)));
  await quem.loadURL('data:text/html,' + encodeURIComponent(PAGINA('o Syden') + `<script>
    const { ipcRenderer } = require('electron');
    window.__desarmado = null;
    ipcRenderer.on('lan:desarmado', (_e, m) => (window.__desarmado = m));
    window.armar = () => ipcRenderer.invoke('lan:armar', { aviso: 'teste está no controle · Ctrl+Shift+F12 corta' });
    window.teclas = (l) => ipcRenderer.send('lan:teclas', l);
    window.desarmar = () => ipcRenderer.invoke('lan:desarmar');
  </script>`));
  const js = (codigo) => quem.webContents.executeJavaScript(codigo);
  const ficaNaFrente = async (pedir, qual = () => hwnd) => {
    for (let i = 0; i < 25; i++) {
      pedir();
      await espera(120);
      if (native.janelaDoLan(qual()).naFrente) return true;
    }
    return false;
  };

  try {
    for (let i = 0; i < 100 && !hwnd; i++) await espera(100);
    ok(hwnd > 0, 'o emulador de teste abriu');

    fonteEscolhidaParaLan('screen:0:0');
    ok((await js('armar()')).erro === 'janela', 'a tela inteira não arma');
    fonteEscolhidaParaLan(`window:${Number(quem.getNativeWindowHandle().readBigUInt64LE(0))}:0`);
    ok((await js('armar()')).erro === 'syden', 'uma janela do próprio Syden não arma');

    fonteEscolhidaParaLan(`window:${hwnd}:0`);
    ok((await js('armar()')).ok === true, 'a janela do emulador arma');
    await espera(800);
    const aviso = BrowserWindow.getAllWindows().find((w) => w !== quem && !w.isFocusable());
    ok(Boolean(aviso?.isVisible() && aviso.isAlwaysOnTop()), 'o aviso aparece por cima de tudo, sem pegar o foco');

    if (!(await ficaNaFrente(() => filho.stdin.write('frente\n')))) {
      // Pelo menos a trava: com outro programa na frente (o de quem está usando o PC), nada é apertado. Com Shift, que não
      // escreve nada se a trava falhar.
      const r = native.teclado(hwnd, [[0x2a, 0, 1]]);
      native.teclado(hwnd, [[0x2a, 0, 0]]);
      tirar();
      await js(`teclas(['ShiftLeft'])`);
      await espera(200);
      await js(`teclas([])`);
      ok(!r.naFrente && r.enviadas === 0 && tirar().length === 0, `com ${native.janelaDaFrente()?.exe ?? 'outro programa'} na frente, a trava não aperta nada`);
      console.log('⚠ o Windows não deixou o emulador de teste vir para a frente (alguém usando o PC?): o resto fica para rodar com o PC parado');
      pulado = true;
    } else {
      tirar();
      await js(`teclas(['KeyX'])`);
      await espera(120);
      await js(`teclas([])`);
      await espera(200);
      const x = tirar();
      ok(JSON.stringify(x) === JSON.stringify(['+KeyX', '-KeyX']), 'X chega ao emulador e solta');

      await js(`teclas(['ArrowUp', 'KeyZ'])`);
      await espera(120);
      await js(`teclas([])`);
      await espera(200);
      ok(JSON.stringify(tirar().sort()) === JSON.stringify(['+ArrowUp', '+KeyZ', '-ArrowUp', '-KeyZ'].sort()), 'duas juntas, com a seta estendida');

      await js(`teclas(['AltLeft', 'Tab', 'MetaLeft', 'ControlLeft', 'Escape', 'F4', 'F12', 'Delete'])`);
      await espera(200);
      await js(`teclas([])`);
      await espera(150);
      ok(tirar().length === 0, 'Alt, Tab, Windows, Ctrl, Esc, F4, F12 e Delete não passam');

      // sem comando por 500 ms: solta sozinho
      await js(`teclas(['KeyC'])`);
      await espera(900);
      ok(JSON.stringify(tirar()) === JSON.stringify(['+KeyC', '-KeyC']), 'sem comando por 500 ms, a tecla solta sozinha');

      // outra janela na frente: nada é apertado (e o que estava apertado solta)
      await js(`teclas(['KeyV'])`);
      await espera(120);
      const naFrenteOutra = await ficaNaFrente(() => {
        native.teclado(hwnd, [[0x38, 0, 0]]);
        quem.show();
        app.focus({ steal: true });
        quem.focus();
      }, () => Number(quem.getNativeWindowHandle().readBigUInt64LE(0)));
      if (naFrenteOutra) {
        await espera(250);
        tirar();
        daPagina.splice(0);
        await js(`teclas(['KeyB'])`);
        await espera(200);
        ok(tirar().length === 0 && daPagina.length === 0, 'com o Syden na frente, nem ele nem o emulador recebem tecla');
      } else console.log('⚠ não deu para pôr outra janela na frente');
      await js(`teclas([])`);

      // a tecla de emergência (injetada aqui como se fosse do teclado de quem está no computador)
      native.teclado(hwnd, [[0x1d, 0, 0]]); // garante Ctrl solto
      // O atalho é do Windows inteiro: vale com qualquer janela na frente. Injetado na janela que está na frente (a trava do
      // módulo só deixa apertar nela), como uma pessoa: os modificadores, um instante, a tecla (num lote só, não dispara).
      const daFrente = Number(quem.getNativeWindowHandle().readBigUInt64LE(0));
      await ficaNaFrente(() => {
        native.teclado(daFrente, [[0x38, 0, 0]]);
        quem.focus();
      }, () => daFrente);
      native.teclado(daFrente, [[0x1d, 0, 1], [0x2a, 0, 1]]);
      await espera(60);
      native.teclado(daFrente, [[0x58, 0, 1]]);
      await espera(60);
      native.teclado(daFrente, [[0x58, 0, 0], [0x2a, 0, 0], [0x1d, 0, 0]]);
      await espera(400);
      ok((await js('window.__desarmado')) === 'emergencia', 'Ctrl+Shift+F12 corta, e a página fica sabendo');
      ok(!BrowserWindow.getAllWindows().some((w) => w !== quem && !w.isFocusable()), 'o aviso some');
      tirar();
      await js(`teclas(['KeyN'])`);
      await espera(200);
      ok(tirar().filter((t) => t === '+KeyN').length === 0, 'desarmado, nenhuma tecla passa');
    }
  } catch (e) {
    ok(false, String(e?.stack ?? e));
  }
  filho.kill();
  console.log(falhas ? `✘ ${falhas} falha(s)` : pulado ? '⚠ passou o que deu (com o PC parado, roda o resto)' : '✔ tudo certo');
  app.exit(falhas ? 1 : pulado ? 2 : 0);
});
