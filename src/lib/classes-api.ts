import { api } from "@/lib/api";
import type {
  AcademicClass,
  AcademicYear,
  Department,
} from "@/features/edutek/store";

type ApiClass = {
  id: number;
  code: string;
  nom: string;
  niveau: number;
  filiere?: { id: number; nom: string } | null;
  annee?: { id: number; libelle: string } | null;
  etudiants?:
    | {
        id: number;
        nom: string;
        prenom: string;
        email: string;
        actif: boolean;
      }[]
    | null;
};

function mapClass(item: ApiClass): AcademicClass {
  return {
    id: item.id,
    code: item.code,
    name: item.nom,
    level: item.niveau,
    departmentId: item.filiere?.id ?? 0,
    department: item.filiere?.nom ?? "",
    yearId: item.annee?.id ?? 0,
    year: item.annee?.libelle ?? "",
    students: (item.etudiants ?? []).map((student) => ({
      id: String(student.id),
      name: `${student.prenom} ${student.nom}`,
      email: student.email,
      role: "etudiant",
      group: item.nom,
      active: student.actif,
      deleted: false,
      classId: item.id,
      departmentId: item.filiere?.id ?? 0,
    })),
  };
}

function extractList<T>(response: unknown, key: string): T[] {
  if (Array.isArray(response)) return response as T[];
  const r = response as Record<string, unknown> | null | undefined;
  const list = r?.[key] ?? r?.member ?? r?.["hydra:member"] ?? r?.data;
  return Array.isArray(list) ? (list as T[]) : [];
}

export async function fetchClasses(): Promise<AcademicClass[]> {
  const response = await api<unknown>("/api/classes");
  return extractList<ApiClass>(response, "classes").map(mapClass);
}

export async function fetchClassOptions(): Promise<{
  departments: Department[];
  years: AcademicYear[];
}> {
  const response = await api<{
    filieres?: { id: number; nom: string }[];
    annees?: { id: number; libelle: string }[];
  } | null>("/api/classes/options");

  return {
    departments: (response?.filieres ?? []).map((department) => ({
      id: department.id,
      name: department.nom,
    })),
    years: (response?.annees ?? []).map((year) => ({
      id: year.id,
      name: year.libelle,
    })),
  };
}

export type CreateClassInput = {
  code: string;
  nom: string;
  niveau: number;
  filiereId: number;
  anneeId: number;
};

export async function createClass(
  input: CreateClassInput,
): Promise<AcademicClass> {
  const response = await api<{ classe: ApiClass }>("/api/classes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return mapClass(response.classe);
}

export async function assignStudentToClass(
  classId: number,
  studentId: number,
): Promise<AcademicClass> {
  const response = await api<{ classe: ApiClass }>(
    `/api/classes/${classId}/etudiants`,
    {
      method: "POST",
      body: JSON.stringify({ etudiantId: studentId }),
    },
  );
  return mapClass(response.classe);
}