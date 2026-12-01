import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resumoDoUso } from '../src/desktop';

describe('resumoDoUso (a linha do uso no diário)', () => {
  const uso = {
    nucleos: 1.6,
    maquina: 0.1,
    nucleosDaMaquina: 16,
    grupos: { placa: 0.3, página: 0.9, ruído: 0.2, principal: 0.1, rede: 0.06, som: 0.05, outros: 0.01 },
    memoriaMb: 1234,
    monitor: { largura: 2560, altura: 1440, escala: 1.25, hz: 144, monitores: 2 },
  };

  it('ordena pelos que mais gastam, guarda os 5 maiores e some com o que é quase nada', () => {
    const linha = resumoDoUso(uso);
    assert.equal(
      linha,
      'Syden 10% da máquina (1,6 de 16 núcleos: página 0,9, placa 0,3, ruído 0,2, principal 0,1, rede 0,1) · 1234 MB · monitor 2560×1440 a 144 Hz, escala 1,25, 2 monitores',
    );
  });

  it('cabe com folga nos 200 caracteres do diário, com o "uso aos 300 s: " na frente', () => {
    assert.ok(`uso aos 300 s: ${resumoDoUso(uso)}`.length <= 200);
  });

  it('sem monitor e sem grupos relevantes, a linha continua legível', () => {
    assert.equal(
      resumoDoUso({ ...uso, nucleos: 0.01, maquina: 0.001, grupos: { página: 0.01 }, monitor: null }),
      'Syden 0% da máquina (0,0 de 16 núcleos) · 1234 MB',
    );
  });
});
