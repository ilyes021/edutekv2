import { api } from '@/lib/api';
import type { CertRequest } from '@/features/edutek/store';
import type { RequestStatus } from '@/features/edutek/domain';

type ApiCertification = {
  id: number;
  nomCertification: string;
  motivation: string | null;
  statut: string;
  processus: string | null;
  dateExamen: string | null;
  salle: string | null;
  dateDemande: string;
  etudiant: { prenom: string; nom: string };
};

const STATUTS: Record<string, RequestStatus> = {
  EN_ATTENTE: 'En attente',
  EN_COURS: 'En cours',
  VALIDEE: 'Validée',
  REFUSEE: 'Refusée',
};
const STATUTS_API: Record<RequestStatus, string> = {
  'En attente': 'EN_ATTENTE',
  'En cours': 'EN_COURS',
  'Validée': 'VALIDEE',
  'Refusée': 'REFUSEE',
};

export async function fetchCertifications(): Promise<CertRequest[]> {
  const { certifications } = await api<{ certifications: ApiCertification[] }>('/api/certifications');
  return certifications.map((d) => ({
    id: String(d.id),
    student: `${d.etudiant.prenom} ${d.etudiant.nom}`,
    certificate: d.nomCertification,
    motivation: d.motivation ?? '—',
    date: d.dateDemande.replace(' ', 'T'),
    status: STATUTS[d.statut] ?? 'En attente',
    ...(d.processus ? { process: d.processus } : {}),
    ...(d.dateExamen ? { examDate: d.dateExamen.replace(' ', 'T') } : {}),
    ...(d.salle ? { room: d.salle } : {}),
  }));
}

export async function createCertification(certificate: string, motivation: string): Promise<CertRequest[]> {
  await api('/api/certifications', {
    method: 'POST',
    body: JSON.stringify({ nomCertification: certificate, motivation }),
  });
  return fetchCertifications();
}

export async function updateCertification(r: CertRequest): Promise<CertRequest[]> {
  const body: Record<string, string> = { statut: STATUTS_API[r.status] };
  if (r.process) body['processus'] = r.process;
  if (r.room) body['salle'] = r.room;
  if (r.examDate) body['dateExamen'] = r.examDate;
  await api(`/api/certifications/${r.id}`, { method: 'PATCH', body: JSON.stringify(body) });
  return fetchCertifications();
}