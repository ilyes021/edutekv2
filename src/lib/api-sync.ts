import { useEffect, type Dispatch, type SetStateAction } from "react";
import algorithmImage from "@/assets/algorithmique.jpg";
import databaseImage from "@/assets/database.jpg";
import { ApiError, getToken } from "@/lib/api";
import { fetchAssignments } from "@/lib/assignments-api";
import { fetchClasses, fetchClassOptions } from "@/lib/classes-api";
import {
  fetchAnnouncements,
  fetchMessageContacts,
  fetchMessages,
} from "@/lib/communications-api";
import { fetchCertifications } from "@/lib/certifications-api";
import { fetchCourses } from "@/lib/courses-api";
import { fetchGrades } from "@/lib/grades-api";
import { fetchDemandes } from "@/lib/scolarite-api";
import { fetchUsers } from "@/lib/users-api";
import { fetchQuizzes } from "@/lib/quizzes-api";
import { fetchPresences, fetchSeances } from "@/lib/presences-api";
import type { PresenceSheet, StudentPresence, TeacherSeance } from "@/lib/presences-api";
import type {
  Announcement,
  AcademicClass,
  AcademicYear,
  Assignment,
  CertRequest,
  Course,
  Department,
  DocRequest,
  MessageContact,
  MessageItem,
  Person,
  Quiz,
  SessionUser,
} from "@/features/edutek/store";

type Setters = {
  setCourses: Dispatch<SetStateAction<Course[]>>;
  setGrades: Dispatch<SetStateAction<{ subject: string; score: number; coefficient: number }[]>>;
  setAssignments: Dispatch<SetStateAction<Assignment[]>>;
  setDocRequests: Dispatch<SetStateAction<DocRequest[]>>;
  setCertRequests: Dispatch<SetStateAction<CertRequest[]>>;
  setPeople: Dispatch<SetStateAction<Person[]>>;
  setQuizzes: Dispatch<SetStateAction<Quiz[]>>;
  setAnnouncements: Dispatch<SetStateAction<Announcement[]>>;
  setMessages: Dispatch<SetStateAction<Record<string, MessageItem[]>>>;
  setMessageContacts: Dispatch<SetStateAction<MessageContact[]>>;
  setClasses: Dispatch<SetStateAction<AcademicClass[]>>;
  setDepartments: Dispatch<SetStateAction<Department[]>>;
  setAcademicYears: Dispatch<SetStateAction<AcademicYear[]>>;
  setPresences: Dispatch<SetStateAction<StudentPresence[]>>;
  setAttendanceSheets: Dispatch<SetStateAction<PresenceSheet[]>>;
  setSeances: Dispatch<SetStateAction<TeacherSeance[]>>;
  setOrganisations: Dispatch<
    SetStateAction<{
      classes: string[];
      filieres: string[];
      matieres: string[];
      annees: string[];
    }>
  >;
} & Record<string, unknown>;

/**
 * Actualisation périodique : une seule requête à la fois, suspendue quand l'onglet
 * est caché, relancée immédiatement quand il redevient visible.
 */
function usePolling(
  key: string | undefined,
  run: (isActive: () => boolean) => Promise<void>,
  ms: number,
) {
  useEffect(() => {
    if (!key || !getToken()) return;

    let active = true;
    let busy = false;

    const tick = async () => {
      if (busy || !active || document.hidden) return;
      busy = true;
      try {
        await run(() => active);
      } catch (error) {
        const silent =
          error instanceof ApiError && (error.status === 401 || error.status === 403);
        if (active && !silent) console.error("Actualisation périodique", error);
      } finally {
        busy = false;
      }
    };

    void tick();
    const timer = window.setInterval(tick, Math.min(ms, 5000));
    const onVisible = () => {
      if (!document.hidden) void tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export function useApiSync(user: SessionUser | null, set: Setters) {
  const userKey = user ? `${user.id}:${user.role}` : undefined;

  // Déconnexion : on vide les données propres au compte.
  useEffect(() => {
    if (user) return;
    set.setMessages({});
    set.setMessageContacts([]);
    set.setClasses([]);
    set.setPresences([]);
    set.setAttendanceSheets([]);
    set.setSeances([]);
    set.setCertRequests([]);
    set.setDocRequests([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  // Filières et années scolaires (60 s) : admin
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "admin") return;
      const { departments, years } = await fetchClassOptions();
      if (!isActive()) return;
      set.setDepartments(departments);
      set.setAcademicYears(years);
      set.setOrganisations((current) => ({
        ...current,
        filieres: departments.map((department) => department.name),
        annees: years.map((year) => year.name),
      }));
    },
    60000,
  );

  // Utilisateurs (30 s) : admin
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "admin") return;
      const list = await fetchUsers();
      if (isActive()) set.setPeople(list);
    },
    30000,
  );

  // Demandes de documents (10 s) : étudiant et admin
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "etudiant" && user?.role !== "admin") return;
      const list = await fetchDemandes();
      if (isActive()) set.setDocRequests(list);
    },
    4000,
  );

  // Certifications (10 s) : étudiant et admin
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "etudiant" && user?.role !== "admin") return;
      const list = await fetchCertifications();
      if (isActive()) set.setCertRequests(list);
    },
    4000,
  );

  // Séances (15 s) : enseignant
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "enseignant") return;
      const list = await fetchSeances();
      if (isActive()) set.setSeances(list);
    },
    15000,
  );

  // Classes (30 s)
  usePolling(
    userKey,
    async (isActive) => {
      const classes = await fetchClasses();
      if (!isActive()) return;
      set.setClasses(classes);
      set.setOrganisations((current) => ({
        ...current,
        classes: classes.map((item) => item.name),
      }));
    },
    30000,
  );

  // Cours (15 s)
  usePolling(
    userKey,
    async (isActive) => {
      const list = await fetchCourses();
      if (!isActive()) return;
      set.setCourses(
        list.map((c) => ({
          ...c,
          image: c.category.startsWith("BASES") ? databaseImage : algorithmImage,
        })),
      );
    },
    15000,
  );

  // Devoirs (10 s) : étudiant et enseignant
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role === "admin") return;
      const list = await fetchAssignments();
      if (isActive()) set.setAssignments(list);
    },
    10000,
  );

  // Quiz (15 s) : étudiant et enseignant
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role === "admin") return;
      const list = await fetchQuizzes();
      if (isActive()) set.setQuizzes(list);
    },
    15000,
  );

  // Notes (20 s) : étudiant
  usePolling(
    userKey,
    async (isActive) => {
      if (user?.role !== "etudiant") return;
      const list = await fetchGrades();
      if (isActive()) set.setGrades(list);
    },
    20000,
  );

  // Annonces (10 s)
  usePolling(
    userKey,
    async (isActive) => {
      const announcements = await fetchAnnouncements();
      if (isActive()) set.setAnnouncements(announcements);
    },
    10000,
  );

  // Messages et contacts (5 s)
  usePolling(
    userKey,
    async (isActive) => {
      if (!user) return;
      const [contacts, messages] = await Promise.all([
        fetchMessageContacts(),
        fetchMessages(String(user.id)),
      ]);
      if (!isActive()) return;
      set.setMessageContacts(contacts);
      set.setMessages(messages);
    },
    5000,
  );

  // Présences : étudiant -> ses lignes ; enseignant / admin -> les fiches (15 s)
  usePolling(
    userKey,
    async (isActive) => {
      const { fiches, presences } = await fetchPresences();
      if (!isActive()) return;
      if (user?.role === "etudiant") set.setPresences(presences);
      else set.setAttendanceSheets(fiches);
    },
    15000,
  );
}