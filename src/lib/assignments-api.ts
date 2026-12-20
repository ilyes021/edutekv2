import { api, downloadApiFile } from "@/lib/api";
import type { Assignment } from "@/features/edutek/store";

export type ApiSubmission = {
  id: number;
  fichier: string;
  dateDepot: string;
  note: number | null;
  commentaire: string | null;
  etudiant: { id: number; nom: string; prenom: string; email: string } | null;
};

type ApiDevoir = {
  id: number;
  titre: string;
  consigne: string;
  bareme: number;
  dateLimite: string | null;
  totalEtudiants: number;
  cours?: { id: number; intitule: string } | null;
  soumission: {
    id: number;
    fichier: string | null;
    dateDepot: string;
    note: number | null;
    commentaire: string | null;
  } | null;
  soumissions?: ApiSubmission[];
};

function mapAssignment(devoir: ApiDevoir): Assignment {
  const submission = devoir.soumission;
  return {
    id: String(devoir.id),
    title: devoir.titre,
    course: devoir.cours?.intitule ?? "",
    courseId: String(devoir.cours?.id ?? ""),
    deadline: (devoir.dateLimite ?? "").replace(" ", "T"),
    instructions: devoir.consigne,
    maxScore: devoir.bareme,
    submitted: devoir.soumissions?.length ?? (submission ? 1 : 0),
    total: devoir.totalEtudiants ?? 0,
    ...(submission?.id ? { submissionId: String(submission.id) } : {}),
    ...(submission?.fichier ? { file: submission.fichier } : {}),
    ...(typeof submission?.note === "number" ? { score: submission.note } : {}),
    ...(submission?.commentaire ? { comment: submission.commentaire } : {}),
    ...(submission ? { submittedAt: submission.dateDepot.replace(" ", "T") } : {}),
    submissions: (devoir.soumissions ?? []).map((item) => ({
      id: String(item.id),
      studentId: String(item.etudiant?.id ?? ""),
      student: item.etudiant ? `${item.etudiant.prenom} ${item.etudiant.nom}` : "Étudiant",
      file: item.fichier,
      submittedAt: item.dateDepot.replace(" ", "T"),
      ...(item.note !== null ? { score: item.note } : {}),
      ...(item.commentaire ? { comment: item.commentaire } : {}),
    })),
  };
}

export async function fetchAssignments(): Promise<Assignment[]> {
  const response = await api<{ devoirs?: ApiDevoir[] } | null>("/api/devoirs");
  return (response?.devoirs ?? []).map(mapAssignment);
}

export async function createAssignment(input: {
  titre: string;
  consigne: string;
  coursId: number;
  bareme: number;
  dateLimite: string;
}): Promise<Assignment> {
  const response = await api<{ devoir: ApiDevoir }>("/api/devoirs", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return mapAssignment(response.devoir);
}

export async function submitAssignment(id: string, file: File): Promise<void> {
  const form = new FormData();
  form.set("fichier", file);
  await api(`/api/devoirs/${encodeURIComponent(id)}/soumissions`, {
    method: "POST",
    body: form,
  });
}

export async function gradeSubmission(
  id: string,
  note: number,
  commentaire: string,
): Promise<ApiSubmission> {
  const response = await api<{ soumission: ApiSubmission }>(
    `/api/soumissions/${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ note, commentaire }),
    },
  );
  return response.soumission;
}

export async function downloadSubmission(id: string, filename: string): Promise<void> {
  await downloadApiFile(`/api/soumissions/${encodeURIComponent(id)}/fichier`, filename);
}