import { api } from '@/lib/api';
import type { DocRequest } from '@/features/edutek/store';
import type { RequestStatus } from '@/features/edutek/domain';

type ApiDemande = {
  id: number;
  type: string;
  langue: string;
  statut: string;
  motif: string | null;
  nombreCopies: number;
  reponseScolarite: string | null;
  dateDemande: string;
  etudiant: { prenom: string; nom: string };
};

const TYPES: Record<string, string> = {
  ATTESTATION_INSCRIPTION: "Attestation d'inscription",
  ATTESTATION_PRESENCE: 'Attestation de présence',
  ATTESTATION_PAIEMENT: 'Attestation de paiement',
  ATTESTATION_REUSSITE: 'Attestation de réussite',
  ATTESTATION_DIPLOME: 'Attestation de diplôme',
};
const AVEC_LANGUE = ['ATTESTATION_INSCRIPTION', 'ATTESTATION_PRESENCE', 'ATTESTATION_PAIEMENT'];
const LANGUES: Record<string, string> = { FR: 'Français', EN: 'Anglais', AR: 'Arabe' };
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

function parseLabel(label: string): { typeDocument: string; langue: string } {
  const found = Object.entries(TYPES).find(([, v]) => label.startsWith(v));
  const typeDocument = found ? found[0] : 'ATTESTATION_INSCRIPTION';
  const rest = found ? label.slice(found[1].length).trim() : '';
  const langueFound = Object.entries(LANGUES).find(([, v]) => v === rest);
  return { typeDocument, langue: langueFound ? langueFound[0] : 'FR' };
}

export async function fetchDemandes(): Promise<DocRequest[]> {
  const { demandes } = await api<{ demandes: ApiDemande[] }>('/api/scolarite/demandes');
  return demandes.map((d) => {
    const base = TYPES[d.type] ?? d.type;
    const type = AVEC_LANGUE.includes(d.type) ? `${base} ${LANGUES[d.langue] ?? d.langue}` : base;
    return {
      id: String(d.id),
      student: `${d.etudiant.prenom} ${d.etudiant.nom}`,
      type,
      copies: d.nombreCopies,
      reason: d.motif ?? '—',
      date: d.dateDemande.replace(' ', 'T'),
      status: STATUTS[d.statut] ?? 'En attente',
      ...(d.reponseScolarite ? { response: d.reponseScolarite } : {}),
    };
  });
}

export async function createDemande(label: string, copies: number, reason: string): Promise<DocRequest[]> {
  const { typeDocument, langue } = parseLabel(label);
  await api('/api/scolarite/demandes', {
    method: 'POST',
    body: JSON.stringify({ typeDocument, langue, nombreCopies: copies, motif: reason }),
  });
  return fetchDemandes();
}

export async function updateDemande(r: DocRequest): Promise<DocRequest[]> {
  await api(`/api/scolarite/demandes/${r.id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ statut: STATUTS_API[r.status], reponse: r.response ?? null }),
  });
  return fetchDemandes();
}