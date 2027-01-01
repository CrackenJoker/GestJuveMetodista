import { FormEvent, useCallback, useEffect, useState } from "react";

type Entity = { id: string; name: string; committeeTypeCode?: string | null };
type CatalogActivity = { id: string; code: string; name: string; description: string | null; activityCategory: string; committeeTypeCode: string };
type DraftActivity = { catalogActivityId: string | null; activityTypeCode: string; activityTypeName: string; activityCategory: string; title: string; plannedDate: string; status: "PLANNED" | "COMPLETED"; actualDate: string; theme: string; speaker: string; presenters: string; statusReason: string };
type Update = { id: string; sourceType: "COMMITTEE" | "PROJECT"; sourceId: string; periodStart: string; periodEnd: string; activities: string; results: string; difficulties: string | null; nextSteps: string | null; status: string; reviewComment: string | null; isLate: boolean };
type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
type View = "create" | "history" | "review";

async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}

const labels: Record<string, string> = { DRAFT: "Rascunho", SUBMITTED: "Submetida", APPROVED: "Aprovada", RETURNED: "Devolvida" };
const dateLabel = (value: string) => new Intl.DateTimeFormat("pt-PT", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${value.slice(0, 10)}T00:00:00`));

export default function WeeklyUpdatesPage({ accessToken, apiUrl, roles }: Props) {
  const [items, setItems] = useState<Update[]>([]);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [catalog, setCatalog] = useState<CatalogActivity[]>([]);
  const [draftActivities, setDraftActivities] = useState<DraftActivity[]>([]);
  const [catalogId, setCatalogId] = useState("");
  const [activityTitle, setActivityTitle] = useState("");
  const [plannedDate, setPlannedDate] = useState("");
  const [actualDate, setActualDate] = useState("");
  const [activityStatus, setActivityStatus] = useState<"PLANNED" | "COMPLETED">("PLANNED");
  const [activityTheme, setActivityTheme] = useState("");
  const [activitySpeaker, setActivitySpeaker] = useState("");
  const [activityPresenters, setActivityPresenters] = useState("");
  const [activityReason, setActivityReason] = useState("");
  const [sourceType, setSourceType] = useState<"COMMITTEE" | "PROJECT">("COMMITTEE");
  const [sourceId, setSourceId] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [activities, setActivities] = useState("");
  const [results, setResults] = useState("");
  const [difficulties, setDifficulties] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  const [comments, setComments] = useState<Record<string, string>>({});
  const [queue, setQueue] = useState<Update[]>([]);
  const [view, setView] = useState<View>(roles.includes("DIRECTOR") ? "review" : "create");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const isDirector = roles.includes("DIRECTOR");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (isDirector) {
        setItems([]);
        setQueue(await api<Update[]>(`${apiUrl}/weekly-updates/review-queue`, accessToken));
      } else {
        setItems(await api<Update[]>(`${apiUrl}/weekly-updates`, accessToken));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falha ao carregar.");
    } finally {
      setLoading(false);
    }
  }, [apiUrl, accessToken, isDirector]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (isDirector) { setEntities([]); return; }
    const path = sourceType === "COMMITTEE" ? "committees" : "projects";
    void api<Entity[]>(`${apiUrl}/${path}?scope=weekly-update`, accessToken).then(setEntities).catch(() => setEntities([]));
    setSourceId("");
    setCatalog([]);
    setDraftActivities([]);
  }, [apiUrl, accessToken, sourceType, isDirector]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      if (draftActivities.length === 0 && activities.trim().length < 10) {
        throw new Error("Registe pelo menos uma actividade ou descreva o trabalho realizado.");
      }
      const legacyActivities = [activities.trim(), ...draftActivities.map(item => item.title)].filter(Boolean).join("\\n");
      const update = await api<Update>(`${apiUrl}/weekly-updates`, accessToken, { method: "POST", body: JSON.stringify({
        sourceType, sourceId, periodStart: start, periodEnd: end,
        activities: legacyActivities.length >= 10 ? legacyActivities : "Actividades detalhadas no registo estruturado.",
        results: results.trim() || "Resultados descritos nos registos individuais das actividades.",
        difficulties: difficulties || null, nextSteps: nextSteps || null
      }) });
      for (const item of draftActivities) {
        await api(`${apiUrl}/weekly-updates/${update.id}/activities`, accessToken, { method: "POST", body: JSON.stringify({
          catalogActivityId: item.catalogActivityId,
          activityTypeCode: item.activityTypeCode,
          activityTypeName: item.activityTypeName,
          activityCategory: item.activityCategory,
          title: item.title,
          plannedDate: item.plannedDate || null,
          actualDate: item.actualDate || null,
          status: item.status,
          theme: item.theme || null,
          speaker: item.speaker || null,
          presenters: item.presenters ? item.presenters.split(",").map(value => value.trim()).filter(Boolean) : null,
          statusReason: item.statusReason || null
        }) });
      }
      setNotice("Actualização e actividades guardadas como rascunho.");
      setActivities(""); setResults(""); setDifficulties(""); setNextSteps(""); setDraftActivities([]);
      setActivityTitle(""); setCatalogId(""); setPlannedDate(""); setActualDate("");
      await load(); setView("history");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível guardar.");
    } finally { setSaving(false); }
  }

  async function loadActivityCatalog(entityId: string) {
    if (sourceType !== "COMMITTEE" || !entityId) { setCatalog([]); return; }
    const entity = entities.find(item => item.id === entityId);
    if (!entity?.committeeTypeCode) { setCatalog([]); return; }
    try {
      setCatalog(await api<CatalogActivity[]>(`${apiUrl}/weekly-updates/catalog?committeeTypeCode=${encodeURIComponent(entity.committeeTypeCode)}`, accessToken));
    } catch { setCatalog([]); }
  }

  function addDraftActivity() {
    const selected = catalog.find(item => item.id === catalogId);
    const title = activityTitle.trim() || selected?.name || "";
    if (!title || title.length < 3) { setError("Seleccione uma actividade ou indique um título válido."); return; }
    if (activityStatus === "PLANNED" && !plannedDate) { setError("Indique a data prevista da actividade."); return; }
    if (activityStatus === "COMPLETED" && !actualDate) { setError("Indique a data de realização."); return; }
    if (!selected && !activityReason.trim()) { setError("Justifique a actividade extraordinária."); return; }
    setDraftActivities(current => [...current, {
      catalogActivityId: selected?.id ?? null,
      activityTypeCode: selected?.code ?? "OTHER",
      activityTypeName: selected?.name ?? "Actividade extraordinária",
      activityCategory: selected?.activityCategory ?? "OTHER",
      title, plannedDate, actualDate, status: activityStatus,
      theme: activityTheme, speaker: activitySpeaker, presenters: activityPresenters, statusReason: activityReason
    }]);
    setCatalogId(""); setActivityTitle(""); setPlannedDate(""); setActualDate("");
    setActivityTheme(""); setActivitySpeaker(""); setActivityPresenters(""); setActivityReason("");
    setError("");
  }

  async function submit(id: string) {
    try {
      await api(`${apiUrl}/weekly-updates/${id}/submit`, accessToken, { method: "POST" });
      setNotice("Actualização submetida ao Director.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha ao submeter."); }
  }

  async function review(id: string, decision: "APPROVED" | "RETURNED") {
    const comment = comments[id] ?? "";
    try {
      await api(`${apiUrl}/weekly-updates/${id}/review`, accessToken, { method: "POST", body: JSON.stringify({ decision, comment }) });
      setComments(current => ({ ...current, [id]: "" }));
      setNotice(decision === "APPROVED" ? "Actualização aprovada." : "Actualização devolvida.");
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : "Falha na revisão."); }
  }

  const tabs: { id: View; label: string; count?: number }[] = isDirector
    ? [{ id: "review", label: "Monitorização e aprovações", count: queue.length }]
    : [{ id: "create", label: "Nova actualização" }, { id: "history", label: "Meu histórico", count: items.length }];

  return <div className="page-content weekly-page">
    <div className="page-heading weekly-heading">
      <div><span className="eyebrow">ACOMPANHAMENTO DA ORGANIZAÇÃO</span><h1>Actualizações semanais</h1><p>Acompanhe o trabalho das comissões e dos projectos, semana após semana.</p></div>
      <div className="weekly-heading-mark"><span>GJ</span><small>GESTÃO DE ACTIVIDADES</small></div>
    </div>

    <div className="weekly-overview">
      <div className="weekly-overview-item"><span className="weekly-overview-icon">✎</span><div><small>As minhas actualizações</small><strong>{items.length}</strong></div></div>
      <div className="weekly-overview-item"><span className="weekly-overview-icon pending">◷</span><div><small>Em aprovação</small><strong>{items.filter(x => x.status === "SUBMITTED").length}</strong></div></div>
      <div className="weekly-overview-item"><span className="weekly-overview-icon approved">✓</span><div><small>Aprovadas</small><strong>{items.filter(x => x.status === "APPROVED").length}</strong></div></div>
      {isDirector && <div className="weekly-overview-item"><span className="weekly-overview-icon review">≡</span><div><small>Aguardam a Direcção</small><strong>{queue.length}</strong></div></div>}
    </div>

    {notice && <div className="success-message weekly-alert" role="status">{notice}</div>}
    {error && <div className="error-message weekly-alert" role="alert">{error}</div>}

    <nav className="weekly-tabs" aria-label="Secções das actualizações">
      {tabs.map(tab => <button key={tab.id} type="button" className={view === tab.id ? "active" : ""} onClick={() => { setView(tab.id); setError(""); setNotice(""); }}>
        {tab.label}{tab.count !== undefined && <span>{tab.count}</span>}
      </button>)}
    </nav>

    {view === "create" && <div className="weekly-create-layout">
      <section className="weekly-panel weekly-form-panel">
        <div className="weekly-panel-heading"><div><span className="eyebrow">NOVO REGISTO</span><h2>Registar actividade</h2><p>Preencha os dados da actividade desenvolvida durante o período.</p></div><span className="weekly-step">01 <i>/ 01</i></span></div>
        <form onSubmit={create} className="weekly-form">
          <div className="weekly-form-section"><h3>Identificação do registo</h3><p>Indique a equipa responsável e o período a reportar.</p>
            <div className="weekly-field-grid">
              <div className="weekly-field"><label htmlFor="weekly-source">Tipo de registo</label><select id="weekly-source" value={sourceType} onChange={e => setSourceType(e.target.value as "COMMITTEE" | "PROJECT")}><option value="COMMITTEE">Comissão</option><option value="PROJECT">Projecto</option></select></div>
              <div className="weekly-field"><label htmlFor="weekly-entity">{sourceType === "COMMITTEE" ? "Comissão responsável" : "Projecto"}</label><select id="weekly-entity" required value={sourceId} onChange={e => { setSourceId(e.target.value); void loadActivityCatalog(e.target.value); }}><option value="">Seleccione uma opção</option>{entities.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>
              <div className="weekly-field"><label htmlFor="weekly-start">Início do período</label><input id="weekly-start" type="date" required value={start} onChange={e => setStart(e.target.value)} /></div>
              <div className="weekly-field"><label htmlFor="weekly-end">Fim do período</label><input id="weekly-end" type="date" min={start || undefined} required value={end} onChange={e => setEnd(e.target.value)} /></div>
            </div>
          </div>
          <div className="weekly-form-section"><h3>Actividades individuais</h3><p>Adicione as actividades planeadas ou realizadas nesta semana. As sugestões dependem do tipo estatutário da comissão.</p>
            {sourceType === "COMMITTEE" && sourceId && !entities.find(item => item.id === sourceId)?.committeeTypeCode && <div className="weekly-review-note">Esta comissão ainda não tem classificação funcional. A Direcção deve classificá-la para apresentar sugestões adequadas.</div>}
            <div className="weekly-field-grid">
              <div className="weekly-field"><label htmlFor="activity-catalog">Actividade sugerida</label><select id="activity-catalog" value={catalogId} onChange={e => { setCatalogId(e.target.value); const item = catalog.find(value => value.id === e.target.value); if (item) setActivityTitle(item.name); }}><option value="">Actividade extraordinária / título livre</option>{catalog.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
              <div className="weekly-field"><label htmlFor="activity-title">Título da actividade</label><input id="activity-title" value={activityTitle} onChange={e => setActivityTitle(e.target.value)} placeholder="Ex.: Culto de oração" /></div>
              <div className="weekly-field"><label htmlFor="activity-status">Estado</label><select id="activity-status" value={activityStatus} onChange={e => setActivityStatus(e.target.value as "PLANNED" | "COMPLETED")}><option value="PLANNED">Planeada</option><option value="COMPLETED">Realizada</option></select></div>
              {activityStatus === "PLANNED" ? <div className="weekly-field"><label htmlFor="activity-planned">Data prevista</label><input id="activity-planned" type="date" value={plannedDate} onChange={e => setPlannedDate(e.target.value)} /></div> : <div className="weekly-field"><label htmlFor="activity-actual">Data de realização</label><input id="activity-actual" type="date" value={actualDate} onChange={e => setActualDate(e.target.value)} /></div>}
            </div>
            {(catalog.find(item => item.id === catalogId)?.activityCategory === "WORSHIP") && <div className="weekly-field-grid">
              <div className="weekly-field"><label htmlFor="activity-theme">Tema do culto</label><input id="activity-theme" value={activityTheme} onChange={e => setActivityTheme(e.target.value)} /></div>
              <div className="weekly-field"><label htmlFor="activity-speaker">Pregador / ensinador / palestrante (opcional)</label><input id="activity-speaker" value={activitySpeaker} onChange={e => setActivitySpeaker(e.target.value)} /></div>
              <div className="weekly-field"><label htmlFor="activity-presenters">Apresentadores (separados por vírgula)</label><input id="activity-presenters" value={activityPresenters} onChange={e => setActivityPresenters(e.target.value)} /></div>
            </div>}
            {!catalogId && <div className="weekly-field"><label htmlFor="activity-reason">Justificação da actividade extraordinária</label><textarea id="activity-reason" rows={2} value={activityReason} onChange={e => setActivityReason(e.target.value)} placeholder="Explique por que motivo esta actividade não consta do catálogo." /></div>}
            <button type="button" className="weekly-secondary-action" onClick={addDraftActivity}>＋ Adicionar actividade à lista</button>
            {draftActivities.length > 0 && <div className="weekly-record-list">{draftActivities.map((item, index) => <article className="weekly-record" key={index}><div className="weekly-record-symbol">▤</div><div className="weekly-record-main"><div className="weekly-record-top"><strong>{item.title}</strong><span className="weekly-status">{item.status === "PLANNED" ? "Planeada" : "Realizada"}</span></div><p>{item.status === "PLANNED" ? `Prevista para ${dateLabel(item.plannedDate)}` : `Realizada em ${dateLabel(item.actualDate)}`}</p></div><button type="button" className="weekly-return-button" onClick={() => setDraftActivities(current => current.filter((_, i) => i !== index))}>Remover</button></article>)}</div>}
          </div>
          <div className="weekly-form-section"><h3>Relatório de actividades</h3><p>Descreva o trabalho realizado e os resultados obtidos.</p>
            <div className="weekly-field"><label htmlFor="weekly-activities">Actividades realizadas <em>Obrigatório</em></label><textarea id="weekly-activities" required minLength={10} rows={5} value={activities} onChange={e => setActivities(e.target.value)} placeholder="Descreva as principais actividades desenvolvidas nesta semana..." /></div>
            <div className="weekly-field"><label htmlFor="weekly-results">Resultados alcançados <em>Obrigatório</em></label><textarea id="weekly-results" required rows={4} value={results} onChange={e => setResults(e.target.value)} placeholder="Que resultados concretos foram alcançados?" /></div>
          </div>
          <div className="weekly-form-section"><h3>Continuidade do trabalho</h3><p>Registe os obstáculos e o que deverá acontecer a seguir.</p>
            <div className="weekly-field"><label htmlFor="weekly-difficulties">Dificuldades encontradas <span>Opcional</span></label><textarea id="weekly-difficulties" rows={3} value={difficulties} onChange={e => setDifficulties(e.target.value)} placeholder="Houve algum constrangimento? (opcional)" /></div>
            <div className="weekly-field"><label htmlFor="weekly-next">Próximas acções <span>Opcional</span></label><textarea id="weekly-next" rows={3} value={nextSteps} onChange={e => setNextSteps(e.target.value)} placeholder="Quais são os próximos passos planeados?" /></div>
          </div>
          <div className="weekly-form-actions"><span>O registo será guardado como rascunho.</span><button className="primary-button" type="submit" disabled={saving || !sourceId}>{saving ? "A guardar..." : "Guardar rascunho"}</button></div>
        </form>
      </section>
      <aside className="weekly-side-panel">
        <div className="weekly-guide-card"><span className="weekly-guide-icon">✦</span><span className="eyebrow">ORIENTAÇÃO</span><h3>Como preencher?</h3><p>Um bom relatório ajuda a Direcção a compreender o progresso e as necessidades de cada equipa.</p><ul><li><strong>Seja claro:</strong> descreva o que foi efectivamente realizado.</li><li><strong>Apresente resultados:</strong> indique os efeitos ou entregáveis alcançados.</li><li><strong>Identifique obstáculos:</strong> registe dificuldades que precisam de atenção.</li><li><strong>Planeie:</strong> indique as acções previstas para o próximo período.</li></ul></div>
        <div className="weekly-process-card"><span className="eyebrow">FLUXO DE APROVAÇÃO</span><div className="weekly-process-step"><b>1</b><div><strong>Rascunho</strong><small>Prepare e guarde o relatório.</small></div></div><div className="weekly-process-line" /><div className="weekly-process-step"><b>2</b><div><strong>Submissão</strong><small>Envie para apreciação do Director.</small></div></div><div className="weekly-process-line" /><div className="weekly-process-step"><b>3</b><div><strong>Revisão</strong><small>O Director aprova ou devolve.</small></div></div></div>
      </aside>
    </div>}

    {view === "history" && <section className="weekly-panel weekly-list-panel">
      <div className="weekly-panel-heading"><div><span className="eyebrow">REGISTOS</span><h2>Meu histórico</h2><p>Consulte o estado das actualizações que criou.</p></div><button type="button" className="weekly-secondary-action" onClick={() => setView("create")}>＋ Nova actualização</button></div>
      {loading ? <div className="weekly-empty">A carregar actualizações...</div> : items.length === 0 ? <div className="weekly-empty"><span>▤</span><strong>Ainda não existem registos</strong><p>Quando criar uma actualização, ela aparecerá aqui.</p><button type="button" className="primary-button" onClick={() => setView("create")}>Criar primeira actualização</button></div> : <div className="weekly-record-list">{items.map(x => <article key={x.id} className="weekly-record">
        <div className="weekly-record-symbol">{x.sourceType === "COMMITTEE" ? "▤" : "◇"}</div><div className="weekly-record-main"><div className="weekly-record-top"><strong>{x.sourceType === "COMMITTEE" ? "Comissão" : "Projecto"}</strong><span className={`weekly-status ${x.status.toLowerCase()}`}>{labels[x.status] ?? x.status}</span></div><h3>{dateLabel(x.periodStart)} – {dateLabel(x.periodEnd)}</h3><p>{x.activities.slice(0, 190)}{x.activities.length > 190 ? "…" : ""}</p>{x.reviewComment && <div className="weekly-review-note"><strong>Observação do Director:</strong> {x.reviewComment}</div>}</div>
        {["DRAFT", "RETURNED"].includes(x.status) && <button type="button" className="weekly-submit-button" onClick={() => void submit(x.id)}>Submeter <span>→</span></button>}
      </article>)}</div>}
    </section>}

    {view === "review" && isDirector && <section className="weekly-panel weekly-list-panel">
      <div className="weekly-panel-heading"><div><span className="eyebrow">DIRECÇÃO</span><h2>Fila de aprovação</h2><p>Analise os relatórios submetidos pelas comissões e projectos.</p></div><span className="weekly-queue-count">{queue.length} pendente{queue.length === 1 ? "" : "s"}</span></div>
      {loading ? <div className="weekly-empty">A carregar fila...</div> : queue.length === 0 ? <div className="weekly-empty"><span>✓</span><strong>Não existem relatórios pendentes</strong><p>As novas submissões aparecerão nesta área.</p></div> : <div className="weekly-review-list">{queue.map(x => <article key={x.id} className="weekly-review-card">
        <div className="weekly-review-card-head"><div><span className="eyebrow">{x.sourceType === "COMMITTEE" ? "COMISSÃO" : "PROJECTO"}</span><h3>Período de {dateLabel(x.periodStart)} a {dateLabel(x.periodEnd)}</h3></div><span className="weekly-status submitted">A aguardar revisão</span></div>
        <div className="weekly-review-content"><div><small>ACTIVIDADES REALIZADAS</small><p>{x.activities}</p></div><div><small>RESULTADOS ALCANÇADOS</small><p>{x.results}</p></div>{x.difficulties && <div><small>DIFICULDADES</small><p>{x.difficulties}</p></div>}{x.nextSteps && <div><small>PRÓXIMAS ACÇÕES</small><p>{x.nextSteps}</p></div>}</div>
        <div className="weekly-review-actions"><input aria-label="Comentário da revisão" placeholder="Comentário (obrigatório para devolver)" value={comments[x.id] ?? ""} onChange={e => setComments(current => ({ ...current, [x.id]: e.target.value }))} /><button type="button" className="weekly-return-button" onClick={() => void review(x.id, "RETURNED")}>Devolver</button><button type="button" className="weekly-approve-button" onClick={() => void review(x.id, "APPROVED")}>✓ Aprovar</button></div>
      </article>)}</div>}
    </section>}
  </div>;
}
