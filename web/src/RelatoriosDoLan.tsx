import { useEffect, useState } from 'react';
import { api } from './api';
import type { RelatorioDoLan, RetratoDoJogo } from './modoLan';
import { useT } from './i18n';

interface Sessao {
  sessao: string;
  quando: string;
  lados: { papel: 'anfitriao' | 'convidado'; nome: string; atualizadoEm: string; dados: RelatorioDoLan | null }[];
}

/**
 * O MODO LAN NA ABA DE SAÚDE (04/12/2026, pedido dele: "não quero ficar perguntando mil coisas para o amigo"): cada sessão
 * com os números dos dois lados, mandados sozinhos pelos dois computadores (modoLan.ts, o relatório). Sem endereço nenhum.
 * Os números são técnicos de propósito: é a tela de quem cuida do Syden, e o resumo de cada linha diz o que importa.
 */
export function RelatoriosDoLan() {
  const t = useT();
  const [sessoes, setSessoes] = useState<Sessao[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [vez, setVez] = useState(0);

  useEffect(() => {
    let vivo = true;
    api<{ sessoes: Sessao[] }>('/api/modo-lan/relatorios')
      .then((r) => vivo && setSessoes(r.sessoes))
      .catch((e) => vivo && setErro((e as Error).message));
    return () => {
      vivo = false;
    };
  }, [vez]);

  return (
    <section className="usage-card">
      <h2>{t('Modo LAN')}</h2>
      <p className="usage-muted small">{t('Os números de cada ligação direta, mandados pelos dois computadores. Sem endereços; ficam 7 dias.')}</p>
      <button type="button" className="btn-secondary" onClick={() => setVez((v) => v + 1)}>
        {t('Atualizar')}
      </button>
      {erro && <p className="form-error">{erro}</p>}
      {sessoes && sessoes.length === 0 && <p className="usage-muted">{t('Nenhuma sessão ainda.')}</p>}
      {sessoes?.map((s) => (
        <details key={s.sessao} className="lan-relatorio">
          <summary>
            {new Date(s.quando).toLocaleString()} · {resumoDaSessao(s)}
          </summary>
          {s.lados
            .slice()
            .sort((a) => (a.papel === 'anfitriao' ? -1 : 1))
            .map((l) => (
              <pre key={l.papel} className="lan-relatorio-lado">
                {textoDoLado(l.papel, l.nome, l.dados)}
              </pre>
            ))}
        </details>
      ))}
    </section>
  );
}

const ms = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v} ms`);
const num = (v: number | null | undefined, sufixo = '') => (v === null || v === undefined ? '—' : `${v}${sufixo}`);
const media = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
};
const maximo = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => typeof x === 'number');
  return v.length ? Math.max(...v) : null;
};

/** Uma linha: quem, por onde ligou, o atraso e, se jogaram, quanto tempo e o estimado do botão à tela. */
export function resumoDaSessao(s: Sessao): string {
  const anf = s.lados.find((l) => l.papel === 'anfitriao');
  const conv = s.lados.find((l) => l.papel === 'convidado');
  const quem = `${anf?.nome ?? '?'} → ${conv?.nome ?? '(ninguém entrou)'}`;
  const d = anf?.dados ?? conv?.dados;
  if (!d) return quem;
  const lig = d.ligacao;
  const como = lig.estado === 'ligou' ? `direto por ${lig.via ?? '?'}` : lig.estado === 'falhou' ? 'NÃO LIGOU' : lig.estado === 'saiu' ? 'saiu antes' : 'esperando';
  const atraso = d.medida?.rttMediana !== undefined && d.medida?.rttMediana !== null ? ` · ${d.medida.rttMediana} ms` : '';
  const jogo = conv?.dados?.jogo;
  const jogou = jogo && jogo.retratos.length ? ` · jogou ${Math.round(jogo.segundos / 60)} min, botão→tela ~${ms(media(jogo.retratos.map((r) => r.total)))}` : '';
  return `${quem} · ${como}${atraso}${jogou}`;
}

/** O lado de uma pessoa, em texto: a rede, a ligação, a medida e o jogo (a média, o pior e cada retrato). */
export function textoDoLado(papel: string, nome: string, d: RelatorioDoLan | null): string {
  if (!d) return `${papel} (${nome}): relatório ilegível`;
  const linhas: string[] = [];
  const c = Object.entries(d.rede.candidatos).map(([k, v]) => `${k}×${v}`).join(' ') || 'nenhum';
  linhas.push(`${papel === 'anfitriao' ? 'ANFITRIÃO' : 'CONVIDADO'}: ${nome} · ${d.onde}`);
  linhas.push(`rede: IPv6 ${d.rede.ipv6 ? 'sim' : 'não'} · STUN ${d.rede.stun ? 'respondeu' : 'não respondeu'} · endereços ${d.rede.enderecosReais ? 'liberados' : 'ESCONDIDOS (sem microfone)'}`);
  linhas.push(`caminhos achados: ${c}`);
  const l = d.ligacao;
  linhas.push(
    `ligação: ${l.estado}${l.via ? ` por ${l.via}` : ''}${l.protocolo ? ` (${l.protocolo})` : ''}${l.tipoLocal ? ` · ${l.tipoLocal}↔${l.tipoRemoto}` : ''}${l.ligouEmMs !== null ? ` · ligou em ${l.ligouEmMs} ms` : ''}`,
  );
  if (l.pares) linhas.push(`pares tentados: ${Object.entries(l.pares).map(([k, v]) => `${k}×${v}`).join(' ')}`);
  if (l.ice.length) linhas.push(`ICE: ${l.ice.join(' → ')}`);
  if (d.medida) {
    const m = d.medida;
    linhas.push(`medida: atraso ${ms(m.rttMediana)} (95%: ${ms(m.rttP95)}, variação ${ms(m.variacao)}) · perdidos ${m.perdidos === null ? '—' : `${(m.perdidos * 100).toFixed(1)}%`} · envio ≥ ${num(m.envio, ' Mbps')}`);
  }
  const j = d.jogo;
  if (j && j.retratos.length) {
    const r = j.retratos;
    linhas.push(`jogo: ${j.segundos} s · ${j.codec ?? '?'} · ${j.implementacao ?? '?'}`);
    if (papel === 'anfitriao') {
      linhas.push(
        `  média: ${num(media(r.map((x) => x.fps)), ' fps')} · ${num(media(r.map((x) => x.kbps)), ' kbps')} · atraso ${ms(media(r.map((x) => x.rtt)))} · comandos ${num(media(r.map((x) => x.controlesPorS)), '/s')}`,
      );
      linhas.push(
        `  pior: atraso ${ms(maximo(r.map((x) => x.rtt)))} · maior folga entre comandos ${ms(maximo(r.map((x) => x.maiorLacuna)))} · limites: ${[...new Set(r.map((x) => x.limite).filter(Boolean))].join(', ') || '—'}`,
      );
    } else {
      linhas.push(
        `  média: ${num(media(r.map((x) => x.fps)), ' fps')} · botão→tela ${ms(media(r.map((x) => x.total)))} · espera do vídeo ${ms(media(r.map((x) => x.buffer)))} · decodifica ${num(media(r.map((x) => x.decodifica)), ' ms')}`,
      );
      linhas.push(
        `  pior: botão→tela ${ms(maximo(r.map((x) => x.total)))} · atraso ${ms(maximo(r.map((x) => x.rtt)))} · congelamentos ${num(r.reduce((a, x) => a + (x.congelamentos ?? 0), 0))} (${ms(r.reduce((a, x) => a + (x.congeladoMs ?? 0), 0))})`,
      );
    }
    linhas.push('  retratos (a cada 10 s):');
    for (const x of r) linhas.push('   ' + retratoEmTexto(papel, x));
  }
  return linhas.join('\n');
}

function retratoEmTexto(papel: string, x: RetratoDoJogo): string {
  const base = `${String(x.s).padStart(4)} s · ${num(x.fps, 'fps')} · ${num(x.kbps, 'kbps')} · ${x.res ?? '—'} · atraso ${ms(x.rtt)}`;
  if (papel === 'anfitriao') return `${base} · limite ${x.limite ?? '—'} · reenv ${num(x.reenviados)} · comandos ${num(x.controlesPorS, '/s')} · folga ${ms(x.maiorLacuna)} (${num(x.lacunas)}>100ms)`;
  return `${base} · espera ${ms(x.buffer)} · decod ${num(x.decodifica, 'ms')} · perda ${x.perda === null || x.perda === undefined ? '—' : `${(x.perda * 100).toFixed(1)}%`} · congel ${num(x.congelamentos)} · descart ${num(x.descartados)} · botão→tela ${ms(x.total)}`;
}
