import { api } from '@/lib/api';
import type { Course } from '@/features/edutek/store';

type ApiCourseDetail = {
  id: number;
  intitule: string;
  publie: boolean;
  matiere: { id: number; intitule: string };
  classe: { id: number; nom: string };
  chapitres: { id: number; titre: string }[];
};

export async function fetchCourses(): Promise<Omit<Course, 'image'>[]> {
  const { cours } = await api<{ cours: { id: number }[] }>('/api/cours');
  const details = await Promise.all(
    cours.map((c) => api<{ cours: ApiCourseDetail }>(`/api/cours/${c.id}`)),
  );
  return details.map(({ cours: c }) => ({
    id: String(c.id),
    title: c.intitule,
    category: c.matiere.intitule.toUpperCase(),
    group: c.classe.nom,
    chapters: c.chapitres.map((ch) => ch.titre),
    published: c.publie,
    students: 0,
    progress: 0,
  }));
}