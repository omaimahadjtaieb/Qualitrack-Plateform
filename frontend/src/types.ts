
export interface User {
  id: number;
  email: string;
  full_name: string;
  role: "user" | "admin";
  is_active: boolean;
  created_at: string;
  avatar_url: string | null;
}

// Statistiques personnelles affichées sur la page profil
export interface ProfileStats {
  total_files: number;
  total_analyses: number;
  total_reports: number;
  average_quality: number | null;
}

// Informations modifiables du profil
export interface ProfileUpdate {
  full_name?: string;
  email?: string;
}

// Données nécessaires au changement de mot de passe
export interface PasswordUpdate {
  current_password: string;
  new_password: string;
}

export interface DataFile {
  id: number;
  filename: string;
  size_bytes: number;
  n_rows: number;
  n_columns: number;
  columns: string[];
  status: "active" | "archived";
  created_at: string;
}

export interface NumericRule {
  column: string;
  min: number | null;
  max: number | null;
  allow_zero: boolean;
}

export interface AnalysisParams {
  required_columns: string[];
  unique_columns: string[];
  numeric_columns: string[];
  numeric_rules: NumericRule[];
  allowed_values: Record<string, string[]>;
  workers: number;
  bootstrap_iterations: number;
}

export interface ColumnStats {
  count: number;
  mean: number;
  std: number;
  min: number | null;
  max: number | null;
  ci_low: number | null;
  ci_high: number | null;
}

export interface CheckDetail {
  check: string;
  count: number;
  seconds: number;
  thread: string;
}

export interface AnalysisResult {
  total_rows: number;
  conforming_rows: number;
  anomalous_rows: number;
  conformity_pct: number;
  anomalies_count: number;
  anomalies_by_type: Record<string, number>;
  anomalies_by_column: Record<string, number>;
  statistics: Record<string, ColumnStats>;
  truncated: boolean;
  timings: {
    checks_mode: string;
    checks_seconds: number;
    checks_details: CheckDetail[];
    stats_workers: number;
    stats_seconds: number;
  };
}

export type Status = "PENDING" | "RUNNING" | "SUCCESS" | "FAILURE" | "CANCELLED";

export interface Analysis {
  id: number;
  file_id: number;
  filename: string;
  status: Status;
  progress: number;
  step: string;
  params: Partial<AnalysisParams>;
  result: AnalysisResult | null;
  quality_score: number | null;
  error: string | null;
  celery_task_id: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface Anomaly {
  id: number;
  row_number: number;
  column: string;
  type: string;
  message: string;
  value: string;
}

export interface Report {
  id: number;
  analysis_id: number;
  filename: string;
  kind: "pdf" | "xlsx";
  status: Status;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface DashboardData {
  files: number;
  reports: number;
  analyses_total: number;
  analyses_by_status: Record<string, number>;
  average_quality: number | null;
  score_history: { id: number; filename: string; score: number; date: string }[];
  anomalies_by_type: Record<string, number>;
}
