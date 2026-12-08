import type { ReactNode } from "react";
import { STATUS_LABELS } from "../format";
import type { Status } from "../types";

export function PageHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      {hint && <div className="hint">{hint}</div>}
    </div>
  );
}

export function StatusBadge({ status }: { status: Status }) {
  const cls = status === "SUCCESS" ? "pass" : status === "FAILURE" ? "fail" : status === "RUNNING" ? "info" : status === "CANCELLED" ? "warn" : "";
  return (
    <span className={`badge ${cls}`}>
      <span className={`dot ${status === "RUNNING" || status === "PENDING" ? "pulse" : ""}`} />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function Progress({ value, status, step }: { value: number; status?: Status; step?: string }) {
  const cls = status === "SUCCESS" ? "done" : status === "FAILURE" ? "bad" : "";
  return (
    <div className="progress-cell">
      <div className={`progress ${cls}`} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${value}%` }} />
      </div>
      <small>{step ? `${value} % · ${step}` : `${value} %`}</small>
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

export const ErrorBox = ({ message }: { message: string | null }) => (message ? <div className="alert error" role="alert">{message}</div> : null);

/** Jauge du score de qualité, avec repères aux seuils de tolérance 80 % et 95 %. */
export function Gauge({ value }: { value: number }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const color = value >= 95 ? "var(--pass)" : value >= 80 ? "var(--warn)" : "var(--fail)";
  const tick = (pct: number) => {
    const a = (pct / 100) * 2 * Math.PI;
    return { x1: 85 + (r - 9) * Math.cos(a), y1: 85 + (r - 9) * Math.sin(a), x2: 85 + (r + 9) * Math.cos(a), y2: 85 + (r + 9) * Math.sin(a) };
  };
  return (
    <div className="gauge" role="img" aria-label={`Score de qualité : ${value} %`}>
      <svg width="170" height="170" viewBox="0 0 170 170">
        <circle cx="85" cy="85" r={r} fill="none" stroke="#e3eaec" strokeWidth="12" />
        <circle cx="85" cy="85" r={r} fill="none" stroke={color} strokeWidth="12" strokeLinecap="butt"
          strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} style={{ transition: "stroke-dashoffset .8s ease" }} />
        {[80, 95].map((t) => (
          <line key={t} {...tick(t)} stroke="#10242b" strokeWidth="2" />
        ))}
      </svg>
      <div className="center">
        <strong style={{ color }}>{value.toFixed(1)}%</strong>
        <span>lignes conformes</span>
      </div>
    </div>
  );
}

export function Bars({ rows, unit, alt }: { rows: { label: string; value: number; note?: ReactNode }[]; unit: string; alt?: boolean }) {
  const max = Math.max(...rows.map((r) => r.value), 0.0001);
  return (
    <div className="bar-compare">
      {rows.map((r) => (
        <div className="line" key={r.label}>
          <span>{r.label}</span>
          <div className={`track ${alt ? "alt" : ""}`}><span style={{ width: `${(r.value / max) * 100}%` }} /></div>
          <span className="mono">{r.value.toLocaleString("fr-FR")} {unit}</span>
        </div>
      ))}
    </div>
  );
}
