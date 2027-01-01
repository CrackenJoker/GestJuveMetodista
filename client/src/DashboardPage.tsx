import { useEffect, useMemo, useState } from "react";

type Props = { accessToken: string; apiUrl: string; organizationName: string; roles: string[] };
type Data = {
  totals: { committees: number; projects: number; updates: number; submitted: number; approved: number; returned: number; drafts: number; activities: number; planned: number; completed: number; postponed: number; cancelled: number; participated: number; lateUpdates: number };
  bySource: { sourceType: string; name: string; updates: number; activities: number; completed: number; planned: number }[];
  monthly: { month: string; planned: number; completed: number }[];
  generatedAt: string;
};
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
const number = (value: number) => new Intl.NumberFormat("pt-PT").format(value);
const monthName = (month: string) => new Intl.DateTimeFormat("pt-PT", { month: "short", year: "2-digit" }).format(new Date(month + "-01T12:00:00"));

function MonthlyChart({ rows }: { rows: Data["monthly"] }) {
  if (!rows.length) return <div className="dashboard-empty">Ainda não existem actividades com datas para construir a evolução mensal.</div>;
  const max = Math.max(1, ...rows.flatMap(row => [row.planned, row.completed]));
  const width = 680, height = 238, left = 34, right = 12, top = 15, bottom = 42;
  const plotHeight = height - top - bottom, plotWidth = width - left - right;
  const group = plotWidth / rows.length, barWidth = Math.min(19, group * .27);
  const ticks = [0, .25, .5, .75, 1];
  return <div className="dashboard-chart-scroll"><svg className="dashboard-monthly-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Gráfico mensal de actividades planeadas e realizadas">
    {ticks.map(tick => { const y = top + plotHeight * (1 - tick); return <g key={tick}><line x1={left} x2={width-right} y1={y} y2={y} stroke="#e8edf4" strokeDasharray="3 5"/><text x={left-9} y={y+4} textAnchor="end" fill="#8190a4" fontSize="10">{Math.round(max*tick)}</text></g>; })}
    {rows.map((row,index) => { const center=left+group*(index+.5); const hp=row.planned/max*plotHeight, hc=row.completed/max*plotHeight; return <g key={row.month}><rect x={center-barWidth-2} y={top+plotHeight-hp} width={barWidth} height={hp} rx="4" fill="#9db8dc"/><rect x={center+2} y={top+plotHeight-hc} width={barWidth} height={hc} rx="4" fill="#1474df"/><text x={center} y={height-15} textAnchor="middle" fill="#718096" fontSize="10">{monthName(row.month)}</text></g>; })}
  </svg></div>;
}

function SourceChart({ rows }: { rows: Data["bySource"] }) {
  const ordered = rows.slice().sort((a,b) => b.activities-a.activities).slice(0,7);
  const max = Math.max(1,...ordered.map(row=>row.activities));
  if (!ordered.length) return <div className="dashboard-empty">Ainda não existem registos por comissão ou projecto.</div>;
  return <div className="dashboard-source-list">{ordered.map(row => <div className="dashboard-source-row" key={row.sourceType+row.name}>
    <div className="dashboard-source-label"><strong title={row.name}>{row.name}</strong><span>{row.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"} · {number(row.activities)} actividade(s)</span></div>
    <div className="dashboard-source-track"><span style={{width:`${row.activities/max*100}%`}} /></div>
    <div className="dashboard-source-result"><strong>{number(row.completed)}</strong><small>realizadas</small></div>
  </div>)}</div>;
}

export default function DashboardPage({ accessToken, apiUrl, organizationName, roles }: Props) {
  const [data,setData]=useState<Data|null>(null);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const isMonitor=roles.some(role=>["ADMIN","DIRECTOR","VICE_DIRECTOR"].includes(role));
  useEffect(()=>{
    if(!isMonitor){setLoading(false);return;}
    let active=true;
    fetch(`${apiUrl}/weekly-updates/dashboard`,{headers:{Authorization:`Bearer ${accessToken}`}})
      .then(async response=>{const body=await response.json() as Envelope<Data>;if(!response.ok||!body.success||!body.data)throw new Error(body.error?.message??"Não foi possível carregar o painel.");return body.data;})
      .then(value=>{if(active)setData(value);})
      .catch(reason=>{if(active)setError(reason instanceof Error?reason.message:"Falha ao carregar os indicadores.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[accessToken,apiUrl,isMonitor]);
  const executionRate=useMemo(()=>{if(!data)return 0;const denominator=data.totals.completed+data.totals.planned+data.totals.postponed+data.totals.cancelled;return denominator?Math.round(data.totals.completed/denominator*100):0;},[data]);
  if(!isMonitor)return <div className="page-content"><div className="page-heading"><div><span className="eyebrow">ÁREA DE TRABALHO</span><h1>Bem-vindo.</h1><p>Utilize os módulos disponíveis para executar as suas responsabilidades.</p></div></div><section className="welcome-banner"><div><span className="banner-label">ORGANIZAÇÃO ACTIVA</span><h2>{organizationName}</h2><p>As suas opções de registo dependem das responsabilidades que lhe foram formalmente atribuídas.</p></div><div className="banner-emblem">GJ</div></section></div>;
  const t=data?.totals;
  const cards=[{label:"Actividades registadas",value:t?.activities??0,detail:"Todos os estados",tone:"blue"},{label:"Taxa de execução",value:`${executionRate}%`,detail:"Realizadas ÷ estados contabilizáveis",tone:"green"},{label:"Actualizações submetidas",value:t?.submitted??0,detail:"Aguardam apreciação",tone:"amber"},{label:"Actualizações atrasadas",value:t?.lateUpdates??0,detail:"Sinalizadas no registo",tone:"red"}];
  return <div className="page-content dashboard-page">
    <div className="page-heading dashboard-heading"><div><span className="eyebrow">PAINEL DE MONITORIZAÇÃO</span><h1>Visão geral</h1><p>Indicadores da actividade, execução e prestação de contas da organização.</p></div><div className="dashboard-date"><span>DATA DE CONSULTA</span><strong>{new Intl.DateTimeFormat("pt-PT",{dateStyle:"long"}).format(new Date())}</strong></div></div>
    {loading&&<div className="dashboard-loading">A carregar indicadores da organização…</div>}
    {error&&<div className="error-message" role="alert">{error}<button type="button" className="dashboard-retry" onClick={()=>{setError("");setLoading(true);fetch(`${apiUrl}/weekly-updates/dashboard`,{headers:{Authorization:`Bearer ${accessToken}`}}).then(async r=>{const b=await r.json() as Envelope<Data>;if(!r.ok||!b.success||!b.data)throw new Error(b.error?.message??"Falha ao actualizar.");setData(b.data);}).catch(e=>setError(e instanceof Error?e.message:"Falha ao actualizar.")).finally(()=>setLoading(false));}}>Tentar novamente</button></div>}
    {data&&<>
      <section className="dashboard-org-banner"><div><span>ORGANIZAÇÃO MONITORIZADA</span><h2>{organizationName}</h2><p>{number(t!.committees)} comissões <i/> {number(t!.projects)} projectos <i/> {number(t!.updates)} actualizações semanais</p></div><div className="dashboard-org-mark">GJ</div></section>
      <section className="dashboard-kpis" aria-label="Indicadores principais">{cards.map(card=><article className={`dashboard-kpi ${card.tone}`} key={card.label}><div className="dashboard-kpi-top"><span>{card.label}</span><i/></div><strong>{typeof card.value==="number"?number(card.value):card.value}</strong><small>{card.detail}</small></article>)}</section>
      <section className="dashboard-section-head"><div><h2>Actividade e execução</h2><p>Os gráficos reflectem exclusivamente os registos devolvidos pelo sistema.</p></div></section>
      <div className="dashboard-chart-grid">
        <section className="dashboard-panel dashboard-monthly-panel"><div className="dashboard-panel-heading"><div><h3>Evolução mensal</h3><p>Comparação de actividades planeadas e realizadas.</p></div><span className="dashboard-chart-tag">Por mês</span></div><div className="dashboard-legend"><span><i className="planned"/>Planeadas</span><span><i className="completed"/>Realizadas</span></div><MonthlyChart rows={data.monthly}/></section>
        <section className="dashboard-panel"><div className="dashboard-panel-heading"><div><h3>Actividade por equipa</h3><p>Até sete comissões ou projectos com maior volume de registos.</p></div></div><SourceChart rows={data.bySource}/></section>
      </div>
      <section className="dashboard-panel dashboard-status-panel"><div className="dashboard-panel-heading"><div><h3>Estado das actividades</h3><p>Distribuição dos estados registados, sem estimativas.</p></div></div><div className="dashboard-status-grid">
        {[["Realizadas",t!.completed,"completed"],["Planeadas",t!.planned,"planned"],["Participações",t!.participated,"participated"],["Adiada(s)",t!.postponed,"postponed"],["Canceladas",t!.cancelled,"cancelled"]].map(([label,value,tone])=><div className="dashboard-status-item" key={String(label)}><span className={String(tone)}/><div><strong>{number(Number(value))}</strong><small>{label}</small></div></div>)}
      </div></section>
      <section className="dashboard-panel dashboard-workflow-panel"><div className="dashboard-panel-heading"><div><h3>Prestação de contas</h3><p>Estado das actualizações semanais submetidas pelas equipas.</p></div></div><div className="dashboard-workflow-grid">
        {[["Rascunhos",t!.drafts,"draft"],["Em aprovação",t!.submitted,"submitted"],["Aprovadas",t!.approved,"approved"],["Devolvidas",t!.returned,"returned"]].map(([label,value,tone])=><div className="dashboard-workflow-item" key={String(label)}><span className={String(tone)}/><strong>{number(Number(value))}</strong><small>{label}</small></div>)}
      </div></section>
      <p className="dashboard-updated">Dados actualizados em {new Intl.DateTimeFormat("pt-PT",{dateStyle:"short",timeStyle:"short"}).format(new Date(data.generatedAt))}. A contagem inclui os registos de todos os estados.</p>
    </>}
  </div>;
}
