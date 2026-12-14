import { useEffect, type Dispatch, type SetStateAction } from "react";
import algorithmImage from "@/assets/algorithmique.jpg";
import databaseImage from "@/assets/database.jpg";
import { getToken } from "@/lib/api";
import { fetchAssignments } from "@/lib/assignments-api";
import { fetchClasses, fetchClassOptions } from "@/lib/classes-api";
import { fetchAnnouncements, fetchMessageContacts, fetchMessages } from "@/lib/communications-api";
import { fetchCertifications } from "@/lib/certifications-api";
import { fetchCourses } from "@/lib/courses-api";
import { fetchGrades } from "@/lib/grades-api";
import { fetchDemandes } from "@/lib/scolarite-api";
import { fetchUsers } from "@/lib/users-api";
import { fetchQuizzes } from "@/lib/quizzes-api";
import type {
  Assignment,
  CertRequest,
  Course,
  DocRequest,
  Person,
  Quiz,
  SessionUser,
} from "@/features/edutek/store";
import { toast } from "sonner";

type Setters = {
  setCourses: Dispatch<SetStateAction<Course[]>>;
  setGrades: Dispatch<SetStateAction<{ subject: string; score: number; coefficient: number }[]>>;
  setAssignments: Dispatch<SetStateAction<Assignment[]>>;
  setDocRequests: Dispatch<SetStateAction<DocRequest[]>>;
  setCertRequests: Dispatch<SetStateAction<CertRequest[]>>;
  setPeople: Dispatch<SetStateAction<Person[]>>;
  setQuizzes: Dispatch<SetStateAction<Quiz[]>>;
  setAnnouncements: Dispatch<SetStateAction<import("@/features/edutek/store").Announcement[]>>;
  setMessages: Dispatch<
    SetStateAction<Record<string, import("@/features/edutek/store").MessageItem[]>>
  >;
  setMessageContacts: Dispatch<SetStateAction<import("@/features/edutek/store").MessageContact[]>>;
  setClasses: Dispatch<SetStateAction<import("@/features/edutek/store").AcademicClass[]>>;
  setDepartments: Dispatch<SetStateAction<import("@/features/edutek/store").Department[]>>;
  setAcademicYears: Dispatch<SetStateAction<import("@/features/edutek/store").AcademicYear[]>>;
  setOrganisations: Dispatch<
    SetStateAction<{ classes: string[]; filieres: string[]; matieres: string[]; annees: string[] }>
  >;
} & Record<string, unknown>;

export function useApiSync(user: SessionUser | null, set: Setters) {
  useEffect(() => {
    if (!user || !getToken()) return;

    const reportSyncError = (resource: string, error: unknown) => {
      console.error(`Failed to sync ${resource} from the API`, error);
      toast.error(`Impossible de charger ${resource} depuis le serveur.`);
    };

    fetchCourses()
      .then((list) =>
        set.setCourses(
          list.map((c) => ({
            ...c,
            image: c.category.startsWith("BASES") ? databaseImage : algorithmImage,
          })),
        ),
      )
      .catch((error: unknown) => reportSyncError("les cours", error));

    fetchClasses()
      .then((classes) => {
        set.setClasses(classes);
        set.setOrganisations((current) => ({
          ...current,
          classes: classes.map((item) => item.name),
        }));
      })
      .catch((error: unknown) => reportSyncError("les classes", error));

    fetchAnnouncements()
      .then((items) => set.setAnnouncements(items))
      .catch((error: unknown) => reportSyncError("les annonces", error));

    Promise.all([fetchMessageContacts(), user.id ? fetchMessages(user.id) : Promise.resolve({})])
      .then(([contacts, messages]) => {
        set.setMessageContacts(contacts);
        set.setMessages(messages);
      })
      .catch((error: unknown) => reportSyncError("les messages", error));

    if (user.role === "admin") {
      fetchClassOptions()
        .then(({ departments, years }) => {
          set.setDepartments(departments);
          set.setAcademicYears(years);
          set.setOrganisations((current) => ({
            ...current,
            filieres: departments.map((department) => department.name),
            annees: years.map((year) => year.name),
          }));
        })
        .catch((error: unknown) => reportSyncError("les filières et années scolaires", error));
    }

    if (user.role === "etudiant") {
      fetchGrades()
        .then((list) => set.setGrades(list))
        .catch((error: unknown) => reportSyncError("les notes", error));
    }

    if (user.role !== "admin") {
      fetchAssignments()
        .then((list) => set.setAssignments(list))
        .catch((error: unknown) => reportSyncError("les devoirs", error));
      fetchQuizzes()
        .then((list) => set.setQuizzes(list))
        .catch((error: unknown) => reportSyncError("les quiz", error));
    }

    if (user.role === "etudiant" || user.role === "admin") {
      fetchDemandes()
        .then((list) => set.setDocRequests(list))
        .catch((error: unknown) => reportSyncError("les demandes de documents", error));
      fetchCertifications()
        .then((list) => set.setCertRequests(list))
        .catch((error: unknown) => reportSyncError("les demandes de certification", error));
    }

    if (user.role === "admin") {
      fetchUsers()
        .then((list) => set.setPeople(list))
        .catch((error: unknown) => reportSyncError("les utilisateurs", error));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
}
