
import { useState, type FormEvent } from "react";
import { useAuth } from "../auth";
import { ErrorBox } from "../components/ui";

function QualiTrackLogo() {
  return (
    <div className="ql-auth-brand">
      <svg
        className="ql-auth-logo"
        width="43"
        height="43"
        viewBox="0 0 44 44"
        role="img"
        aria-label="Logo QualiTrack"
      >
        <defs>
          <linearGradient
            id="qualitrack-auth-gradient"
            x1="5"
            y1="4"
            x2="39"
            y2="40"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#58E3E2" />
            <stop offset="48%" stopColor="#628BFF" />
            <stop offset="100%" stopColor="#A77BFF" />
          </linearGradient>
        </defs>

        <path
          d="M22 5.5a16.5 16.5 0 1 0 11.1 28.7"
          fill="none"
          stroke="url(#qualitrack-auth-gradient)"
          strokeWidth="5"
          strokeLinecap="round"
        />

        <path
          d="m22 22 8 8 10-12"
          fill="none"
          stroke="#B7F34A"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      <span className="ql-auth-brand-copy">
        <span className="ql-auth-brand-name">
          Quali<span>Track</span>
        </span>
        <span className="ql-auth-brand-tagline">
          DATA INTELLIGENCE LAB
        </span>
      </span>
    </div>
  );
}

function DataIllustration() {
  return (
    <div className="ql-auth-visual" aria-hidden="true">
      <div className="ql-auth-orbit ql-auth-orbit-one" />
      <div className="ql-auth-orbit ql-auth-orbit-two" />
      <div className="ql-auth-orbit ql-auth-orbit-three" />

      <div className="ql-auth-visual-glow" />

      <div className="ql-auth-data-card">
        <div className="ql-auth-card-heading">
          <span>DATA QUALITY CHECK</span>
          <span className="ql-auth-live">
            <i />
            LIVE
          </span>
        </div>

        <div className="ql-auth-score">
          <div>
            <span className="ql-auth-score-label">
              Qualité des données
            </span>
            <strong>94<span>%</span></strong>
          </div>

          <div className="ql-auth-score-icon">
            <svg viewBox="0 0 24 24" fill="none">
              <path
                d="m5 12 4.5 4.5L19 7"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <div className="ql-auth-progress">
          <span />
        </div>

        <div className="ql-auth-chart">
          <div className="ql-auth-chart-label">
            <span>Contrôle des données</span>
            <span>Analyse</span>
          </div>

          <svg viewBox="0 0 360 105" preserveAspectRatio="none">
            <defs>
              <linearGradient id="ql-auth-chart-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#B7F34A" stopOpacity=".25" />
                <stop offset="100%" stopColor="#B7F34A" stopOpacity="0" />
              </linearGradient>
            </defs>

            <path
              d="M0 83 C40 76 48 57 90 65 S145 40 180 49 S240 28 270 36 S325 15 360 19 L360 105 L0 105Z"
              fill="url(#ql-auth-chart-fill)"
            />

            <path
              d="M0 83 C40 76 48 57 90 65 S145 40 180 49 S240 28 270 36 S325 15 360 19"
              fill="none"
              stroke="#B7F34A"
              strokeWidth="2.5"
              strokeLinecap="round"
            />

            <circle cx="180" cy="49" r="4" fill="#B7F34A" />
            <circle cx="360" cy="19" r="4" fill="#B7F34A" />
          </svg>
        </div>

        <div className="ql-auth-card-footer">
          <span><i className="ql-auth-dot" /> Données vérifiées</span>
          <span>QualiTrack Engine</span>
        </div>
      </div>

      <div className="ql-auth-floating-tag ql-auth-tag-top">
        <span>✓</span> Contrôle intelligent
      </div>

      <div className="ql-auth-floating-tag ql-auth-tag-bottom">
        <span>↗</span> Analyse de qualité
      </div>
    </div>
  );
}

export default function Login() {
  const { login, register } = useAuth();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);

    try {
      if (mode === "login") {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setError(null);
    setMode((current) =>
      current === "login" ? "register" : "login"
    );
  };

  return (
    <main className="ql-auth-shell">
      <section className="ql-auth-showcase">
        <div className="ql-auth-background-orb ql-auth-background-orb-one" />
        <div className="ql-auth-background-orb ql-auth-background-orb-two" />

        <header className="ql-auth-header">
          <QualiTrackLogo />
          <span className="ql-auth-header-label">
            DATA INTELLIGENCE PLATFORM
          </span>
        </header>

        <div className="ql-auth-main">
          <div className="ql-auth-intro">
            <span className="ql-auth-eyebrow">
              <i />
              LA QUALITÉ DES DONNÉES, AUTREMENT
            </span>

            <h1>
              Des données fiables.
              <br />
              <span>Des décisions sereines.</span>
            </h1>

            <p>
              Analysez vos fichiers, détectez les anomalies
              et améliorez la qualité de vos données
              en toute simplicité.
            </p>

            <div className="ql-auth-benefits">
              <span>
                <i>✓</i> Détection des anomalies
              </span>
              <span>
                <i>✓</i> Analyse intelligente
              </span>
              <span>
                <i>✓</i> Rapports détaillés
              </span>
            </div>
          </div>

          <DataIllustration />
        </div>

        <footer className="ql-auth-showcase-footer">
          <span>QUALITRACK</span>
          <span>DATA INTELLIGENCE LAB</span>
        </footer>
      </section>

      <section className="ql-auth-panel">
        <div className="ql-auth-form-container">
          <div className="ql-auth-form-heading">
            <span className="ql-auth-form-eyebrow">
              VOTRE ESPACE DE TRAVAIL
            </span>

            <h2>
              {mode === "login" ? "Bienvenue" : "Créer un compte"}
            </h2>

            <p>
              {mode === "login"
                ? "Connectez-vous pour retrouver votre espace QualiTrack."
                : "Créez votre compte pour commencer à utiliser QualiTrack."}
            </p>
          </div>

          <form onSubmit={submit} className="ql-auth-form">
            <ErrorBox message={error} />

            {mode === "register" && (
              <div className="ql-auth-field">
                <label htmlFor="name">Nom complet</label>
                <input
                  id="name"
                  type="text"
                  placeholder="Votre nom complet"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </div>
            )}

            <div className="ql-auth-field">
              <label htmlFor="email">Adresse e-mail</label>
              <input
                id="email"
                type="email"
                placeholder="nom@exemple.com"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>

            <div className="ql-auth-field">
              <label htmlFor="password">Mot de passe</label>
              <input
                id="password"
                type="password"
                placeholder="Votre mot de passe"
                required
                minLength={mode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={
                  mode === "login"
                    ? "current-password"
                    : "new-password"
                }
              />

              {mode === "register" && (
                <span className="ql-auth-help">
                  8 caractères minimum.
                </span>
              )}
            </div>

            <button
              className="ql-auth-submit"
              type="submit"
              disabled={busy}
            >
              {busy
                ? "Patientez…"
                : mode === "login"
                  ? "Se connecter"
                  : "Créer mon compte"}

              {!busy && <span aria-hidden="true">↗</span>}
            </button>

            <p className="ql-auth-switch">
              {mode === "login"
                ? "Pas encore de compte ?"
                : "Déjà un compte ?"}

              <button type="button" onClick={switchMode}>
                {mode === "login"
                  ? "Créer un compte"
                  : "Se connecter"}
              </button>
            </p>
          </form>

          <div className="ql-auth-security">
            <span>◈</span>
            Votre espace de travail sécurisé
          </div>
        </div>
      </section>
    </main>
  );
}
