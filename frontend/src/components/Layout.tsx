
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth";

// Adresse du backend qui héberge les photos de profil.
const API_BASE_URL = "http://localhost:8000";

const links = [
  { to: "/", label: "Tableau de bord", end: true, icon: "dashboard" },
  { to: "/files", label: "Mes fichiers", end: false, icon: "files" },
  { to: "/analyses/new", label: "Nouvelle analyse", end: false, icon: "analysis" },
  { to: "/results", label: "Résultats", end: false, icon: "results" },
  { to: "/tasks", label: "Traitements", end: false, icon: "tasks" },
  { to: "/reports", label: "Rapports", end: false, icon: "reports" },
] as const;

function NavIcon({ name }: { name: string }) {
  const common = {
    width: 19,
    height: 19,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );

    case "files":
      return (
        <svg {...common}>
          <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2h7.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
          <path d="M3 10h18" />
        </svg>
      );

    case "analysis":
      return (
        <svg {...common}>
          <path d="M4 19V5M4 19h17" />
          <path d="m7 15 4-4 3 2 6-7" />
          <path d="M16 6h4v4" />
        </svg>
      );

    case "results":
      return (
        <svg {...common}>
          <path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
          <path d="m7 12 3 3 7-7" />
        </svg>
      );

    case "tasks":
      return (
        <svg {...common}>
          <path d="M9 6h11M9 12h11M9 18h11" />
          <path d="m3 6 1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2" />
        </svg>
      );

    case "profile":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      );

    default:
      return (
        <svg {...common}>
          <path d="M6 2h9l5 5v15H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" />
          <path d="M14 2v6h6M8 13h8M8 17h8" />
        </svg>
      );
  }
}

function BrandLogo() {
  return (
    <div className="brand">
      <svg
        className="brand-mark"
        width="43"
        height="43"
        viewBox="0 0 44 44"
        role="img"
        aria-label="Logo QualiTrack"
      >
        <defs>
          <linearGradient
            id="qualitrack-logo-gradient"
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
          stroke="url(#qualitrack-logo-gradient)"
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

      <span className="brand-copy">
        <span className="brand-name">
          Quali<span>Track</span>
        </span>
        <span className="brand-tagline">
          DATA INTELLIGENCE LAB
        </span>
      </span>
    </div>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("qualitrack-theme") === "dark"
        ? "dark"
        : "light";
    } catch {
      return "light";
    }
  });

  // Indique si le navigateur n'arrive pas à charger la photo.
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);

    try {
      localStorage.setItem("qualitrack-theme", theme);
    } catch {
      // L'application reste utilisable sans stockage local.
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((current) =>
      current === "light" ? "dark" : "light"
    );
  };

  // Construit l'adresse de la photo depuis le backend.
  const avatarSrc = user?.avatar_url
    ? user.avatar_url.startsWith("http")
      ? user.avatar_url
      : `${API_BASE_URL}${user.avatar_url}`
    : null;

  // Réinitialise l'erreur si l'utilisateur change de photo.
  useEffect(() => {
    setAvatarLoadError(false);
  }, [avatarSrc]);

  // Affiche les initiales si aucune photo n'est disponible.
  const userInitial = (user?.full_name || "U")
    .charAt(0)
    .toUpperCase();

  return (
    <div className="shell">
      <aside className="sidebar">
        <BrandLogo />

        <div className="sidebar-section-label">
          ESPACE DE TRAVAIL
        </div>

        <nav className="nav" aria-label="Navigation principale">
          {links.map(({ to, label, end, icon }) => (
            <NavLink key={to} to={to} end={end}>
              <NavIcon name={icon} />
              <span>{label}</span>
              {to === "/" && <span className="nav-active-dot" />}
            </NavLink>
          ))}

          <div className="sep" />

          <NavLink to="/profile">
            <NavIcon name="profile" />
            <span>Mon profil</span>
          </NavLink>

          <NavLink to="/demo">
            <NavIcon name="results" />
            <span>Démonstration</span>
          </NavLink>

          {user?.role === "admin" && (
            <NavLink to="/admin">
              <NavIcon name="tasks" />
              <span>Administration</span>
            </NavLink>
          )}
        </nav>

        <div className="sidebar-promo">
          <div className="promo-orbit">
            <span />
            <span />
            <span />
          </div>

          <strong>Des données plus fiables.</strong>

          <p>
            Détectez les anomalies et améliorez la qualité de vos données.
          </p>

          <NavLink to="/analyses/new" className="promo-link">
            Lancer une analyse <span aria-hidden="true">↗</span>
          </NavLink>
        </div>

        <div className="sidebar-foot">
          <NavLink
            to="/profile"
            className="user-avatar"
            title="Mon profil"
          >
            {avatarSrc && !avatarLoadError ? (
              <img
                src={avatarSrc}
                alt="Photo de profil"
                onError={() => setAvatarLoadError(true)}
              />
            ) : (
              userInitial
            )}
          </NavLink>

          <div className="user-details">
            <div className="user-name">
              {user?.full_name || "Utilisateur"}
            </div>

            <strong>{user?.email}</strong>
          </div>

          <button
            className="logout-button"
            onClick={logout}
            type="button"
            title="Se déconnecter"
            aria-label="Se déconnecter"
          >
            ↗
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="main-topbar">
          <div className="breadcrumb">
            <span>QualiTrack</span>
            <span className="breadcrumb-separator">/</span>
            <strong>Data Intelligence Workspace</strong>
          </div>

          <div className="topbar-right">
            <span className="topbar-status">
              <span className="status-indicator" />
              Système opérationnel
            </span>

            <span className="topbar-user">
              {user?.full_name || "Utilisateur"}
            </span>

            <button
              type="button"
              className="theme-toggle"
              onClick={toggleTheme}
              aria-label={
                theme === "light"
                  ? "Activer le thème sombre"
                  : "Activer le thème clair"
              }
              title={
                theme === "light"
                  ? "Passer au thème sombre"
                  : "Passer au thème clair"
              }
            >
              {theme === "dark" ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
                </svg>
              ) : (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                </svg>
              )}

              <span>
                {theme === "light" ? "Mode sombre" : "Mode clair"}
              </span>
            </button>
          </div>
        </header>

        <Outlet />
      </main>
    </div>
  );
}
