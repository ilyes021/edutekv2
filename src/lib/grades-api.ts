import { api } from '@/lib/api';

type ApiNote = {
  score: string | number;
  coefficient: string | number;
  matiere: { intitule: string };
};

export async function fetchGrades() {
  const { notes } = await api<{ notes: ApiNote[] }>('/api/notes');
  return notes.map((n) => ({
    subject: n.matiere.intitule,
    score: Number(n.score),
    coefficient: Number(n.coefficient),
  }));
}