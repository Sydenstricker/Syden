'use strict';

/**
 * Quanto o próprio Syden gasta do computador, para o retrato da transmissão no diário de saúde (01/12/2026, a pendência 2
 * do caso saibot no CLAUDE.md: a captura do LoL a 4 q/s era o Syden pesando ou não?).
 *
 * Duas leituras de app.getAppMetrics() com um intervalo entre elas, pela diferença do cumulativeCPUUsage (segundos de
 * processador desde que o processo nasceu). O percentUsage do Electron é "desde a última chamada a getAppMetrics", e
 * qualquer outra chamada no meio o estragaria. O resultado é em NÚCLEOS (1 = um núcleo inteiro ocupado), por grupo de
 * processo, mais a fração da máquina inteira.
 *
 * Só leitura e só números: nada de nome de janela, de programa ou de caminho vai à página.
 */

const { app, screen } = require('electron');
const os = require('os');

const INTERVALO_MS = 2000;

/** O nome curto de cada processo, como vai ao diário. */
function grupoDe(metrica, pidDaPagina) {
  if (metrica.pid === pidDaPagina) return 'página';
  const tipo = metrica.type;
  if (tipo === 'Browser') return 'principal';
  if (tipo === 'GPU') return 'placa';
  if (tipo === 'Utility') {
    const nome = String(metrica.serviceName || metrica.name || '');
    if (/ruído/i.test(nome)) return 'ruído';
    if (/fundo da câmera/i.test(nome)) return 'fundo da câmera';
    if (/recorte/i.test(nome)) return 'recorte';
    if (/audio/i.test(nome)) return 'som';
    if (/network/i.test(nome)) return 'rede';
    if (/video.?capture/i.test(nome)) return 'câmera';
    return 'outros';
  }
  if (tipo === 'Tab') return 'outras páginas'; // o seletor de tela, a tela offline
  return 'outros';
}

function lerCumulativo() {
  const mapa = new Map();
  for (const m of app.getAppMetrics()) mapa.set(m.pid, m);
  return { quando: process.hrtime.bigint(), mapa };
}

/**
 * Mede por INTERVALO_MS e responde { nucleos, maquina, grupos: { nome: núcleos }, memoriaMb, monitor }.
 * `janela` é a janela principal (para achar o processo da página e o monitor em que ela está).
 */
async function medirUso(janela) {
  const pidDaPagina = janela && !janela.isDestroyed() ? janela.webContents.getOSProcessId() : -1;
  const antes = lerCumulativo();
  await new Promise((r) => setTimeout(r, INTERVALO_MS));
  const depois = lerCumulativo();
  const segundos = Number(depois.quando - antes.quando) / 1e9;

  const grupos = {};
  let total = 0;
  let memoriaKb = 0;
  for (const [pid, m] of depois.mapa) {
    memoriaKb += Number(m.memory?.workingSetSize ?? 0);
    const anterior = antes.mapa.get(pid);
    // processo que nasceu no meio: conta só o que ele fez desde que nasceu (cumulativo desde zero)
    const usado = Number(m.cpu?.cumulativeCPUUsage ?? 0) - Number(anterior?.cpu?.cumulativeCPUUsage ?? 0);
    if (!(usado > 0) || !(segundos > 0)) continue;
    const nucleos = usado / segundos;
    const grupo = grupoDe(m, pidDaPagina);
    grupos[grupo] = (grupos[grupo] ?? 0) + nucleos;
    total += nucleos;
  }

  const nucleosDaMaquina = os.cpus().length || 1;
  let monitor = null;
  try {
    const tela = janela && !janela.isDestroyed() ? screen.getDisplayMatching(janela.getBounds()) : screen.getPrimaryDisplay();
    monitor = {
      largura: Math.round(tela.size.width * tela.scaleFactor),
      altura: Math.round(tela.size.height * tela.scaleFactor),
      escala: tela.scaleFactor,
      hz: Math.round(Number(tela.displayFrequency ?? 0)) || null,
      monitores: screen.getAllDisplays().length,
    };
  } catch {
    monitor = null;
  }

  return {
    nucleos: total,
    maquina: total / nucleosDaMaquina,
    nucleosDaMaquina,
    grupos,
    memoriaMb: Math.round(memoriaKb / 1024),
    monitor,
  };
}

module.exports = { medirUso, grupoDe };
