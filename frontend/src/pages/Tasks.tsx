import { Link } from "react-router-dom";
import { api } from "../api";
import { Empty, ErrorBox, PageHead, Progress, StatusBadge } from "../components/ui";
import { fmtDate, fmtDuration, isActive } from "../format";
import { usePoll } from "../hooks";
import type { Analysis, Report } from "../types";

export default function Tasks() {
  const { data: analyses, error, reload } = usePoll(() => api.get<Analysis[]>("/analyses"), 2000);
  const { data: reports } = usePoll(() => api.get<Report[]>("/reports"), 2000);
  const active = (analyses ?? []).some((a) => isActive(a.status)) || (reports ?? []).some((r) => isActive(r.status));

  const act = async (fn: () => Promise<unknown>) => { try { await fn(); reload(); } catch { /* affiché au prochain rafraîchissement */ } };

  return (
    <>
      <PageHead title="Traitements" subtitle="Suivi des tâches exécutées en arrière-plan par les workers Celery. La page se met à jour automatiquement.">
        {active && <span className="badge info"><span className="dot pulse" />Actualisation en direct</span>}
        <a className="btn" href={`${location.protocol}//${location.hostname}:5555`} target="_blank" rel="noreferrer">Ouvrir Flower</a>
      </PageHead>
      <ErrorBox message={error} />

      <div className="panel">
        <div className="panel-head"><h2>Analyses</h2></div>
        {(analyses ?? []).length === 0 ? <Empty title="Aucun traitement"><p>Lancez une analyse depuis <Link to="/analyses/new">Nouvelle analyse</Link>.</p></Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Analyse</th><th>Statut</th><th>Progression</th><th>Démarrée</th><th>Durée</th><th>Tâche Celery</th><th>Actions</th></tr></thead>
            <tbody>
              {analyses!.map((a) => (
                <tr key={a.id}>
                  <td><strong>{a.filename}</strong><div className="muted">#{a.id}</div></td>
                  <td><StatusBadge status={a.status} />{a.error && <div className="muted truncate" title={a.error} style={{ marginTop: 4, color: "var(--fail)" }}>{a.error}</div>}</td>
                  <td><Progress value={a.progress} status={a.status} step={a.step} /></td>
                  <td>{fmtDate(a.started_at ?? a.created_at)}</td>
                  <td>{fmtDuration(a.started_at, a.finished_at)}</td>
                  <td className="mono muted">{a.celery_task_id?.slice(0, 8) ?? "—"}</td>
                  <td><div className="row">
                    {a.status === "SUCCESS" && <Link className="btn small" to={`/results/${a.id}`}>Résultats</Link>}
                    {isActive(a.status) && <button className="btn small" onClick={() => act(() => api.post(`/analyses/${a.id}/cancel`))}>Annuler</button>}
                    {(a.status === "FAILURE" || a.status === "CANCELLED") && <button className="btn small" onClick={() => act(() => api.post(`/analyses/${a.id}/retry`))}>Relancer</button>}
                    {!isActive(a.status) && <button className="btn small danger" onClick={() => act(() => api.del(`/analyses/${a.id}`))}>Supprimer</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Génération de rapports</h2></div>
        {(reports ?? []).length === 0 ? <p className="muted">Aucun rapport demandé.</p> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Rapport</th><th>Format</th><th>Statut</th><th>Demandé</th><th>Durée</th></tr></thead>
            <tbody>
              {reports!.map((r) => (
                <tr key={r.id}><td>{r.filename} <span className="muted">(analyse #{r.analysis_id})</span></td><td>{r.kind.toUpperCase()}</td>
                  <td><StatusBadge status={r.status} />{r.error && <div className="muted" style={{ color: "var(--fail)" }}>{r.error}</div>}</td>
                  <td>{fmtDate(r.created_at)}</td><td>{fmtDuration(r.created_at, r.finished_at)}</td></tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
