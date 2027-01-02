import { isYouthAgeEligible } from "./shared/youth-age";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Committee = { id: string; name: string; description: string | null; committeeTypeCode: string | null; status: "ACTIVE" | "INACTIVE"; activeMemberCount?: number };
const committeeTypes = [
  ["EVANGELISM", "Evangelização"], ["COMMUNICATION_INFORMATION", "Comunicação e Informação"],
  ["FRATERNITY_ECUMENISM", "Fraternidade e Ecumenismo"], ["CULTURE", "Cultura"],
  ["SOCIAL_COMMUNITY", "Assuntos Sociais e Comunitários"], ["RECREATION_SPORTS", "Recreio e Desporto"],
  ["ADOLESCENTS", "Coordenação dos Adolescentes"], ["OTHER", "Outra comissão"]
] as const;
type Participant = { id: string; fullName: string; email: string | null; status: string; birthDate: string | null };
type Assignment = { id: string; functionTitle: string | null; isLeader: boolean; status: string; joinedAt: string; participant: Participant };
type CommitteeDetail = Committee & { members: Assignment[] };
type CommitteeDashboard = { totalUpdates: number; approvedUpdates: number; pendingUpdates: number; returnedUpdates: number; lateUpdates: number; totalActivities: number; completedActivities: number; plannedActivities: number; lastApprovedPeriod: string | null; executionRate: number };
type OperationalRecord = { id: string; committeeId?: string; committeeName?: string; recordType: "ACTIVITY" | "METRIC" | "PUBLICATION" | "TASK" | "PARTNER"; title: string; description: string | null; eventDate: string | null; location: string | null; status: string; metricKey: string | null; metricValue: number | null; channel: string | null; externalUrl: string | null; createdAt: string };
type OperationalData = { records: OperationalRecord[]; summary: { activities?: number; completed?: number; planned?: number; publications?: number; openTasks?: number }; metrics: { metricKey: string; value: number }[]; organizationAgenda: boolean };
type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };
type CommitteeProfile = { focus: string; purpose: string; priorities: string[]; routine: string[]; evidence: string[]; indicators: string[] };
const committeeProfiles: Record<string, CommitteeProfile> = {
 EVANGELISM:{focus:"Missão e crescimento espiritual",purpose:"Planear acções de evangelização, discipulado e integração de novos jovens.",priorities:["Plano de evangelização e calendário de saídas","Acompanhamento de visitantes e novos convertidos","Parcerias com igrejas e grupos locais"],routine:["Preparar objectivo, público-alvo e equipa","Registar contactos e encaminhamentos com confidencialidade","Acompanhar resultados e próximos passos"],evidence:["Plano e roteiro da actividade","Participação e alcance em dados agregados","Relato de acompanhamento autorizado"],indicators:["Acções realizadas face às planeadas","Participantes alcançados","Acompanhamentos efectuados"]},
 COMMUNICATION_INFORMATION:{focus:"Comunicação, informação e imagem",purpose:"Garantir comunicação institucional coerente, atempada e visualmente consistente.",priorities:["Calendário editorial e cobertura de actividades","Gestão dos canais e comunicados oficiais","Arquivo de artes e publicações autorizadas"],routine:["Validar conteúdo, responsável e data","Produzir e rever materiais antes da divulgação","Arquivar ligações e métricas de alcance"],evidence:["Calendário editorial","Artes e comunicados aprovados","Links de publicações e relatório de alcance"],indicators:["Publicações previstas e realizadas","Tempo de divulgação dos eventos","Alcance e interacção dos canais"]},
 FRATERNITY_ECUMENISM:{focus:"Fraternidade e relações ecuménicas",purpose:"Promover comunhão, cooperação e relacionamento com outras comunidades.",priorities:["Agenda de encontros e visitas","Articulação com igrejas e organizações parceiras","Acolhimento e integração"],routine:["Mapear parceiros e objectivos","Preparar delegação, protocolo e logística","Registar compromissos e seguimentos"],evidence:["Agenda e actas dos encontros","Lista institucional de parceiros","Compromissos acordados"],indicators:["Encontros e visitas realizados","Parcerias activas","Compromissos concluídos"]},
 CULTURE:{focus:"Cultura, expressão e identidade",purpose:"Valorizar talentos, expressão artística e identidade cultural da juventude.",priorities:["Agenda cultural e ensaios","Programas artísticos e participação em eventos","Preservação do património e identidade"],routine:["Planear repertório, elenco e recursos","Organizar ensaios e validar condições técnicas","Avaliar participação e apresentações"],evidence:["Programa e repertório","Escalas e presenças","Registo de apresentações autorizadas"],indicators:["Ensaios realizados","Apresentações e participantes","Actividades culturais concretizadas"]},
 SOCIAL_COMMUNITY:{focus:"Acção social e serviço comunitário",purpose:"Identificar necessidades comunitárias e organizar respostas solidárias responsáveis.",priorities:["Levantamento agregado de necessidades","Campanhas de solidariedade e voluntariado","Articulação com instituições parceiras"],routine:["Definir critérios transparentes de apoio","Planear recursos, voluntários e distribuição","Registar resultados de forma agregada e confidencial"],evidence:["Plano de intervenção","Registo agregado de bens e apoios","Relatório de impacto sem exposição de beneficiários"],indicators:["Acções sociais realizadas","Beneficiários em dados agregados","Recursos mobilizados e entregues"]},
 RECREATION_SPORTS:{focus:"Recreação, desporto e bem-estar",purpose:"Organizar actividades recreativas e desportivas seguras, inclusivas e participativas.",priorities:["Calendário de torneios e actividades","Equipas, inscrições e regras","Segurança, inclusão e logística"],routine:["Definir modalidade, local, regras e responsáveis","Confirmar participantes e condições de segurança","Registar resultados e avaliação"],evidence:["Regulamento e calendário","Escalas e resultados","Relatório de participação e incidentes relevantes"],indicators:["Eventos realizados","Participação por actividade","Modalidades e equipas envolvidas"]},
 ADOLESCENTS:{focus:"Acompanhamento de adolescentes",purpose:"Promover integração, formação e acompanhamento adequado dos adolescentes, com protecção e supervisão.",priorities:["Programação formativa e recreativa por faixa etária","Envolvimento de encarregados e liderança pastoral quando aplicável","Ambiente seguro, inclusivo e adequado à idade"],routine:["Planear actividades com responsáveis identificados","Aplicar regras de protecção e autorizações necessárias","Acompanhar participação com acesso restrito aos dados individuais"],evidence:["Plano de actividades e conteúdos","Presenças com acesso restrito","Relatório agregado de participação"],indicators:["Actividades realizadas","Participação agregada","Sessões formativas concluídas"]},
 OTHER:{focus:"Plano funcional próprio",purpose:"Organizar as responsabilidades específicas definidas para esta comissão.",priorities:["Definir objectivos e resultados esperados","Distribuir responsabilidades e calendário","Acompanhar execução e comunicar resultados"],routine:["Planear actividades e responsáveis","Executar e registar resultados","Rever dificuldades e próximos passos"],evidence:["Plano de trabalho","Registos de execução","Relatório periódico"],indicators:["Actividades planeadas e realizadas","Participação","Resultados alcançados"]}
};
const committeeTypeLabels: Record<string, string> = {
  EVANGELISM: "Evangelização", COMMUNICATION_INFORMATION: "Comunicação e Informação",
  FRATERNITY_ECUMENISM: "Fraternidade e Ecumenismo", CULTURE: "Cultura",
  SOCIAL_COMMUNITY: "Acção Social e Comunitária", RECREATION_SPORTS: "Recreio e Desporto",
  ADOLESCENTS: "Coordenação dos Adolescentes", OTHER: "Outra comissão"
};
const committeeSymbols: Record<string, string> = {
  EVANGELISM: "✦", COMMUNICATION_INFORMATION: "◉", FRATERNITY_ECUMENISM: "∞",
  CULTURE: "✺", SOCIAL_COMMUNITY: "♡", RECREATION_SPORTS: "↗", ADOLESCENTS: "◇", OTHER: "✳"
};
const defaultCommitteeProfile = committeeProfiles.OTHER;
const operationalMetricLabels: Record<string, string> = {
  people_reached: "Pessoas alcançadas", new_converts: "Novas decisões de fé",
  revived_people: "Pessoas reavivadas", discipleship_followups: "Acompanhamentos / discipulados",
  worship_attendance: "Participação nos cultos", posts_published: "Publicações realizadas",
  announcements: "Comunicados divulgados", events_covered: "Actividades cobertas",
  reach: "Alcance das publicações", people_supported: "Pessoas apoiadas",
  families_supported: "Famílias apoiadas", volunteers: "Voluntários envolvidos",
  donations_delivered: "Doações entregues", adolescents_participating: "Adolescentes participantes",
  sessions_held: "Sessões realizadas", attendance: "Presenças registadas",
  rehearsals: "Ensaios realizados", presentations: "Apresentações realizadas",
  artists_participating: "Artistas participantes", training_sessions: "Treinos realizados",
  matches_played: "Jogos disputados", participants: "Participantes",
  partner_meetings: "Encontros com parceiros", visits: "Visitas realizadas",
  active_partnerships: "Parcerias activas"
};



async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}

export default function CommitteesPage({ accessToken, apiUrl, roles }: Props) {
  const [items, setItems] = useState<Committee[]>([]);
  const [selected, setSelected] = useState<CommitteeDetail | null>(null);
  const [dashboardStats, setDashboardStats] = useState<CommitteeDashboard | null>(null);
  const [operations, setOperations] = useState<OperationalData | null>(null);
  const [operationType, setOperationType] = useState<OperationalRecord["recordType"]>("ACTIVITY");
  const [operationTitle, setOperationTitle] = useState("");
  const [operationDescription, setOperationDescription] = useState("");
  const [operationDate, setOperationDate] = useState("");
  const [operationLocation, setOperationLocation] = useState("");
  const [operationStatus, setOperationStatus] = useState("PLANNED");
  const [operationMetricKey, setOperationMetricKey] = useState("");
  const [operationMetricValue, setOperationMetricValue] = useState("");
  const [operationChannel, setOperationChannel] = useState("");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"create" | "edit" | "assign" | "responsible" | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [committeeTypeCode, setCommitteeTypeCode] = useState("");
  const [participantId, setParticipantId] = useState("");
  const [functionTitle, setFunctionTitle] = useState("");
  const [isLeader, setIsLeader] = useState(false);
  const canCreateCommittee = roles.some(role => ["ADMIN", "DIRECTOR"].includes(role));
  const canChangeResponsible = roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role));
  const canManageStructure = canChangeResponsible;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ q: query, status });
      const result = await api<Committee[]>(`${apiUrl}/committees?${params}`, accessToken);
      setItems(result);
    } catch (err) { setError(err instanceof Error ? err.message : "Falha ao carregar comissões."); }
    finally { setLoading(false); }
  }, [apiUrl, accessToken, query, status]);

  const loadDetail = useCallback(async (id: string) => {
    setDashboardStats(null);
    setOperations(null);
    try {
      const detail = await api<CommitteeDetail>(`${apiUrl}/committees/${id}`, accessToken);
      setSelected(detail);
      const [dashboard, operational] = await Promise.allSettled([
        api<CommitteeDashboard>(`${apiUrl}/committees/${id}/dashboard`, accessToken),
        api<OperationalData>(`${apiUrl}/committees/${id}/operations`, accessToken)
      ]);
      setDashboardStats(dashboard.status === "fulfilled" ? dashboard.value : null);
      setOperations(operational.status === "fulfilled" ? operational.value : null);
      if (operational.status === "rejected") {
        setError(operational.reason instanceof Error ? operational.reason.message : "Falha ao carregar os registos operacionais.");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Falha ao carregar comissão."); }
  }, [apiUrl, accessToken]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (!canManageStructure && !selected && items.length === 1) void loadDetail(items[0].id);
  }, [items, selected, canManageStructure, loadDetail]);
  useEffect(() => {
    if (!canManageStructure) {
      setParticipants([]);
      return;
    }
    void api<{items: Participant[]}>(`${apiUrl}/members?status=ACTIVE&pageSize=100`, accessToken)
      .then(result => setParticipants(result.items)).catch(() => setParticipants([]));
  }, [apiUrl, accessToken, canManageStructure]);

  function openCreate() { setSelected(null); setName(""); setDescription(""); setCommitteeTypeCode("OTHER"); setError(""); setNotice(""); setModal("create"); }
  function openEdit() { if (!selected) return; setName(selected.name); setDescription(selected.description ?? ""); setCommitteeTypeCode(selected.committeeTypeCode ?? ""); setError(""); setModal("edit"); }
  function openAssign() { setParticipantId(""); setFunctionTitle(""); setIsLeader(false); setError(""); setModal("assign"); }
  function openResponsible() { setParticipantId(selected?.members.find(member => member.isLeader)?.participant.id ?? ""); setFunctionTitle("Responsável"); setError(""); setModal("responsible"); }

  const canOperate = roles.some(role => ["COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY"].includes(role));
  const metricSuggestions: Record<string, string[]> = {
    EVANGELISM: ["people_reached", "new_converts", "revived_people", "discipleship_followups", "worship_attendance"],
    COMMUNICATION_INFORMATION: ["posts_published", "announcements", "events_covered", "reach"],
    SOCIAL_COMMUNITY: ["people_supported", "families_supported", "volunteers", "donations_delivered"],
    ADOLESCENTS: ["adolescents_participating", "sessions_held", "attendance"],
    CULTURE: ["rehearsals", "presentations", "artists_participating"],
    RECREATION_SPORTS: ["training_sessions", "matches_played", "participants"],
    FRATERNITY_ECUMENISM: ["partner_meetings", "visits", "active_partnerships"]
  };
  async function saveOperationalRecord(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api<OperationalRecord>(`${apiUrl}/committees/${selected.id}/operations`, accessToken, {
        method: "POST",
        body: JSON.stringify({
          recordType: operationType, title: operationTitle, description: operationDescription || null,
          eventDate: operationDate || null, location: operationLocation || null, status: operationStatus,
          metricKey: operationType === "METRIC" ? operationMetricKey : null,
          metricValue: operationType === "METRIC" ? Number(operationMetricValue) : null,
          channel: operationType === "PUBLICATION" ? operationChannel || null : null
        })
      });
      setOperationTitle(""); setOperationDescription(""); setOperationDate(""); setOperationLocation("");
      setOperationMetricKey(""); setOperationMetricValue(""); setOperationChannel(""); setOperationStatus("PLANNED");
      setNotice("Registo operacional guardado.");
      await loadDetail(selected.id);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível guardar o registo."); }
    finally { setSaving(false); }
  }

  async function updateOperationalStatus(record: OperationalRecord, nextStatus: string) {
    if (!selected || record.committeeId !== selected.id) return;
    setError(""); setNotice("");
    try {
      await api(apiUrl + "/committees/" + selected.id + "/operations/" + record.id, accessToken, {
        method: "PATCH", body: JSON.stringify({ status: nextStatus })
      });
      setNotice("Estado do registo actualizado.");
      await loadDetail(selected.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível actualizar o estado.");
    }
  }
  async function saveCommittee(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      if (modal === "create") {
        await api<Committee>(`${apiUrl}/committees`, accessToken, { method: "POST", body: JSON.stringify({ name, description, committeeTypeCode: committeeTypeCode || "OTHER" }) });
        setNotice("Comissão criada com sucesso.");
      } else if (selected) {
        await api<Committee>(`${apiUrl}/committees/${selected.id}`, accessToken, { method: "PATCH", body: JSON.stringify({ name, description, committeeTypeCode: committeeTypeCode || "OTHER" }) });
        setNotice("Comissão actualizada.");
      }
      setModal(null); await load();
      if (selected && modal === "edit") await loadDetail(selected.id);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível guardar."); }
    finally { setSaving(false); }
  }

  async function assignMember(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api<unknown>(`${apiUrl}/committees/${selected.id}/members`, accessToken, {
        method: "POST", body: JSON.stringify({ participantId, functionTitle, isLeader })
      });
      setModal(null); setNotice("Membro associado à comissão."); await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível associar o membro."); }
    finally { setSaving(false); }
  }

  async function changeResponsible(event: FormEvent) {
    event.preventDefault(); if (!selected || !participantId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api<CommitteeDetail>(`${apiUrl}/committees/${selected.id}/responsible`, accessToken, { method: "PATCH", body: JSON.stringify({ participantId, functionTitle: functionTitle || "Responsável" }) });
      setModal(null); setNotice("Responsável da comissão alterado. O histórico foi preservado."); await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível alterar o responsável."); }
    finally { setSaving(false); }
  }

  async function toggleAssignment(assignment: Assignment) {
    if (!selected) return;
    setError(""); setNotice("");
    try {
      await api<Assignment>(`${apiUrl}/committees/${selected.id}/members/${assignment.id}`, accessToken, {
        method: "PATCH", body: JSON.stringify({ status: "INACTIVE" })
      });
      setNotice("Membro removido da comissão. O registo histórico foi preservado.");
      await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível actualizar a associação."); }
  }

  async function toggleCommittee() {
    if (!selected) return;
    const next = selected.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    if (!window.confirm(next === "INACTIVE" ? "Inactivar esta comissão?" : "Reactivar esta comissão?")) return;
    try {
      await api<Committee>(`${apiUrl}/committees/${selected.id}`, accessToken, { method: "PATCH", body: JSON.stringify({ status: next }) });
      setNotice(next === "INACTIVE" ? "Comissão inactivada." : "Comissão reactivada.");
      await load(); await loadDetail(selected.id);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível alterar o estado."); }
  }

  const assignedIds = new Set(selected?.members.map(member => member.participant.id) ?? []);
  const availableParticipants = participants.filter(person => !assignedIds.has(person.id) && isYouthAgeEligible(person.birthDate));
  const activeCommitteeCount = items.filter(item => item.status === "ACTIVE").length;
  const committeeMemberTotal = items.reduce((total, item) => total + (item.activeMemberCount ?? 0), 0);

  return (
    <div className="page-content committees-page">
      <div className="page-heading">
        <div><span className="eyebrow">ESTRUTURA ORGANIZACIONAL</span><h1>Comissões</h1><p>Organize as comissões, os seus responsáveis e os respectivos membros.</p></div>
        {canCreateCommittee && <button className="primary-button committees-add" type="button" onClick={openCreate}>+ Nova comissão</button>}
      </div>
      <section className="committee-overview-banner" aria-label="Resumo das comissões">
        <div className="committee-overview-copy">
          <span>JIMU · ORGANIZAÇÃO E SERVIÇO</span>
          <h2>Uma juventude. Muitas formas de servir.</h2>
          <p>Acompanhe equipas, responsabilidades e resultados num só espaço.</p>
        </div>
        <div className="committee-overview-metrics">
          <div><strong>{activeCommitteeCount}</strong><span>Comissões activas</span></div>
          <div><strong>{committeeMemberTotal}</strong><span>Vínculos activos</span></div>
          <div><strong>{committeeTypes.length}</strong><span>Perfis funcionais</span></div>
        </div>
        <div className="committee-overview-orbit" aria-hidden="true"><i/><i/><i/></div>
      </section>
      {notice && <div className="success-message" role="status">{notice}</div>}
      {error && !modal && <div className="error-message" role="alert">{error}</div>}
      <div className="committee-filters">
        <input aria-label="Pesquisar comissões" placeholder="Pesquisar comissão..." value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Estado da comissão" value={status} onChange={e => setStatus(e.target.value)}><option value="ALL">Todos os estados</option><option value="ACTIVE">Activas</option><option value="INACTIVE">Inactivas</option></select>
      </div>
      {loading ? <div className="committee-empty">A carregar comissões...</div> :
        items.length === 0 ? <div className="committee-empty"><strong>Nenhuma comissão registada</strong><p>Comece por criar a primeira comissão da organização.</p>{canCreateCommittee && <button className="primary-button committees-add" onClick={openCreate}>Criar comissão</button>}</div> :
        <div className="committee-grid">{items.map(item => <button type="button" className={`committee-card ${selected?.id === item.id ? "selected" : ""}`} key={item.id} onClick={() => { setError(""); setNotice(""); void loadDetail(item.id); }}>
          <div className="committee-card-top"><span className="committee-symbol">{committeeSymbols[item.committeeTypeCode ?? "OTHER"] ?? "✳"}</span><span className={`member-status ${item.status.toLowerCase()}`}>{item.status === "ACTIVE" ? "Activa" : "Inactiva"}</span></div>
          <span className="committee-card-type">{committeeTypeLabels[item.committeeTypeCode ?? "OTHER"] ?? "Outra comissão"}</span><h2>{item.name}</h2><p>{item.description || "Sem descrição."}</p><div className="committee-card-bottom"><span>{item.activeMemberCount ?? 0} membros activos</span><span>Ver detalhes →</span></div>
        </button>)}</div>
      }
      {selected && <section className="committee-detail">
        <div className="committee-detail-heading"><div><span className="eyebrow">DETALHES DA COMISSÃO</span><h2>{selected.name}</h2><p>{selected.description || "Sem descrição."}</p></div><div className="committee-detail-actions">{canManageStructure && <><button type="button" onClick={openEdit}>Editar</button><button type="button" onClick={() => void toggleCommittee()}>{selected.status === "ACTIVE" ? "Inactivar" : "Reactivar"}</button><button className="primary-button" type="button" onClick={openAssign} disabled={selected.status !== "ACTIVE"}>+ Associar membro</button></>}{canChangeResponsible && <button type="button" onClick={openResponsible}>Alterar responsável</button>}</div></div>

        <section className="committee-dashboard-kpis" aria-label="Indicadores da comissão">
          <article><span>Actualizações aprovadas</span><strong>{dashboardStats?.approvedUpdates ?? 0}</strong><small>{dashboardStats?.pendingUpdates ?? 0} pendentes de aprovação</small></article>
          <article><span>Actividades realizadas</span><strong>{dashboardStats?.completedActivities ?? 0}</strong><small>{dashboardStats?.plannedActivities ?? 0} planeadas nos relatórios aprovados</small></article>
          <article><span>Taxa de execução</span><strong>{dashboardStats?.executionRate ?? 0}%</strong><div className="committee-execution-track"><i style={{ width: `${dashboardStats?.executionRate ?? 0}%` }} /></div></article>
          <article><span>Registos em atraso</span><strong>{dashboardStats?.lateUpdates ?? 0}</strong><small>{dashboardStats?.returnedUpdates ?? 0} devolvidos para correcção</small></article>
        </section>
        <section className="dashboard-panel committee-mission-panel">
          {(() => {
            const profile = committeeProfiles[selected.committeeTypeCode ?? ""] ?? defaultCommitteeProfile;
            return <>
              <div className="dashboard-panel-heading"><div><span className="eyebrow">MÓDULO OPERACIONAL ESPECIALIZADO</span><h3>{profile.focus}</h3><p>{profile.purpose}</p></div><span className="dashboard-chart-tag">{selected.committeeTypeCode ? "Perfil funcional" : "Perfil geral · classificação pendente"}</span></div>
              <div className="dashboard-chart-grid">
                <div><h4>Prioridades da comissão</h4><ul>{profile.priorities.map(item => <li key={item}>{item}</li>)}</ul></div>
                <div><h4>Ciclo de trabalho</h4><ol>{profile.routine.map(item => <li key={item}>{item}</li>)}</ol></div>
                <div><h4>Registos e evidências</h4><ul>{profile.evidence.map(item => <li key={item}>{item}</li>)}</ul></div>
                <div><h4>Indicadores de desempenho</h4><ul>{profile.indicators.map(item => <li key={item}>{item}</li>)}</ul></div>
              </div>
              <p className="dashboard-empty">Este perfil orienta o trabalho da comissão. As actividades e resultados oficiais continuam a ser registados nas actualizações semanais, evitando duplicação de informação.</p>
            </>;
          })()}
        </section>
        <section className="committee-operations-panel">
          <div className="committee-operations-heading"><div><span className="eyebrow">ERP DA COMISSÃO</span><h3>{selected.committeeTypeCode === "COMMUNICATION_INFORMATION" ? "Agenda institucional e comunicação" : "Gestão operacional"}</h3><p>{selected.committeeTypeCode === "COMMUNICATION_INFORMATION" ? "Actividades comunicadas pelas comissões, publicações e cobertura institucional." : "Registe actividades, tarefas e indicadores da missão desta comissão."}</p></div><span className="dashboard-chart-tag">{operations?.organizationAgenda ? "Agenda de todas as comissões" : "Dados desta comissão"}</span></div>
          <div className="committee-operations-kpis">
            <article><span>Actividades registadas</span><strong>{operations?.summary.activities ?? 0}</strong></article>
            <article><span>Concluídas</span><strong>{operations?.summary.completed ?? 0}</strong></article>
            <article><span>Por realizar</span><strong>{operations?.summary.planned ?? 0}</strong></article>
            <article><span>{selected.committeeTypeCode === "COMMUNICATION_INFORMATION" ? "Publicações feitas" : "Tarefas em aberto"}</span><strong>{selected.committeeTypeCode === "COMMUNICATION_INFORMATION" ? operations?.summary.publications ?? 0 : operations?.summary.openTasks ?? 0}</strong></article>
          </div>
          {operations?.metrics && operations.metrics.length > 0 && <div className="committee-metric-list"><h4>Indicadores específicos acumulados</h4>{operations.metrics.map(metric => <div key={metric.metricKey}><span>{(operationalMetricLabels[metric.metricKey] ?? metric.metricKey.replaceAll("_", " "))}</span><strong>{metric.value}</strong></div>)}</div>}
          {canOperate && <form className="committee-operation-form" onSubmit={saveOperationalRecord}>
            <h4>Novo registo operacional</h4>
            <div className="committee-operation-fields">
              <label>Tipo de registo<select value={operationType} onChange={e => setOperationType(e.target.value as OperationalRecord["recordType"])}><option value="ACTIVITY">Actividade / evento</option><option value="TASK">Tarefa</option><option value="METRIC">Indicador / resultado</option>{selected.committeeTypeCode === "COMMUNICATION_INFORMATION" && <option value="PUBLICATION">Publicação</option>}{selected.committeeTypeCode === "FRATERNITY_ECUMENISM" && <option value="PARTNER">Parceiro institucional</option>}</select></label>
              <label>Título / designação<input required minLength={3} maxLength={180} value={operationTitle} onChange={e => setOperationTitle(e.target.value)} placeholder={operationType === "PUBLICATION" ? "Ex.: Publicação do calendário mensal" : "Descreva o registo"} /></label>
              {operationType !== "METRIC" && <><label>Data<input type="date" value={operationDate} onChange={e => setOperationDate(e.target.value)} /></label><label>Local<input maxLength={180} value={operationLocation} onChange={e => setOperationLocation(e.target.value)} placeholder="Local da actividade" /></label></>}
              {operationType === "METRIC" && <><label>Indicador<select required value={operationMetricKey} onChange={e => setOperationMetricKey(e.target.value)}><option value="">Seleccione o indicador</option>{(metricSuggestions[selected.committeeTypeCode ?? ""] ?? ["resultados", "participantes"]).map(key => <option key={key} value={key}>{key.replaceAll("_", " ")}</option>)}</select></label><label>Valor registado<input required type="number" min="0" step="1" value={operationMetricValue} onChange={e => setOperationMetricValue(e.target.value)} /></label></>}
              {operationType === "PUBLICATION" && <label>Canal<select value={operationChannel} onChange={e => setOperationChannel(e.target.value)}><option value="">Seleccione</option><option>Facebook</option><option>Instagram</option><option>WhatsApp</option><option>Website</option><option>Outro</option></select></label>}
              <label>Estado<select value={operationStatus} onChange={e => setOperationStatus(e.target.value)}><option value="PLANNED">Planeado</option><option value="IN_PROGRESS">Em curso</option><option value="COMPLETED">Concluído</option><option value="POSTPONED">Adiado</option><option value="CANCELLED">Cancelado</option>{operationType === "PUBLICATION" && <option value="PUBLISHED">Publicado</option>}</select></label>
            </div>
            <label>Descrição / observações<textarea rows={2} maxLength={4000} value={operationDescription} onChange={e => setOperationDescription(e.target.value)} placeholder="Objectivo, resultado, notas ou referência..." /></label>
            {error && <div className="error-message">{error}</div>}
            <button className="primary-button" type="submit" disabled={saving}>{saving ? "A guardar..." : "Guardar registo"}</button>
          </form>}
          <div className="committee-operations-heading list"><div><h4>{operations?.organizationAgenda ? "Agenda das comissões" : "Registos recentes"}</h4><p>{operations?.organizationAgenda ? "Eventos planeados e realizados pelas comissões da organização." : "Histórico operacional desta comissão."}</p></div></div>
          {!operations || operations.records.length === 0 ? <div className="committee-empty-small">Ainda não existem registos operacionais. Os novos registos aparecerão aqui.</div> : <div className="committee-operation-list">{operations.records.map(record => <article key={record.id}><div className="committee-operation-date">{record.eventDate ? new Date(record.eventDate + "T12:00:00").toLocaleDateString("pt-PT") : "Sem data"}</div><div className="committee-operation-main"><strong>{record.title}</strong><small>{record.committeeName && record.committeeName !== selected.name ? record.committeeName + " · " : ""}{record.location || record.channel || record.recordType}</small>{record.description && <p>{record.description}</p>}</div>{canOperate && record.committeeId === selected.id ? <select className="committee-operation-status-select" aria-label={"Estado de " + record.title} value={record.status} onChange={e => void updateOperationalStatus(record, e.target.value)}><option value="PLANNED">Planeada</option><option value="IN_PROGRESS">Em curso</option><option value="COMPLETED">Concluída</option><option value="POSTPONED">Adiada</option><option value="CANCELLED">Cancelada</option><option value="PUBLISHED">Publicada</option><option value="PENDING">Pendente</option></select> : <span className={`committee-operation-status ${record.status.toLowerCase()}`}>{record.status === "COMPLETED" ? "Concluída" : record.status === "PUBLISHED" ? "Publicada" : record.status === "IN_PROGRESS" ? "Em curso" : record.status === "CANCELLED" ? "Cancelada" : record.status === "POSTPONED" ? "Adiada" : "Planeada"}</span>}</article>)}</div>}
        </section>
        <div className="committee-members-heading"><h3>Composição</h3><span>{selected.members.length} membros activos</span></div>
        {selected.members.length === 0 ? <div className="committee-empty-small">Ainda não existem membros associados a esta comissão.</div> :
          <div className="committee-member-list">{selected.members.map(assignment => <div className="committee-member-row" key={assignment.id}>
            <span className="member-avatar">{assignment.participant.fullName.slice(0,1).toUpperCase()}</span><div className="committee-person"><strong>{assignment.participant.fullName}</strong><small>{assignment.participant.email ?? "Sem email"}</small></div>
            <span className="committee-function">{assignment.isLeader ? "Responsável" : assignment.functionTitle || "Membro"}</span>{canManageStructure && <button type="button" onClick={() => void toggleAssignment(assignment)}>Remover</button>}
          </div>)}</div>
        }
      </section>}
      {modal && <div className="modal-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setModal(null); }}>
        <section className="member-modal" role="dialog" aria-modal="true">
          <div className="modal-heading"><div><span className="eyebrow">GESTÃO DE COMISSÕES</span><h2>{modal === "responsible" ? "Alterar responsável" : modal === "assign" ? "Associar membro" : modal === "edit" ? "Editar comissão" : "Nova comissão"}</h2></div><button type="button" className="modal-close" onClick={() => setModal(null)}>×</button></div>
          {modal === "responsible" ? <form onSubmit={changeResponsible}><label htmlFor="committee-new-responsible">Novo responsável *</label><select id="committee-new-responsible" required value={participantId} onChange={e => setParticipantId(e.target.value)}><option value="">Seleccione um membro</option>{participants.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select><p className="modal-description">A pessoa escolhida passa a ser responsável. O responsável anterior deixa a função, mas o seu registo histórico é mantido.</p>{error && <div className="error-message">{error}</div>}<div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !participantId}>{saving ? "A guardar..." : "Confirmar alteração"}</button></div></form> : modal === "assign" ? <form onSubmit={assignMember}>
            <label htmlFor="committee-person">Membro *</label><select id="committee-person" required value={participantId} onChange={e => setParticipantId(e.target.value)}><option value="">Seleccione um membro</option>{availableParticipants.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select>
            <label htmlFor="committee-function">Função na comissão</label><input id="committee-function" maxLength={100} value={functionTitle} onChange={e => setFunctionTitle(e.target.value)} placeholder="Ex.: Secretário, Tesoureiro..." />
            <label className="committee-check"><input type="checkbox" checked={isLeader} onChange={e => setIsLeader(e.target.checked)} /> Definir como responsável da comissão</label>
            {availableParticipants.length === 0 && <p className="modal-description">Não existem membros disponíveis. Registe primeiro participantes no módulo Membros.</p>}
            {error && <div className="error-message">{error}</div>}
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !participantId}>{saving ? "A guardar..." : "Associar membro"}</button></div>
          </form> : <form onSubmit={saveCommittee}>
            <label htmlFor="committee-name">Nome da comissão *</label><input id="committee-name" autoFocus minLength={3} maxLength={140} required value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Comissão de Evangelização" />
            <label htmlFor="committee-type">Classificação funcional</label><select id="committee-type" value={committeeTypeCode} onChange={e => setCommitteeTypeCode(e.target.value)}>{committeeTypes.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select><small>Esta classificação determina as sugestões de actividades apresentadas nas actualizações semanais.</small>
            <label htmlFor="committee-description">Descrição</label><textarea id="committee-description" maxLength={2000} rows={4} value={description} onChange={e => setDescription(e.target.value)} placeholder="Objectivos e responsabilidades da comissão..." />
            {error && <div className="error-message">{error}</div>}
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "A guardar..." : "Guardar comissão"}</button></div>
          </form>}
        </section>
      </div>}
    </div>
  );
}
