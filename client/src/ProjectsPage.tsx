import { isYouthAgeEligible } from "./shared/youth-age";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Participant = { id: string; fullName: string; email: string | null; status: string; membershipId?: string | null; birthDate: string | null };
type ProjectMember = { id: string; assignmentRole: "COORDINATOR" | "COLLABORATOR"; status: string; participant: Participant };
type Project = {
  id: string; name: string; description: string | null; objectives: string | null;
  status: "PLANNED" | "ACTIVE" | "PAUSED" | "COMPLETED" | "CANCELLED";
  startDate: string | null; endDate: string | null; members: ProjectMember[];
};
type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}
const statusLabels: Record<Project["status"], string> = {
  PLANNED: "Planeado", ACTIVE: "Em execução", PAUSED: "Pausado", COMPLETED: "Concluído", CANCELLED: "Cancelado"
};
const dateLabel = (value: string | null) => value ? new Intl.DateTimeFormat("pt-PT").format(new Date(value + "T00:00:00")) : "Não definida";

export default function ProjectsPage({ accessToken, apiUrl, roles }: Props) {
  const [items, setItems] = useState<Project[]>([]);
  const [selected, setSelected] = useState<Project | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modal, setModal] = useState<"create" | "edit" | "assign" | "coordinator" | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState("");
  const [coordinatorId, setCoordinatorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<Project["status"]>("PLANNED");
  const [participantId, setParticipantId] = useState("");

  const isDirector = roles.includes("DIRECTOR");
  const canCreate = isDirector || roles.includes("VICE_DIRECTOR");
  const canManageAll = isDirector || roles.includes("VICE_DIRECTOR");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const params = new URLSearchParams({ q: query, status: filter });
      setItems(await api<Project[]>(`${apiUrl}/projects?${params}`, accessToken));
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível carregar os projectos."); }
    finally { setLoading(false); }
  }, [apiUrl, accessToken, query, filter]);

  const loadDetail = useCallback(async (id: string) => {
    try { setSelected(await api<Project>(`${apiUrl}/projects/${id}`, accessToken)); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível consultar o projecto."); }
  }, [apiUrl, accessToken]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void api<{ items: Participant[] }>(`${apiUrl}/members?status=ACTIVE&page=1&pageSize=100`, accessToken)
      .then(result => setParticipants(result.items)).catch(() => setParticipants([]));
  }, [apiUrl, accessToken]);

  function openCreate() {
    setName(""); setDescription(""); setObjectives(""); setCoordinatorId(""); setStartDate(""); setEndDate("");
    setError(""); setNotice(""); setModal("create");
  }
  function openEdit() {
    if (!selected) return;
    setName(selected.name); setDescription(selected.description ?? ""); setObjectives(selected.objectives ?? "");
    setStartDate(selected.startDate ?? ""); setEndDate(selected.endDate ?? ""); setStatus(selected.status);
    setError(""); setModal("edit");
  }
  function openAssign() { setParticipantId(""); setError(""); setModal("assign"); }
  function openCoordinator() { setParticipantId(selectedCoordinator?.participant.id ?? ""); setError(""); setModal("coordinator"); }

  async function saveProject(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      if (modal === "create") {
        await api<Project>(`${apiUrl}/projects`, accessToken, { method: "POST", body: JSON.stringify({
          name, description: description || null, objectives: objectives || null,
          coordinatorParticipantId: coordinatorId, startDate: startDate || null, endDate: endDate || null
        }) });
        setNotice("Projecto criado e coordenador associado.");
      } else if (selected) {
        await api<Project>(`${apiUrl}/projects/${selected.id}`, accessToken, { method: "PATCH", body: JSON.stringify({
          name, description: description || null, objectives: objectives || null, status,
          startDate: startDate || null, endDate: endDate || null
        }) });
        setNotice("Projecto actualizado.");
      }
      const id = selected?.id;
      setModal(null); await load();
      if (id && modal === "edit") await loadDetail(id);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível guardar o projecto."); }
    finally { setSaving(false); }
  }

  async function assignMember(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api<ProjectMember>(`${apiUrl}/projects/${selected.id}/members`, accessToken, {
        method: "POST", body: JSON.stringify({ participantId })
      });
      setModal(null); setNotice("Colaborador associado ao projecto."); await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível associar o colaborador."); }
    finally { setSaving(false); }
  }

  async function changeCoordinator(event: FormEvent) {
    event.preventDefault(); if (!selected || !participantId) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await api<Project>(`${apiUrl}/projects/${selected.id}/coordinator`, accessToken, { method: "PATCH", body: JSON.stringify({ participantId }) });
      setModal(null); setNotice("Coordenador do projecto alterado. O histórico foi preservado."); await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível alterar o coordenador."); }
    finally { setSaving(false); }
  }

  async function removeMember(member: ProjectMember) {
    if (!selected || member.assignmentRole !== "COLLABORATOR") return;
    if (!window.confirm(`Remover ${member.participant.fullName} deste projecto?`)) return;
    try {
      await api<{ id: string }>(`${apiUrl}/projects/${selected.id}/members/${member.id}/remove`, accessToken, { method: "POST" });
      setNotice("Colaborador removido. O histórico foi preservado."); await loadDetail(selected.id); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível remover o colaborador."); }
  }

  const assignedIds = new Set(selected?.members.map(member => member.participant.id) ?? []);
  const eligibleParticipants = participants.filter(person => isYouthAgeEligible(person.birthDate));
  const available = eligibleParticipants.filter(person => !assignedIds.has(person.id));
  const selectedCoordinator = selected?.members.find(member => member.assignmentRole === "COORDINATOR");

  return <div className="page-content projects-page">
    <div className="page-heading"><div><span className="eyebrow">PLANEAMENTO E EXECUÇÃO</span><h1>Projectos</h1><p>Organize iniciativas, atribua coordenadores e acompanhe as equipas.</p></div>{canCreate && <button className="primary-button projects-add" type="button" onClick={openCreate}>+ Novo projecto</button>}</div>
    {notice && <div className="success-message" role="status">{notice}</div>}
    {error && !modal && <div className="error-message" role="alert">{error}</div>}
    <div className="project-filters"><input aria-label="Pesquisar projectos" placeholder="Pesquisar projecto..." value={query} onChange={e => setQuery(e.target.value)} /><select aria-label="Filtrar estado" value={filter} onChange={e => setFilter(e.target.value)}><option value="ALL">Todos os estados</option>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>
    {loading ? <div className="committee-empty">A carregar projectos...</div> : items.length === 0 ? <div className="committee-empty"><strong>Nenhum projecto encontrado</strong><p>{canCreate ? "Crie o primeiro projecto da organização." : "Ainda não tem projectos associados."}</p>{canCreate && <button className="primary-button projects-add" onClick={openCreate}>Criar projecto</button>}</div> :
      <div className="project-grid">{items.map(item => {
        const coordinator = item.members.find(member => member.assignmentRole === "COORDINATOR");
        return <button type="button" key={item.id} className={`project-card ${selected?.id === item.id ? "selected" : ""}`} onClick={() => { setError(""); setNotice(""); void loadDetail(item.id); }}>
          <div className="project-card-top"><span className="project-symbol">◇</span><span className={`project-status ${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span></div>
          <h2>{item.name}</h2><p>{item.description || "Sem descrição."}</p>
          <div className="project-card-meta"><span>Coordenação</span><strong>{coordinator?.participant.fullName ?? "Por atribuir"}</strong></div>
          <div className="project-card-bottom"><span>{item.members.length} {item.members.length === 1 ? "participante" : "participantes"}</span><span>Ver detalhes →</span></div>
        </button>;
      })}</div>
    }
    {selected && <section className="project-detail">
      <div className="project-detail-heading"><div><span className="eyebrow">DETALHES DO PROJECTO</span><h2>{selected.name}</h2><p>{selected.description || "Sem descrição."}</p></div><div className="project-detail-actions">{(canManageAll || roles.includes("PROJECT_COORDINATOR")) && <><button type="button" onClick={openEdit}>Editar</button>{canManageAll && <button type="button" onClick={openCoordinator}>Alterar coordenador</button>}<button className="primary-button" type="button" onClick={openAssign}>+ Adicionar colaborador</button></>}</div></div>
      <div className="project-info-grid"><div><small>Estado</small><strong>{statusLabels[selected.status]}</strong></div><div><small>Início</small><strong>{dateLabel(selected.startDate)}</strong></div><div><small>Fim previsto</small><strong>{dateLabel(selected.endDate)}</strong></div><div><small>Coordenador</small><strong>{selectedCoordinator?.participant.fullName ?? "—"}</strong></div></div>
      {selected.objectives && <div className="project-objectives"><span className="eyebrow">OBJECTIVOS</span><p>{selected.objectives}</p></div>}
      <div className="committee-members-heading"><h3>Equipa do projecto</h3><span>{selected.members.length} participantes</span></div>
      <div className="committee-member-list">{selected.members.map(member => <div className="committee-member-row" key={member.id}><span className="member-avatar">{member.participant.fullName.slice(0,1).toUpperCase()}</span><div className="committee-person"><strong>{member.participant.fullName}</strong><small>{member.participant.email ?? "Sem email"}</small></div><span className="committee-function">{member.assignmentRole === "COORDINATOR" ? "Coordenador" : "Colaborador"}</span>{member.assignmentRole === "COLLABORATOR" && (canManageAll || roles.includes("PROJECT_COORDINATOR")) && <button type="button" onClick={() => void removeMember(member)}>Remover</button>}</div>)}</div>
    </section>}
    {modal && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModal(null); }}><section className="member-modal" role="dialog" aria-modal="true">
      <div className="modal-heading"><div><span className="eyebrow">GESTÃO DE PROJECTOS</span><h2>{modal === "create" ? "Novo projecto" : modal === "edit" ? "Editar projecto" : modal === "coordinator" ? "Alterar coordenador" : "Adicionar colaborador"}</h2></div><button type="button" className="modal-close" onClick={() => setModal(null)}>×</button></div>
      {modal === "coordinator" ? <form onSubmit={changeCoordinator}><label htmlFor="project-new-coordinator">Novo coordenador *</label><select id="project-new-coordinator" required value={participantId} onChange={e => setParticipantId(e.target.value)}><option value="">Seleccione um membro</option>{eligibleParticipants.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select><p className="modal-description">O coordenador anterior ficará no histórico do projecto. A equipa e as actividades já registadas serão mantidas.</p>{error && <div className="error-message">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !participantId}>{saving ? "A guardar..." : "Confirmar alteração"}</button></div></form> : modal === "assign" ? <form onSubmit={assignMember}><label htmlFor="project-person">Membro *</label><select id="project-person" required value={participantId} onChange={e => setParticipantId(e.target.value)}><option value="">Seleccione um membro</option>{available.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select>{available.length === 0 && <p className="modal-description">Não há participantes disponíveis para associar.</p>}{error && <div className="error-message">{error}</div>}<div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !participantId}>{saving ? "A guardar..." : "Adicionar colaborador"}</button></div></form> :
        <form onSubmit={saveProject}>
          <label htmlFor="project-name">Nome do projecto *</label><input id="project-name" required minLength={3} maxLength={160} value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Campanha de Evangelização" />
          <label htmlFor="project-description">Descrição</label><textarea id="project-description" rows={3} maxLength={4000} value={description} onChange={e => setDescription(e.target.value)} placeholder="Descrição geral do projecto..." />
          <label htmlFor="project-objectives">Objectivos</label><textarea id="project-objectives" rows={3} maxLength={4000} value={objectives} onChange={e => setObjectives(e.target.value)} placeholder="O que se pretende alcançar?" />
          {modal === "create" && <><label htmlFor="project-coordinator">Coordenador *</label><select id="project-coordinator" required value={coordinatorId} onChange={e => setCoordinatorId(e.target.value)}><option value="">Seleccione um coordenador</option>{eligibleParticipants.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select></>}
          {modal === "edit" && <><label htmlFor="project-status">Estado</label><select id="project-status" value={status} onChange={e => setStatus(e.target.value as Project["status"])}>{Object.entries(statusLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></>}
          <div className="project-date-fields"><div><label htmlFor="project-start">Data de início</label><input id="project-start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} /></div><div><label htmlFor="project-end">Data prevista de fim</label><input id="project-end" type="date" min={startDate || undefined} value={endDate} onChange={e => setEndDate(e.target.value)} /></div></div>
          {error && <div className="error-message">{error}</div>}
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || (modal === "create" && !coordinatorId)}>{saving ? "A guardar..." : "Guardar projecto"}</button></div>
        </form>}
    </section></div>}
  </div>;
}
