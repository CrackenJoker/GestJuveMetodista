import { isYouthAgeEligible } from "./shared/youth-age";
import { FormEvent, useCallback, useEffect, useState } from "react";

type Participant = { id: string; fullName: string; email: string | null; membershipId: string | null; birthDate: string | null };
type Appointment = {
  id: string; positionCode: string; positionTitle: string; startDate: string; endDate: string | null;
  status: "ACTIVE" | "ENDED"; endedAt: string | null;
  participant: Participant;
};
type ExecutiveData = { director: { fullName: string; email: string } | null; appointments: Appointment[] };
type Props = { accessToken: string; apiUrl: string; canManage: boolean };
type Envelope<T> = { success: boolean; data?: T; error?: { message?: string } };

async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers } });
  const body = await response.json() as Envelope<T>;
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}

const titles: Record<string, string> = {
  VICE_DIRECTOR: "Vice-Director", SECRETARY: "Secretário", TREASURER: "Tesoureiro", EXECUTIVE_MEMBER: "Membro do Executivo"
};

export default function ExecutivePage({ accessToken, apiUrl, canManage }: Props) {
  const [data, setData] = useState<ExecutiveData>({ director: null, appointments: [] });
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [participantId, setParticipantId] = useState("");
  const [positionCode, setPositionCode] = useState("VICE_DIRECTOR");
  const [positionTitle, setPositionTitle] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setData(await api<ExecutiveData>(`${apiUrl}/executive`, accessToken)); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível carregar o Executivo."); }
    finally { setLoading(false); }
  }, [apiUrl, accessToken]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void api<{ items: Participant[] }>(`${apiUrl}/members?status=ACTIVE&page=1&pageSize=100`, accessToken)
      .then(result => setParticipants(result.items)).catch(() => setParticipants([]));
  }, [apiUrl, accessToken]);

  const active = data.appointments.filter(item => item.status === "ACTIVE");
  const history = data.appointments.filter(item => item.status !== "ACTIVE");
  const occupied = new Set(active.map(item => item.participant.id));
  const available = participants.filter(item => !occupied.has(item.id) && isYouthAgeEligible(item.birthDate));

  function openModal() {
    setParticipantId(""); setPositionCode("VICE_DIRECTOR"); setPositionTitle("");
    setStartDate(new Date().toISOString().slice(0, 10)); setEndDate("");
    setError(""); setNotice(""); setModalOpen(true);
  }

  async function createAppointment(event: FormEvent) {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      await api<Appointment>(`${apiUrl}/executive`, accessToken, {
        method: "POST",
        body: JSON.stringify({ participantId, positionCode, ...(positionCode === "EXECUTIVE_MEMBER" ? { positionTitle } : {}), startDate, endDate: endDate || null })
      });
      setModalOpen(false); setNotice("Nomeação registada com sucesso."); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível registar a nomeação."); }
    finally { setSaving(false); }
  }

  async function endAppointment(item: Appointment) {
    if (!window.confirm(`Terminar a nomeação de ${item.participant.fullName} como ${item.positionTitle}?`)) return;
    setError(""); setNotice("");
    try {
      await api<{ id: string; status: string }>(`${apiUrl}/executive/${item.id}/end`, accessToken, { method: "POST" });
      setNotice("Nomeação terminada. O histórico foi preservado."); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível terminar a nomeação."); }
  }

  return (
    <div className="page-content executive-page">
      <div className="page-heading"><div><span className="eyebrow">ESTRUTURA DE DIRECÇÃO</span><h1>Executivo</h1><p>Gestão dos cargos, nomeações e mandatos da organização.</p></div>{canManage && <button className="primary-button executive-add" type="button" onClick={openModal}>+ Nomear membro</button>}</div>
      {notice && <div className="success-message" role="status">{notice}</div>}
      {error && !modalOpen && <div className="error-message" role="alert">{error}</div>}
      <section className="executive-director-card">
        <div className="executive-director-mark">D</div><div><span className="eyebrow">DIRECÇÃO GERAL</span><h2>{data.director?.fullName ?? "Director não identificado"}</h2><p>{data.director?.email ?? "Conta principal da organização"}</p></div><span className="executive-director-badge">Director</span>
      </section>
      <div className="executive-section-heading"><div><h2>Composição do Executivo</h2><p>Nomeações actualmente em vigor.</p></div><span>{active.length} {active.length === 1 ? "membro" : "membros"}</span></div>
      {loading ? <div className="committee-empty">A carregar composição do Executivo...</div> :
        active.length === 0 ? <div className="committee-empty"><strong>Executivo por completar</strong><p>Não existem nomeações activas além do Director.</p>{canManage && <button className="primary-button executive-add" type="button" onClick={openModal}>Nomear primeiro membro</button>}</div> :
        <div className="executive-grid">{active.map(item => <article className="executive-card" key={item.id}>
          <div className="executive-card-top"><span className="executive-avatar">{item.participant.fullName.slice(0,1).toUpperCase()}</span><span className="member-status active">Activo</span></div>
          <h3>{item.participant.fullName}</h3><p className="executive-position">{item.positionTitle}</p>
          <div className="executive-card-meta"><span>Desde {new Intl.DateTimeFormat("pt-PT").format(new Date(item.startDate + "T00:00:00"))}</span><span>{item.participant.membershipId ? "Conta associada" : "Sem conta de acesso"}</span></div>
          {canManage && <button type="button" className="executive-end-button" onClick={() => void endAppointment(item)}>Terminar nomeação</button>}
        </article>)}</div>
      }
      <section className="executive-rules"><span className="eyebrow">REGRAS DE GESTÃO</span><div><strong>Mandatos com histórico</strong><p>Ao terminar uma nomeação, o registo permanece disponível para consulta.</p></div><div><strong>Uma pessoa, um cargo activo</strong><p>O mesmo participante não pode ocupar simultaneamente dois cargos executivos.</p></div><div><strong>Contas de acesso</strong><p>Os membros sem conta podem ser nomeados, mas só terão acesso à plataforma depois de receberem uma conta.</p></div></section>
      {history.length > 0 && <section className="executive-history"><div className="executive-section-heading"><div><h2>Histórico de mandatos</h2><p>Nomeações que já terminaram.</p></div><span>{history.length} registos</span></div><div className="executive-history-list">{history.map(item => <div className="executive-history-row" key={item.id}><div><strong>{item.participant.fullName}</strong><small>{item.positionTitle}</small></div><span>{new Intl.DateTimeFormat("pt-PT").format(new Date(item.startDate + "T00:00:00"))} – {item.endDate ? new Intl.DateTimeFormat("pt-PT").format(new Date(item.endDate + "T00:00:00")) : "—"}</span><span className="member-status inactive">Terminado</span></div>)}</div></section>}
      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false); }}><section className="member-modal" role="dialog" aria-modal="true" aria-labelledby="executive-modal-title">
        <div className="modal-heading"><div><span className="eyebrow">NOVA NOMEAÇÃO</span><h2 id="executive-modal-title">Nomear membro do Executivo</h2></div><button type="button" className="modal-close" onClick={() => setModalOpen(false)} aria-label="Fechar">×</button></div>
        <p className="modal-description">Seleccione um participante já registado na organização.</p>
        <form onSubmit={createAppointment}>
          <label htmlFor="executive-participant">Membro *</label><select id="executive-participant" required value={participantId} onChange={e => setParticipantId(e.target.value)}><option value="">Seleccione um membro</option>{available.map(person => <option key={person.id} value={person.id}>{person.fullName}</option>)}</select>
          <label htmlFor="executive-position">Cargo *</label><select id="executive-position" value={positionCode} onChange={e => setPositionCode(e.target.value)}><option value="VICE_DIRECTOR">Vice-Director</option><option value="SECRETARY">Secretário</option><option value="TREASURER">Tesoureiro</option><option value="EXECUTIVE_MEMBER">Outro membro do Executivo</option></select>
          {positionCode === "EXECUTIVE_MEMBER" && <><label htmlFor="executive-title">Designação do cargo *</label><input id="executive-title" required minLength={2} maxLength={120} value={positionTitle} onChange={e => setPositionTitle(e.target.value)} placeholder="Ex.: Vogal, Assessor..." /></>}
          <label htmlFor="executive-start">Data de início *</label><input id="executive-start" type="date" required value={startDate} onChange={e => setStartDate(e.target.value)} />
          <label htmlFor="executive-end">Data prevista de fim</label><input id="executive-end" type="date" min={startDate} value={endDate} onChange={e => setEndDate(e.target.value)} />
          {!available.length && <p className="modal-description">Não existem participantes activos disponíveis. Registe primeiro membros na área Membros.</p>}
          {error && <div className="error-message" role="alert">{error}</div>}
          <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModalOpen(false)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !participantId || (positionCode === "EXECUTIVE_MEMBER" && positionTitle.trim().length < 2)}>{saving ? "A guardar..." : "Confirmar nomeação"}</button></div>
        </form>
      </section></div>}
    </div>
  );
}
