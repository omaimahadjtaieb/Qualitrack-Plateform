import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { Bars, ErrorBox, PageHead } from "../components/ui";
import { usePoll } from "../hooks";
import type { DataFile } from "../types";

interface AsyncRes { requests: number; delay_ms: number; sequential_seconds: number; concurrent_seconds: number; speedup: number }
interface ThreadRes { rows: number; io_ms: number; sequential_seconds: number; threaded_seconds: number; speedup: number; same_result: boolean; anomalies: number; threaded_details: { check: string; thread: string; seconds: number; count: number }[] }
interface ProcRes { rows: number; cpu_count: number; iterations: number; runs: { workers: number; seconds: number; speedup: number | null }[] }

function Section({ title, tag, text, children }: { title: string; tag: string; text: string; children: ReactNode }) {
  return (
    <div className="panel">
      <div className="panel-head"><h2>{title}</h2><span className="badge info">{tag}</span></div>
      <p className="muted" style={{ marginBottom: 14, maxWidth: "75ch" }}>{text}</p>
      {children}
    </div>
  );
}

export default function Demo() {
  const { data: files } = usePoll(() => api.get<DataFile[]>("/files?include_archived=false"));
  const [fileId, setFileId] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asyncRes, setAsyncRes] = useState<AsyncRes | null>(null);
  const [threadRes, setThreadRes] = useState<ThreadRes | null>(null);
  const [procRes, setProcRes] = useState<ProcRes | null>(null);
  const [n, setN] = useState(20);
  const [io, setIo] = useState(200);
  const [iters, setIters] = useState(200);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  };

  const filePicker = (
    <div className="field" style={{ maxWidth: 380 }}>
      <label htmlFor="demo-file">Fichier de test</label>
      <select id="demo-file" value={fileId} onChange={(e) => setFileId(e.target.value)}>
        <option value="">Sélectionner…</option>
        {files?.map((f) => <option key={f.id} value={f.id}>{f.filename} — {f.n_rows.toLocaleString("fr-FR")} lignes</option>)}
      </select>
    </div>
  );

  return (
    <>
      <PageHead title="Démonstration des mécanismes" subtitle="Chaque encadré exécute une vraie comparaison sur le serveur et mesure le temps gagné." />
      <ErrorBox message={error} />

      <Section title="Async / Await" tag="FastAPI · SQLAlchemy async"
        text="Le serveur envoie plusieurs requêtes SQL qui attendent la base de données. En asynchrone, elles attendent en même temps au lieu de se suivre : la boucle d'événements reste libre pour les autres utilisateurs.">
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0 }}><label htmlFor="n">Requêtes simultanées</label><input id="n" type="number" min={2} max={40} value={n} onChange={(e) => setN(Number(e.target.value))} /></div>
          <button className="btn primary" disabled={!!busy} onClick={() => run("async", async () => setAsyncRes(await api.get<AsyncRes>(`/benchmark/async?n=${n}&delay_ms=100`)))}>{busy === "async" ? "Mesure…" : "Lancer la mesure"}</button>
        </div>
        {asyncRes && (
          <>
            <Bars unit="s" rows={[{ label: "Une par une", value: asyncRes.sequential_seconds }, { label: "asyncio.gather", value: asyncRes.concurrent_seconds }]} />
            <p style={{ marginTop: 10 }}><strong>{asyncRes.speedup}× plus rapide</strong> pour {asyncRes.requests} requêtes de {asyncRes.delay_ms} ms.</p>
          </>
        )}
      </Section>

      <Section title="Multithreading" tag="threading · ThreadPoolExecutor"
        text="Les quatre contrôles (formats, champs manquants, doublons, valeurs) sont indépendants et tournent dans quatre threads. Le gain est net quand les contrôles attendent des I/O ; la latence simulée représente par exemple la lecture de règles métier distantes. Sans latence, le GIL limite le gain.">
        {filePicker}
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0 }}><label htmlFor="io">Latence I/O par contrôle (ms)</label><input id="io" type="number" min={0} max={2000} step={50} value={io} onChange={(e) => setIo(Number(e.target.value))} /></div>
          <button className="btn primary" disabled={!fileId || !!busy} onClick={() => run("thread", async () => setThreadRes(await api.post<ThreadRes>("/benchmark/threading", { file_id: Number(fileId), io_ms: io })))}>{busy === "thread" ? "Mesure…" : "Lancer la mesure"}</button>
        </div>
        {threadRes && (
          <>
            <Bars unit="s" rows={[{ label: "Séquentiel", value: threadRes.sequential_seconds }, { label: "4 threads", value: threadRes.threaded_seconds }]} />
            <p style={{ marginTop: 10 }}><strong>{threadRes.speedup}× plus rapide</strong> · {threadRes.anomalies.toLocaleString("fr-FR")} anomalies, résultat {threadRes.same_result ? "identique" : "différent"} dans les deux modes.</p>
            <div className="row" style={{ marginTop: 8 }}>{threadRes.threaded_details.map((d) => <span key={d.check} className="thread-chip">{d.thread} → {d.check} ({d.seconds}s)</span>)}</div>
          </>
        )}
      </Section>

      <Section title="Multiprocessing" tag="multiprocessing · ProcessPoolExecutor"
        text="Les statistiques (moyenne, écart-type, intervalle de confiance bootstrap) sont un calcul purement CPU. Il est découpé en lots répartis entre plusieurs processus Python, qui contournent le GIL. Le gain dépend du nombre de cœurs de la machine.">
        {filePicker}
        <div className="row" style={{ alignItems: "flex-end" }}>
          <div className="field" style={{ marginBottom: 0 }}><label htmlFor="it">Rééchantillonnages</label><input id="it" type="number" min={10} max={600} step={50} value={iters} onChange={(e) => setIters(Number(e.target.value))} /></div>
          <button className="btn primary" disabled={!fileId || !!busy} onClick={() => run("proc", async () => setProcRes(await api.post<ProcRes>("/benchmark/multiprocessing", { file_id: Number(fileId), workers: [1, 2, 4], iterations: iters })))}>{busy === "proc" ? "Calcul… (peut prendre un moment)" : "Lancer la mesure"}</button>
        </div>
        {procRes && (
          <>
            <Bars alt unit="s" rows={procRes.runs.map((r) => ({ label: `${r.workers} processus`, value: r.seconds }))} />
            <p style={{ marginTop: 10 }}>Machine du serveur : <strong>{procRes.cpu_count} cœur(s)</strong>. {procRes.cpu_count < 2 ? "Avec un seul cœur, le parallélisme ne peut pas accélérer le calcul : il ajoute seulement le coût de création des processus." : `Meilleur gain : ${Math.max(...procRes.runs.map((r) => r.speedup ?? 0))}×.`}</p>
          </>
        )}
      </Section>

      <Section title="Traitement distribué" tag="Celery · Redis"
        text="Une analyse complète est envoyée dans une file Redis et exécutée par un worker Celery, hors du processus web. Lancez-en une, actualisez ou fermez la page : le statut et le résultat sont retrouvés.">
        <div className="row">
          <Link className="btn primary" to="/analyses/new">Lancer une analyse</Link>
          <Link className="btn" to="/tasks">Suivre les traitements</Link>
        </div>
      </Section>
    </>
  );
}
