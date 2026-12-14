import { api } from '@/lib/api';
import type { Assignment } from '@/features/edutek/store';

type ApiDevoir = {
  id: number;
  titre: string;
  dateLimite: string;
  cours: { id: number; intitule: string };
  soumission: {
    fichier: string | null;
    dateDepot: string;
    note: number | null;
  } | null;
};

export async function fetchAssignments(): Promise<Assignment[]> {
  const { devoirs } = await api<{ devoirs: ApiDevoir[] }>('/api/devoirs');
  return devoirs.map((d) => ({
    id: String(d.id),
    title: d.titre,
    course: d.cours.intitule,
    deadline: d.dateLimite.replace(' ', 'T'),
    submitted: 0,
    total: 0,
    ...(d.soumission?.fichier ? { file: d.soumission.fichier } : {}),
    ...(typeof d.soumission?.note === 'number' ? { score: d.soumission.note } : {}),
    ...(d.soumission ? { submittedAt: d.soumission.dateDepot.replace(' ', 'T') } : {}),
  }));
}