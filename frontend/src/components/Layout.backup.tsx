
import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth";

/* ---------------------------------------------------------
   1. LIENS DE NAVIGATION

   On conserve les mêmes routes que dans l'ancienne version.
   Le troisième élément indique si la route doit utiliser end.
   --------------------------------------------------------- */

const links = [
  ["/", "Tableau de bord", true],
  ["/files", "Mes fichiers", false],
  ["/analyses/new", "Nouvelle analyse", false],
  ["/results", "Résultats", false],
  ["/tasks", "Traitements", false],
  ["/reports", "Rapports", false],
] as const;

export default function Layout() {
  /* -------------------------------------------------------
     2. RÉCUPÉRATION DES INFORMATIONS DE L'UTILISATEUR

     useAuth fournit les données du compte et la fonction
     permettant de déconnecter l'utilisateur.
     ------------------------------------------------------- */

  const { user, logout } = useAuth();

  /* -------------------------------------------------------
     3. GESTION DU THÈME

     On récupère le dernier thème choisi dans localStorage.
     Si aucune préférence n'existe, le thème clair est utilisé.

     Le try/catch permet d'éviter une erreur si le navigateur
     bloque l'accès au stockage local.
     ------------------------------------------------------- */

  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      const savedTheme = localStorage.getItem("qualitrack-theme");

      return savedTheme === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  /* -------------------------------------------------------
     4. APPLICATION DU THÈME

     À chaque changement :
     - on ajoute data-theme à la balise HTML ;
     - on enregistre le choix dans localStorage.

     Le fichier CSS utilise cet attribut pour appliquer
     les couleurs du thème correspondant.
     ------------------------------------------------------- */

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);

    try {
      localStorage.setItem("qualitrack-theme", theme);
    } catch {
      // L'application continue de fonctionner si le stockage
      // local n'est pas disponible.
    }
  }, [theme]);

  /* -------------------------------------------------------
     5. FONCTION DE CHANGEMENT DE THÈME

     Si le thème actuel est clair, on passe au sombre.
     Sinon, on revient au thème clair.
     ------------------------------------------------------- */

  const toggleTheme = () => {
    setTheme((currentTheme) =>
      currentTheme === "light" ? "dark" : "light"
    );
  };

  /* -------------------------------------------------------
     6. AFFICHAGE DE LA STRUCTURE GÉNÉRALE
     ------------------------------------------------------- */

  return (
    <div className="shell">
      {/* Navigation latérale de QualiTrack */}
      <aside className="sidebar">

        {/* Identité visuelle et logo */}
        <div className="brand">
          
          <svg
            width="34"
            height="34"
            viewBox="0 0 34 34"
            aria-hidden="true"
          >
            {/* Fond géométrique du logo */}
            <rect
              x="2"
              y="2"
              width="30"
              height="30"
              rx="9"
              fill="#B7F34A"
            />

            {/* Symbole représentant la validation des données */}
            <path
              d="M9 17.5l5 5L25 11"
              fill="none"
              stroke="#17171D"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <span>QualiTrack<span style={{ color: "#B7F34A" }}>.</span></span>
        </div>

        {/* Menu principal */}
        <nav className="nav" aria-label="Navigation principale">

          {/* Génération des liens depuis le tableau links */}
          {links.map(([to, label, end]) => (
            <NavLink
              key={to}
              to={to}
              end={end}
            >
              {label}
            </NavLink>
          ))}

          {/* Séparateur entre les fonctionnalités principales
              et les fonctionnalités complémentaires */}
          <div className="sep" />

          {/* Page de démonstration */}
          <NavLink to="/demo">
            Démonstration
          </NavLink>

          {/* La page d'administration est visible uniquement
              pour les utilisateurs ayant le rôle admin */}
          {user?.role === "admin" && (
            <NavLink to="/admin">
              Administration
            </NavLink>
          )}

        </nav>

        {/* Informations du compte et déconnexion */}
        <div className="sidebar-foot">

          <div>
            <div>{user?.full_name || "Utilisateur"}</div>

            <strong>{user?.email}</strong>
          </div>

          {/* On conserve la fonction logout existante */}
          <button
            className="btn small ghost-light"
            onClick={logout}
          >
            Se déconnecter
          </button>

        </div>
      </aside>

      {/* Zone principale : les différentes pages s'affichent
          ici grâce au composant Outlet de React Router */}
      <main className="main">

        {/* Barre supérieure */}
        <header className="main-topbar">

          <div className="topbar-label">
            QualiTrack / Data Quality Workspace
          </div>

          <div className="topbar-right">

            {/* Nom de l'utilisateur connecté */}
            <span className="topbar-user">
              {user?.full_name || "Utilisateur"}
            </span>

            {/* Bouton permettant de basculer entre les thèmes */}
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

              {/* Icône du soleil lorsque le thème est sombre */}
              {theme === "dark" ? (
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
                </svg>
              ) : (
                /* Icône de la lune lorsque le thème est clair */
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                </svg>
              )}

              {theme === "light" ? "Mode sombre" : "Mode clair"}

            </button>
          </div>
        </header>

        {/* Affichage de la page correspondant à la route actuelle */}
        <Outlet />

      </main>
    </div>
  );
}
