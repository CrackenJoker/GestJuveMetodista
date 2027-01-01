import { useCallback, useEffect, useState } from "react";

type Props = { accessToken: string; apiUrl: string; roles: string[] };
type CoverageItem = { code: string; label: string; status: "AVAILABLE" | "NO_RECORDS" | "MISSING" | "PENDING_VALIDATION"; detail: string };
type Report = {
  period: { start: string; end: string };
  totals: { updates: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number; worships: number };
  executionRate: number;
  bySource: Array<{ sourceType: string; sourceId: string; name: string; updates: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number }>;
  coverage: CoverageItem[];
  finalIssueAllowed: boolean;
  generatedAt: string;
};
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

const coverageLabels: Record<CoverageItem["status"], string> = {
  AVAILABLE: "Disponível",
  NO_RECORDS: "Sem registos",
  MISSING: "Em falta",
  PENDING_VALIDATION: "Pendente de validação"
};

export default function ReportsPage({ accessToken, apiUrl, roles }: Props) {
  const canExportSpreadsheet = roles.some(role => ["SECRETARY", "TREASURER"].includes(role));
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
      if (!response.ok || !body.success || !body.data) throw new Error(body.error?.message ?? "Não foi possível gerar a consolidação.");
      setReport(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao gerar a consolidação.");
      setReport(null);
    } finally { setLoading(false); }
  }, [accessToken, apiUrl, start, end]);

  useEffect(() => { void generate(); }, [generate]);

  const exportCsv = async () => {
    if (!report || !canExportSpreadsheet) return;
    try {
      const response = await fetch(`${apiUrl}/reports/export.csv?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      if (!response.ok) throw new Error("Não tem permissão para exportar este relatório.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `relatorio-gestjuve-${start}-${end}.csv`; link.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao exportar o relatório."); }
  };

  const printPreviewPdf = () => {
    if (!report) return;
    const rows = report.bySource.map(item => `<tr><td>${escapeHtml(item.name)}</td><td>${item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</td><td>${item.activities}</td><td>${item.planned}</td><td>${item.completed}</td><td>${item.postponed}</td><td>${item.cancelled}</td><td>${item.participated}</td></tr>`).join("");
    const html = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><title>Prévia de consolidação</title><style>
      @page{size:A4;margin:2cm}body{font-family:Arial,sans-serif;font-size:10.5pt;line-height:1.4;color:#222}
      h1,h2{text-align:center}h1{font-size:14pt}h2{font-size:12pt;margin-top:24px}
      p{ text-align:justify }table{width:100%;border-collapse:collapse;font-size:8.5pt;margin-top:12px}
      th,td{border:1px solid #555;padding:5px;text-align:left}th{font-weight:bold}
      .warning{border:1px solid #777;padding:10px;margin:18px 0;font-weight:bold}
      .meta{text-align:center}footer{margin-top:30px;font-size:9pt}
    </style></head><body>
      <p class="meta"><b>IGREJA METODISTA UNIDA<br>CONFERÊNCIA ANUAL DO OESTE DE ANGOLA<br>DISTRITO ECLESIÁSTICO DE LUANDA<br>DIRECÇÃO LOCAL DA JUVENTUDE</b></p>
      <h1>PRÉVIA DE CONSOLIDAÇÃO DE ACTIVIDADES</h1>
      <p class="meta">Período: ${escapeHtml(report.period.start)} a ${escapeHtml(report.period.end)}</p>
      <div class="warning">DOCUMENTO DE TRABALHO — NÃO CONSTITUI O INFORME OFICIAL DA DIRECÇÃO. A emissão oficial permanece bloqueada por falta de dados institucionais obrigatórios.</div>
      <h2>Indicadores das actualizações aprovadas</h2>
      <p>Actualizações aprovadas: ${report.totals.updates}. Actividades registadas: ${report.totals.activities}. Actividades realizadas: ${report.totals.completed}. Actividades planeadas: ${report.totals.planned}. Adiadas: ${report.totals.postponed}. Canceladas: ${report.totals.cancelled}. Participações: ${report.totals.participated}. Taxa de execução: ${report.executionRate}%.</p>
      <h2>Desempenho por comissão e projecto</h2>
      <table><thead><tr><th>Entidade</th><th>Tipo</th><th>Total</th><th>Planeadas</th><th>Realizadas</th><th>Adiadas</th><th>Canceladas</th><th>Participadas</th></tr></thead><tbody>${rows || "<tr><td colspan='8'>Não existem actividades aprovadas no período.</td></tr>"}</tbody></table>
      <h2>Cobertura dos dados do informe oficial</h2>
      <ul>${report.coverage.map(item => `<li><b>${escapeHtml(item.label)} — ${coverageLabels[item.status]}</b>: ${escapeHtml(item.detail)}</li>`).join("")}</ul>
      <footer>Documento gerado pelo GestJuveMetodista em ${new Date(report.generatedAt).toLocaleString("pt-PT")}.</footer>
      </body></html>`;
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setError("Permita a abertura de janelas para gerar o PDF."); return; }
    printWindow.document.open(); printWindow.document.write(html); printWindow.document.close();
    printWindow.focus(); printWindow.onload = () => printWindow.print();
  };

  return <div className="page-content reports-page">
    <div className="page-heading"><div><span className="eyebrow">ANÁLISE E PRESTAÇÃO DE CONTAS</span><h1>Relatórios</h1><p>Consolidação das actividades registadas e aprovadas pela Direcção.</p></div></div>
    <section className="reports-filter">
      <div><label htmlFor="report-start">Data inicial</label><input id="report-start" type="date" value={start} max={end} onChange={e => setStart(e.target.value)} /></div>
      <div><label htmlFor="report-end">Data final</label><input id="report-end" type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} /></div>
      <button type="button" className="primary-button" onClick={() => void generate()} disabled={loading}>{loading ? "A actualizar..." : "Actualizar relatório"}</button>
      <button type="button" className="reports-export" onClick={printPreviewPdf} disabled={!report}>Gerar PDF de prévia</button>
      {canExportSpreadsheet && <button type="button" className="reports-export" onClick={exportCsv} disabled={!report}>Exportar Excel/CSV</button>}
    </section>
    {error && <div className="error-message" role="alert">{error}</div>}
    {loading && !report ? <div className="reports-empty">A preparar os indicadores...</div> : report && <>
      <div className="reports-note">Os indicadores abaixo consideram exclusivamente actualizações aprovadas. Período: {report.period.start} a {report.period.end}.</div>
      <section className="reports-metrics">
        <article><small>Actualizações aprovadas</small><strong>{report.totals.updates}</strong></article>
        <article><small>Actividades registadas</small><strong>{report.totals.activities}</strong></article>
        <article><small>Actividades realizadas</small><strong>{report.totals.completed}</strong></article>
        <article><small>Taxa de execução</small><strong>{report.executionRate}%</strong></article>
      </section>
      <section className="reports-status-grid">
        <div><span>Planeadas</span><strong>{report.totals.planned}</strong></div>
        <div><span>Adiadas</span><strong>{report.totals.postponed}</strong></div>
        <div><span>Canceladas</span><strong>{report.totals.cancelled}</strong></div>
        <div><span>Participações</span><strong>{report.totals.participated}</strong></div>
        <div><span>Cultos e serviços</span><strong>{report.totals.worships}</strong></div>
      </section>
      <section className="reports-table-panel">
        <div className="section-title"><div><h2>Desempenho por comissão e projecto</h2><p>Comparação baseada nos registos aprovados.</p></div></div>
        <div className="reports-table-wrap"><table className="reports-table"><thead><tr><th>Entidade</th><th>Tipo</th><th>Actualizações</th><th>Actividades</th><th>Planeadas</th><th>Realizadas</th><th>Adiadas</th><th>Canceladas</th></tr></thead>
          <tbody>{report.bySource.map(item => <tr key={item.sourceType + item.sourceId}><td>{item.name}</td><td>{item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</td><td>{item.updates}</td><td>{item.activities}</td><td>{item.planned}</td><td>{item.completed}</td><td>{item.postponed}</td><td>{item.cancelled}</td></tr>)}
          {!report.bySource.length && <tr><td colSpan={8}>Não existem actualizações aprovadas neste período.</td></tr>}</tbody></table></div>
      </section>
      <section className="reports-table-panel">
        <div className="section-title"><div><h2>Cobertura do informe oficial da Direcção</h2><p>A emissão final só será disponibilizada quando os dados obrigatórios estiverem implementados e validados.</p></div></div>
        <div className="reports-coverage-list">{report.coverage.map(item => <article key={item.code} className="reports-coverage-item"><div><strong>{item.label}</strong><p>{item.detail}</p></div><span className={`coverage-status coverage-${item.status.toLowerCase()}`}>{coverageLabels[item.status]}</span></article>)}</div>
        {!report.finalIssueAllowed && <p className="reports-note">A emissão do Informe oficial está bloqueada. O PDF disponível nesta fase é apenas uma prévia dos indicadores existentes.</p>}
      </section>
    </>}
  </div>;
}

function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
