import { FormEvent, useEffect, useState } from "react";
import MembersPage from "./MembersPage";
import CommitteesPage from "./CommitteesPage";
import ExecutivePage from "./ExecutivePage";
import ProjectsPage from "./ProjectsPage";
import WeeklyUpdatesPage from "./WeeklyUpdatesPage";
import DashboardPage from "./DashboardPage";
import ReportsPage from "./ReportsPage";
import OrganizationProfilePage from "./OrganizationProfilePage";
import SettingsPage from "./SettingsPage";
import SecretaryPage from "./SecretaryPage";
import TreasuryPage from "./TreasuryPage";
import ViceDirectorPage from "./ViceDirectorPage";

type Profile = {
  user: { id: string; fullName: string; email: string };
  organization: { id: string; name: string; slug: string; timezone: string };
  roles: string[];
};
type StoredSession = {
  accessToken: string;
  refreshToken: string | null;
  organizationSlug: string;
  profile: Profile;
};
type ApiEnvelope<T> = { success: boolean; data?: T; error?: { message?: string; code?: string } };

const API_URL = (import.meta as ImportMeta & { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ?? "http://localhost:5000/api/v1";
const STORAGE_KEY = "gjm_session";
const PAGE_IDS = ["vice-dashboard", "overview", "members", "committees", "executive", "projects", "weekly", "reports", "org-profile", "secretariat", "finance", "settings"];
function landingPageForRoles(roles: string[]) {
  if (roles.includes("VICE_DIRECTOR")) return "vice-dashboard";
  if (roles.includes("TREASURER")) return "finance";
  if (roles.includes("SECRETARY")) return "secretariat";
  if (roles.includes("COMMITTEE_COORDINATOR") || roles.includes("COMMITTEE_SECRETARY")) return "committees";
  return "overview";
}

function readPageFromUrl() {
  const hash = window.location.hash;
  const page = (hash.startsWith("#/") ? hash.slice(2) : hash.slice(1)).trim();
  return PAGE_IDS.includes(page) ? page : "overview";
}

function readStoredSession(): StoredSession | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    return value ? JSON.parse(value) as StoredSession : null;
  } catch {
    sessionStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers }
  });
  const payload = await response.json() as ApiEnvelope<T>;
  if (!response.ok || !payload.success || payload.data === undefined) {
    throw Object.assign(new Error(payload.error?.message ?? "Não foi possível concluir o pedido."), {
      status: response.status,
      code: payload.error?.code
    });
  }
  return payload.data;
}

async function fetchProfile(accessToken: string): Promise<Profile> {
  return request<Profile>("/auth/me", { headers: { Authorization: `Bearer ${accessToken}` } });
}

async function renewSession(current: StoredSession): Promise<StoredSession> {
  if (!current.refreshToken) throw new Error("Esta sessão precisa de uma nova autenticação.");
  const tokens = await request<{ accessToken: string; refreshToken: string }>("/auth/refresh", {
    method: "POST",
    body: JSON.stringify({ refreshToken: current.refreshToken, organizationSlug: current.organizationSlug })
  });
  const profile = await fetchProfile(tokens.accessToken);
  return { ...current, ...tokens, profile };
}

function saveSession(value: StoredSession | null) {
  if (value) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  else sessionStorage.removeItem(STORAGE_KEY);
}

const navigation = [
  { id: "vice-dashboard", label: "Painel do Vice-Director", icon: "◈", available: true },
  { id: "overview", label: "Visão geral", icon: "⌂", available: true },
  { id: "members", label: "Membros", icon: "♙", available: true },
  { id: "committees", label: "Comissões", icon: "▤", available: true },
  { id: "executive", label: "Executivo", icon: "♜", available: true },
  { id: "projects", label: "Projectos", icon: "◇", available: true },
  { id: "weekly", label: "Actualizações semanais", icon: "▦", available: true },
  { id: "reports", label: "Relatórios", icon: "▥", available: true },
  { id: "org-profile", label: "Perfil institucional", icon: "◎", available: true },
  { id: "secretariat", label: "Secretaria Executiva", icon: "▣", available: true },
  { id: "finance", label: "Tesouraria", icon: "₭", available: true },
  { id: "settings", label: "Definições", icon: "⚙", available: true }
];

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("jimu-can");
  const [session, setSession] = useState<StoredSession | null>(null);
  const [hasAssignedProjects, setHasAssignedProjects] = useState(false);
  const [activePage, setActivePage] = useState(readPageFromUrl);
  const [navigationProgress, setNavigationProgress] = useState(false);
  const [isCompactLayout, setIsCompactLayout] = useState(() => window.matchMedia("(max-width: 720px)").matches);
  const [sidebarHidden, setSidebarHidden] = useState(() => window.matchMedia("(max-width: 720px)").matches || localStorage.getItem("gjm_sidebar_hidden") === "true");
  const [theme, setTheme] = useState<"dark" | "light">(() => localStorage.getItem("gjm_theme") === "dark" ? "dark" : "light");
  useEffect(() => { localStorage.setItem("gjm_theme", theme); }, [theme]);
  useEffect(() => { localStorage.setItem("gjm_sidebar_hidden", String(sidebarHidden)); }, [sidebarHidden]);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 720px)");
    const syncLayout = () => { setIsCompactLayout(media.matches); if (media.matches) setSidebarHidden(true); };
    media.addEventListener("change", syncLayout);
    return () => media.removeEventListener("change", syncLayout);
  }, []);
  useEffect(() => {
    if (!navigationProgress) return;
    const timeout = window.setTimeout(() => setNavigationProgress(false), 650);
    return () => window.clearTimeout(timeout);
  }, [navigationProgress, activePage]);
  useEffect(() => {
    const syncPageFromUrl = () => setActivePage(readPageFromUrl());
    window.addEventListener("hashchange", syncPageFromUrl);
    window.addEventListener("popstate", syncPageFromUrl);
    return () => {
      window.removeEventListener("hashchange", syncPageFromUrl);
      window.removeEventListener("popstate", syncPageFromUrl);
    };
  }, []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [pendingPasswordToken, setPendingPasswordToken] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [passwordChanging, setPasswordChanging] = useState(false);

  useEffect(() => {
    let active = true;
    async function restore() {
      const saved = readStoredSession();
      if (!saved) {
        if (active) setCheckingSession(false);
        return;
      }
      try {
        let restored: StoredSession;
        try {
          const profile = await fetchProfile(saved.accessToken);
          restored = { ...saved, profile };
        } catch (err) {
          const status = (err as { status?: number }).status;
          if (status !== 401) throw err;
          restored = await renewSession(saved);
        }
        if (active) {
          saveSession(restored);
          setSession(restored);
          if (!window.location.hash) setActivePage(landingPageForRoles(restored.profile.roles));
        }
      } catch {
        saveSession(null);
        if (active) setSession(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const result = await request<Omit<StoredSession, "profile" | "organizationSlug"> & { organization: { slug: string }; mustChangePassword: boolean; user: Profile["user"] }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password, organizationSlug: organizationSlug.trim().toLowerCase() })
      });
      if (result.mustChangePassword) {
        setPendingPasswordToken(result.accessToken);
        setPendingEmail(result.user.email);
        setTemporaryPassword(password);
        setPassword("");
        return;
      }
      const profile = await fetchProfile(result.accessToken);
      const next: StoredSession = {
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
        organizationSlug: result.organization.slug,
        profile
      };
      saveSession(next);
      setSession(next);
      if (!window.location.hash) setActivePage(landingPageForRoles(profile.roles));
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de comunicação com o servidor.");
    } finally {
      setLoading(false);
    }
  }


  async function handleFirstPasswordChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError("");
    if (newPassword.length < 12) { setError("A nova palavra-passe deve ter pelo menos 12 caracteres."); return; }
    if (newPassword !== confirmNewPassword) { setError("A confirmação da palavra-passe não corresponde."); return; }
    if (!pendingPasswordToken) return;
    setPasswordChanging(true);
    try {
      const tokens = await request<{ accessToken: string; refreshToken: string; organization: { slug: string } }>("/auth/change-password", {
        method: "POST",
        headers: { Authorization: `Bearer ${pendingPasswordToken}` },
        body: JSON.stringify({ currentPassword: temporaryPassword, newPassword })
      });
      const profile = await fetchProfile(tokens.accessToken);
      const next: StoredSession = { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken, organizationSlug: tokens.organization.slug, profile };
      saveSession(next); setSession(next); setPendingPasswordToken(null);
      if (!window.location.hash) setActivePage(landingPageForRoles(profile.roles));
      setTemporaryPassword(""); setNewPassword(""); setConfirmNewPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível alterar a palavra-passe.");
    } finally { setPasswordChanging(false); }
  }

  async function handleLogout() {
    const current = session;
    saveSession(null);
    setSession(null);
    if (current?.refreshToken) {
      try {
        await request("/auth/logout", {
          method: "POST",
          body: JSON.stringify({ refreshToken: current.refreshToken })
        });
      } catch {
        setError("A sessão foi terminada neste dispositivo, mas não foi possível confirmar a revogação no servidor.");
      }
    }
  }

  if (checkingSession) {
    return <main className="auth-layout"><div className="auth-card">A verificar sessão...</div></main>;
  }

  if (!session && pendingPasswordToken) {
    return (
      <main className="auth-layout auth-professional auth-editorial">
        <section className="auth-main" style={{ gridColumn: "1 / -1" }}>
          <div className="auth-main-inner">
            <div className="auth-card">
              <div className="mobile-brand"><span className="brand-symbol">GJ</span><span><strong>GestJuve</strong><small>METODISTA</small></span></div>
              <div className="auth-form-heading">
                <span className="auth-step">PRIMEIRO ACESSO</span>
                <h1>Defina a sua palavra-passe.</h1>
                <p>A conta {pendingEmail} está a utilizar uma palavra-passe temporária. Crie uma palavra-passe pessoal para continuar.</p>
              </div>
              <form onSubmit={handleFirstPasswordChange}>
                <label htmlFor="new-password">Nova palavra-passe</label>
                <input id="new-password" type="password" autoComplete="new-password" placeholder="Mínimo de 12 caracteres" value={newPassword} onChange={e => setNewPassword(e.target.value)} minLength={12} required />
                <label htmlFor="confirm-new-password">Confirmar nova palavra-passe</label>
                <input id="confirm-new-password" type="password" autoComplete="new-password" placeholder="Repita a nova palavra-passe" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} minLength={12} required />
                {error && <div className="error-message" role="alert">{error}</div>}
                <button className="primary-button" type="submit" disabled={passwordChanging}>
                  {passwordChanging ? <><span className="spinner" /> A actualizar palavra-passe...</> : <>Guardar e entrar <span aria-hidden="true">→</span></>}
                </button>
              </form>
              <button type="button" className="logout-button" style={{ marginTop: 16 }} onClick={() => { setPendingPasswordToken(null); setPendingEmail(""); setTemporaryPassword(""); setNewPassword(""); setConfirmNewPassword(""); setError(""); }}>
                Voltar ao login
              </button>
              <div className="auth-security"><span className="secure-dot" /> Utilize uma palavra-passe com pelo menos 12 caracteres.</div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="auth-layout auth-professional auth-editorial">
        <section className="auth-aside">
          <header className="auth-brand">
            <span className="brand-symbol">GJ</span>
            <span><strong>GestJuve</strong><small>METODISTA</small></span>
          </header>

          <div className="auth-editorial-copy">
            <span className="auth-institution-label">IGREJA METODISTA UNIDA · ANGOLA</span>
            <h2>Uma juventude<br /><em>organizada</em>, uma missão<br />em movimento.</h2>
            <p>Um espaço único para acompanhar pessoas, comissões, projectos e actividades da Direcção Local da Juventude.</p>
          </div>

          <div className="auth-product-preview" aria-hidden="true">
            <div className="preview-topline"><span>GESTJUVE METODISTA</span><i /><i /><i /></div>
            <div className="preview-content">
              <div className="preview-heading"><span /><b /><b /></div>
              <div className="preview-metrics"><i /><i /><i /></div>
              <div className="preview-chart"><span /><span /><span /><span /><span /><span /><span /></div>
            </div>
            <div className="preview-caption">ORGANIZAÇÃO · ACOMPANHAMENTO · TRANSPARÊNCIA</div>
          </div>

          <footer className="auth-aside-footer"><span>PLATAFORMA INSTITUCIONAL</span><span>LUANDA, ANGOLA</span></footer>
        </section>

        <section className="auth-main">
          <div className="auth-main-inner">
            <div className="auth-card">
              <div className="mobile-brand"><span className="brand-symbol">GJ</span><span><strong>GestJuve</strong><small>METODISTA</small></span></div>
              <div className="auth-form-heading">
                <span className="auth-step">ACESSO À PLATAFORMA</span>
                <h1>Bem-vindo de volta.</h1>
                <p>Introduza os seus dados para entrar no espaço da sua organização.</p>
              </div>
              <form onSubmit={handleLogin}>
                <label htmlFor="email">Endereço de email</label>
                <input id="email" type="email" autoComplete="username" placeholder="seu.email@exemplo.com" value={email} onChange={e => setEmail(e.target.value)} required />
                <label htmlFor="password">Palavra-passe</label>
                <input id="password" type="password" autoComplete="current-password" placeholder="Introduza a sua palavra-passe" value={password} onChange={e => setPassword(e.target.value)} required />
                <label htmlFor="organization">Código da organização</label>
                <input id="organization" type="text" autoComplete="organization" placeholder="Ex.: jimu-can" value={organizationSlug} onChange={e => setOrganizationSlug(e.target.value)} required />
                {error && <div className="error-message" role="alert">{error}</div>}
                <button className="primary-button" type="submit" disabled={loading}>{loading ? <><span className="spinner" /> A validar credenciais...</> : <>Entrar na plataforma <span aria-hidden="true">→</span></>}</button>
              </form>
              <div className="auth-security"><span className="secure-dot" /> Área de acesso reservado a utilizadores autorizados.</div>
            </div>
            <footer className="auth-copyright">© {new Date().getFullYear()} Igreja Metodista Unida · Direcção Local da Juventude</footer>
          </div>
        </section>
      </main>
    );
  }

  const { profile } = session;
  const firstName = profile.user.fullName.trim().split(/\s+/)[0];
  // A navegação é construída pela função principal de cada perfil.
  // Quando uma conta acumula funções, recebe a união das áreas autorizadas, sem menus genéricos desnecessários.
  const isDirector = profile.roles.some(role => ["ADMIN", "DIRECTOR"].includes(role));
  const isViceDirector = profile.roles.includes("VICE_DIRECTOR");
  const isTreasurer = profile.roles.includes("TREASURER");
  const isSecretary = profile.roles.includes("SECRETARY");
  const isCommitteeLead = profile.roles.some(role => ["COMMITTEE_COORDINATOR", "COMMITTEE_SECRETARY"].includes(role));
  const isProjectLead = profile.roles.includes("PROJECT_COORDINATOR");
  const canViewExecutive = isDirector || isViceDirector;
  const canManageExecutive = isDirector;
  const canViewOrganizationProfile = isDirector || isViceDirector || isSecretary;
  const canManageOrganizationProfile = isDirector || isViceDirector;
  const canViewReports = isDirector || isViceDirector || isSecretary || isCommitteeLead || isProjectLead;
  const canViewMembers = isDirector || isViceDirector || isSecretary;
  const canViewSecretariat = isDirector || isSecretary;
  const canViewFinance = isDirector || isTreasurer;
  const canManageMembers = isDirector || isViceDirector;
  const canViewCommittees = isDirector || isViceDirector || isCommitteeLead;
  const canViewProjects = isDirector || isViceDirector || isProjectLead;
  const canViewWeekly = isDirector || isViceDirector || isCommitteeLead || isProjectLead;
  const visibleNavigation = navigation.filter(item => {
    if (isDirector) return true;
    switch (item.id) {
      case "vice-dashboard": return isViceDirector;
      case "overview": return !(isViceDirector || isTreasurer || isSecretary || isCommitteeLead || isProjectLead);
      case "members": return canViewMembers;
      case "committees": return canViewCommittees;
      case "executive": return canViewExecutive;
      case "projects": return canViewProjects && (isViceDirector || isProjectLead || hasAssignedProjects);
      case "weekly": return canViewWeekly;
      case "reports": return canViewReports;
      case "org-profile": return canViewOrganizationProfile;
      case "secretariat": return canViewSecretariat;
      case "finance": return canViewFinance;
      case "settings": return true;
      default: return false;
    }
  });
  const currentPage = visibleNavigation.find(item => item.id === activePage) ?? visibleNavigation[0] ?? navigation.find(item => item.id === "overview")!;

  return (
    <main className={`app-layout theme-${theme} ${sidebarHidden ? "sidebar-hidden" : ""} ${isCompactLayout ? "compact-layout" : ""}`}>
      {isCompactLayout && !sidebarHidden && <button type="button" className="mobile-menu-backdrop" aria-label="Fechar menu" onClick={() => setSidebarHidden(true)} />}
      <aside className="sidebar">
        <div className="sidebar-brand"><span className="brand-symbol">GJ</span><span className="sidebar-brand-copy"><strong>GestJuve</strong><small>JUVENTUDE METODISTA</small></span></div>
        <div className="org-switcher"><span className="org-avatar">{profile.organization.name.slice(0, 1).toUpperCase()}</span><span className="org-text"><strong>{profile.organization.name}</strong><small>{profile.organization.slug}</small></span><span className="chevron">⌄</span></div>
        <span className="nav-caption">MENU PRINCIPAL</span>
        <nav className="side-nav" aria-label="Menu principal">
          {visibleNavigation.map(item => (
            <button key={item.id} type="button" className={`nav-item ${currentPage.id === item.id ? "active" : ""}`} disabled={!item.available} onClick={() => { if (item.id !== activePage) setNavigationProgress(true); window.location.hash = item.id; setActivePage(item.id); if (isCompactLayout) setSidebarHidden(true); }} title={item.available ? item.label : "Módulo em desenvolvimento"}>
              <span className="nav-icon">{item.icon}</span><span>{item.label}</span>{!item.available && <span className="nav-soon">breve</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom"><div className="help-card"><strong>Precisa de ajuda?</strong><p>Os módulos serão disponibilizados gradualmente.</p></div><div className="sidebar-version">Versão inicial · Ambiente de desenvolvimento</div></div>
      </aside>

      <section className="workspace">
        {navigationProgress && <div className="navigation-progress" role="progressbar" aria-label="A carregar módulo" aria-valuemin={0} aria-valuemax={100}><span /></div>}
        <header className="topbar"><div className="topbar-left"><button type="button" className="menu-toggle" onClick={() => setSidebarHidden(value => !value)} aria-label={sidebarHidden ? "Expandir menu lateral" : "Recolher menu lateral"} aria-expanded={!sidebarHidden} title={sidebarHidden ? "Expandir menu" : "Recolher menu"}>{sidebarHidden ? "☰" : "←"}<span>{sidebarHidden ? "Expandir menu" : "Recolher menu"}</span></button><div className="breadcrumb">GestJuveMetodista <span>/</span> {currentPage.label}</div></div><div className="topbar-right"><span className="environment-tag"><i /> Desenvolvimento</span><div className="user-menu"><span className="user-avatar">{firstName.slice(0, 1).toUpperCase()}</span><span className="user-menu-text"><strong>{profile.user.fullName}</strong><small>{profile.roles.join(" · ") || "Membro"}</small></span><button type="button" className="logout-button" onClick={handleLogout}>Sair</button></div></div></header>
        {currentPage.id === "vice-dashboard" && isViceDirector ? <ViceDirectorPage accessToken={session.accessToken} apiUrl={API_URL} organizationName={profile.organization.name} onNavigate={page => { if (page !== activePage) setNavigationProgress(true); window.location.hash = page; setActivePage(page); }} /> : currentPage.id === "finance" && canViewFinance ? <TreasuryPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "secretariat" && canViewSecretariat ? <SecretaryPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "members" && canViewMembers ? <MembersPage accessToken={session.accessToken} apiUrl={API_URL} canManageMembers={canManageMembers} canManageAccounts={profile.roles.some(role => ["DIRECTOR", "VICE_DIRECTOR"].includes(role))} /> : currentPage.id === "committees" && canViewCommittees ? <CommitteesPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "executive" && canViewExecutive ? <ExecutivePage accessToken={session.accessToken} apiUrl={API_URL} canManage={canManageExecutive} /> : currentPage.id === "projects" && canViewProjects ? <ProjectsPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "weekly" && canViewWeekly ? <WeeklyUpdatesPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "overview" ? <DashboardPage accessToken={session.accessToken} apiUrl={API_URL} organizationName={profile.organization.name} roles={profile.roles} /> : currentPage.id === "reports" && canViewReports ? <ReportsPage accessToken={session.accessToken} apiUrl={API_URL} roles={profile.roles} /> : currentPage.id === "org-profile" && canViewOrganizationProfile ? <OrganizationProfilePage accessToken={session.accessToken} apiUrl={API_URL} canManage={canManageOrganizationProfile} /> : currentPage.id === "settings" ? <SettingsPage accessToken={session.accessToken} apiUrl={API_URL} profile={profile} theme={theme} onThemeChange={setTheme} /> : <div className="page-content">
          <div className="page-heading"><div><span className="eyebrow">PAINEL DE CONTROLO</span><h1>Bom dia, {firstName}.</h1><p>Bem-vindo ao espaço de gestão da sua organização.</p></div><div className="today-chip">{new Intl.DateTimeFormat("pt-PT", { dateStyle: "long" }).format(new Date())}</div></div>
          <section className="welcome-banner"><div><span className="banner-label">ORGANIZAÇÃO ACTIVA</span><h2>{profile.organization.name}</h2><p>O seu acesso está activo. A partir daqui poderá acompanhar a actividade da organização à medida que os módulos forem disponibilizados.</p></div><div className="banner-emblem">GJ</div></section>
          <div className="section-title"><div><h2>Área de trabalho</h2><p>Os módulos do sistema serão activados por etapas.</p></div></div>
          <div className="module-grid">
            <article className="module-card"><span className="module-icon blue">♙</span><div><h3>Membros</h3><p>Registo e acompanhamento dos participantes da organização.</p></div><span className="module-status available">Disponível</span></article>
            <article className="module-card"><span className="module-icon violet">▤</span><div><h3>Comissões</h3><p>Estrutura, responsáveis e composição das comissões.</p></div><span className="module-status available">Disponível</span></article>
            <article className="module-card"><span className="module-icon violet">♜</span><div><h3>Executivo</h3><p>Direcção, cargos e mandatos da organização.</p></div><span className="module-status available">Disponível</span></article>
            <article className="module-card"><span className="module-icon amber">◇</span><div><h3>Projectos</h3><p>Planeamento e acompanhamento de projectos e actividades.</p></div><span className="module-status available">Disponível</span></article>
            <article className="module-card"><span className="module-icon green">▥</span><div><h3>Relatórios</h3><p>Actualizações semanais, relatórios mensais e semestrais.</p></div><span className="module-status">Em desenvolvimento</span></article>
          </div>
          <section className="account-panel"><div><span className="eyebrow">A SUA CONTA</span><h2>Dados de acesso</h2></div><div className="account-details"><div><small>Nome completo</small><strong>{profile.user.fullName}</strong></div><div><small>Email</small><strong>{profile.user.email}</strong></div><div><small>Perfil na organização</small><strong>{profile.roles.join(", ") || "Sem perfil atribuído"}</strong></div><div><small>Fuso horário</small><strong>{profile.organization.timezone}</strong></div></div></section>
          <footer className="page-footer">GestJuveMetodista <span>·</span> Gestão juvenil com organização e transparência.</footer>
        </div>}
      </section>
    </main>
  );
}
