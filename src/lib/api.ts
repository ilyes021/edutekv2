import type { Role } from "@/features/edutek/domain";

const TOKEN_KEY = "edutek-token";
const BASE = import.meta.env["VITE_API_URL"] ?? "";

export type ApiUser = {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  actif: boolean;
  groupe?: string;
  numeroInscription?: string;
  classe?: string | null;
  matricule?: string;
  specialite?: string | null;
  grade?: string | null;
  niveauAcces?: string;
  supprime?: boolean;
  classeId?: number | null;
  filiereId?: number | null;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export function getToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    /* stockage indisponible */
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body && !(init.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      "Serveur injoignable. Vérifiez que le backend est lancé.",
      0,
    );
  }

  const text = await res.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    throw new ApiError(
      data?.error ?? data?.message ?? `Erreur ${res.status}`,
      res.status,
    );
  }

  // Vite renvoie index.html (status 200) si le proxy ou le backend n'est pas configuré.
  const contentType = res.headers.get("content-type") ?? "";
  if (text && data === null && contentType.includes("text/html")) {
    throw new ApiError(
      "Réponse HTML reçue au lieu de JSON : vérifiez le proxy Vite ou VITE_API_URL.",
      res.status,
    );
  }

  return data as T;
}

export async function downloadApiFile(path: string, fallbackName: string): Promise<void> {
  const headers = new Headers({ Accept: "application/octet-stream" });
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${BASE}${path}`, { headers });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new ApiError(data?.error ?? `Erreur ${response.status}`, response.status);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fallbackName;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function roleFromApi(role: string): Role {
  if (role === "ROLE_ADMIN") return "admin";
  if (role === "ROLE_ENSEIGNANT") return "enseignant";
  return "etudiant";
}

export async function login(email: string, password: string): Promise<ApiUser> {
  if (getToken()) await logout();

  const r = await api<{ token: string; user: ApiUser }>("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setToken(r.token);
  return r.user;
}

export async function logout(): Promise<void> {
  try {
    await api("/api/logout", { method: "POST" });
  } catch {
    /* token deja invalide */
  }
  setToken(null);
}