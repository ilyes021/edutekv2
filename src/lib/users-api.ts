import { api, roleFromApi, type ApiUser } from "@/lib/api";
import type { Person } from "@/features/edutek/store";

type UsersResponse = { utilisateurs: ApiUser[] };
type UserResponse = {
  utilisateur: ApiUser;
  avertissement?: string | null;
};

export type CreateUserInput = {
  role: "etudiant" | "enseignant" | "admin";
  nom: string;
  prenom: string;
  email: string;
  password: string;
  classeId?: number;
  filiereId?: number;
  specialite?: string;
};

export type UpdateUserInput = {
  nom?: string;
  prenom?: string;
  email?: string;
  classeId?: number;
  filiereId?: number;
  actif?: boolean;
};

function toPerson(user: ApiUser): Person {
  return {
    id: String(user.id),
    name: `${user.prenom} ${user.nom}`,
    email: user.email,
    role: roleFromApi(user.role),
    group: user.groupe ?? "",
    active: user.actif,
    deleted: user.supprime ?? false,
    classId: user.classeId ?? null,
    departmentId: user.filiereId ?? null,
  };
}

export async function fetchUsers(): Promise<Person[]> {
  const response = await api<UsersResponse>("/api/utilisateurs");
  return response.utilisateurs.map(toPerson);
}

export async function createUser(
  input: CreateUserInput,
): Promise<{ user: Person; warning?: string }> {
  const response = await api<UserResponse>("/api/utilisateurs", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return {
    user: toPerson(response.utilisateur),
    ...(response.avertissement ? { warning: response.avertissement } : {}),
  };
}

export async function setUserActive(id: string, active: boolean): Promise<Person> {
  const response = await api<UserResponse>(`/api/utilisateurs/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ actif: active }),
  });
  return toPerson(response.utilisateur);
}

export async function updateUser(id: string, input: UpdateUserInput): Promise<Person> {
  const response = await api<UserResponse>(`/api/utilisateurs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return toPerson(response.utilisateur);
}

export async function deleteUser(id: string): Promise<Person> {
  const response = await api<UserResponse>(`/api/utilisateurs/${id}`, {
    method: "DELETE",
  });
  return toPerson(response.utilisateur);
}
