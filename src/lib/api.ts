import type { Role } from '@/features/edutek/domain';

const TOKEN_KEY = 'edutek-token';
const BASE = import.meta.env.VITE_API_URL ?? '';

export type ApiUser = {
  id: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  actif: boolean;
  numeroInscription?: string;
  classe?: string | null;
  matricule?: string;
  specialite?: string | null;
  grade?: string | null;
  niveauAcces?: string;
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
  headers.set('Accept', 'application/json');
  if (init.body) headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(data?.error ?? `Erreur ${res.status}`, res.status);
  }
  return data as T;
}

export function roleFromApi(role: string): Role {
  if (role === 'ROLE_ADMIN') return 'admin';
  if (role === 'ROLE_ENSEIGNANT') return 'enseignant';
  return 'etudiant';
}

export async function login(email: string, password: string): Promise<ApiUser> {
  const r = await api<{ token: string; user: ApiUser }>('/api/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setToken(r.token);
  return r.user;
}

export async function logout(): Promise<void> {
  try {
    await api('/api/logout', { method: 'POST' });
  } catch {
    /* token deja invalide */
  }
  setToken(null);
}