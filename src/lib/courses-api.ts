import { api } from "@/lib/api";
import type { Course } from "@/features/edutek/store";

type ApiCourseDetail = {
  id: number;
  intitule: string;
  publie: boolean;
  matiere: { id: number; intitule: string };
  classe: { id: number; nom: string };
  chapitres: { id: number; titre: string }[];
};

export type CourseOptions = {
  classes: { id: number; nom: string; filiereId: number }[];
  matieres: { id: number; intitule: string; filiereId: number }[];
};

export type CreateCourseInput = {
  intitule: string;
  classeId: number;
  matiereId: number;
};

function mapCourse(course: ApiCourseDetail): Omit<Course, "image"> {
  return {
    id: String(course.id),
    title: course.intitule,
    category: course.matiere.intitule.toUpperCase(),
    group: course.classe.nom,
    chapters: course.chapitres.map((chapter) => chapter.titre),
    published: course.publie,
    students: 0,
    progress: 0,
  };
}

export async function fetchCourses(): Promise<Omit<Course, "image">[]> {
  const { cours } = await api<{ cours: { id: number }[] }>("/api/cours");
  const details = await Promise.all(
    cours.map((c) => api<{ cours: ApiCourseDetail }>(`/api/cours/${c.id}`)),
  );
  return details.map(({ cours: course }) => mapCourse(course));
}

export async function fetchCourseOptions(): Promise<CourseOptions> {
  return api<CourseOptions>("/api/cours/options");
}

export async function createCourse(input: CreateCourseInput): Promise<Omit<Course, "image">> {
  const { cours } = await api<{ cours: ApiCourseDetail }>("/api/cours", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return mapCourse(cours);
}

export async function updateCoursePublication(
  id: string,
  published: boolean,
): Promise<Omit<Course, "image">> {
  const { cours } = await api<{ cours: ApiCourseDetail }>(`/api/cours/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ publie: published }),
  });
  return mapCourse(cours);
}
