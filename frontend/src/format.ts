import type { Status } from "./types";

export const TYPE_LABELS: Record<string, string> = {
  champ_manquant: "Champ manquant",
  doublon: "Doublon",
  format_invalide: "Format invalide",
  valeur_negative: "Valeur négative",
  valeur_nulle: "Valeur nulle",
  hors_plage: "Hors plage",
  valeur_incoherente: "Valeur incohérente",
};

export const STATUS_LABELS: Record<Status, string> = {
  PENDING: "En attente",
  RUNNING: "En cours",
  SUCCESS: "Terminé",
  FAILURE: "Échec",
  CANCELLED: "Annulé",
};

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";

export const fmtSize = (bytes: number) =>
  bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

export const fmtNum = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined ? "—" : n.toLocaleString("fr-FR", { maximumFractionDigits: digits });

export function fmtDuration(start: string | null, end: string | null) {
  if (!start) return "—";
  const s = (new Date(end ?? Date.now()).getTime() - new Date(start).getTime()) / 1000;
  if (s < 1) return "< 1 s";
  if (s < 60) return `${Math.round(s)} s`;
  return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

export const isActive = (s: Status) => s === "PENDING" || s === "RUNNING";
