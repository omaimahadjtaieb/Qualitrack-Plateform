
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  Line,
  LineChart,
  CartesianGrid,
  XAxis,
  YAxis,
} from "recharts";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Empty, ErrorBox } from "../components/ui";
import { TYPE_LABELS, fmtDate } from "../format";
import { usePoll } from "../hooks";
import type { DashboardData } from "../types";

/* Couleurs utilisées pour distinguer les catégories d'anomalies. */
const CHART_COLORS = [
  "#8067F2",
  "#42C9C5",
  "#FF8B78",
  "#F4C15D",
  "#648FF5",
  "#D77BD8",
];

/* Libellés français pour les statuts d'analyse. */
const STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente",
  RUNNING: "En cours",
  SUCCESS: "Terminées",
  FAILURE: "Échouées",
  CANCELLED: "Annulées",
};

export default function Dashboard() {
  /* Les données sont actualisées automatiquement toutes les 5 secondes. */
  const { data, error, loading } = usePoll(
    () => api.get<DashboardData>("/dashboard"),
    5000
  );

  if (loading && !data) {
    return (
      <div className="dashboard-loading">
        <div className="loading-orbit" />
        <p>Préparation de votre espace de données…</p>
      </div>
    );
  }

  if (!data) return <ErrorBox message={error} />;

  /* Préparation de l'historique pour le graphique. */
  const history = data.score_history.map((item) => ({
    ...item,
    label: `#${item.id}`,
  }));

  /* Préparation des anomalies, triées de la plus fréquente à la moins fréquente. */
  const types = Object.entries(data.anomalies_by_type)
    .map(([key, value]) => ({
      name: TYPE_LABELS[key] ?? key,
      value,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const totalAnomalies = types.reduce((total, item) => total + item.value, 0);

  const running =
    (data.analyses_by_status.RUNNING ?? 0) +
    (data.analyses_by_status.PENDING ?? 0);

  const completed = data.analyses_by_status.SUCCESS ?? 0;
  const failed = data.analyses_by_status.FAILURE ?? 0;

  /* Dernières analyses disponibles dans l'historique des scores. */
  const recentAnalyses = [...data.score_history]
    .reverse()
    .slice(0, 5);

  const averageQuality =
    data.average_quality === null
      ? "—"
      : `${data.average_quality} %`;

  return (
    <div className="dashboard">

      {/* --------------------------------------------------
          BANNIÈRE D'ACCUEIL
         -------------------------------------------------- */}

      <section className="welcome-banner">
        <div className="welcome-content">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            DATA QUALITY MANAGEMENT
          </span>

          <h1>
            Vos données,
            <br />
            <span>en toute confiance.</span>
          </h1>

          <p>
            Analysez, détectez et améliorez la qualité de vos données
            depuis un seul espace de travail.
          </p>

          <div className="welcome-actions">
            <Link className="welcome-button" to="/files">
              Importer un fichier <span aria-hidden="true">↗</span>
            </Link>
            <Link className="welcome-secondary" to="/analyses/new">
              Nouvelle analyse
            </Link>
          </div>
        </div>

        <div className="welcome-visual" aria-hidden="true">
          <div className="visual-ring visual-ring-one" />
          <div className="visual-ring visual-ring-two" />
          <div className="visual-ring visual-ring-three" />
          <div className="visual-core">
            <svg viewBox="0 0 100 100" fill="none">
              <path
                d="M50 10a40 40 0 1 0 27 69"
                stroke="url(#welcome-gradient)"
                strokeWidth="9"
                strokeLinecap="round"
              />
              <path
                d="m42 49 12 12 29-34"
                stroke="#B7F34A"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <defs>
                <linearGradient id="welcome-gradient" x1="10" y1="10" x2="90" y2="90">
                  <stop stopColor="#55DFDE" />
                  <stop offset=".55" stopColor="#718AFF" />
                  <stop offset="1" stopColor="#B58AFF" />
                </linearGradient>
              </defs>
            </svg>
          </div>
          <span className="visual-tag visual-tag-top">DATA CHECK</span>
          <span className="visual-tag visual-tag-bottom">QUALITY FIRST</span>
          <span className="visual-spark spark-one">✳</span>
          <span className="visual-spark spark-two">✦</span>
        </div>

        <div className="banner-index">01 / DATA OVERVIEW</div>
      </section>

      {/* --------------------------------------------------
          TITRE ET INDICATEURS
         -------------------------------------------------- */}

      <div className="section-heading">
        <div>
          <span className="section-kicker">VUE D'ENSEMBLE</span>
          <h2>Votre activité en un coup d'œil</h2>
        </div>
        <span className="live-label">
          <span className="status-indicator" />
          Actualisation automatique
        </span>
      </div>

      <section className="dashboard-stats">
        <article className="metric-card metric-purple">
          <div className="metric-top">
            <span className="metric-label">Qualité moyenne</span>
            <span className="metric-icon">◈</span>
          </div>
          <div className="metric-value">{averageQuality}</div>
          <div className="metric-bottom">
            <span>Sur les analyses terminées</span>
            <span className="metric-decoration">01</span>
          </div>
          <div className="metric-shape" />
        </article>

        <article className="metric-card metric-cyan">
          <div className="metric-top">
            <span className="metric-label">Fichiers actifs</span>
            <span className="metric-icon">▤</span>
          </div>
          <div className="metric-value">{data.files}</div>
          <div className="metric-bottom">
            <span>Fichiers disponibles</span>
            <span className="metric-decoration">02</span>
          </div>
          <div className="metric-shape" />
        </article>

        <article className="metric-card metric-orange">
          <div className="metric-top">
            <span className="metric-label">Analyses réalisées</span>
            <span className="metric-icon">⌁</span>
          </div>
          <div className="metric-value">{data.analyses_total}</div>
          <div className="metric-bottom">
            <span>{running} en attente ou en cours</span>
            <span className="metric-decoration">03</span>
          </div>
          <div className="metric-shape" />
        </article>

        <article className="metric-card metric-green">
          <div className="metric-top">
            <span className="metric-label">Rapports prêts</span>
            <span className="metric-icon">▧</span>
          </div>
          <div className="metric-value">{data.reports}</div>
          <div className="metric-bottom">
            <span>Rapports disponibles</span>
            <span className="metric-decoration">04</span>
          </div>
          <div className="metric-shape" />
        </article>
      </section>

      {/* --------------------------------------------------
          GRAPHIQUES
         -------------------------------------------------- */}

      <section className="dashboard-charts">

        <article className="dashboard-card quality-card">
          <div className="card-heading">
            <div>
              <span className="section-kicker">PERFORMANCE</span>
              <h3>Évolution de la qualité</h3>
              <p>Score des analyses enregistrées</p>
            </div>
            <span className="chart-symbol chart-symbol-purple">↗</span>
          </div>

          {history.length === 0 ? (
            <div className="chart-empty">
              Aucune donnée disponible pour le moment.
            </div>
          ) : (
            <div className="line-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={history}
                  margin={{ top: 15, right: 12, left: -18, bottom: 2 }}
                >
                  <CartesianGrid
                    stroke="var(--chart-grid)"
                    strokeDasharray="4 5"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--chart-text)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    unit="%"
                    tick={{ fill: "var(--chart-text)", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--line)",
                      borderRadius: 12,
                      color: "var(--text)",
                    }}
                    formatter={(value) => [`${value} %`, "Score"]}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.filename ?? ""
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#8067F2"
                    strokeWidth={3}
                    dot={{ r: 4, fill: "#8067F2", strokeWidth: 2, stroke: "var(--surface)" }}
                    activeDot={{ r: 7, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="chart-footnote">
            <span className="legend-dot purple-dot" />
            Score de qualité en pourcentage
          </div>
        </article>

        <article className="dashboard-card anomaly-card">
          <div className="card-heading">
            <div>
              <span className="section-kicker">CONTRÔLE DES DONNÉES</span>
              <h3>Répartition des anomalies</h3>
              <p>Nombre d'anomalies par catégorie</p>
            </div>
            <span className="chart-symbol chart-symbol-cyan">◉</span>
          </div>

          {totalAnomalies === 0 ? (
            <div className="chart-empty">
              Aucune anomalie enregistrée.
            </div>
          ) : (
            <div className="anomaly-content">
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={types}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius="64%"
                      outerRadius="88%"
                      paddingAngle={3}
                      stroke="none"
                    >
                      {types.map((item, index) => (
                        <Cell
                          key={item.name}
                          fill={CHART_COLORS[index % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "var(--surface)",
                        border: "1px solid var(--line)",
                        borderRadius: 12,
                        color: "var(--text)",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <strong>{totalAnomalies}</strong>
                  <span>Anomalies</span>
                </div>
              </div>

              <div className="anomaly-legend">
                {types.slice(0, 6).map((item, index) => (
                  <div className="legend-row" key={item.name}>
                    <span
                      className="legend-dot"
                      style={{
                        background: CHART_COLORS[index % CHART_COLORS.length],
                      }}
                    />
                    <span className="legend-name">{item.name}</span>
                    <strong>{item.value}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </article>
      </section>

      {/* --------------------------------------------------
          ACTIVITÉ ET ÉTAT DES ANALYSES
         -------------------------------------------------- */}

      <section className="dashboard-bottom">
        <article className="dashboard-card activity-card">
          <div className="card-heading">
            <div>
              <span className="section-kicker">HISTORIQUE</span>
              <h3>Dernières analyses</h3>
            </div>
            <Link className="text-link" to="/results">
              Tout voir <span aria-hidden="true">↗</span>
            </Link>
          </div>

          {recentAnalyses.length === 0 ? (
            <Empty title="Aucune analyse pour le moment">
              <p>Importez un fichier CSV ou Excel pour commencer.</p>
              <p className="empty-action">
                <Link className="btn primary" to="/files">Importer un fichier</Link>
              </p>
            </Empty>
          ) : (
            <div className="activity-list">
              {recentAnalyses.map((item) => (
                <Link
                  className="activity-row"
                  to={`/results/${item.id}`}
                  key={item.id}
                >
                  <span className="activity-file-icon">▤</span>
                  <span className="activity-info">
                    <strong>{item.filename}</strong>
                    <small>{fmtDate(item.date)}</small>
                  </span>
                  <span className="activity-score">{item.score} %</span>
                  <span className="activity-status">
                    <span className="status-dot status-success" />
                    Terminée
                  </span>
                  <span className="activity-arrow">↗</span>
                </Link>
              ))}
            </div>
          )}
        </article>

        <article className="dashboard-card status-card">
          <div className="card-heading">
            <div>
              <span className="section-kicker">SUIVI</span>
              <h3>État des traitements</h3>
            </div>
            <span className="chart-symbol chart-symbol-green">⌘</span>
          </div>

          <div className="status-summary">
            <div className="status-summary-number">{data.analyses_total}</div>
            <span>Analyses au total</span>
          </div>

          <div className="status-list">
            {Object.entries(data.analyses_by_status).map(([status, count]) => (
              <div className="status-row" key={status}>
                <span className={`status-dot status-${status.toLowerCase()}`} />
                <span>{STATUS_LABELS[status] ?? status}</span>
                <strong>{count}</strong>
              </div>
            ))}
          </div>

          <div className="status-highlight">
            <span className="status-indicator" />
            {running > 0
              ? `${running} traitement(s) en attente ou en cours`
              : "Aucun traitement en attente"}
          </div>

          <Link to="/tasks" className="status-link">
            Consulter les traitements <span aria-hidden="true">→</span>
          </Link>
        </article>
      </section>

      {/* Message d'erreur non bloquant si l'actualisation échoue. */}
      {error && (
        <div className="dashboard-refresh-warning" role="status">
          Les données affichées n'ont pas pu être actualisées. La dernière
          version disponible est conservée.
        </div>
      )}
    </div>
  );
}
