import { desktopBridge } from '../desktop';
import { LADO } from './folha';

/** A PINTURA COMO IMAGEM (25/12/2026): cada pixel vira 6 × 6, nítido, numa margem de papel. 1632 × 1632, boa para as redes. */
const VEZES = 6, MARGEM = 48;
export function imagemDaPintura(folha: ImageData): Promise<Blob> {
  const pequena = document.createElement('canvas');
  pequena.width = pequena.height = LADO;
  pequena.getContext('2d')!.putImageData(folha, 0, 0);
  const c = document.createElement('canvas');
  c.width = c.height = LADO * VEZES + MARGEM * 2;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fffdf7';
  g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingEnabled = false;
  g.drawImage(pequena, MARGEM, MARGEM, LADO * VEZES, LADO * VEZES);
  return new Promise((ok, erro) => c.toBlob((b) => (b ? ok(b) : erro(new Error('sem imagem'))), 'image/png'));
}

export function baixar(imagem: Blob, nome: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(imagem);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

/**
 * COMPARTILHAR: a folha do próprio sistema (WhatsApp, Instagram…), com a imagem dentro, no celular e nos computadores que a têm.
 * No app de Windows, e onde ela não existe, a imagem vai para a área de transferência: é colar na conversa.
 */
export async function compartilhar(imagem: Blob, nome: string, titulo: string): Promise<'compartilhado' | 'copiado' | 'cancelado' | 'falhou'> {
  const arquivo = new File([imagem], nome, { type: 'image/png' });
  if (!desktopBridge && typeof navigator.canShare === 'function' && navigator.canShare({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: titulo });
      return 'compartilhado';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelado';
    }
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': imagem })]);
    return 'copiado';
  } catch {
    return 'falhou';
  }
}
