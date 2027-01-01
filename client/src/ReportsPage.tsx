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

export default function ReportsPage({ accessToken, apiUrl, roles }: Props) {
  const canExportSpreadsheet = roles.some(role => ["SECRETARY", "TREASURER"].includes(role));
  const today = new Date();
  const [start, setStart] = useState(`${today.getFullYear()}-01-01`);
  const [end, setEnd] = useState(today.toISOString().slice(0, 10));
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reportTemplate, setReportTemplate] = useState("DIRECTOR");
  const [reportTheme, setReportTheme] = useState("");
  const [scripture, setScripture] = useState("");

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

  const exportCsv = async () => {
    if (!report || !canExportSpreadsheet) return;
    try {
      const response = await fetch(`${apiUrl}/reports/export.csv?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!response.ok) throw new Error("Não tem permissão para exportar este relatório.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = `relatorio-gestjuve-${start}-${end}.csv`; link.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao exportar o relatório."); }
  };
  const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);

  const buildReportHtml = () => {
    if (!report) return "";
    const rows = report.bySource.map(item => `<tr><td>${escapeHtml(item.name)}</td><td>${item.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</td><td>${item.activities}</td><td>${item.planned}</td><td>${item.completed}</td><td>${item.postponed}</td><td>${item.cancelled}</td><td>${item.participated}</td></tr>`).join("");
    const title = reportTemplate === "DIRECTOR" ? "INFORME DA DIRECÇÃO" : reportTemplate === "SECRETARIAT" ? "RELATÓRIO DO SECRETARIADO" : reportTemplate === "TREASURY" ? "RELATÓRIO DA TESOURARIA" : "RELATÓRIO DA COMISSÃO";
    const sections = reportTemplate === "DIRECTOR"
      ? ["Saudações/Introdução", "Perfil da Organização", "Estado Geral e Funcional da Organização", "Acções, Programas e Projectos Desenvolvidos", "Participação e Visitas Recebidas", "Dificuldades", "Perspectivas", "Conclusão e Agradecimentos"]
      : reportTemplate === "SECRETARIAT"
      ? ["Saudações/Introdução", "Constituição do Corpo Directivo", "Trabalhos Desenvolvidos", "Correspondências e Reuniões", "Grau de Cumprimento de Actividades", "Participações e Frequência Média", "Resumo Financeiro e Património", "Dificuldades, Perspectivas e Conclusão"]
      : reportTemplate === "TREASURY"
      ? ["Introdução e Constituição", "Objectivos da Tesouraria", "Orçamento", "Trabalhos Desenvolvidos", "Movimento Financeiro", "Resumo Financeiro", "Grau de Cumprimento do Orçamento", "Estado Financeiro, Dificuldades e Conclusão"]
      : ["Introdução/Saudação", "Constituição da Comissão", "Objectivos", "Actividades Programadas, Realizadas, Não Realizadas e Participadas", "Estado da Comissão", "Dificuldades", "Perspectivas/Propostas", "Caracterização, Conclusão e Agradecimentos"];
    const sectionsHtml = sections.map((heading, index) => `<h2>${index + 1}. ${escapeHtml(heading)}</h2><p>[Completar esta secção com a informação institucional validada.]</p>`).join("");
    return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:A4;margin:2.2cm}body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.4;color:#222}h1,.center{text-align:center}h1{font-size:14pt;margin:22px 0}h2{font-size:12pt;margin-top:20px}p{text-align:justify}table{width:100%;border-collapse:collapse;font-size:9pt;margin:12px 0}th,td{border:1px solid #555;padding:6px;text-align:left}th{background:#eee}.signature{text-align:center;margin-top:38px}</style></head><body>
      <p class="center"><b>IGREJA METODISTA UNIDA<br>CONFERÊNCIA ANUAL DO OESTE DE ANGOLA<br>DISTRITO ECLESIÁSTICO DE LUANDA<br>INTENDÊNCIA ____________________<br>CARGO PASTORAL ____________________<br>DIRECÇÃO LOCAL DA JUVENTUDE</b></p>
      <h1>${title}<br>À ASSEMBLEIA DE BALANÇO / ${new Date(end + "T12:00:00").getFullYear()}</h1>
      <p><b>Texto bíblico:</b> ${escapeHtml(scripture || "[Inserir texto bíblico relacionado com o tema]")}</p><p class="center"><b>Tema:</b> ${escapeHtml(reportTheme || "[Inserir tema da organização]")}</p>
      <p><b>Período em análise:</b> ${report.period.start} a ${report.period.end}</p>${sectionsHtml}
      <h2>Quadro de actividades aprovadas</h2><p>Actualizações aprovadas: ${report.totals.updates}. Actividades registadas: ${report.totals.activities}. Realizadas: ${report.totals.completed}. Taxa de execução: ${report.executionRate}%.</p>
      <table><thead><tr><th>Comissão/Projecto</th><th>Tipo</th><th>Total</th><th>Planeadas</th><th>Realizadas</th><th>Adiadas</th><th>Canceladas</th><th>Participadas</th></tr></thead><tbody>${rows}</tbody></table>
      <h2>Conclusão e Agradecimentos</h2><p>[Registar a apreciação final, os resultados e os agradecimentos.]</p>
      <p class="center"><b>${escapeHtml(reportTheme || "[Tema da organização]")}</b></p><p class="center">Luanda, ____ de ______________ de ______</p>
      <p class="signature">Pela Direcção/Comissão<br><br>____________________________<br>Nome e cargo</p></body></html>`;
  };

  const exportWord = () => {
    if (!report) return;
    const blob = new Blob(["\\ufeff", buildReportHtml()], { type: "application/msword" });
    const url = URL.createObjectURL(blob); const link = document.createElement("a");
    link.href = url; link.download = `relatorio-${reportTemplate.toLowerCase()}-${start}-${end}.doc`; link.click(); URL.revokeObjectURL(url);
  };

  const printPdf = () => {
    if (!report) return;
    const printWindow = window.open("", "_blank");
    if (!printWindow) { setError("Permita a abertura de janelas para gerar o PDF."); return; }
    printWindow.document.open();
    printWindow.document.write(buildReportHtml());
    printWindow.document.close();
    printWindow.focus();
    printWindow.onload = () => printWindow.print();
  };

  return <div className="page-content reports-page">
    <div className="page-heading"><div><span className="eyebrow">ANÁLISE E PRESTAÇÃO DE CONTAS</span><h1>Relatórios</h1><p>Consolidação das actividades registadas e aprovadas pela Direcção.</p></div></div>
    <section className="reports-filter">
      <div><label htmlFor="report-start">Data inicial</label><input id="report-start" type="date" value={start} max={end} onChange={e => setStart(e.target.value)} /></div>
      <div><label htmlFor="report-end">Data final</label><input id="report-end" type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} /></div>
      <button type="button" className="primary-button" onClick={() => void generate()} disabled={loading}>{loading ? "A gerar..." : "Actualizar relatório"}</button>
      <label className="report-template-field">Modelo do relatório
        <select value={reportTemplate} onChange={e => setReportTemplate(e.target.value)}>
          <option value="DIRECTOR">Informe da Direcção</option><option value="SECRETARIAT">Relatório do Secretariado</option><option value="TREASURY">Relatório da Tesouraria</option><option value="COMMITTEE">Relatório de Comissão/Projecto</option>
        </select>
      </label>
      <label className="report-template-field">Tema da organização<input value={reportTheme} onChange={e => setReportTheme(e.target.value)} placeholder="Tema da organização" /></label>
      <label className="report-template-field">Texto bíblico<input value={scripture} onChange={e => setScripture(e.target.value)} placeholder="Livro, capítulo e versículo" /></label>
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
