import { api } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, PageHead, Stat } from "../components/ui";
import { fmtDate } from "../format";
import { usePoll } from "../hooks";
import { useState } from "react";

interface AdminUser { id: number; email: string; full_name: string; role: "user" | "admin"; is_active: boolean; created_at: string; files: number; analyses: number }
interface AdminStats { users: number; files: number; analyses: number; reports: number; running: number; pending: number; failed: number; settings: { max_upload_mb: number; token_minutes: number } }

export default function Admin() {
  const { user: me } = useAuth();
  const { data: users, error, reload } = usePoll(() => api.get<AdminUser[]>("/admin/users"), 10000);
  const { data: stats } = usePoll(() => api.get<AdminStats>("/admin/stats"), 5000);
  const [err, setErr] = useState<string | null>(null);

  const act = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try { await fn(); reload(); } catch (e) { setErr((e as Error).message); }
  };

  return (
    <>
      <PageHead title="Administration" subtitle="Gestion des comptes et état général de la plateforme." />
      <ErrorBox message={error ?? err} />
      {stats && (
        <div className="grid stats">
          <Stat label="Utilisateurs" value={stats.users} />
          <Stat label="Fichiers" value={stats.files} />
          <Stat label="Analyses" value={stats.analyses} hint={`${stats.running} en cours · ${stats.pending} en attente · ${stats.failed} en échec`} />
          <Stat label="Rapports" value={stats.reports} />
        </div>
      )}
      <div className="panel">
        <div className="panel-head"><h2>Utilisateurs</h2>{stats && <span className="muted">Import max. {stats.settings.max_upload_mb} Mo · session {stats.settings.token_minutes / 60} h</span>}</div>
        <div className="table-wrap"><table>
          <thead><tr><th>Utilisateur</th><th>Rôle</th><th className="num">Fichiers</th><th className="num">Analyses</th><th>Inscrit le</th><th>Actions</th></tr></thead>
          <tbody>
            {(users ?? []).map((u) => (
              <tr key={u.id} style={!u.is_active ? { opacity: 0.55 } : undefined}>
                <td><strong>{u.full_name || u.email}</strong><div className="muted">{u.email}</div></td>
                <td><span className={`badge ${u.role === "admin" ? "info" : ""}`}>{u.role === "admin" ? "Administrateur" : "Utilisateur"}</span>{!u.is_active && <span className="badge warn" style={{ marginLeft: 6 }}>Désactivé</span>}</td>
                <td className="num">{u.files}</td><td className="num">{u.analyses}</td><td>{fmtDate(u.created_at)}</td>
                <td>{u.id !== me?.id && (
                  <div className="row">
                    <button className="btn small" onClick={() => act(() => api.patch(`/admin/users/${u.id}`, { role: u.role === "admin" ? "user" : "admin" }))}>{u.role === "admin" ? "Retirer admin" : "Passer admin"}</button>
                    <button className="btn small" onClick={() => act(() => api.patch(`/admin/users/${u.id}`, { is_active: !u.is_active }))}>{u.is_active ? "Désactiver" : "Réactiver"}</button>
                    <button className="btn small danger" onClick={() => confirm(`Supprimer ${u.email} et toutes ses données ?`) && act(() => api.del(`/admin/users/${u.id}`))}>Supprimer</button>
                  </div>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
