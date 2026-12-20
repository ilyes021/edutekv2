import { api } from "@/lib/api";

const API_URL = "/api/presences";

export type PresenceStatus = "PRESENT" | "ABSENT" | "RETARD" | "JUSTIFIE";

export type PresenceLineInput = {
  etudiantId: string;
  statut: PresenceStatus;
  motif?: string | null;
};

export type PresenceStudentLine = {
  id: number | string;
  statut: PresenceStatus;
  motif: string | null;
  etudiant?: { id: string; nom: string; prenom: string };
};

export type PresenceSession = {
  id: string;
  jour: string;
  matiere: string;
  classe?: string;
  classeId?: number | null;
  salle: string | null;
  heure?: string | null;
};

export type TeacherSeance = PresenceSession;

export type PresenceSheet = {
  id: number | string;
  date: string;
  cloturee: boolean;
  seance: PresenceSession;
  lignes: PresenceStudentLine[];
};

export type StudentPresence = {
  id: number | string;
  statut: PresenceStatus;
  motif: string | null;
  date: string;
  seance: PresenceSession;
};

export type PresenceListResponse = {
  fiches: PresenceSheet[];
  presences: StudentPresence[];
};

export type SavePresencePayload = {
  seanceId: string;
  date: string;
  lignes: PresenceLineInput[];
};

export type SavePresenceResponse = {
  message: string;
  fiche: PresenceSheet;
  errors?: string[];
};

/** Normalise un statut venant du backend (casse, accents, valeur inconnue). */
export function presenceStatusValue(status: string | null | undefined): PresenceStatus {
  const raw = String(status ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase();

  if (raw === "ABSENT") return "ABSENT";
  if (raw === "RETARD") return "RETARD";
  if (raw === "JUSTIFIE") return "JUSTIFIE";
  return "PRESENT";
}

export function presenceStatusLabel(
  status: PresenceStatus,
): "Présent" | "Absent" | "Retard" | "Justifié" {
  switch (presenceStatusValue(status)) {
    case "ABSENT":
      return "Absent";
    case "RETARD":
      return "Retard";
    case "JUSTIFIE":
      return "Justifié";
    default:
      return "Présent";
  }
}

/** Statistiques pour la vue étudiant. */
export function computePresenceStats(presences: StudentPresence[]) {
  const total = presences.length;
  const absences = presences.filter((p) => p.statut === "ABSENT").length;
  const justified = presences.filter((p) => p.statut === "JUSTIFIE").length;
  const late = presences.filter((p) => p.statut === "RETARD").length;
  const present = presences.filter((p) => p.statut === "PRESENT").length;
  // Seules les absences non justifiées réduisent le taux.
  const rate = total === 0 ? 0 : Math.round(((total - absences) / total) * 100);
  return { total, present, absences, justified, late, rate };
}

function normalizeSession(session: Partial<PresenceSession> | undefined | null): PresenceSession {
  return {
    id: String(session?.id ?? ""),
    jour: session?.jour ?? "",
    matiere: session?.matiere ?? "",
    ...(session?.classe ? { classe: session.classe } : {}),
    classeId: session?.classeId ?? null,
    salle: session?.salle ?? null,
    heure: session?.heure ?? null,
  };
}

function normalizeFiche(fiche: PresenceSheet): PresenceSheet {
  return {
    ...fiche,
    cloturee: Boolean(fiche.cloturee),
    seance: normalizeSession(fiche.seance),
    lignes: (fiche.lignes ?? []).map((ligne) => ({
      ...ligne,
      etudiant: ligne.etudiant
        ? { ...ligne.etudiant, id: String(ligne.etudiant.id) }
        : undefined,
      statut: presenceStatusValue(ligne.statut),
      motif: ligne.motif ?? null,
    })),
  };
}

/** Étudiant : `presences`. Enseignant / admin : `fiches`. Toujours des tableaux. */
export async function fetchPresences(): Promise<PresenceListResponse> {
  const response = await api<Partial<PresenceListResponse> | null>(API_URL);

  return {
    fiches: (response?.fiches ?? []).map(normalizeFiche),
    presences: (response?.presences ?? []).map((presence) => ({
      ...presence,
      statut: presenceStatusValue(presence.statut),
      motif: presence.motif ?? null,
      seance: normalizeSession(presence.seance),
    })),
  };
}

/** Séances de l'enseignant connecté. */
export async function fetchSeances(): Promise<TeacherSeance[]> {
  const response = await api<{ seances?: TeacherSeance[] } | null>(`${API_URL}/seances`);
  return (response?.seances ?? []).map((seance) => normalizeSession(seance));
}

/** Enregistre l'appel d'une séance (enseignant). */
export async function savePresence(payload: SavePresencePayload): Promise<SavePresenceResponse> {
  if (!payload.seanceId) throw new Error("Séance invalide : identifiant manquant.");
  if (!payload.date) throw new Error("La date de présence est obligatoire.");
  if (!payload.lignes.length) throw new Error("La liste des étudiants est vide.");

  const response = await api<SavePresenceResponse>(API_URL, {
    method: "POST",
    body: JSON.stringify({
      seanceId: String(payload.seanceId),
      date: payload.date,
      lignes: payload.lignes.map((ligne) => ({
        etudiantId: String(ligne.etudiantId),
        statut: presenceStatusValue(ligne.statut),
        motif: ligne.motif ?? null,
      })),
    }),
  });

  if (!response?.fiche) throw new Error("Réponse invalide du serveur.");
  return { ...response, fiche: normalizeFiche(response.fiche) };
}

/** Justifie une absence (étudiant). */
export async function justifyPresence(
  id: number | string,
  motif: string,
): Promise<{ id: number | string; statut: PresenceStatus; motif: string | null }> {
  const response = await api<{
    presence?: { id: number | string; statut: string; motif: string | null };
  }>(`${API_URL}/${encodeURIComponent(String(id))}/justifier`, {
    method: "POST",
    body: JSON.stringify({ motif }),
  });

  if (!response?.presence) throw new Error("Réponse invalide du serveur.");
  return {
    id: response.presence.id,
    statut: presenceStatusValue(response.presence.statut),
    motif: response.presence.motif ?? null,
  };
}