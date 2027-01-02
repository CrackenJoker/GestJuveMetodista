import { FormEvent, useCallback, useEffect, useState } from "react";

type Member = {
  id: string; fullName: string; email: string | null; phone: string | null;
  status: "ACTIVE" | "INACTIVE"; membershipId: string | null; joinedAt: string; createdAt: string; birthDate: string | null;
};
type PageResult = { items: Member[]; pagination: { page: number; pageSize: number; totalItems: number; totalPages: number } };
type Props = { accessToken: string; apiUrl: string; canManageMembers: boolean; canManageAccounts: boolean };
type Draft = { fullName: string; email: string; phone: string; birthDate: string };

async function api<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...init?.headers }
  });
  const body = await response.json() as { success: boolean; data?: T; error?: { message?: string } };
  if (!response.ok || !body.success || body.data === undefined) throw new Error(body.error?.message ?? "Não foi possível concluir a operação.");
  return body.data;
}

const emptyDraft: Draft = { fullName: "", email: "", phone: "", birthDate: "" };
const getAge = (birthDate: string | null) => {
  if (!birthDate) return null;
  const [year, month, day] = birthDate.slice(0, 10).split("-").map(Number);
  const today = new Date(); let age = today.getFullYear() - year;
  if (today.getMonth() + 1 < month || (today.getMonth() + 1 === month && today.getDate() < day)) age--;
  return age;
};
const ageLabel = (birthDate: string | null) => {
  const age = getAge(birthDate);
  return age === null ? "Idade por confirmar" : `${age} anos`;
};
const isEligibleYouth = (birthDate: string | null) => {
  const age = getAge(birthDate);
  return age !== null && age >= 12 && age <= 25;
};

export default function MembersPage({ accessToken, apiUrl, canManageMembers, canManageAccounts }: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [accountMember, setAccountMember] = useState<Member | null>(null);
  const [accountEmail, setAccountEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [accountSaving, setAccountSaving] = useState(false);

  const loadMembers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: query, status, page: String(page), pageSize: "10" });
      const result = await api<PageResult>(`${apiUrl}/members?${params.toString()}`, accessToken);
      setMembers(result.items);
      setTotalItems(result.pagination.totalItems);
      setTotalPages(result.pagination.totalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar membros.");
    } finally {
      setLoading(false);
    }
  }, [accessToken, apiUrl, query, status, page]);

  useEffect(() => { void loadMembers(); }, [loadMembers]);

  function openCreate() {
    setEditing(null); setDraft(emptyDraft); setError(""); setNotice(""); setModalOpen(true);
  }
  function openEdit(member: Member) {
    setEditing(member);
    setDraft({ fullName: member.fullName, email: member.email ?? "", phone: member.phone ?? "", birthDate: member.birthDate?.slice(0, 10) ?? "" });
    setError(""); setNotice(""); setModalOpen(true);
  }

  async function saveMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const payload = { fullName: draft.fullName.trim(), email: draft.email.trim(), phone: draft.phone.trim(), birthDate: draft.birthDate };
      if (editing) {
        await api<Member>(`${apiUrl}/members/${editing.id}`, accessToken, { method: "PATCH", body: JSON.stringify(payload) });
        setNotice("Dados do membro actualizados com sucesso.");
      } else {
        await api<Member>(`${apiUrl}/members`, accessToken, { method: "POST", body: JSON.stringify(payload) });
        setNotice("Membro registado com sucesso.");
      }
      setModalOpen(false);
      setPage(1);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível guardar o membro.");
    } finally {
      setSaving(false);
    }
  }


  function openAccount(member: Member) {
    setAccountMember(member); setAccountEmail(member.email ?? ""); setTemporaryPassword("");
    setError(""); setNotice("");
  }

  async function createAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountMember) return;
    setAccountSaving(true); setError(""); setNotice("");
    try {
      await api<{ userId: string; email: string; mustChangePassword: boolean }>(
        `${apiUrl}/members/${accountMember.id}/account`, accessToken,
        { method: "POST", body: JSON.stringify({ email: accountEmail.trim(), temporaryPassword }) }
      );
      setAccountMember(null); setTemporaryPassword("");
      setNotice(`Conta criada para ${accountMember.fullName}. No primeiro acesso, será obrigatório definir uma nova palavra-passe.`);
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar a conta.");
    } finally {
      setAccountSaving(false);
    }
  }

  async function toggleStatus(member: Member) {
    setError(""); setNotice("");
    try {
      await api<Member>(`${apiUrl}/members/${member.id}`, accessToken, {
        method: "PATCH", body: JSON.stringify({ status: member.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" })
      });
      setNotice(member.status === "ACTIVE" ? "Membro inactivado." : "Membro reactivado.");
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar o estado.");
    }
  }

  return (
    <div className="page-content members-page">
      <div className="page-heading">
        <div><span className="eyebrow">GESTÃO DA ORGANIZAÇÃO</span><h1>Membros</h1><p>Registe e acompanhe as pessoas que fazem parte da organização.</p></div>
        {canManageMembers && <button className="primary-button members-add" type="button" onClick={openCreate}>+ Registar membro</button>}
      </div>
      <div className="members-summary"><div><span className="summary-icon">♙</span><div><small>Total de registos</small><strong>{totalItems}</strong></div></div><p>Os registos são exclusivos desta organização. Um membro pode existir sem possuir uma conta de acesso.</p></div>
      <section className="members-panel">
        <div className="members-toolbar">
          <div className="member-search"><span>⌕</span><input aria-label="Pesquisar membros" placeholder="Pesquisar por nome, email ou telefone..." value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} /></div>
          <select aria-label="Filtrar por estado" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="ALL">Todos os estados</option><option value="ACTIVE">Activos</option><option value="INACTIVE">Inactivos</option></select>
        </div>
        {notice && <div className="success-message" role="status">{notice}</div>}
        {error && <div className="error-message members-error" role="alert">{error}</div>}
        <div className="members-table-wrap">
          <table className="members-table">
            <thead><tr><th>Nome</th><th>Contacto</th><th>Data de entrada</th><th>Estado</th>{canManageMembers && <th>Acções</th>}</tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={canManageMembers ? 5 : 4} className="table-empty">A carregar membros...</td></tr> :
                members.length === 0 ? <tr><td colSpan={canManageMembers ? 5 : 4} className="table-empty">Ainda não existem membros para os filtros seleccionados.</td></tr> :
                members.map(member => <tr key={member.id}>
                  <td><strong className="member-name">{member.fullName}</strong><small className="member-subtitle">{ageLabel(member.birthDate)} · {member.email ?? "Sem email registado"}</small></td>
                  <td>{member.phone ?? "—"}</td>
                  <td>{new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium" }).format(new Date(member.joinedAt))}</td>
                  <td><span className={`member-status ${member.status.toLowerCase()}`}>{member.status === "ACTIVE" ? "Activo" : "Inactivo"}</span></td>
                  {canManageMembers && <td><div className="member-actions"><button type="button" onClick={() => openEdit(member)}>Editar</button>{canManageAccounts && member.status === "ACTIVE" && !member.membershipId && isEligibleYouth(member.birthDate) && <button type="button" onClick={() => openAccount(member)}>Criar acesso</button>}{canManageAccounts && member.status === "ACTIVE" && !member.membershipId && !member.birthDate && <button type="button" onClick={() => openEdit(member)}>Completar nascimento</button>}{canManageAccounts && member.birthDate && !isEligibleYouth(member.birthDate) && <small className="member-age-guidance">Fora da faixa 12–25</small>}<button type="button" onClick={() => void toggleStatus(member)}>{member.status === "ACTIVE" ? "Inactivar" : "Reactivar"}</button></div>{member.membershipId && <small className="member-subtitle">Conta de acesso activa</small>}</td>}
                </tr>)}
            </tbody>
          </table>
        </div>
        <div className="members-pagination"><span>{totalItems === 0 ? "0 registos" : `A mostrar ${(page - 1) * 10 + 1}–${Math.min(page * 10, totalItems)} de ${totalItems}`}</span><div><button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Anterior</button><span>Página {page} de {Math.max(totalPages, 1)}</span><button type="button" disabled={page >= totalPages || loading} onClick={() => setPage(value => value + 1)}>Seguinte</button></div></div>
      </section>

      {accountMember && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setAccountMember(null); }}>
        <section className="member-modal" role="dialog" aria-modal="true" aria-labelledby="account-modal-title">
          <div className="modal-heading"><div><span className="eyebrow">CREDENCIAIS DE ACESSO</span><h2 id="account-modal-title">Criar conta de utilizador</h2></div><button type="button" className="modal-close" onClick={() => setAccountMember(null)} aria-label="Fechar">×</button></div>
          <p className="modal-description">A conta será criada para <strong>{accountMember.fullName}</strong>. Defina uma palavra-passe temporária e entregue-a ao titular por um canal seguro.</p>
          <form onSubmit={createAccount}>
            <label htmlFor="account-email">Email de acesso *</label><input id="account-email" type="email" required maxLength={254} value={accountEmail} onChange={e => setAccountEmail(e.target.value)} placeholder="nome@exemplo.com" />
            <label htmlFor="temporary-password">Palavra-passe temporária *</label><input id="temporary-password" type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={temporaryPassword} onChange={e => setTemporaryPassword(e.target.value)} placeholder="Mínimo de 12 caracteres" />
            <p className="modal-description">No primeiro login, o utilizador será obrigado a alterar esta palavra-passe antes de aceder à plataforma.</p>
            {error && <div className="error-message" role="alert">{error}</div>}
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setAccountMember(null)}>Cancelar</button><button className="primary-button" type="submit" disabled={accountSaving || temporaryPassword.length < 12}>{accountSaving ? "A criar..." : "Criar conta"}</button></div>
          </form>
        </section>
      </div>}
      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false); }}>
        <section className="member-modal" role="dialog" aria-modal="true" aria-labelledby="member-modal-title">
          <div className="modal-heading"><div><span className="eyebrow">DADOS DO MEMBRO</span><h2 id="member-modal-title">{editing ? "Editar membro" : "Novo membro"}</h2></div><button type="button" className="modal-close" onClick={() => setModalOpen(false)} aria-label="Fechar">×</button></div>
          <p className="modal-description">Preencha os dados de identificação. O email e o telefone são opcionais.</p>
          <form onSubmit={saveMember}>
            <label htmlFor="member-name">Nome completo *</label><input id="member-name" autoFocus minLength={3} maxLength={160} required value={draft.fullName} onChange={e => setDraft(value => ({ ...value, fullName: e.target.value }))} placeholder="Nome e apelido" />
            <label htmlFor="member-birth-date">Data de nascimento * (12–25 anos)</label><input id="member-birth-date" type="date" required value={draft.birthDate} onChange={e => setDraft(value => ({ ...value, birthDate: e.target.value }))} /><small className="member-age-guidance">A Juventude da Igreja Metodista Unida abrange jovens dos 12 aos 25 anos, inclusive.</small>
            <label htmlFor="member-email">Email</label><input id="member-email" type="email" maxLength={254} value={draft.email} onChange={e => setDraft(value => ({ ...value, email: e.target.value }))} placeholder="nome@exemplo.com" />
            <label htmlFor="member-phone">Telefone</label><input id="member-phone" maxLength={40} value={draft.phone} onChange={e => setDraft(value => ({ ...value, phone: e.target.value }))} placeholder="+244 ..." />
            {error && <div className="error-message" role="alert">{error}</div>}
            <div className="modal-actions"><button className="secondary-button" type="button" onClick={() => setModalOpen(false)}>Cancelar</button><button className="primary-button" type="submit" disabled={saving || !draft.birthDate}>{saving ? "A guardar..." : editing ? "Guardar alterações" : "Registar membro"}</button></div>
          </form>
        </section>
      </div>}
    </div>
  );
}
