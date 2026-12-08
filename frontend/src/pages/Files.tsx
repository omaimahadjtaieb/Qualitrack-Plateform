import { Fragment, useRef, useState, type DragEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { Empty, ErrorBox, PageHead } from "../components/ui";
import { fmtDate, fmtSize } from "../format";
import { usePoll } from "../hooks";
import type { DataFile } from "../types";

interface Preview { columns: string[]; rows: string[][] }

export default function Files() {
  const nav = useNavigate();
  const { data: files, error, reload } = usePoll(() => api.get<DataFile[]>("/files"));
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [over, setOver] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [preview, setPreview] = useState<{ id: number; data: Preview } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    setMsg(null);
    try {
      for (const f of Array.from(list)) await api.upload<DataFile>("/files", f);
      setMsg({ kind: "ok", text: list.length > 1 ? `${list.length} fichiers importés.` : `« ${list[0].name} » importé.` });
      reload();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    upload(e.dataTransfer.files);
  };

  const togglePreview = async (f: DataFile) => {
    if (preview?.id === f.id) return setPreview(null);
    try {
      setPreview({ id: f.id, data: await api.get<Preview>(`/files/${f.id}/preview`) });
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    }
  };

  const act = async (fn: () => Promise<unknown>) => {
    try { await fn(); reload(); } catch (e) { setMsg({ kind: "error", text: (e as Error).message }); }
  };

  const visible = (files ?? []).filter((f) => showArchived || f.status === "active");

  return (
    <>
      <PageHead title="Mes fichiers" subtitle="Importez vos fichiers CSV ou Excel, consultez l'historique des imports et lancez des analyses." />
      <ErrorBox message={error} />
      {msg && <div className={`alert ${msg.kind}`} role="status">{msg.text}</div>}

      <div className={`dropzone ${over ? "over" : ""}`} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
        role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && input.current?.click()}>
        <strong>{uploading ? "Import en cours…" : "Déposez vos fichiers ici ou cliquez pour parcourir"}</strong>
        <span className="muted">Formats acceptés : .csv, .xlsx, .xls — 50 Mo maximum</span>
        <input ref={input} type="file" hidden multiple accept=".csv,.xlsx,.xls" onChange={(e) => upload(e.target.files)} />
      </div>

      <div className="panel" style={{ marginTop: 18 }}>
        <div className="panel-head">
          <h2>Historique des imports</h2>
          <label className="row" style={{ fontWeight: 500 }}>
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Afficher les archivés
          </label>
        </div>
        {visible.length === 0 ? (
          <Empty title="Aucun fichier"><p>Importez votre premier fichier avec la zone ci-dessus. Un exemple est fourni dans <span className="mono">sample_data/</span>.</p></Empty>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Fichier</th><th className="num">Lignes</th><th className="num">Colonnes</th><th className="num">Taille</th><th>Importé le</th><th>Actions</th></tr></thead>
              <tbody>
                {visible.map((f) => (
                  <Fragment key={f.id}>
                    <tr style={f.status === "archived" ? { opacity: 0.6 } : undefined}>
                      <td><strong>{f.filename}</strong>{f.status === "archived" && <span className="badge warn" style={{ marginLeft: 8 }}>Archivé</span>}</td>
                      <td className="num">{f.n_rows.toLocaleString("fr-FR")}</td>
                      <td className="num">{f.n_columns}</td>
                      <td className="num">{fmtSize(f.size_bytes)}</td>
                      <td>{fmtDate(f.created_at)}</td>
                      <td>
                        <div className="row">
                          {f.status === "active" && <button className="btn small primary" onClick={() => nav(`/analyses/new?file=${f.id}`)}>Analyser</button>}
                          <button className="btn small" onClick={() => togglePreview(f)}>{preview?.id === f.id ? "Masquer" : "Aperçu"}</button>
                          <button className="btn small" onClick={() => act(() => api.patch(`/files/${f.id}`, { status: f.status === "active" ? "archived" : "active" }))}>
                            {f.status === "active" ? "Archiver" : "Restaurer"}
                          </button>
                          <button className="btn small danger" onClick={() => confirm(`Supprimer « ${f.filename} » et ses analyses ?`) && act(() => api.del(`/files/${f.id}`))}>Supprimer</button>
                        </div>
                      </td>
                    </tr>
                    {preview?.id === f.id && (
                      <tr key={`p${f.id}`}>
                        <td colSpan={6} style={{ background: "#f6f9fa" }}>
                          <div className="table-wrap">
                            <table>
                              <thead><tr>{preview.data.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
                              <tbody>{preview.data.rows.map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j}>{v}</td>)}</tr>)}</tbody>
                            </table>
                          </div>
                          <p className="muted" style={{ padding: "8px 12px" }}>15 premières lignes.</p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <p className="muted" style={{ marginTop: 14 }}>Les résultats d'un fichier sont dans <Link to="/results">Résultats</Link>.</p>
    </>
  );
}
