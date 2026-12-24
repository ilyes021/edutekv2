import { api } from "./api";

export type Creneau = {
  id: string; dayIndex: number; debut: string; fin: string; salle: string | null; publie: boolean;
  classeId: number; classe: string; matiereId: number; matiere: string;
  enseignantId: number; enseignant: string;
};
export type Option = { id: number; nom: string; filiereId?: number };
export type PlanningOptions = { classes: Option[]; matieres: Option[]; enseignants: Option[] };
export type CreneauInput = {
  dayIndex: number; classeId: string; matiereId: string; enseignantId: string;
  salle: string; debut: string; fin: string;
};

const send = (path: string, method: string, body?: unknown) =>
  api(path, { method, body: body ? JSON.stringify(body) : undefined });

export const fetchPlanning = () =>
  api<{ creneaux: Creneau[] }>("/api/planning").then((r) => r.creneaux);
export const fetchPlanningOptions = () => api<PlanningOptions>("/api/planning/options");
export const saveCreneau = (data: CreneauInput, id?: string) =>
  send(id ? `/api/planning/${id}` : "/api/planning", id ? "PATCH" : "POST", data);
export const deleteCreneau = (id: string) => send(`/api/planning/${id}`, "DELETE");
export const publishPlanning = (classeId: string) =>
  send("/api/planning/publier", "POST", { classeId });
