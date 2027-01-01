import { useEffect, useState } from "react";

type Props = { accessToken: string; apiUrl: string; organizationName: string; onNavigate: (page: string) => void };
type Dashboard = {
  totals: { committees: number; projects: number; updates: number; submitted: number; approved: number; returned: number; drafts: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number; lateUpdates: number };
  bySource: Array<{ sourceType: string; sourceId: string; name: string; updates: number; activities: number; completed: number; planned: number }>;
  monthly: Array<{ month: string; planned: number; completed: number }>;
  generatedAt: string;
};
type Committee = { id: string; name: string; description: string | null; activeMemberCount?: number; committeeTypeCode: string | null };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
const fmt = (value: number) => new Intl.NumberFormat("pt-PT").format(value);

export default function ViceDirectorPage({ accessToken, apiUrl, organizationName, onNavigate }: Props) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [committees, setCommittees] = useState<Committee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch(`${apiUrl}/weekly-updates/dashboard`, { headers: { Authorization: `Bearer ${accessToken}` } }),
      fetch(`${apiUrl}/committees?status=ACTIVE`, { headers: { Authorization: `Bearer ${accessToken}` } })
    ]).then(async ([dashboardResponse, committeesResponse]) => {
      const dashboardBody = await dashboardResponse.json() as Envelope<Dashboard>;
      const committeesBody = await committeesResponse.json() as Envelope<Committee[]>;
      if (!dashboardResponse.ok || !dashboardBody.success || !dashboardBody.data) throw new Error(dashboardBody.error?.message ?? "Não foi possível carregar os indicadores.");
      if (!committeesResponse.ok || !committeesBody.success || !committeesBody.data) throw new Error(committeesBody.error?.message ?? "Não foi possível carregar as comissões.");
      if (active) { setDashboard(dashboardBody.data); setCommittees(committeesBody.data); }
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao carregar o painel."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accessToken, apiUrl]);
  const totals = dashboard?.totals;
  const rate = totals && totals.completed + totals.planned + totals.postponed + totals.cancelled > 0
    ? Math.round(totals.completed / (totals.completed + totals.planned + totals.postponed + totals.cancelled) * 100) : 0;
  const cards = [
    ["Comissões activas", totals?.committees ?? committees.length, "Estruturas sob acompanhamento"],
    ["Actividades realizadas", totals?.completed ?? 0, "Execução registada"],
    ["Por executar", totals?.planned ?? 0, "Actividades planeadas"],
    ["Taxa de execução", `${rate}%`, "Realizadas sobre estados contabilizáveis"],
    ["Submissões pendentes", totals?.submitted ?? 0, "Aguardam apreciação do Director"],
    ["Registos atrasados", totals?.lateUpdates ?? 0, "Necessitam de acompanhamento"]
  ] as const;
  return <div className="page-content dashboard-page">
    <div className="page-heading dashboard-heading"><div><span className="eyebrow">DIRECÇÃO · COORDENAÇÃO E SUPERVISÃO</span><h1>Painel do Vice-Director</h1><p>Acompanhamento da execução, das comissões e dos compromissos da Direcção.</p></div><div className="dashboard-date"><span>DATA DE CONSULTA</span><strong>{new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" }).format(new Date())}</strong></div></div>
    <section className="dashboard-org-banner"><div><span>ORGANIZAÇÃO ACOMPANHADA</span><h2>{organizationName}</h2><p>Supervisão operacional · articulação das equipas · acompanhamento de resultados</p></div><div className="dashboard-org-mark">VD</div></section>
    {loading && <div className="dashboard-loading">A carregar o painel de acompanhamento…</div>}
    {error && <div className="error-message" role="alert">{error}</div>}
    {dashboard && <section className="dashboard-kpis" aria-label="Indicadores do Vice-Director">{cards.map(([label, value, detail], index) => <article className={`dashboard-kpi ${["blue","green","amber","blue","amber","red"][index]}`} key={label}><div className="dashboard-kpi-top"><span>{label}</span><i /></div><strong>{typeof value === "number" ? fmt(value) : value}</strong><small>{detail}</small></article>)}</section>}
    <section className="dashboard-section-head"><div><h2>Áreas de responsabilidade</h2><p>Acesso rápido às ferramentas de gestão e acompanhamento.</p></div></section>
    <div className="module-grid">
      <button type="button" className="module-card" onClick={() => onNavigate("committees")}><span className="module-icon violet">▤</span><div><h3>Comissões</h3><p>Responsáveis, composição, actividade e acompanhamento das equipas.</p></div><span className="module-status available">Abrir módulo →</span></button>
      <button type="button" className="module-card" onClick={() => onNavigate("projects")}><span className="module-icon amber">◇</span><div><h3>Projectos</h3><p>Estado de execução, coordenação e actividades dos projectos.</p></div><span className="module-status available">Abrir módulo →</span></button>
      <button type="button" className="module-card" onClick={() => onNavigate("weekly")}><span className="module-icon blue">▦</span><div><h3>Actualizações semanais</h3><p>Consultar os registos operacionais e acompanhar a prestação de contas.</p></div><span className="module-status available">Abrir módulo →</span></button>
      <button type="button" className="module-card" onClick={() => onNavigate("reports")}><span className="module-icon green">▥</span><div><h3>Relatórios</h3><p>Consultar relatórios e indicadores consolidados da organização.</p></div><span className="module-status available">Abrir módulo →</span></button>
    </div>
    <section className="dashboard-panel" style={{ marginTop: 24 }}><div className="dashboard-panel-heading"><div><h3>Comissões activas</h3><p>Estruturas que exigem coordenação e acompanhamento contínuo.</p></div><button type="button" className="secondary-button" onClick={() => onNavigate("committees")}>Gerir comissões</button></div>
      {committees.length ? <div className="dashboard-source-list">{committees.map(item => { const activity = dashboard?.bySource.find(row => row.sourceType === "COMMITTEE" && row.sourceId === item.id); return <div className="dashboard-source-row" key={item.id}><div className="dashboard-source-label"><strong>{item.name}</strong><span>{item.activeMemberCount ?? 0} membros · {activity?.activities ?? 0} actividades registadas</span></div><div className="dashboard-source-track"><span style={{ width: `${activity && activity.activities ? Math.min(100, activity.completed / activity.activities * 100) : 0}%` }} /></div><div className="dashboard-source-result"><strong>{activity?.completed ?? 0}</strong><small>realizadas</small></div></div>; })}</div> : <div className="dashboard-empty">Ainda não existem comissões activas.</div>}
    </section>
    <footer className="page-footer">Painel de acompanhamento · Os indicadores são calculados a partir dos registos existentes na plataforma.</footer>
  </div>;
}
