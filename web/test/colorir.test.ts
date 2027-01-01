import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { PNG } from 'pngjs';
import { areaDoToque, contarAreas, grande, LADO, lerFolha, mudancasDaPintura, type Tinta, tintasDaImagem } from '../src/colorir/folha';
import { coresDoGabarito, gabaritoDe, mudancasGuiadas, progressoDasCores } from '../src/colorir/gabaritos';
import { linkDoColorir, colorirDoEndereco } from '../src/colorir/juntos';
import { CORES_DE_COLORIR, corDoPixel, pintarArea, TINTAS_MAGICAS, tintaValida } from '../src/colorir/tintas';
import { comZoom, PAGINAS_DE_COLORIR } from '../src/JogoColorir';
import { maisJogados } from '../src/jogosMaisJogados';

const raiz = path.join(import.meta.dirname, '..');
// uma folha branca com um quadrado de traço de 1 px (x e y de 10 a 50), um traço na DIAGONAL até a borda e uma lasca de 2 px
function folha() {
  const traco = new Uint8Array(LADO * LADO);
  for (let i = 10; i <= 50; i++) for (const [x, y] of [[i, 10], [i, 50], [10, i], [50, i]]) traco[y * LADO + x] = 1;
  for (let i = 100; i < LADO; i++) traco[i * LADO + (LADO - 1 - (i - 100))] = 1;
  for (let x = 19; x <= 22; x++) for (let y = 29; y <= 31; y++) traco[y * LADO + x] = 1;
  traco[30 * LADO + 20] = traco[30 * LADO + 21] = 0;
  return lerFolha(traco);
}
const em = (f: ReturnType<typeof folha>, x: number, y: number) => f.areaDe[y * LADO + x];

test('as áreas não passam pelo traço, nem pela diagonal de 1 px, e a lasca segue a vizinha grande', () => {
  const f = folha();
  assert.notEqual(em(f, 40, 40), em(f, 60, 60));
  assert.notEqual(em(f, 5, 5), em(f, 250, 250), 'a diagonal separa');
  assert.equal(em(f, 10, 30), -1, 'o traço não é de área nenhuma');
  const lasca = em(f, 20, 30), dentro = em(f, 40, 40);
  assert.equal(f.dona[lasca], dentro);
  const tintas: Tinta[] = f.pixels.map(() => null);
  assert.deepEqual(mudancasDaPintura(f, tintas, dentro, 'ouro').sort((a, b) => a[0] - b[0]), [[lasca, 'ouro'], [dentro, 'ouro']].sort((a, b) => (a[0] as number) - (b[0] as number)));
  tintas[dentro] = 'ouro';
  assert.deepEqual(mudancasDaPintura(f, tintas, dentro, 'ouro'), [], 'a mesma tinta não muda nada');
  assert.deepEqual(contarAreas(f, tintas), { total: 3, pintadas: 1 });
});

test('o toque no traço vai para a área mais perto, e a lasca minúscula para a dona', () => {
  const f = folha();
  assert.equal(areaDoToque(f, 40.5, 40.5, 0), em(f, 40, 40));
  assert.equal(areaDoToque(f, 10.5, 30.5, 0.5), -1, 'sem folga, o traço não é nada');
  assert.equal(areaDoToque(f, 10.5, 30.5, 3), em(f, 40, 40), 'no empate, a menor');
  assert.equal(areaDoToque(f, 20.5, 30.5, 3), em(f, 40, 40));
  assert.equal(areaDoToque(f, -1, 30, 3), -1);
});

test('o zoom mantém o ponto no lugar e a folha dentro da janela', () => {
  const v = comZoom({ z: 1, x: 0, y: 0 }, 4, 0.5, 0.25);
  assert.ok(Math.abs(v.x + 0.5 / v.z - 0.5) < 1e-9 && Math.abs(v.y + 0.25 / v.z - 0.25) < 1e-9);
  assert.deepEqual(comZoom(v, 0.3, 0.9, 0.9), { z: 1, x: 0, y: 0 });
  const canto = comZoom({ z: 4, x: 0, y: 0 }, 4, 0.9, 0.9, { fx: -5, fy: 5 });
  assert.deepEqual([canto.x, canto.y], [0.75, 0]);
});

test('toda página existe, e nela cada área pode ser pintada: ou se toca, ou segue uma que se toca', () => {
  for (const p of PAGINAS_DE_COLORIR) {
    const png = PNG.sync.read(fs.readFileSync(path.join(raiz, 'public', 'colorir', p.id + '.png')));
    const traco = Uint8Array.from({ length: LADO * LADO }, (_, k) => (png.data[k * 4] < 128 ? 1 : 0));
    const f = lerFolha(traco);
    assert.ok(f.pixels.length < 500, 'cabe no limite do servidor');
    f.pixels.forEach((_, a) => assert.ok(grande(f, f.dona[a]), `${p.id}: área ${a} sem dona`));
    // pintadas só as grandes, uma a uma, não sobra pixel branco
    const tintas: Tinta[] = f.pixels.map(() => null);
    f.pixels.forEach((_, a) => { if (grande(f, a)) for (const [b, c] of mudancasDaPintura(f, tintas, a, 'ouro')) tintas[b] = c; });
    assert.ok(tintas.every((c) => c === 'ouro'), p.id);
  }
});

test('o modo guiado: toda área grande de toda página tem uma cor, e uma só, e tocar em todas termina a página', () => {
  for (const p of PAGINAS_DE_COLORIR) {
    const png = PNG.sync.read(fs.readFileSync(path.join(raiz, 'public', 'colorir', p.id + '.png')));
    const f = lerFolha(Uint8Array.from({ length: LADO * LADO }, (_, k) => (png.data[k * 4] < 128 ? 1 : 0)));
    const noGabarito = coresDoGabarito(p.id).flatMap(([, areas]) => areas);
    assert.equal(new Set(noGabarito).size, noGabarito.length, `${p.id}: área com duas cores`);
    assert.ok(noGabarito.every((a) => a < f.pixels.length), p.id);
    f.pixels.forEach((_, a) => { if (grande(f, a)) assert.ok(noGabarito.includes(a), `${p.id}: área ${a} sem cor`); });
    const certas = gabaritoDe(p.id, f), tintas: Tinta[] = f.pixels.map(() => null);
    assert.ok(certas.every((c) => c !== null && /^#[0-9a-f]{6}$/.test(c) && tintaValida(c)), p.id);
    const antes = progressoDasCores(f, tintas, certas);
    assert.equal(antes.reduce((n, c) => n + c.faltam.length, 0), contarAreas(f, tintas).total);
    f.pixels.forEach((_, a) => { if (grande(f, a)) for (const [b, c] of mudancasGuiadas(f, tintas, certas, a)) tintas[b] = c; });
    assert.deepEqual(tintas, certas, `${p.id}: sobrou lasca`);
    assert.ok(progressoDasCores(f, tintas, certas).every((c) => c.faltam.length === 0 && c.total > 0));
    assert.deepEqual(mudancasGuiadas(f, tintas, certas, 0), [], 'a já pintada não muda');
  }
});

test('toda tinta pinta com cores de verdade, e a pintura antiga (a imagem) vira áreas', () => {
  const f = folha(), d = new Uint8ClampedArray(LADO * LADO * 4).fill(255);
  for (const t of [...CORES_DE_COLORIR, ...TINTAS_MAGICAS.map((m) => m.id)]) {
    assert.ok(tintaValida(t), t);
    for (const s of [0, 1.7, 900]) for (const c of corDoPixel(t, 33, 71, 0.4, s)) assert.ok(c >= 0 && c <= 255 && Number.isFinite(c), `${t}: ${c}`);
  }
  assert.ok(!tintaValida('constructor') && !tintaValida('#FFF') && !tintaValida(3));
  pintarArea(f, d, em(f, 40, 40), '#f4a582');
  const lidas = tintasDaImagem(f, d);
  assert.equal(lidas[em(f, 40, 40)], '#f4a582');
  assert.equal(lidas[em(f, 60, 60)], null);
});

test('o servidor conhece as mesmas páginas e as mesmas tintas mágicas', () => {
  const s = fs.readFileSync(path.join(raiz, '..', 'server', 'src', 'colorir-juntos.ts'), 'utf8');
  const lista = (nome: string) => [...new RegExp(`${nome} = new Set\\(\\[(.*?)\\]`).exec(s)![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(lista('PAGINAS'), PAGINAS_DE_COLORIR.map((p) => p.id));
  assert.deepEqual(lista('TINTAS_MAGICAS'), TINTAS_MAGICAS.map((m) => m.id));
});

test('o link do Colorir vai e volta', () => {
  const id = 'abcd-EFGH_123456';
  const link = linkDoColorir(id, 'https://syden.chat', '/app/');
  assert.equal(colorirDoEndereco(new URL(link).hash), id);
  assert.equal(colorirDoEndereco('#colorir=curto'), null);
});

test('os mais jogados: soma o aparelho e o servidor, o antigo pesa menos, e só os que abrem no Solo', () => {
  const dia = 86_400_000, agora = 100 * dia;
  assert.deepEqual(maisJogados({ sudoku: [4, agora - 63 * dia], colorir: [2, agora] }, { stop: 9, truco: 3, lobisomem: 5 }, agora), ['truco', 'colorir', 'sudoku']);
  assert.deepEqual(maisJogados({}, {}, agora), []);
});
