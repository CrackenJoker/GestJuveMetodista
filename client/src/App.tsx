import { FormEvent, useState } from "react";

type LoginResponse = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; fullName: string; email: string };
  organization: { id: string; name: string; slug: string };
  roles: string[];
};

const API_URL = "http://localhost:5000/api/v1";

export default function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [organizationSlug, setOrganizationSlug] = useState("jimu-can");
  const [session, setSession] = useState<LoginResponse | null>(() => {
    const saved = sessionStorage.getItem("gjm_session");
    return saved ? JSON.parse(saved) as LoginResponse : null;
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, organizationSlug })
      });
      const payload = await response.json();
      if (!response.ok || !payload.success) {
        throw new Error(payload.error?.message ?? "Não foi possível iniciar sessão.");
      }
      const data = payload.data as LoginResponse;
      sessionStorage.setItem("gjm_session", JSON.stringify(data));
      setSession(data);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha de comunicação com o servidor.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    if (session?.refreshToken) {
      try {
        await fetch(`${API_URL}/auth/logout`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken: session.refreshToken })
        });
      } catch {
        // A sessão local será terminada mesmo se a API estiver indisponível.
      }
    }
    sessionStorage.removeItem("gjm_session");
    setSession(null);
  }

  if (session) {
    return (
      <main className="app-shell">
        <section className="welcome-card dashboard-card">
          <div className="brand-mark">GJ</div>
          <span className="eyebrow">ÁREA DE ACESSO</span>
          <h1>Bem-vindo, {session.user.fullName.split(" ")[0]}.</h1>
          <p>A autenticação foi concluída com sucesso.</p>
          <div className="info-panel">
            <span>Organização</span>
            <strong>{session.organization.name}</strong>
            <span>Perfil de acesso</span>
            <strong>{session.roles.join(", ") || "Membro"}</strong>
            <span>Email</span>
            <strong>{session.user.email}</strong>
          </div>
          <button className="primary-button" type="button" onClick={handleLogout}>Terminar sessão</button>
          <p className="footnote">Esta é a primeira área autenticada. Os módulos de gestão serão ligados nas próximas etapas.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="welcome-card login-card">
        <div className="brand-mark">GJ</div>
        <span className="eyebrow">PLATAFORMA DE GESTÃO JUVENIL</span>
        <h1>GestJuveMetodista</h1>
        <p className="intro">Inicie sessão para aceder à plataforma de gestão da juventude.</p>

        <form onSubmit={handleLogin}>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" placeholder="seu@email.com" value={email} onChange={e => setEmail(e.target.value)} required />

          <label htmlFor="password">Palavra-passe</label>
          <input id="password" type="password" autoComplete="current-password" placeholder="Introduza a sua palavra-passe" value={password} onChange={e => setPassword(e.target.value)} required />

          <label htmlFor="organization">Identificador da organização</label>
          <input id="organization" type="text" placeholder="ex.: jimu-can" value={organizationSlug} onChange={e => setOrganizationSlug(e.target.value)} required />

          {error && <div className="error-message" role="alert">{error}</div>}

          <button className="primary-button" type="submit" disabled={loading}>
            {loading ? "A validar..." : "Iniciar sessão"}
          </button>
        </form>
        <div className="login-footer"><span className="status-dot" /> Ambiente de desenvolvimento</div>
      </section>
      <p className="copyright">GestJuveMetodista · Plataforma de Gestão Juvenil</p>
    </main>
  );
}
