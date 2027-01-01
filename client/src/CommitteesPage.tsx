import { FormEvent, useCallback, useEffect, useState } from "react";

type Committee = { id: string; name: string; description: string | null; committeeTypeCode: string | null; status: "ACTIVE" | "INACTIVE"; activeMemberCount?: number };
const committeeTypes = [
  ["EVANGELISM", "Evangelização"], ["COMMUNICATION_INFORMATION", "Comunicação e Informação"],
  ["FRATERNITY_ECUMENISM", "Fraternidade e Ecumenismo"], ["CULTURE", "Cultura"],
  ["SOCIAL_COMMUNITY", "Assuntos Sociais e Comunitários"], ["RECREATION_SPORTS", "Recreio e Desporto"],
  ["STUDIES_PROJECTS", "Estudos e Projectos"], ["ADOLESCENTS", "Coordenação dos Adolescentes"], ["OTHER", "Outra comissão"]
] as const;
type Participant = { id: string; fullName: string; email: string | null; status: string };
type Assignment = { id: string; functionTitle: string | null; isLeader: boolean; status: string; joinedAt: string; participant: Participant };
type CommitteeDetail = Committee & { members: Assignment[] };
type Props = { accessToken: string; apiUrl: string; roles: string[] };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}

export default function CommitteesPage({ accessToken, apiUrl, roles }: Props) {
  const [items, setItems] = useState<Committee[]>([]);
  const [selected, setSelected] = useState<CommitteeDetail | null>(null);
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
  const canChangeResponsible = roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role));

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
    try { setSelected(await api<CommitteeDetail>(`${apiUrl}/committees/${id}`, accessToken)); }
    catch (err) { setError(err instanceof Error ? err.message : "Falha ao carregar comissão."); }
  }, [apiUrl, accessToken]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void api<{items: Participant[]}>(`${apiUrl}/members?status=ACTIVE&pageSize=100`, accessToken)
      .then(result => setParticipants(result.items)).catch(() => setParticipants([]));
  }, [apiUrl, accessToken]);

  function openCreate() { setSelected(null); setName(""); setDescription(""); setCommitteeTypeCode(""); setError(""); setNotice(""); setModal("create"); }
  function openEdit() { if (!selected) return; setName(selected.name); setDescription(selected.description ?? ""); setCommitteeTypeCode(selected.committeeTypeCode ?? ""); setError(""); setModal("edit"); }
  function openAssign() { setParticipantId(""); setFunctionTitle(""); setIsLeader(false); setError(""); setModal("assign"); }
  function openResponsible() { setParticipantId(selected?.members.find(member => member.isLeader)?.participant.id ?? ""); setFunctionTitle("Responsável"); setError(""); setModal("responsible"); }

  async function saveCommittee(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      if (modal === "create") {
        await api<Committee>(`${apiUrl}/committees`, accessToken, { method: "POST", body: JSON.stringify({ name, description, committeeTypeCode: committeeTypeCode || null }) });
        setNotice("Comissão criada com sucesso.");
      } else if (selected) {
        await api<Committee>(`${apiUrl}/committees/${selected.id}`, accessToken, { method: "PATCH", body: JSON.stringify({ name, description, committeeTypeCode: committeeTypeCode || null }) });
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
  const availableParticipants = participants.filter(person => !assignedIds.has(person.id));

  return (
    <div className="page-content committees-page">
      <div className="page-heading">
        <div><span className="eyebrow">ESTRUTURA ORGANIZACIONAL</span><h1>Comissões</h1><p>Organize as comissões, os seus responsáveis e os respectivos membros.</p></div>
        <button className="primary-button committees-add" type="button" onClick={openCreate}>+ Nova comissão</button>
      </div>
      {notice && <div className="success-message" role="status">{notice}</div>}
      {error && !modal && <div className="error-message" role="alert">{error}</div>}
      <div className="committee-filters">
        <input aria-label="Pesquisar comissões" placeholder="Pesquisar comissão..." value={query} onChange={e => setQuery(e.target.value)} />
        <select aria-label="Estado da comissão" value={status} onChange={e => setStatus(e.target.value)}><option value="ALL">Todos os estados</option><option value="ACTIVE">Activas</option><option value="INACTIVE">Inactivas</option></select>
      </div>
      {loading ? <div className="committee-empty">A carregar comissões...</div> :
        items.length === 0 ? <div className="committee-empty"><strong>Nenhuma comissão registada</strong><p>Comece por criar a primeira comissão da organização.</p><button className="primary-button committees-add" onClick={openCreate}>Criar comissão</button></div> :
        <div className="committee-grid">{items.map(item => <button type="button" className={`committee-card ${selected?.id === item.id ? "selected" : ""}`} key={item.id} onClick={() => { setError(""); setNotice(""); void loadDetail(item.id); }}>
          <div className="committee-card-top"><span className="committee-symbol">▤</span><span className={`member-status ${item.status.toLowerCase()}`}>{item.status === "ACTIVE" ? "Activa" : "Inactiva"}</span></div>
          <h2>{item.name}</h2><p>{item.description || "Sem descrição."}</p><div className="committee-card-bottom"><span>{item.activeMemberCount ?? 0} membros activos</span><span>Ver detalhes →</span></div>
        </button>)}</div>
      }
      {selected && <section className="committee-detail">
        <div className="committee-detail-heading"><div><span className="eyebrow">DETALHES DA COMISSÃO</span><h2>{selected.name}</h2><p>{selected.description || "Sem descrição."}</p></div><div className="committee-detail-actions"><button type="button" onClick={openEdit}>Editar</button>{canChangeResponsible && <button type="button" onClick={openResponsible}>Alterar responsável</button>}<button type="button" onClick={() => void toggleCommittee()}>{selected.status === "ACTIVE" ? "Inactivar" : "Reactivar"}</button><button className="primary-button" type="button" onClick={openAssign} disabled={selected.status !== "ACTIVE"}>+ Associar membro</button></div></div>
        <div className="committee-members-heading"><h3>Composição</h3><span>{selected.members.length} membros activos</span></div>
        {selected.members.length === 0 ? <div className="committee-empty-small">Ainda não existem membros associados a esta comissão.</div> :
          <div className="committee-member-list">{selected.members.map(assignment => <div className="committee-member-row" key={assignment.id}>
            <span className="member-avatar">{assignment.participant.fullName.slice(0,1).toUpperCase()}</span><div className="committee-person"><strong>{assignment.participant.fullName}</strong><small>{assignment.participant.email ?? "Sem email"}</small></div>
            <span className="committee-function">{assignment.isLeader ? "Responsável" : assignment.functionTitle || "Membro"}</span><button type="button" onClick={() => void toggleAssignment(assignment)}>Remover</button>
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
            <label htmlFor="committee-type">Classificação funcional</label><select id="committee-type" value={committeeTypeCode} onChange={e => setCommitteeTypeCode(e.target.value)}><option value="">Por classificar</option>{committeeTypes.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select><small>Esta classificação determina as sugestões de actividades apresentadas nas actualizações semanais.</small>
            <label htmlFor="committee-description">Descrição</label><textarea id="committee-description" maxLength={2000} rows={4} value={description} onChange={e => setDescription(e.target.value)} placeholder="Objectivos e responsabilidades da comissão..." />
            {error && <div className="error-message">{error}</div>}
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModal(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving}>{saving ? "A guardar..." : "Guardar comissão"}</button></div>
          </form>}
        </section>
      </div>}
    </div>
  );
}
