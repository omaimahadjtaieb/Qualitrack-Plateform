import { useState } from "react";
import { api } from "../api";
import { Empty, ErrorBox, PageHead, StatusBadge } from "../components/ui";
import { fmtDate, isActive } from "../format";
import { usePoll } from "../hooks";
import type { Analysis, Report } from "../types";

export default function Reports() {
  const { data: reports, error, reload } = usePoll(() => api.get<Report[]>("/reports"), 2500);
  const { data: analyses } = usePoll(() => api.get<Analysis[]>("/analyses?status=SUCCESS"));
  const [analysisId, setAnalysisId] = useState("");
  const [kind, setKind] = useState<"pdf" | "xlsx">("pdf");
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try { await fn(); reload(); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <>
      <PageHead title="Rapports" subtitle="Les rapports sont générés en arrière-plan. Téléchargez-les dès qu'ils sont prêts." />
      <ErrorBox message={error ?? err} />

      <div className="panel">
        <div className="panel-head"><h2>Générer un rapport</h2></div>
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0, minWidth: 260 }}>
            <label htmlFor="an">Analyse</label>
            <select id="an" value={analysisId} onChange={(e) => setAnalysisId(e.target.value)}>
              <option value="">Sélectionner…</option>
              {analyses?.map((a) => <option key={a.id} value={a.id}>#{a.id} — {a.filename} ({a.quality_score} %)</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="kind">Format</label>
            <select id="kind" value={kind} onChange={(e) => setKind(e.target.value as "pdf" | "xlsx")}>
              <option value="pdf">PDF — résumé</option>
              <option value="xlsx">Excel — anomalies détaillées</option>
            </select>
          </div>
          <button className="btn primary" disabled={!analysisId} onClick={() => run(() => api.post("/reports", { analysis_id: Number(analysisId), kind }))}>Générer</button>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head"><h2>Historique des rapports</h2></div>
        {(reports ?? []).length === 0 ? <Empty title="Aucun rapport"><p>Choisissez une analyse terminée ci-dessus.</p></Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Fichier analysé</th><th>Format</th><th>Statut</th><th>Demandé le</th><th>Actions</th></tr></thead>
            <tbody>
              {reports!.map((r) => (
                <tr key={r.id}>
                  <td>{r.filename} <span className="muted">(analyse #{r.analysis_id})</span></td>
                  <td>{r.kind === "pdf" ? "PDF" : "Excel"}</td>
                  <td><StatusBadge status={r.status} />{r.error && <div style={{ color: "var(--fail)" }}>{r.error}</div>}</td>
                  <td>{fmtDate(r.created_at)}</td>
                  <td><div className="row">
                    <button className="btn small primary" disabled={r.status !== "SUCCESS"} onClick={() => run(() => api.download(`/reports/${r.id}/download`, `qualitrack_analyse_${r.analysis_id}.${r.kind}`))}>Télécharger</button>
                    {!isActive(r.status) && <button className="btn small danger" onClick={() => run(() => api.del(`/reports/${r.id}`))}>Supprimer</button>}
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
