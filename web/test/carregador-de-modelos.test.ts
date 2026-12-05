/**
 * Todo modelo 3D carrega por src/carregadorDeModelos.ts (04/12/2026): com `new GLTFLoader()` direto, no Chrome e no app, a
 * textura embutida é buscada por fetch de um `blob:`, a política de segurança do ar barra, e o modelo sai BRANCO (o coelho
 * branco no quarto e no golfe). No site de desenvolvimento não há política, e só este teste pega quem esquecer.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const SRC = new URL('../src/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((n) => {
    const p = join(pasta, n);
    return statSync(p).isDirectory() ? arquivos(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}

test('ninguém cria o GLTFLoader direto: só o carregador comum', () => {
  const fora = arquivos(SRC).filter((p) => !p.endsWith('carregadorDeModelos.ts') && /new GLTFLoader\s*\(/.test(readFileSync(p, 'utf8')));
  assert.deepEqual(fora, []);
});
