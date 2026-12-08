import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Empty, ErrorBox, PageHead } from "../components/ui";
import { usePoll } from "../hooks";
import type { AnalysisParams, DataFile, NumericRule } from "../types";

function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function NewAnalysis() {
  const nav = useNavigate();
  const [qs] = useSearchParams();
  const { data: files } = usePoll(() => api.get<DataFile[]>("/files?include_archived=false"));
  const [fileId, setFileId] = useState<number | null>(qs.get("file") ? Number(qs.get("file")) : null);
  const [params, setParams] = useState<AnalysisParams | null>(null);
  const [allowedText, setAllowedText] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const file = files?.find((f) => f.id === fileId);

  useEffect(() => {
    if (!fileId) return setParams(null);
    setParams(null);
    api.get<AnalysisParams>(`/files/${fileId}/suggest`)
      .then((p) => {
        setParams(p);
        setAllowedText(Object.fromEntries(Object.entries(p.allowed_values).map(([k, v]) => [k, v.join(", ")])));
      })
      .catch((e) => setError((e as Error).message));
  }, [fileId]);

  if (files && files.length === 0) {
    return (
      <>
        <PageHead title="Nouvelle analyse" />
        <div className="panel"><Empty title="Aucun fichier à analyser"><p>Importez d'abord un fichier dans « Mes fichiers ».</p></Empty></div>
      </>
    );
  }

  const setRule = (col: string, patch: Partial<NumericRule> | null) => {
    if (!params) return;
    const rest = params.numeric_rules.filter((r) => r.column !== col);
    const current = params.numeric_rules.find((r) => r.column === col);
    setParams({ ...params, numeric_rules: patch === null ? rest : [...rest, { column: col, min: null, max: null, allow_zero: true, ...current, ...patch }] });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!fileId || !params) return;
    setBusy(true);
    setError(null);
    const allowed: Record<string, string[]> = {};
    for (const [col, txt] of Object.entries(allowedText)) {
      const vals = txt.split(",").map((s) => s.trim()).filter(Boolean);
      if (vals.length) allowed[col] = vals;
    }
    try {
      await api.post("/analyses", { file_id: fileId, params: { ...params, allowed_values: allowed } });
      nav("/tasks");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const textColumns = file ? file.columns.filter((c) => !params?.numeric_columns.includes(c)) : [];

  return (
    <>
      <PageHead title="Nouvelle analyse" subtitle="Choisissez un fichier et ajustez les contrôles. Les règles sont proposées automatiquement d'après le contenu du fichier." />
      <ErrorBox message={error} />
      <form onSubmit={submit}>
        <div className="panel">
          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="file">Fichier à analyser</label>
            <select id="file" value={fileId ?? ""} onChange={(e) => setFileId(e.target.value ? Number(e.target.value) : null)} required>
              <option value="">Sélectionner…</option>
              {files?.map((f) => <option key={f.id} value={f.id}>{f.filename} — {f.n_rows.toLocaleString("fr-FR")} lignes</option>)}
            </select>
          </div>
        </div>

        {fileId && !params && !error && <p className="muted" style={{ marginTop: 18 }}>Analyse du fichier pour proposer des règles…</p>}

        {file && params && (
          <>
            <div className="panel">
              <h2>Champs obligatoires</h2>
              <p className="help muted" style={{ margin: "4px 0 12px" }}>Une cellule vide dans ces colonnes est une anomalie.</p>
              <div className="checks">
                {file.columns.map((c) => (
                  <label key={c}><input type="checkbox" checked={params.required_columns.includes(c)}
                    onChange={() => setParams({ ...params, required_columns: toggle(params.required_columns, c) })} />{c}</label>
                ))}
              </div>
            </div>

            <div className="panel">
              <h2>Détection des doublons</h2>
              <p className="help muted" style={{ margin: "4px 0 12px" }}>Deux lignes sont des doublons si elles ont les mêmes valeurs dans toutes les colonnes cochées.</p>
              <div className="checks">
                {file.columns.map((c) => (
                  <label key={c}><input type="checkbox" checked={params.unique_columns.includes(c)}
                    onChange={() => setParams({ ...params, unique_columns: toggle(params.unique_columns, c) })} />{c}</label>
                ))}
              </div>
            </div>

            <div className="panel">
              <h2>Colonnes numériques</h2>
              <p className="help muted" style={{ margin: "4px 0 12px" }}>Le format est vérifié, les statistiques sont calculées, et vous pouvez imposer des bornes.</p>
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Numérique</th><th>Colonne</th><th>Minimum</th><th>Maximum</th><th>Zéro autorisé</th></tr></thead>
                  <tbody>
                    {file.columns.map((c) => {
                      const isNum = params.numeric_columns.includes(c);
                      const rule = params.numeric_rules.find((r) => r.column === c);
                      return (
                        <tr key={c}>
                          <td><input type="checkbox" aria-label={`${c} est numérique`} checked={isNum} onChange={() => {
                            setParams({ ...params, numeric_columns: toggle(params.numeric_columns, c), numeric_rules: params.numeric_rules.filter((r) => r.column !== c || !isNum) });
                          }} /></td>
                          <td>{c}</td>
                          <td><input type="number" disabled={!isNum} step="any" aria-label={`Minimum de ${c}`} value={rule?.min ?? ""}
                            onChange={(e) => setRule(c, { min: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                          <td><input type="number" disabled={!isNum} step="any" aria-label={`Maximum de ${c}`} value={rule?.max ?? ""}
                            onChange={(e) => setRule(c, { max: e.target.value === "" ? null : Number(e.target.value) })} /></td>
                          <td><input type="checkbox" disabled={!isNum || !rule} aria-label={`Zéro autorisé pour ${c}`} checked={rule?.allow_zero ?? true}
                            onChange={(e) => setRule(c, { allow_zero: e.target.checked })} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {textColumns.length > 0 && (
              <div className="panel">
                <h2>Valeurs autorisées (optionnel)</h2>
                <p className="help muted" style={{ margin: "4px 0 12px" }}>Séparez les valeurs par des virgules. Toute autre valeur sera signalée comme incohérente. Laissez vide pour ne pas contrôler.</p>
                <div className="grid cols-2">
                  {textColumns.map((c) => (
                    <div className="field" key={c} style={{ marginBottom: 0 }}>
                      <label htmlFor={`av-${c}`}>{c}</label>
                      <input id={`av-${c}`} type="text" value={allowedText[c] ?? ""} placeholder="ex. Conforme, Non conforme"
                        onChange={(e) => setAllowedText({ ...allowedText, [c]: e.target.value })} />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="panel">
              <h2>Calcul parallèle</h2>
              <div className="row" style={{ marginTop: 12, alignItems: "flex-start", gap: 28 }}>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="workers">Processus (multiprocessing)</label>
                  <input id="workers" type="number" min={1} max={8} value={params.workers} onChange={(e) => setParams({ ...params, workers: Number(e.target.value) })} />
                  <span className="help">Nombre de processus pour les statistiques.</span>
                </div>
                <div className="field" style={{ marginBottom: 0 }}>
                  <label htmlFor="iters">Rééchantillonnages bootstrap</label>
                  <input id="iters" type="number" min={0} max={1000} step={10} value={params.bootstrap_iterations}
                    onChange={(e) => setParams({ ...params, bootstrap_iterations: Number(e.target.value) })} />
                  <span className="help">Plus élevé = intervalle plus précis, calcul plus long.</span>
                </div>
              </div>
            </div>

            <div className="row" style={{ marginTop: 20 }}>
              <button className="btn primary" disabled={busy}>{busy ? "Envoi…" : "Lancer l'analyse"}</button>
              <span className="muted">L'analyse s'exécute en arrière-plan : vous pouvez quitter la page.</span>
            </div>
          </>
        )}
      </form>
    </>
  );
}
