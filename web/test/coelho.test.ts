// O COELHO DO CRIADOR (10/11/2026). A receita mora em duas cópias iguais byte a byte (o site monta, o servidor confere), e as
// 16 sugestões têm de ser receitas que o servidor aceita e que as tiras de public/coelho/ sabem desenhar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { codigo, corpoDe, CORPOS, lerCodigo, partesDoCorpo, PRESETS, receitaDe, RECEITA_DO_MASCOTE } from '../src/coelho/receita.ts';

const raiz = new URL('../../', import.meta.url);

describe('a receita do coelho', () => {
  it('as duas cópias são iguais byte a byte', () => {
    assert.equal(readFileSync(new URL('web/src/coelho/receita.ts', raiz), 'utf8'), readFileSync(new URL('server/src/coelho-receita.ts', raiz), 'utf8'));
  });

  const DIAGONAIS = ['south-east', 'south-west', 'north-east', 'north-west'];
  it('as 16 sugestões existem, voltam iguais do código e o corpo delas tem desenho', () => {
    const dados = JSON.parse(readFileSync(new URL('web/public/coelho/dados.json', raiz), 'utf8'));
    for (let n = 1; n <= 16; n++) {
      const r = PRESETS[n];
      assert.ok(r, `falta a sugestão ${n}`);
      assert.deepEqual(lerCodigo(codigo(r)), r, `a sugestão ${n} não volta igual do código`);
      const corpo = dados.corpos[r.corpo];
      assert.ok(corpo?.animacoes.parado?.['south-east'], `o corpo ${r.corpo} não tem o parado`);
      // as 4 diagonais, no mínimo (desde 10/12/2026 há também as retas e as poses deitadas: a lista cresceu)
      const nasDiagonais = (acc: string) => DIAGONAIS.every((d) => corpo.camadas[acc]?.includes(d));
      if (r.cabeca) assert.ok(nasDiagonais(r.cabeca), `o ${r.corpo} não tem o ${r.cabeca} nas 4 diagonais`);
      if (r.pescoco) assert.ok(nasDiagonais(r.pescoco), `o ${r.corpo} não tem a ${r.pescoco} nas 4 diagonais`);
      if (r.rosto) assert.ok(nasDiagonais(r.rosto), `o ${r.corpo} não tem o ${r.rosto} nas 4 diagonais`);
    }
  });

  it('o coelho de cada um na cena: a receita, senão a sugestão, senão o mascote', () => {
    assert.deepEqual(receitaDe({ coelho: codigo(PRESETS[3]) }), PRESETS[3]);
    assert.deepEqual(receitaDe({ coelho: null, avatarPronto: 5 }), PRESETS[5]);
    assert.deepEqual(receitaDe({ coelho: 'lixo', avatarPronto: null }), RECEITA_DO_MASCOTE);
  });

  it('o tipo de corpo: cada pasta é uma combinação de corpo base, tipo e roupa, e volta igual', () => {
    for (const c of CORPOS) {
      const { base, tipo, veste } = partesDoCorpo(c);
      assert.equal(corpoDe(base, tipo, veste), c, c);
      assert.equal(lerCodigo(codigo({ ...RECEITA_DO_MASCOTE, corpo: c }))?.corpo, c, `o código guarda ${c}`);
    }
    assert.equal(corpoDe('musculoso', 'masculino', 'curta'), null, 'o forte não tem moletom curto');
  });
});
