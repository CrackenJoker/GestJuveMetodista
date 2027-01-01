import { FormEvent, useCallback, useEffect, useState } from "react";

type Entity = { id: string; name: string };
type Update = { id: string; sourceType: "COMMITTEE" | "PROJECT"; sourceId: string; periodStart: string; periodEnd: string; activities: string; results: string; difficulties: string | null; nextSteps: string | null; status: string; reviewComment: string | null; isLate: boolean };
type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}
const labels: Record<string,string> = { DRAFT:"Rascunho", SUBMITTED:"Submetida", APPROVED:"Aprovada", RETURNED:"Devolvida" };
export default function WeeklyUpdatesPage({ accessToken, apiUrl, roles }: Props) {
  const [items,setItems]=useState<Update[]>([]); const [entities,setEntities]=useState<Entity[]>([]);
  const [sourceType,setSourceType]=useState<"COMMITTEE"|"PROJECT">("COMMITTEE"); const [sourceId,setSourceId]=useState("");
  const [start,setStart]=useState(""); const [end,setEnd]=useState(""); const [activities,setActivities]=useState(""); const [results,setResults]=useState("");
  const [difficulties,setDifficulties]=useState(""); const [nextSteps,setNextSteps]=useState(""); const [comment,setComment]=useState("");
  const [queue,setQueue]=useState<Update[]>([]); const [loading,setLoading]=useState(true); const [saving,setSaving]=useState(false); const [error,setError]=useState(""); const [notice,setNotice]=useState("");
  const isDirector=roles.includes("DIRECTOR");
  const load=useCallback(async()=>{setLoading(true);setError("");try{setItems(await api<Update[]>(`${apiUrl}/weekly-updates`,accessToken));if(isDirector)setQueue(await api<Update[]>(`${apiUrl}/weekly-updates/review-queue`,accessToken));}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar.");}finally{setLoading(false);}},[apiUrl,accessToken,isDirector]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{const path=sourceType==="COMMITTEE"?"committees":"projects";void api<Entity[]>(`${apiUrl}/${path}`,accessToken).then(setEntities).catch(()=>setEntities([]));setSourceId("");},[apiUrl,accessToken,sourceType]);
  async function create(e:FormEvent){e.preventDefault();setSaving(true);setError("");setNotice("");try{await api(`${apiUrl}/weekly-updates`,accessToken,{method:"POST",body:JSON.stringify({sourceType,sourceId,periodStart:start,periodEnd:end,activities,results,difficulties:difficulties||null,nextSteps:nextSteps||null})});setNotice("Actualização criada como rascunho.");setActivities("");setResults("");setDifficulties("");setNextSteps("");await load();}catch(e){setError(e instanceof Error?e.message:"Não foi possível guardar.");}finally{setSaving(false);}}
  async function submit(id:string){try{await api(`${apiUrl}/weekly-updates/${id}/submit`,accessToken,{method:"POST"});setNotice("Actualização submetida ao Director.");await load();}catch(e){setError(e instanceof Error?e.message:"Falha ao submeter.");}}
  async function review(id:string,decision:"APPROVED"|"RETURNED"){try{await api(`${apiUrl}/weekly-updates/${id}/review`,accessToken,{method:"POST",body:JSON.stringify({decision,comment})});setComment("");setNotice(decision==="APPROVED"?"Actualização aprovada.":"Actualização devolvida.");await load();}catch(e){setError(e instanceof Error?e.message:"Falha na revisão.");}}
  return <div className="page-content">
    <div className="page-heading"><div><span className="eyebrow">ACOMPANHAMENTO</span><h1>Actualizações semanais</h1><p>Registe actividades, resultados e próximos passos para cada comissão ou projecto.</p></div></div>
    {notice&&<div className="success-message" role="status">{notice}</div>}{error&&<div className="error-message" role="alert">{error}</div>}
    <section className="account-panel"><div><span className="eyebrow">NOVO REGISTO</span><h2>Criar actualização</h2></div><form onSubmit={create} className="weekly-form">
      <label>Origem</label><select value={sourceType} onChange={e=>setSourceType(e.target.value as "COMMITTEE"|"PROJECT")}><option value="COMMITTEE">Comissão</option><option value="PROJECT">Projecto</option></select>
      <label>{sourceType==="COMMITTEE"?"Comissão":"Projecto"}</label><select required value={sourceId} onChange={e=>setSourceId(e.target.value)}><option value="">Seleccione...</option>{entities.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
      <div className="project-date-fields"><div><label>Início do período</label><input type="date" required value={start} onChange={e=>setStart(e.target.value)}/></div><div><label>Fim do período</label><input type="date" min={start||undefined} required value={end} onChange={e=>setEnd(e.target.value)}/></div></div>
      <label>Actividades realizadas</label><textarea required minLength={10} rows={4} value={activities} onChange={e=>setActivities(e.target.value)} placeholder="Descreva as actividades realizadas..."/>
      <label>Resultados alcançados</label><textarea required rows={3} value={results} onChange={e=>setResults(e.target.value)} placeholder="Quais foram os resultados?"/>
      <label>Dificuldades encontradas</label><textarea rows={2} value={difficulties} onChange={e=>setDifficulties(e.target.value)} />
      <label>Próximas acções</label><textarea rows={2} value={nextSteps} onChange={e=>setNextSteps(e.target.value)} />
      <button className="primary-button" disabled={saving||!sourceId}>{saving?"A guardar...":"Guardar rascunho"}</button>
    </form></section>
    <section className="account-panel"><div><span className="eyebrow">HISTÓRICO</span><h2>As minhas actualizações</h2></div>{loading?<p>A carregar...</p>:items.length===0?<p>Ainda não existem actualizações.</p>:items.map(x=><article key={x.id} className="module-card"><div><h3>{x.sourceType==="COMMITTEE"?"Comissão":"Projecto"} · {x.periodStart} — {x.periodEnd}</h3><p>{x.activities.slice(0,180)}</p><span className="module-status available">{labels[x.status]??x.status}</span>{x.reviewComment&&<p>Observação do Director: {x.reviewComment}</p>}</div>{["DRAFT","RETURNED"].includes(x.status)&&<button type="button" onClick={()=>void submit(x.id)}>Submeter</button>}</article>)}</section>
    {isDirector&&<section className="account-panel"><div><span className="eyebrow">DIRECÇÃO</span><h2>Fila de aprovação ({queue.length})</h2></div>{queue.map(x=><article className="module-card" key={x.id}><div><h3>{x.sourceType} · {x.periodStart} — {x.periodEnd}</h3><p>{x.activities}</p><p><strong>Resultados:</strong> {x.results}</p></div><div><input aria-label="Comentário da revisão" placeholder="Comentário (obrigatório para devolver)" value={comment} onChange={e=>setComment(e.target.value)}/><button type="button" onClick={()=>void review(x.id,"APPROVED")}>Aprovar</button><button type="button" onClick={()=>void review(x.id,"RETURNED")}>Devolver</button></div></article>)}</section>}
  </div>;
}
