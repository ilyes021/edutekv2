import { api } from "@/lib/api";
import type { AcademicClass, AcademicYear, Department } from "@/features/edutek/store";

type ApiClass = {
  id: number;
  code: string;
  nom: string;
  niveau: number;
  filiere: { id: number; nom: string };
  annee: { id: number; libelle: string };
  etudiants: { id: number; nom: string; prenom: string; email: string; actif: boolean }[];
};

function mapClass(item: ApiClass): AcademicClass {
  return {
    id: item.id,
    code: item.code,
    name: item.nom,
    level: item.niveau,
    departmentId: item.filiere.id,
    department: item.filiere.nom,
    yearId: item.annee.id,
    year: item.annee.libelle,
    students: item.etudiants.map((student) => ({
      id: String(student.id),
      name: `${student.prenom} ${student.nom}`,
      email: student.email,
      role: "etudiant",
      group: item.nom,
      active: student.actif,
      deleted: false,
      classId: item.id,
      departmentId: item.filiere.id,
    })),
  };
}

export async function fetchClasses(): Promise<AcademicClass[]> {
  const { classes } = await api<{ classes: ApiClass[] }>("/api/classes");
  return classes.map(mapClass);
}

export async function fetchClassOptions(): Promise<{
  departments: Department[];
  years: AcademicYear[];
}> {
  const response = await api<{
    filieres: { id: number; nom: string }[];
    annees: { id: number; libelle: string }[];
  }>("/api/classes/options");
  return {
    departments: response.filieres.map((department) => ({
      id: department.id,
      name: department.nom,
    })),
    years: response.annees.map((year) => ({ id: year.id, name: year.libelle })),
  };
}

export type CreateClassInput = {
  code: string;
  nom: string;
  niveau: number;
  filiereId: number;
  anneeId: number;
};

export async function createClass(input: CreateClassInput): Promise<AcademicClass> {
  const { classe } = await api<{ classe: ApiClass }>("/api/classes", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return mapClass(classe);
}

export async function assignStudentToClass(
  classId: number,
  studentId: number,
): Promise<AcademicClass> {
  const { classe } = await api<{ classe: ApiClass }>(`/api/classes/${classId}/etudiants`, {
    method: "POST",
    body: JSON.stringify({ etudiantId: studentId }),
  });
  return mapClass(classe);
}
