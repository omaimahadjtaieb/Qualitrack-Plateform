
import { ProfileStats, ProfileUpdate, PasswordUpdate, User } from "./types";

const TOKEN_KEY = "qualitrack_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export const setToken = (t: string | null) =>
  t
    ? localStorage.setItem(TOKEN_KEY, t)
    : localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  const token = getToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (init.body && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let res: Response;

  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "Impossible de joindre le serveur. Vérifiez que le backend est démarré.",
      0
    );
  }

  if (res.status === 401 && !path.startsWith("/auth/login")) {
    setToken(null);
    window.dispatchEvent(new Event("qualitrack:logout"));
  }

  if (!res.ok) {
    let detail = `Erreur ${res.status}`;

    try {
      const body = await res.json();

      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail)) {
        detail = body.detail
          .map((d: { msg: string }) => d.msg)
          .join(", ");
      }
    } catch {
      // Le serveur n'a pas renvoyé de détail exploitable.
    }

    throw new ApiError(detail, res.status);
  }

  return res.status === 204
    ? (undefined as T)
    : ((await res.json()) as T);
}

export const api = {
  get: <T,>(path: string) => request<T>(path),

  post: <T,>(path: string, body?: unknown) =>
    request<T>(path, {
      method: "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
    }),

  patch: <T,>(path: string, body: unknown) =>
    request<T>(path, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),

  del: (path: string) =>
    request<void>(path, { method: "DELETE" }),

  upload: <T,>(path: string, file: File) => {
    const form = new FormData();
    form.append("upload", file);

    return request<T>(path, {
      method: "POST",
      body: form,
    });
  },

  async download(path: string, filename: string) {
    const res = await fetch(`/api${path}`, {
      headers: {
        Authorization: `Bearer ${getToken()}`,
      },
    });

    if (!res.ok) {
      throw new ApiError("Téléchargement impossible", res.status);
    }

    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");

    a.href = url;
    a.download = filename;
    a.click();

    URL.revokeObjectURL(url);
  },

  // Récupère les statistiques personnelles.
  getProfileStats: () =>
    request<ProfileStats>("/auth/me/stats"),

  // Modifie le nom et l'adresse e-mail.
  updateProfile: (data: ProfileUpdate) =>
    request<User>("/auth/me", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  // Modifie le mot de passe.
  updatePassword: (data: PasswordUpdate) =>
    request<{ message: string }>("/auth/me/password", {
      method: "PATCH",
      body: JSON.stringify(data),
    }),

  // Envoie la nouvelle photo de profil.
  updateAvatar: (file: File) =>
    api.upload<User>("/auth/me/avatar", file),
};
