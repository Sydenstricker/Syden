import { useEffect, useState } from 'react';
import { api } from './api';
import { resumoDaSessao, textoDoLado, type Sessao } from './relatorioDoLanEmTexto';
import { useT } from './i18n';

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
