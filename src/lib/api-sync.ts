import { useEffect, type Dispatch, type SetStateAction } from 'react';
import algorithmImage from '@/assets/algorithmique.jpg';
import databaseImage from '@/assets/database.jpg';
import { getToken } from '@/lib/api';
import { fetchAssignments } from '@/lib/assignments-api';
import { fetchCertifications } from '@/lib/certifications-api';
import { fetchCourses } from '@/lib/courses-api';
import { fetchGrades } from '@/lib/grades-api';
import { fetchDemandes } from '@/lib/scolarite-api';
import type { Assignment, CertRequest, Course, DocRequest, SessionUser } from '@/features/edutek/store';

type Setters = {
  setCourses: Dispatch<SetStateAction<Course[]>>;
  setGrades: Dispatch<SetStateAction<{ subject: string; score: number; coefficient: number }[]>>;
  setAssignments: Dispatch<SetStateAction<Assignment[]>>;
  setDocRequests: Dispatch<SetStateAction<DocRequest[]>>;
  setCertRequests: Dispatch<SetStateAction<CertRequest[]>>;
} & Record<string, unknown>;

export function useApiSync(user: SessionUser | null, set: Setters) {
  useEffect(() => {
    if (!user || !getToken()) return;

    fetchCourses()
      .then((list) =>
        set.setCourses(
          list.map((c) => ({
            ...c,
            image: c.category.startsWith('BASES') ? databaseImage : algorithmImage,
          })),
        ),
      )
      .catch(() => {});

    if (user.role === 'etudiant') {
      fetchGrades()
        .then((list) => {
          if (list.length) set.setGrades(list);
        })
        .catch(() => {});
    }

    fetchAssignments()
      .then((list) => {
        if (list.length) set.setAssignments(list);
      })
      .catch(() => {});

    if (user.role === 'etudiant' || user.role === 'admin') {
      fetchDemandes()
        .then((list) => set.setDocRequests(list))
        .catch(() => {});
      fetchCertifications()
        .then((list) => set.setCertRequests(list))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);
}