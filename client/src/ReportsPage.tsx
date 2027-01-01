import { useCallback, useEffect, useState } from "react";

type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Report = {
  period: { start: string; end: string };
  totals: { updates: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number; worships: number };
  executionRate: number;
  bySource: Array<{ sourceType: string; sourceId: string; name: string; updates: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number }>;
  generatedAt: string;
};
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

export default function ReportsPage({ accessToken, apiUrl, roles }: Props) {\n  const canExportSpreadsheet = roles.some(role => ["SECRETARY", "TREASURER"].includes(role));
  const today = new Date();
  const [start, setStart] = useState(`${today.getFullYear()}-01-01`);
  const [end, setEnd] = useState(today.toISOString().slice(0, 10));
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const generate = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch(`${apiUrl}/reports?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const body = await response.json() as Envelope<Report>;
      if (!response.ok || !body.success || !body.data) throw new Error(body.error?.message ?? "Não foi possível gerar o relatório.");
      setReport(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao gerar o relatório.");
      setReport(null);
    } finally { setLoading(false); }
  }, [accessToken, apiUrl, start, end]);

  useEffect(() => { void generate(); }, [generate]);

  const exportCsv = () => {
    if (!report || !canExportSpreadsheet) return;
    const rows = [["Entidade","Tipo","Actualizações aprovadas","Actividades","Planeadas","Realizadas","Adiadas","Canceladas","Participações"],
      ...report.bySource.map(item => [item.name,item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto",item.updates,item.activities,item.planned,item.completed,item.postponed,item.cancelled,item.participated])];
    const csv = "\\uFEFF" + rows.map(row => row.map(value => `"${String(value).replace(/"/g,'""')}"`).join(";")).join("\\r\\n");
    const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})); const link=document.createElement("a"); link.href=url; link.download=`relatorio-gestjuve-${start}-${end}.csv`; link.click(); URL.revokeObjectURL(url);
  };
  const printPdf = () => { if (report) window.print(); };
  const exportWord = () => {
    if (!report) return;
    const rows = report.bySource.map(item => `<tr><td>${item.name}</td><td>${item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</td><td>${item.activities}</td><td>${item.planned}</td><td>${item.completed}</td><td>${item.postponed}</td><td>${item.cancelled}</td></tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial;font-size:11pt;line-height:1.4}h1,h2,p.center{text-align:center}table{width:100%;border-collapse:collapse}td,th{border:1px solid #555;padding:6px}p{text-align:justify}</style></head><body><p class="center"><b>IGREJA METODISTA UNIDA<br>CONFERÊNCIA ANUAL DO OESTE DE ANGOLA<br>DISTRITO ECLESIÁSTICO DE LUANDA<br>DIRECÇÃO LOCAL DA JUVENTUDE</b></p><h1>RELATÓRIO DE ACTIVIDADES</h1><p class="center">Período: ${report.period.start} a ${report.period.end}</p><h2>1. Resumo geral</h2><p>Actualizações aprovadas: ${report.totals.updates}. Actividades: ${report.totals.activities}. Realizadas: ${report.totals.completed}. Planeadas: ${report.totals.planned}. Taxa de execução: ${report.executionRate}%.</p><h2>2. Actividades por comissão e projecto</h2><table><tr><th>Entidade</th><th>Tipo</th><th>Total</th><th>Planeadas</th><th>Realizadas</th><th>Adiadas</th><th>Canceladas</th></tr>${rows}</table><p>Os dados apresentados correspondem às actualizações semanais aprovadas pela Direcção. Os campos narrativos e institucionais devem ser completados pelo responsável, conforme o modelo oficial aplicável.</p><p>Luanda, ____ de ______________ de ______</p><p class="center">Pela Direcção / Comissão<br><br>____________________________<br>Nome e cargo</p></body></html>`;
    const blob = new Blob(["\\ufeff", html], {type:"application/msword"});
    const url=URL.createObjectURL(blob); const link=document.createElement("a"); link.href=url; link.download=`relatorio-gestjuve-${start}-${end}.doc`; link.click(); URL.revokeObjectURL(url);
  };

  return <div className="page-content reports-page">
    <div className="page-heading"><div><span className="eyebrow">ANÁLISE E PRESTAÇÃO DE CONTAS</span><h1>Relatórios</h1><p>Consolidação das actividades registadas e aprovadas pela Direcção.</p></div></div>
    <section className="reports-filter">
      <div><label htmlFor="report-start">Data inicial</label><input id="report-start" type="date" value={start} max={end} onChange={e => setStart(e.target.value)} /></div>
      <div><label htmlFor="report-end">Data final</label><input id="report-end" type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} /></div>
      <button type="button" className="primary-button" onClick={() => void generate()} disabled={loading}>{loading ? "A gerar..." : "Actualizar relatório"}</button>
      <button type="button" className="reports-export" onClick={exportWord} disabled={!report}>Exportar Word</button><button type="button" className="reports-export" onClick={printPdf} disabled={!report}>Gerar PDF</button>{canExportSpreadsheet && <button type="button" className="reports-export" onClick={exportCsv} disabled={!report}>Exportar Excel/CSV</button>}
    </section>
    {error && <div className="error-message" role="alert">{error}</div>}
    {loading && !report ? <div className="reports-empty">A preparar os indicadores...</div> : report && <>
      <div className="reports-note">Dados exclusivamente de actualizações aprovadas. Período: {report.period.start} a {report.period.end}.</div>
      <section className="reports-metrics">
        <article><small>Actualizações aprovadas</small><strong>{report.totals.updates}</strong></article>
        <article><small>Actividades registadas</small><strong>{report.totals.activities}</strong></article>
        <article><small>Actividades realizadas</small><strong>{report.totals.completed}</strong></article>
        <article><small>Taxa de execução</small><strong>{report.executionRate}%</strong></article>
      </section>
      <section className="reports-status-grid">
        <div><span>Planeadas</span><strong>{report.totals.planned}</strong></div>
        <div><span>Adiada</span><strong>{report.totals.postponed}</strong></div>
        <div><span>Canceladas</span><strong>{report.totals.cancelled}</strong></div>
        <div><span>Participações</span><strong>{report.totals.participated}</strong></div>
        <div><span>Cultos e serviços</span><strong>{report.totals.worships}</strong></div>
      </section>
      <section className="reports-table-panel">
        <div className="section-title"><div><h2>Desempenho por comissão e projecto</h2><p>Comparação baseada nos registos aprovados.</p></div></div>
        <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Entidade</th><th>Tipo</th><th>Actualizações</th><th>Actividades</th><th>Planeadas</th><th>Realizadas</th><th>Adiada</th><th>Canceladas</th></tr></thead>
          <tbody>{report.bySource.map(item => <tr key={item.sourceType + item.sourceId}><td>{item.name}</td><td>{item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</td><td>{item.updates}</td><td>{item.activities}</td><td>{item.planned}</td><td>{item.completed}</td><td>{item.postponed}</td><td>{item.cancelled}</td></tr>)}
          {!report.bySource.length && <tr><td colSpan={8}>Não existem actualizações aprovadas neste período.</td></tr>}</tbody></table></div>
      </section>
    </>}
  </div>;
}
