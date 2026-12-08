import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { Empty, ErrorBox, Gauge, PageHead, Progress, Stat, StatusBadge } from "../components/ui";
import { TYPE_LABELS, fmtDate, fmtDuration, fmtNum, isActive } from "../format";
import { usePoll } from "../hooks";
import type { Analysis, Anomaly } from "../types";

export default function Results() {
  const { id } = useParams();
  return id ? <Detail id={Number(id)} /> : <List />;
}

/* ------------------------------------------------------------------ liste + comparaison */
function List() {
  const { data, error, loading } = usePoll(() => api.get<Analysis[]>("/analyses?status=SUCCESS"));
  const [selected, setSelected] = useState<number[]>([]);
  const chosen = (data ?? []).filter((a) => selected.includes(a.id));
  const toggle = (id: number) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 6 ? [...s, id] : s));

  return (
    <>
      <PageHead title="Résultats" subtitle="Analyses terminées. Cochez-en plusieurs pour les comparer." />
      <ErrorBox message={error} />
      {loading && !data ? <p>Chargement…</p> : (data ?? []).length === 0 ? (
        <div className="panel"><Empty title="Aucun résultat"><p>Lancez une analyse depuis <Link to="/analyses/new">Nouvelle analyse</Link>.</p></Empty></div>
      ) : (
        <>
          <div className="panel">
            <div className="table-wrap">
              <table>
                <thead><tr><th>Comparer</th><th>Fichier</th><th>Date</th><th className="num">Lignes</th><th className="num">Anomalies</th><th className="num">Score</th><th /></tr></thead>
                <tbody>
                  {data!.map((a) => (
                    <tr key={a.id}>
                      <td><input type="checkbox" aria-label={`Comparer l'analyse ${a.id}`} checked={selected.includes(a.id)} onChange={() => toggle(a.id)} /></td>
                      <td><strong>{a.filename}</strong> <span className="muted">analyse #{a.id}</span></td>
                      <td>{fmtDate(a.finished_at)}</td>
                      <td className="num">{fmtNum(a.result?.total_rows, 0)}</td>
                      <td className="num">{fmtNum(a.result?.anomalies_count, 0)}</td>
                      <td className="num"><strong>{a.quality_score} %</strong></td>
                      <td><Link className="btn small" to={`/results/${a.id}`}>Détails</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {chosen.length >= 2 && (
            <div className="panel">
              <div className="panel-head"><h2>Comparaison de {chosen.length} analyses</h2></div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Indicateur</th>{chosen.map((a) => <th key={a.id} className="num">{a.filename} (#{a.id})</th>)}</tr>
                  </thead>
                  <tbody>
                    <tr><td>Score de qualité</td>{chosen.map((a) => <td key={a.id} className="num"><strong>{a.quality_score} %</strong></td>)}</tr>
                    <tr><td>Lignes analysées</td>{chosen.map((a) => <td key={a.id} className="num">{fmtNum(a.result?.total_rows, 0)}</td>)}</tr>
                    <tr><td>Lignes conformes</td>{chosen.map((a) => <td key={a.id} className="num">{fmtNum(a.result?.conforming_rows, 0)}</td>)}</tr>
                    <tr><td>Anomalies</td>{chosen.map((a) => <td key={a.id} className="num">{fmtNum(a.result?.anomalies_count, 0)}</td>)}</tr>
                    {Object.keys(TYPE_LABELS).map((t) => (
                      <tr key={t}><td className="muted">· {TYPE_LABELS[t]}</td>{chosen.map((a) => <td key={a.id} className="num">{fmtNum(a.result?.anomalies_by_type[t] ?? 0, 0)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ détail d'une analyse */
function Detail({ id }: { id: number }) {
  const nav = useNavigate();
  const [page, setPage] = useState(1);
  const [type, setType] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const { data: a, error } = usePoll(() => api.get<Analysis>(`/analyses/${id}`), 2000, [id]);
  const done = a?.status === "SUCCESS";
  const { data: anomalies } = usePoll<{ total: number; items: Anomaly[] } | null>(
    () => (done ? api.get<{ total: number; items: Anomaly[] }>(`/analyses/${id}/anomalies?page=${page}&size=25${type ? `&type=${type}` : ""}`) : Promise.resolve(null)),
    0, [id, done, page, type],
  );

  if (error) return <ErrorBox message={error} />;
  if (!a) return <p>Chargement…</p>;

  const requestReport = async (kind: "pdf" | "xlsx") => {
    try {
      await api.post("/reports", { analysis_id: id, kind });
      setMsg(`Rapport ${kind === "pdf" ? "PDF" : "Excel"} demandé. Il est généré en arrière-plan : retrouvez-le dans Rapports.`);
    } catch (e) { setMsg((e as Error).message); }
  };

  const head = (
    <PageHead title={a.filename} subtitle={`Analyse #${a.id} · ${fmtDate(a.created_at)}`}>
      <Link className="btn" to="/results">Retour</Link>
      {done && <button className="btn" onClick={() => requestReport("pdf")}>Rapport PDF</button>}
      {done && <button className="btn" onClick={() => requestReport("xlsx")}>Export Excel</button>}
    </PageHead>
  );

  if (isActive(a.status)) {
    return (<>{head}<div className="panel"><div className="row"><StatusBadge status={a.status} /></div><div style={{ maxWidth: 420, marginTop: 14 }}><Progress value={a.progress} status={a.status} step={a.step} /></div><p className="muted" style={{ marginTop: 12 }}>Le traitement continue même si vous quittez cette page.</p></div></>);
  }
  if (!a.result) {
    return (<>{head}<div className="panel"><StatusBadge status={a.status} />{a.error && <div className="alert error" style={{ marginTop: 14 }}>{a.error}</div>}<p style={{ marginTop: 12 }}><button className="btn" onClick={() => nav("/tasks")}>Voir les traitements</button></p></div></>);
  }

  const r = a.result;
  const byType = Object.entries(r.anomalies_by_type).map(([k, v]) => ({ key: k, name: TYPE_LABELS[k] ?? k, value: v })).sort((x, y) => y.value - x.value);
  const total = anomalies?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / 25));

  return (
    <>
      {head}
      {msg && <div className="alert info" role="status">{msg}</div>}

      <div className="panel">
        <div className="verdict">
          <Gauge value={r.conformity_pct} />
          <div className="grid stats" style={{ flex: 1, minWidth: 260 }}>
            <Stat label="Lignes analysées" value={fmtNum(r.total_rows, 0)} />
            <Stat label="Lignes conformes" value={fmtNum(r.conforming_rows, 0)} />
            <Stat label="Lignes en anomalie" value={fmtNum(r.anomalous_rows, 0)} />
            <Stat label="Anomalies détectées" value={fmtNum(r.anomalies_count, 0)} hint={r.truncated ? "liste tronquée à 50 000" : undefined} />
          </div>
        </div>
        <p className="muted" style={{ marginTop: 12 }}>Repères sur la jauge : 80 % et 95 %. Terminé en {fmtDuration(a.started_at, a.finished_at)}.</p>
      </div>

      <div className="grid cols-2">
        <div className="panel">
          <div className="panel-head"><h2>Répartition des anomalies</h2></div>
          {byType.length === 0 ? <Empty title="Aucune anomalie">Toutes les lignes sont conformes.</Empty> : (
            <ResponsiveContainer width="100%" height={Math.max(180, byType.length * 42)}>
              <BarChart data={byType} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid stroke="#e3eaec" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" name="Anomalies" fill="#c2410c" radius={[0, 3, 3, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="panel">
          <div className="panel-head"><h2>Statistiques numériques</h2></div>
          {Object.keys(r.statistics).length === 0 ? <Empty title="Aucune colonne numérique" /> : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Colonne</th><th className="num">Moyenne</th><th className="num">Écart-type</th><th className="num">Min</th><th className="num">Max</th><th className="num">IC 95 %</th></tr></thead>
                <tbody>
                  {Object.entries(r.statistics).map(([col, s]) => (
                    <tr key={col}>
                      <td><strong>{col}</strong><div className="muted">{fmtNum(s.count, 0)} valeurs</div></td>
                      <td className="num">{fmtNum(s.mean)}</td><td className="num">{fmtNum(s.std)}</td>
                      <td className="num">{fmtNum(s.min)}</td><td className="num">{fmtNum(s.max)}</td>
                      <td className="num">{s.ci_low === null ? "—" : `${fmtNum(s.ci_low)} – ${fmtNum(s.ci_high)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Comment l'analyse a été exécutée</h2></div>
        <div className="grid cols-2">
          <div>
            <h3>Contrôles — {r.timings.checks_mode === "threads" ? "multithreading" : "séquentiel"} · {r.timings.checks_seconds} s</h3>
            <div className="table-wrap"><table>
              <tbody>
                {r.timings.checks_details.map((d) => (
                  <tr key={d.check}><td>{d.check.replace("_", " ")}</td><td><span className="thread-chip">{d.thread}</span></td><td className="num">{d.count} anomalies</td><td className="num mono">{d.seconds} s</td></tr>
                ))}
              </tbody>
            </table></div>
          </div>
          <div>
            <h3>Statistiques — multiprocessing · {r.timings.stats_seconds} s</h3>
            <p className="muted" style={{ marginTop: 6 }}>Calcul réparti sur {r.timings.stats_workers} processus. Tâche Celery <span className="mono">{a.celery_task_id?.slice(0, 8)}</span> exécutée par un worker via Redis.</p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">
          <h2>Anomalies détectées</h2>
          <select aria-label="Filtrer par type" style={{ width: "auto" }} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }}>
            <option value="">Tous les types</option>
            {byType.map((t) => <option key={t.key} value={t.key}>{t.name} ({t.value})</option>)}
          </select>
        </div>
        {!anomalies || anomalies.items.length === 0 ? <Empty title="Aucune anomalie à afficher" /> : (
          <>
            <div className="table-wrap"><table>
              <thead><tr><th className="num">Ligne</th><th>Colonne</th><th>Type</th><th>Message</th><th>Valeur</th></tr></thead>
              <tbody>
                {anomalies.items.map((x) => (
                  <tr key={x.id}><td className="num mono">{x.row_number}</td><td className="truncate">{x.column}</td>
                    <td><span className="badge fail">{TYPE_LABELS[x.type] ?? x.type}</span></td><td>{x.message}</td><td className="mono truncate">{x.value || "—"}</td></tr>
                ))}
              </tbody>
            </table></div>
            <div className="pager">
              <span className="muted">{total.toLocaleString("fr-FR")} anomalies · page {page} / {pages}</span>
              <button className="btn small" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
              <button className="btn small" disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
