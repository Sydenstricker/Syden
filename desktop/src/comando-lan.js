/**
 * O COMANDO DO AMIGO NO MODO LAN (06/12/2026; a regra de 23/11 REABERTA só para o Modo LAN com emuladores, decisão dele de
 * 04/12: "teclado, mouse e controle via emulador, sem driver; manter ambiente seguro e protegido").
 *
 * O anfitrião escolhe a JANELA do emulador no seletor de sempre (a imagem dela vai ao amigo pela ligação direta, na
 * página), e ARMA o comando com um clique: a partir daí, as teclas que o amigo segura chegam aqui pela página e viram
 * teclas de verdade no Windows, pelo SendInput (desktop/native/src/teclado.cpp). As proteções, todas aqui, no processo
 * principal, para não depender do que a página (que recebe dados de outro computador) disser:
 *
 *   - SÓ AS TECLAS DA LISTA (`TECLAS`): letras, números, setas, Enter, Espaço, Shift, Backspace, pontuação e o teclado
 *     numérico. Fora: Windows, Alt, Ctrl, Tab, Esc e as F (Alt+Tab, Alt+F4, Ctrl+Esc, Ctrl+Shift+Esc, os atalhos do
 *     emulador que salvam ou abrem arquivo). No máximo 16 seguradas.
 *   - SÓ NA JANELA ESCOLHIDA: tecla apertada só sai com ela em primeiro plano (a trava é do módulo nativo); saiu da frente,
 *     tudo o que o amigo segurava é solto. Soltar sai sempre.
 *   - SEM COMANDO POR 500 ms, TUDO SOLTA: a ligação caiu não deixa um botão preso.
 *   - A TECLA DE EMERGÊNCIA, Ctrl+Shift+F12, só de quem está no computador (vale para o Windows inteiro): corta na hora.
 *   - O AVISO SEMPRE À VISTA: enquanto armado, uma faixa pequena no alto da tela diz quem está mandando e como cortar. Ela
 *     não pega o clique nem o foco. É a única janela por cima de tudo do Syden, e só existe porque o anfitrião armou.
 *   - UM "SIM" POR SESSÃO: nada fica guardado. Recarregar a página, fechar o Modo LAN ou a janela do emulador fechar desarma.
 *
 * Mouse e controle virtual NÃO: o mouse do Windows é um só (o do amigo brigaria com o do anfitrião), e controle virtual
 * pede driver, que a Store não instala. O controle do amigo chega aqui já como teclas (a página o traduz).
 */
const { BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');

/** O código da tecla (KeyboardEvent.code) → [scancode do conjunto 1, estendida]. Só estas existem para o amigo. */
const TECLAS = {
  KeyA: [0x1e, 0], KeyB: [0x30, 0], KeyC: [0x2e, 0], KeyD: [0x20, 0], KeyE: [0x12, 0], KeyF: [0x21, 0], KeyG: [0x22, 0],
  KeyH: [0x23, 0], KeyI: [0x17, 0], KeyJ: [0x24, 0], KeyK: [0x25, 0], KeyL: [0x26, 0], KeyM: [0x32, 0], KeyN: [0x31, 0],
  KeyO: [0x18, 0], KeyP: [0x19, 0], KeyQ: [0x10, 0], KeyR: [0x13, 0], KeyS: [0x1f, 0], KeyT: [0x14, 0], KeyU: [0x16, 0],
  KeyV: [0x2f, 0], KeyW: [0x11, 0], KeyX: [0x2d, 0], KeyY: [0x15, 0], KeyZ: [0x2c, 0],
  Digit1: [0x02, 0], Digit2: [0x03, 0], Digit3: [0x04, 0], Digit4: [0x05, 0], Digit5: [0x06, 0], Digit6: [0x07, 0],
  Digit7: [0x08, 0], Digit8: [0x09, 0], Digit9: [0x0a, 0], Digit0: [0x0b, 0],
  Minus: [0x0c, 0], Equal: [0x0d, 0], Backspace: [0x0e, 0], BracketLeft: [0x1a, 0], BracketRight: [0x1b, 0], Enter: [0x1c, 0],
  Semicolon: [0x27, 0], Quote: [0x28, 0], Backslash: [0x2b, 0], Comma: [0x33, 0], Period: [0x34, 0], Slash: [0x35, 0],
  IntlBackslash: [0x56, 0], IntlRo: [0x73, 0], Space: [0x39, 0], ShiftLeft: [0x2a, 0], ShiftRight: [0x36, 0],
  ArrowUp: [0x48, 1], ArrowDown: [0x50, 1], ArrowLeft: [0x4b, 1], ArrowRight: [0x4d, 1],
  Numpad0: [0x52, 0], Numpad1: [0x4f, 0], Numpad2: [0x50, 0], Numpad3: [0x51, 0], Numpad4: [0x4b, 0], Numpad5: [0x4c, 0],
  Numpad6: [0x4d, 0], Numpad7: [0x47, 0], Numpad8: [0x48, 0], Numpad9: [0x49, 0], NumpadDecimal: [0x53, 0],
  NumpadAdd: [0x4e, 0], NumpadSubtract: [0x4a, 0], NumpadMultiply: [0x37, 0], NumpadDivide: [0x35, 1], NumpadEnter: [0x1c, 1],
};
/** Até 4 pessoas (06/12/2026): três amigos, cada um com as 12 teclas do jogador dele, somadas pela página. */
const MAXIMO_SEGURADAS = 48;
/** O módulo nativo aceita até 64 eventos por chamada (teclado.cpp): mais que isso vai em partes. */
const EVENTOS_POR_CHAMADA = 64;
const SEM_COMANDO_MS = 500;
const EMERGENCIA = 'Control+Shift+F12';

/** O que o comando-lan precisa do módulo nativo (o mesmo .node do som). */
let native = /** @type {{ teclado(hwnd: number, ev: number[][]): { existe: boolean, naFrente: boolean, enviadas: number }, janelaDoLan(hwnd: number): { existe: boolean, pid: number, naFrente: boolean, x: number, y: number, largura: number, altura: number } } | null} */ (null);

/** A última fonte do seletor de tela ("window:<hwnd>:0"): o main.js avisa a cada escolha. */
let ultimaFonte = /** @type {string | null} */ (null);

/** O comando armado: a janela, quem pediu (a página) e o que o amigo segura agora. */
let armado = /** @type {{ hwnd: number, pagina: Electron.WebContents, seguradas: Set<string> } | null} */ (null);
let vigia = /** @type {ReturnType<typeof setInterval> | null} */ (null);
let ultimoComando = 0;
let aviso = /** @type {BrowserWindow | null} */ (null);
let naFrenteAntes = true;

/** Só as teclas da lista, sem repetir, no máximo 48. O que vem da página veio de outro computador: não confiar. */
function teclasValidas(x) {
  if (!Array.isArray(x)) return [];
  const saida = [];
  for (const k of x) {
    if (typeof k !== 'string' || !Object.hasOwn(TECLAS, k) || saida.includes(k)) continue;
    saida.push(k);
    if (saida.length >= MAXIMO_SEGURADAS) break;
  }
  return saida;
}

function hwndDaFonte(id) {
  const m = /^window:(\d+):/.exec(id ?? '');
  return m ? Number(m[1]) : null;
}

/** Aperta e solta para chegar de `antes` a `agora`. Soltar primeiro. Devolve se a janela estava na frente. */
function aplicar(hwnd, antes, agora) {
  const eventos = [];
  for (const k of antes) if (!agora.has(k)) eventos.push([...TECLAS[k], 0]);
  for (const k of agora) if (!antes.has(k)) eventos.push([...TECLAS[k], 1]);
  if (!eventos.length) return native?.janelaDoLan(hwnd)?.naFrente ?? false;
  let naFrente = false;
  for (let i = 0; i < eventos.length; i += EVENTOS_POR_CHAMADA) naFrente = native?.teclado(hwnd, eventos.slice(i, i + EVENTOS_POR_CHAMADA))?.naFrente ?? false;
  return naFrente;
}

function soltarTudo() {
  if (!armado || !armado.seguradas.size) return;
  aplicar(armado.hwnd, armado.seguradas, new Set());
  armado.seguradas.clear();
}

/** O aviso por cima de tudo: não pega clique nem foco, e some ao desarmar. */
function mostrarAviso(texto, hwnd) {
  fecharAviso();
  const j = native?.janelaDoLan(hwnd);
  const tela = j?.existe ? screen.getDisplayMatching({ x: j.x, y: j.y, width: Math.max(1, j.largura), height: Math.max(1, j.altura) }) : screen.getPrimaryDisplay();
  const largura = 560;
  aviso = new BrowserWindow({
    width: largura,
    height: 40,
    x: Math.round(tela.workArea.x + (tela.workArea.width - largura) / 2),
    y: tela.workArea.y + 8,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, javascript: false },
  });
  aviso.setAlwaysOnTop(true, 'screen-saver');
  aviso.setIgnoreMouseEvents(true);
  const seguro = String(texto).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).slice(0, 200);
  const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;display:flex;justify-content:center;font:14px system-ui,sans-serif">
<div style="background:rgba(20,24,32,.88);color:#fff;padding:9px 16px;border-radius:999px;border:2px solid #e8a33d;white-space:nowrap">🎮 ${seguro}</div>`;
  void aviso.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html)).then(() => aviso?.showInactive());
}

function fecharAviso() {
  if (aviso && !aviso.isDestroyed()) aviso.destroy();
  aviso = null;
}

/** Desarma: solta tudo, tira o atalho e o aviso, e avisa a página (`motivo` só quando não foi ela que pediu). */
function desarmar(motivo) {
  if (!armado) return;
  soltarTudo();
  const pagina = armado.pagina;
  armado = null;
  if (vigia) clearInterval(vigia);
  vigia = null;
  globalShortcut.unregister(EMERGENCIA);
  fecharAviso();
  if (motivo && !pagina.isDestroyed()) pagina.send('lan:desarmado', motivo);
}

/**
 * @param {{ native: any, ehDoApp: (url: string) => boolean }} opcoes
 */
function setupComandoLan({ native: n, ehDoApp }) {
  native = n && typeof n.teclado === 'function' ? n : null;

  ipcMain.handle('lan:comando-disponivel', () => Boolean(native));

  /** Arma o comando na última janela escolhida no seletor. `aviso` é o texto da faixa, já traduzido pela página. */
  ipcMain.handle('lan:armar', (event, opcoes) => {
    if (!ehDoApp(event.senderFrame?.url ?? '')) return { erro: 'origem' };
    if (!native) return { erro: 'modulo' };
    const hwnd = hwndDaFonte(ultimaFonte);
    if (!hwnd) return { erro: 'janela' };
    const j = native.janelaDoLan(hwnd);
    if (!j.existe) return { erro: 'janela' };
    if (j.pid === process.pid) return { erro: 'syden' };
    desarmar(null);
    armado = { hwnd, pagina: event.sender, seguradas: new Set() };
    ultimoComando = Date.now();
    naFrenteAntes = j.naFrente;
    // Se outro programa já usa a combinação, não arma: sem a tecla de emergência, o comando não vale.
    if (!globalShortcut.register(EMERGENCIA, () => desarmar('emergencia'))) {
      armado = null;
      return { erro: 'atalho' };
    }
    vigia = setInterval(() => {
      if (!armado) return;
      const agora = native?.janelaDoLan(armado.hwnd);
      if (!agora?.existe) return desarmar('janela');
      if (Date.now() - ultimoComando > SEM_COMANDO_MS) soltarTudo();
      // saiu da frente: o que o amigo segurava solta (e volta a valer quando ela voltar, no próximo comando)
      if (naFrenteAntes && !agora.naFrente) soltarTudo();
      naFrenteAntes = agora.naFrente;
    }, 100);
    mostrarAviso(typeof opcoes?.aviso === 'string' ? opcoes.aviso : '', hwnd);
    // A página que armou foi embora (fechou, recarregou, caiu): desarma ESTE armado, não um mais novo.
    const este = armado;
    const ir = () => armado === este && desarmar(null);
    event.sender.once('destroyed', ir);
    event.sender.once('did-navigate', ir);
    event.sender.once('render-process-gone', ir);
    return { ok: true, naFrente: j.naFrente };
  });

  /** As teclas que o amigo segura agora (o estado inteiro, não os eventos). */
  ipcMain.on('lan:teclas', (event, lista) => {
    if (!armado || event.sender !== armado.pagina) return;
    ultimoComando = Date.now();
    const agora = new Set(teclasValidas(lista));
    const naFrente = aplicar(armado.hwnd, armado.seguradas, agora);
    // Fora da frente, as apertadas não saíram (a trava do módulo): guarda só as que valeram, para apertar de novo depois.
    armado.seguradas = naFrente ? agora : new Set();
  });

  ipcMain.handle('lan:desarmar', (event) => {
    if (armado && event.sender === armado.pagina) desarmar(null);
  });
}

/** O main.js avisa a cada escolha no seletor de tela. */
function fonteEscolhidaParaLan(id) {
  ultimaFonte = id ?? null;
}

module.exports = { setupComandoLan, fonteEscolhidaParaLan, teclasValidas, TECLAS };
