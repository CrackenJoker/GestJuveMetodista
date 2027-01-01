import { useEffect, useState } from "react";

type Props = { accessToken: string; apiUrl: string; organizationName: string; roles: string[] };
type Data = {
  totals: Record<string, number>;
  bySource: { sourceType: string; name: string; updates: number; activities: number; completed: number; planned: number }[];
  monthly: { month: string; planned: number; completed: number }[];
  generatedAt: string;
};
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

export default function DashboardPage({ accessToken, apiUrl, organizationName, roles }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const isMonitor = roles.some(role => ["ADMIN", "DIRECTOR", "VICE_DIRECTOR"].includes(role));

  useEffect(() => {
    if (!isMonitor) { setLoading(false); return; }
    let active = true;
    fetch(`${apiUrl}/weekly-updates/dashboard`, { headers: { Authorization: `Bearer ${accessToken}` } })
      .then(async response => {
        const body = await response.json() as Envelope<Data>;
        if (!response.ok || !body.success || !body.data) throw new Error(body.error?.message ?? "Não foi possível carregar o painel.");
        return body.data;
      })
      .then(value => { if (active) setData(value); })
      .catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Falha ao carregar os indicadores."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [accessToken, apiUrl, isMonitor]);

  if (!isMonitor) return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">ÁREA DE TRABALHO</span><h1>Bem-vindo.</h1><p>Utilize os módulos disponíveis para executar as suas responsabilidades.</p></div></div>
    <section className="welcome-banner"><div><span className="banner-label">ORGANIZAÇÃO ACTIVA</span><h2>{organizationName}</h2><p>As suas opções de registo dependem das responsabilidades que lhe foram formalmente atribuídas.</p></div><div className="banner-emblem">GJ</div></section>
  </div>;

  const t = data?.totals;
  const cards = [
    ["Actividades registadas", t?.activities ?? 0],
    ["Taxa de execução", `${Math.round(((t?.completed ?? 0) / Math.max(1, (t?.completed ?? 0) + (t?.planned ?? 0))) * 100)}%`],
    ["Actualizações atrasadas", t?.lateUpdates ?? 0],
    ["Realizadas", t?.completed ?? 0],
    ["Planeadas", t?.planned ?? 0],
    ["Aguardam aprovação", t?.submitted ?? 0],
    ["Aprovadas", t?.approved ?? 0],
    ["Devolvidas", t?.returned ?? 0],
    ["Adidas", t?.postponed ?? 0],
    ["Canceladas", t?.cancelled ?? 0]
  ];
  const maxMonthly = Math.max(1, ...(data?.monthly ?? []).flatMap(x => [x.planned, x.completed]));
  return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">PAINEL DE MONITORIZAÇÃO</span><h1>Visão geral da organização</h1><p>Indicadores consolidados para acompanhamento da actividade e do desempenho.</p></div><div className="today-chip">{new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" }).format(new Date())}</div></div>
    {loading && <div className="weekly-empty">A carregar indicadores...</div>}
    {error && <div className="error-message" role="alert">{error}</div>}
    {data && <>
      <section className="welcome-banner"><div><span className="banner-label">ORGANIZAÇÃO MONITORIZADA</span><h2>{organizationName}</h2><p>{t?.committees ?? 0} comissões · {t?.projects ?? 0} projectos · {t?.updates ?? 0} actualizações semanais</p></div><div className="banner-emblem">GJ</div></section>
      <div className="section-title"><div><h2>Indicadores principais</h2><p>Estado das actividades e do fluxo de prestação de contas.</p></div></div>
      <div className="module-grid">{cards.map(([label, value]) => <article className="module-card" key={String(label)}><div><h3>{label}</h3><p style={{ fontSize: "1.8rem", fontWeight: 700, marginTop: 8 }}>{value}</p></div></article>)}</div>
      <div className="section-title"><div><h2>Execução por comissão e projecto</h2><p>Comparação entre actividades planeadas e realizadas.</p></div></div>
      <section className="account-panel"><div className="account-details">{(data.bySource ?? []).length === 0 ? <p>Ainda não existem actividades registadas.</p> : data.bySource.map(item => <div key={item.sourceType + item.name} style={{ minWidth: 0 }}><small>{item.sourceType === "COMMITTEE" ? "COMISSÃO" : "PROJECTO"} · {item.name}</small><strong>{item.completed} realizadas / {item.planned} planeadas</strong><small>{item.activities} actividades · {item.updates} actualizações</small></div>)}</div></section>
      <div className="section-title"><div><h2>Evolução mensal</h2><p>Actividades planeadas e realizadas por mês.</p></div></div>
      <section className="account-panel">{data.monthly.length === 0 ? <p>Sem dados mensais para apresentar.</p> : <div style={{ display: "grid", gap: 18 }}>{data.monthly.map(item => <div key={item.month}><div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}><strong>{new Intl.DateTimeFormat("pt-PT", { month: "long", year: "numeric" }).format(new Date(item.month + "-01T00:00:00"))}</strong><small>{item.planned} planeadas · {item.completed} realizadas</small></div><div style={{ display: "grid", gap: 5 }}><div style={{ background: "#e8edf4", height: 9, borderRadius: 8, overflow: "hidden" }}><div style={{ width: `${item.planned / maxMonthly * 100}%`, height: "100%", background: "#8da6c7" }} /></div><div style={{ background: "#e8edf4", height: 9, borderRadius: 8, overflow: "hidden" }}><div style={{ width: `${item.completed / maxMonthly * 100}%`, height: "100%", background: "#39866b" }} /></div></div></div>)}</div>}<p style={{ marginTop: 18, color: "#667085", fontSize: 12 }}>Actualizado em {new Intl.DateTimeFormat("pt-PT", { dateStyle: "short", timeStyle: "short" }).format(new Date(data.generatedAt))}.</p></section>
    </>}
  </div>;
}
